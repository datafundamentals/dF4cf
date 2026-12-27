/**
 * Intents and their history. The record format is SAitL's docs/INTENT_FORMAT.md; the behavior
 * is described in docs/ADMIN_PANEL_SPEC.md.
 */
import type {D1Database, D1Statement} from './d1';
import {HttpError, jsonBody, jsonResponse, text} from './http';

export const FINDING_PREFIX = 'Finding. Please resolve:';

const STATUSES = ['active', 'waiting', 'retired'] as const;
const TYPES = [
  'invariant',
  'find-a-way-invariant',
  'best-effort',
  'threshold',
  'preference',
  'judgment',
] as const;

type Status = (typeof STATUSES)[number];
type IntentType = (typeof TYPES)[number];

export interface Finding {
  runId?: string;
  intentVersion?: number;
  workflowVersion?: string;
  wished?: string;
  count: number;
  resolution?: string;
}

export interface Intent {
  id: string;
  revision: number;
  status: Status;
  type: IntentType | null;
  statement: string;
  reason: string | null;
  relatedTo: string[];
  finding: Finding | null;
  author: string;
  date: string;
}

interface IntentRow extends Omit<Intent, 'relatedTo' | 'finding'> {
  related_to: string;
  finding: string | null;
}

const COLUMNS = 'id, revision, status, type, statement, reason, related_to, finding, author, date';
const CURRENT = `SELECT ${COLUMNS} FROM intent_revisions AS r
  WHERE revision = (SELECT MAX(revision) FROM intent_revisions WHERE id = r.id)`;

/** Returns null when the path is not an intent route. */
export async function handleIntents(
  request: Request,
  db: D1Database,
  author: string
): Promise<Response | null> {
  const url = new URL(request.url);
  if (url.pathname === '/api/intents') {
    if (request.method === 'GET') return listIntents(db, url.searchParams.get('status'));
    if (request.method === 'POST') return addIntent(await jsonBody(request), db, author);
    return null;
  }
  const match = url.pathname.match(/^\/api\/intents\/([^/]+)$/);
  if (!match) return null;
  const id = decodeURIComponent(match[1]);
  if (request.method === 'GET') return intentHistory(db, id);
  if (request.method === 'PUT') return reviseIntent(await jsonBody(request), db, id, author);
  return null;
}

async function listIntents(db: D1Database, status: string | null): Promise<Response> {
  if (status !== null) oneOf(status, STATUSES, 'status');
  const order = `ORDER BY CASE status WHEN 'waiting' THEN 0 WHEN 'active' THEN 1 ELSE 2 END, date DESC, id`;
  const list = status === null
    ? db.prepare(`${CURRENT} ${order}`)
    : db.prepare(`${CURRENT} AND status = ? ${order}`).bind(status);
  // One transaction, so that the version always describes the intents returned with it.
  const [collection, intents] = await db.batch([
    db.prepare('SELECT version FROM intent_collection WHERE id = 1'),
    list,
  ]);
  return jsonResponse({
    version: (collection.results?.[0] as {version: number}).version,
    intents: ((intents.results ?? []) as unknown as IntentRow[]).map(fromRow),
  });
}

/** The intents in force now, oldest first, with the version that describes them. */
export async function activeIntents(db: D1Database): Promise<{version: number; intents: Intent[]}> {
  const [collection, intents] = await db.batch([
    db.prepare('SELECT version FROM intent_collection WHERE id = 1'),
    db.prepare(`${CURRENT} AND status = 'active' ORDER BY date, id`),
  ]);
  return {
    version: (collection.results?.[0] as {version: number}).version,
    intents: ((intents.results ?? []) as unknown as IntentRow[]).map(fromRow),
  };
}

async function intentHistory(db: D1Database, id: string): Promise<Response> {
  const {results} = await db
    .prepare(`SELECT ${COLUMNS} FROM intent_revisions WHERE id = ? ORDER BY revision`)
    .bind(id)
    .all<IntentRow>();
  if (!results?.length) throw new HttpError(404, 'intent-not-found');
  return jsonResponse({id, revisions: results.map(fromRow)});
}

async function addIntent(
  body: Record<string, unknown>,
  db: D1Database,
  author: string
): Promise<Response> {
  const status = body.status === undefined ? 'active' : oneOf(body.status, STATUSES, 'status');
  if (status === 'retired') throw new HttpError(400, 'invalid-status');
  const intent: Intent = {
    id: crypto.randomUUID(),
    revision: 1,
    status,
    type: status === 'active' ? oneOf(body.type, TYPES, 'type') : null,
    statement: text(body.statement, 'statement', 1, 1000),
    reason: optional(body.reason, 'reason', 500),
    relatedTo: await relatedIds(db, body.relatedTo),
    finding: status === 'waiting' ? findingFrom(body.finding, {count: 1}) : null,
    author,
    date: new Date().toISOString(),
  };
  checkStatement(intent);
  await save(db, intent, status === 'active');
  return jsonResponse(intent, 201);
}

