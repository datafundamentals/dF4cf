/**
 * The workflow designed by the Workflow Orchestrator, kept version by version. Nothing here designs
 * or changes one: a record is checked, stored as it arrived, and returned.
 */
import type {D1Database} from './d1';
import {HttpError, jsonBody, jsonResponse} from './http';
import {activeIntents} from './intents';

const MAX_TASKS = 200;
const MAX_BYTES = 500_000;

/** The full record type is in packages/types; this Worker only needs to hand it back. */
interface Workflow {
  version: number;
  savedAt: string;
  savedBy: string;
  record: unknown;
}

interface Row {
  version: number;
  saved_at: string;
  saved_by: string;
  record: string;
}

/** GET reads the latest two versions, PUT saves a new one. Returns null for any other request. */
export async function handleWorkflow(
  request: Request,
  db: D1Database,
  author: string
): Promise<Response | null> {
  if (new URL(request.url).pathname !== '/api/workflow') return null;
  if (request.method === 'GET') return jsonResponse(await latestTwo(db));
  if (request.method !== 'PUT') return null;

  const record = await jsonBody(request);
  const stored = JSON.stringify(record);
  if (stored.length > MAX_BYTES) throw new HttpError(413, 'workflow-too-large');
  const {intents} = await activeIntents(db);
  const [problem] = workflowProblems(record, intents.map((intent) => intent.id));
  if (problem) throw new HttpError(400, `invalid-workflow: ${problem}`);

  await db
    .prepare(
      `INSERT INTO workflow_versions (version, saved_at, saved_by, record)
       SELECT COALESCE(MAX(version), 0) + 1, ?, ?, ? FROM workflow_versions`
    )
    .bind(new Date().toISOString(), author, stored)
    .run();
  return jsonResponse(await latestTwo(db), 201);
}

async function latestTwo(db: D1Database) {
  const {results} = await db
    .prepare('SELECT * FROM workflow_versions ORDER BY version DESC LIMIT 2')
    .all<Row>();
  const [latest = null, previous = null] = (results ?? []).map(
    (row): Workflow => ({
      version: row.version,
      savedAt: row.saved_at,
      savedBy: row.saved_by,
      record: JSON.parse(row.record),
    })
  );
  return {latest, previous};
}

const isObject = (value: unknown): value is Record<string, any> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const isText = (value: unknown): value is string => typeof value === 'string' && value.length > 0;

/** What stops a record from being saved; empty when nothing does. */
export function workflowProblems(record: unknown, activeIds: string[]): string[] {
  if (!isObject(record)) return ['the record is not an object'];
  const {stages, tasks, handoffs, intents, intentVersion} = record;
  if (!Number.isInteger(intentVersion)) return ['intentVersion is missing'];
  if (!isObject(intents) || !Object.values(intents).every((entry) =>
    isObject(entry) && isText(entry.id) && isText(entry.title) && Number.isInteger(entry.revision))) {
    return ['every intent needs an id, a title and a revision'];
  }
  if (!Array.isArray(stages) || !stages.length ||
      !stages.every((stage) => isObject(stage) && isText(stage.id) && isText(stage.title))) {
    return ['stages need an id and a title'];
  }
  if (!Array.isArray(tasks) || !tasks.length || tasks.length > MAX_TASKS || !Array.isArray(handoffs)) {
    return [`there must be 1 to ${MAX_TASKS} tasks, and a list of handoffs`];
  }

  const problems: string[] = [];
  const stageIds = new Set(stages.map((stage) => stage.id));
  const taskIds = new Set<string>();
  for (const task of tasks) {
    if (!isObject(task) || !isText(task.id) || !/^[A-Za-z][\w-]*$/.test(task.id) || !isText(task.title)) {
      return ['every task needs an id of letters, digits, _ or -, and a title'];
    }
    if (taskIds.has(task.id)) problems.push(`two tasks are called ${task.id}`);
    taskIds.add(task.id);
    if (!stageIds.has(task.stage)) problems.push(`${task.id} has no known stage`);
    if (task.actorType !== 'HitL' && task.actorType !== 'Agent') problems.push(`${task.id} has no actor`);
    if (!Array.isArray(task.microtasks) || !task.microtasks.every((entry: unknown) => isObject(entry) && isText(entry.text))) {
      problems.push(`${task.id} has a step without text`);
    }
    if (!Array.isArray(task.intents) || !task.intents.every((key: string) => key in intents)) {
      problems.push(`${task.id} serves an unknown intent`);
    }
    if (task.outcomes !== undefined && !Array.isArray(task.outcomes)) problems.push(`${task.id} has bad outcomes`);
  }
  for (const handoff of handoffs) {
    if (!isObject(handoff) || !taskIds.has(handoff.from) || !taskIds.has(handoff.to)) {
      return [...problems, 'a handoff names a missing task'];
    }
  }
  if (problems.length) return problems;

  for (const task of tasks) {
    const out = handoffs.filter((handoff) => handoff.from === task.id);
    for (const outcome of task.outcomes ?? []) {
      if (out.filter((handoff) => handoff.when === outcome).length !== 1) {
        problems.push(`${task.id} needs one path for "${outcome}"`);
      }
    }
    if (!task.end && !out.length) problems.push(`${task.id} leads nowhere`);
  }
  // Working backwards from the ends finds every task that can finish.
  const finishes = new Set<string>(tasks.filter((task) => task.end).map((task) => task.id));
  for (const id of finishes) {
    for (const handoff of handoffs) if (handoff.to === id) finishes.add(handoff.from);
  }
  for (const task of tasks) if (!finishes.has(task.id)) problems.push(`${task.id} can never finish`);
  if (!tasks.some((task) => task.entry)) problems.push('no task starts the workflow');

  const served = new Set(tasks.flatMap((task) => task.intents.map((key: string) => intents[key].id)));
  for (const id of activeIds) if (!served.has(id)) problems.push(`no task serves active intent ${id}`);
  return problems;
}