/** Edits, retires, restores or resolves. Fields left out keep their value, except the reason. */
async function reviseIntent(
  body: Record<string, unknown>,
  db: D1Database,
  id: string,
  author: string
): Promise<Response> {
  const row = await db.prepare(`${CURRENT} AND id = ?`).bind(id).first<IntentRow>();
  if (!row) throw new HttpError(404, 'intent-not-found');
  const current = fromRow(row);
  if (!Number.isInteger(body.revision)) throw new HttpError(400, 'invalid-revision');
  if (body.revision !== current.revision) throw new HttpError(409, 'stale-revision');

  const status = body.status === undefined ? current.status : oneOf(body.status, STATUSES, 'status');
  // Only something that began as a finding has finding details.
  if (!current.finding && (status === 'waiting' || body.finding !== undefined))
    throw new HttpError(400, 'not-a-finding');

  let type = body.type === undefined ? current.type : oneOf(body.type, TYPES, 'type');
  if (status === 'waiting') type = null;
  if (status === 'active' && !type) throw new HttpError(400, 'invalid-type');

  const next: Intent = {
    id,
    revision: current.revision + 1,
    status,
    type,
    statement:
      body.statement === undefined ? current.statement : text(body.statement, 'statement', 1, 1000),
    reason: optional(body.reason, 'reason', 500),
    relatedTo:
      body.relatedTo === undefined ? current.relatedTo : await relatedIds(db, body.relatedTo, id),
    finding: current.finding && findingFrom(body.finding ?? {}, current.finding),
    author,
    date: new Date().toISOString(),
  };
  checkStatement(next);
  if (current.status === 'waiting' && status === 'retired' && !next.finding?.resolution)
    throw new HttpError(400, 'resolution-required');

  await save(db, next, current.status === 'active' || status === 'active');
  return jsonResponse(next);
}

/** A waiting finding says so in its statement; an active intent says what should be true. */
function checkStatement({status, statement}: Intent): void {
  const isFinding = statement.startsWith(FINDING_PREFIX);
  if ((status === 'waiting' && !isFinding) || (status === 'active' && isFinding))
    throw new HttpError(400, 'invalid-statement');
}

async function save(db: D1Database, intent: Intent, changesActive: boolean): Promise<void> {
  const statements: D1Statement[] = [
    db
      .prepare(`INSERT INTO intent_revisions (${COLUMNS}) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
      .bind(
        intent.id,
        intent.revision,
        intent.status,
        intent.type,
        intent.statement,
        intent.reason,
        JSON.stringify(intent.relatedTo),
        intent.finding && JSON.stringify(intent.finding),
        intent.author,
        intent.date
      ),
  ];
  if (changesActive) {
    statements.push(db.prepare('UPDATE intent_collection SET version = version + 1 WHERE id = 1'));
  }
  try {
    await db.batch(statements);
  } catch (error) {
    // Someone else saved this revision between our read and our write.
    if (String(error).includes('UNIQUE constraint failed'))
      throw new HttpError(409, 'stale-revision');
    throw error;
  }
}

function fromRow({related_to, finding, ...row}: IntentRow): Intent {
  return {
    ...row,
    relatedTo: JSON.parse(related_to) as string[],
    finding: finding ? (JSON.parse(finding) as Finding) : null,
  };
}

async function relatedIds(db: D1Database, value: unknown, self?: string): Promise<string[]> {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value) || value.length > 20) throw new HttpError(400, 'invalid-relatedTo');
  const ids = [...new Set(value)];
  for (const id of ids) {
    const found = typeof id === 'string' && id !== self &&
      (await db.prepare('SELECT id FROM intent_revisions WHERE id = ?').bind(id).first());
    if (!found) throw new HttpError(400, 'invalid-relatedTo');
  }
  return ids as string[];
}

/** Lays the given fields over what the finding already holds. */
function findingFrom(value: unknown, current: Finding): Finding {
  if (value === undefined) return current;
  if (!value || typeof value !== 'object' || Array.isArray(value))
    throw new HttpError(400, 'invalid-finding');
  const given = value as Record<string, unknown>;
  const finding = {...current};
  for (const [field, max] of [
    ['runId', 200],
    ['workflowVersion', 200],
    ['wished', 1000],
    ['resolution', 1000],
  ] as const) {
    const entry = optional(given[field], field, max);
    if (entry !== null) finding[field] = entry;
  }
  for (const [field, min] of [['count', 1], ['intentVersion', 0]] as const) {
    const entry = given[field];
    if (entry === undefined) continue;
    if (!Number.isInteger(entry) || (entry as number) < min)
      throw new HttpError(400, `invalid-${field}`);
    finding[field] = entry as number;
  }
  return finding;
}

function optional(value: unknown, field: string, max: number): string | null {
  if (value === undefined || value === null || value === '') return null;
  return text(value, field, 0, max) || null;
}

function oneOf<T extends string>(value: unknown, allowed: readonly T[], field: string): T {
  if (!allowed.includes(value as T)) throw new HttpError(400, `invalid-${field}`);
  return value as T;
}
