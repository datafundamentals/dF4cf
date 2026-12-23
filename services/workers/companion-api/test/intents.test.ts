/** Runs the intent API against the real migration in SQLite, the engine D1 is built on. */
import {beforeEach, describe, expect, it} from 'vitest';
import {handleRequest, type WorkerEnv} from '../src/worker';

declare const process: {getBuiltinModule(id: string): any};

const {DatabaseSync} = process.getBuiltinModule('node:sqlite');
const {readFileSync} = process.getBuiltinModule('node:fs');
const migration = readFileSync(new URL('../migrations/0003_intents.sql', import.meta.url), 'utf8');

function database() {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec(migration);
  const statement = (sql: string, values: unknown[] = []) => {
    const rows = () => ({success: true, results: sqlite.prepare(sql).all(...values)});
    return {
      rows,
      bind: (...bound: unknown[]): any => statement(sql, bound),
      first: async () => sqlite.prepare(sql).get(...values) ?? null,
      all: async () => rows(),
      run: async () => ({success: true, meta: sqlite.prepare(sql).run(...values)}),
    };
  };
  return {
    prepare: (sql: string) => statement(sql),
    // Like D1, a batch is one transaction that nothing else can interrupt.
    batch: async (statements: Array<ReturnType<typeof statement>>) => {
      sqlite.exec('BEGIN');
      try {
        const results = statements.map((entry) => entry.rows());
        sqlite.exec('COMMIT');
        return results;
      } catch (error) {
        sqlite.exec('ROLLBACK');
        throw error;
      }
    },
  };
}

let env: WorkerEnv;
beforeEach(() => {
  env = {ALLOWED_USERS: 'owner@example.com', DB: database() as never, STORAGE: {} as never};
});

const owner = {access: {getIdentity: async () => ({email: 'owner@example.com'})}};

async function call(method: string, path: string, body?: unknown, context: object = owner) {
  const response = await handleRequest(
    new Request(`https://example.com${path}`, {
      method,
      ...(body === undefined ? {} : {body: JSON.stringify(body)}),
    }),
    env,
    context
  );
  return {status: response.status, body: (await response.json()) as any};
}

const add = async (fields: object = {}) =>
  (await call('POST', '/api/intents', {type: 'invariant', statement: 'Never lose a file', ...fields}))
    .body;
const addFinding = async (finding: object = {}) =>
  (await call('POST', '/api/intents', {
    status: 'waiting',
    statement: 'Finding. Please resolve: the briefing never arrived',
    finding,
  })).body;
const put = (intent: {id: string; revision: number}, changes: object) =>
  call('PUT', `/api/intents/${intent.id}`, {revision: intent.revision, ...changes});
const collection = async (query = '') => (await call('GET', `/api/intents${query}`)).body;

describe('intents', () => {
  it('adds an active intent and records who and when', async () => {
    const intent = await add({reason: 'Files cannot be remade'});

    expect(intent).toMatchObject({
      revision: 1,
      status: 'active',
      type: 'invariant',
      author: 'owner@example.com',
      finding: null,
    });
    expect(await collection()).toEqual({version: 1, intents: [intent]});
  });

  it('adds a revision on edit and keeps the earlier one readable', async () => {
    const first = await add({reason: 'Original'});
    const second = (await put(first, {statement: 'Never alter a source file'})).body;

    expect(second).toMatchObject({id: first.id, revision: 2, type: 'invariant', reason: null});
    const {revisions} = (await call('GET', `/api/intents/${first.id}`)).body;
    expect(revisions).toEqual([first, second]);
    expect((await collection()).version).toBe(2);
  });

  it('retires and restores under the same ID', async () => {
    const intent = await add();
    const retired = (await put(intent, {status: 'retired'})).body;
    expect((await collection('?status=active')).intents).toEqual([]);

    const restored = (await put(retired, {status: 'active'})).body;

    expect(restored).toMatchObject({id: intent.id, revision: 3, status: 'active'});
    expect((await collection()).version).toBe(3);
  });

  it('refuses a stale edit and changes nothing', async () => {
    const intent = await add();
    await put(intent, {statement: 'Saved first'});

    const stale = await put(intent, {statement: 'Saved second'});

    expect(stale).toEqual({status: 409, body: {error: 'stale-revision'}});
    const after = await collection();
    expect(after.version).toBe(2);
    expect(after.intents[0].statement).toBe('Saved first');
  });

  it('refuses one of two edits saved at the same moment', async () => {
    const intent = await add();

    const results = await Promise.all([
      put(intent, {statement: 'One'}),
      put(intent, {statement: 'Two'}),
    ]);

    expect(results.map((result) => result.status).sort()).toEqual([200, 409]);
    expect((await collection()).version).toBe(2);
  });

  it('relates a find-a-way intent to the rule it protects', async () => {
    const rule = await add();
    const floor = await add({type: 'find-a-way-invariant', relatedTo: [rule.id]});

    expect(floor.relatedTo).toEqual([rule.id]);
    expect((await call('POST', '/api/intents', {
      type: 'invariant', statement: 'x', relatedTo: ['no-such-id'],
    })).status).toBe(400);
  });

  it.each([
    ['no statement', {type: 'invariant'}],
    ['no type', {statement: 'Something'}],
    ['an unknown type', {type: 'wish', statement: 'Something'}],
    ['a finding prefix on an active intent', {type: 'invariant', statement: 'Finding. Please resolve: x'}],
    ['a finding without the prefix', {status: 'waiting', statement: 'It broke'}],
    ['adding it already retired', {status: 'retired', statement: 'Something'}],
  ])('refuses %s', async (_name, body) => {
    expect((await call('POST', '/api/intents', body)).status).toBe(400);
    expect(await collection()).toEqual({version: 0, intents: []});
  });

  it('refuses anyone who is not an approved signed-in user', async () => {
    const stranger = {access: {getIdentity: async () => ({email: 'other@example.com'})}};

    for (const context of [{}, stranger]) {
      expect((await call('GET', '/api/intents', undefined, context)).status).toBe(401);
      expect((await call('POST', '/api/intents', {}, context)).status).toBe(401);
    }
  });

  it('has no delete request', async () => {
    const intent = await add();

    expect((await call('DELETE', `/api/intents/${intent.id}`)).status).toBe(404);
    expect((await collection()).intents).toHaveLength(1);
  });

  it('answers 404 for an unknown ID', async () => {
    expect((await call('GET', '/api/intents/none')).status).toBe(404);
    expect((await put({id: 'none', revision: 1}, {})).status).toBe(404);
  });
});

describe('findings', () => {
  it('lists a finding first, outside the active set, without changing the version', async () => {
    const intent = await add();
    const finding = await addFinding({runId: 'run-7', intentVersion: 1});

    expect(finding).toMatchObject({status: 'waiting', type: null, finding: {count: 1}});
    expect((await collection()).intents.map((entry: any) => entry.id)).toEqual([finding.id, intent.id]);
    expect((await collection('?status=active')).intents).toEqual([intent]);
    expect((await collection()).version).toBe(1);
  });

  it('counts a repeat on the same finding and keeps its details', async () => {
    const finding = await addFinding({runId: 'run-7'});

    const repeated = (await put(finding, {finding: {count: 2}})).body;

    expect(repeated.finding).toEqual({runId: 'run-7', count: 2});
    expect((await collection()).version).toBe(0);
  });

  it('becomes an active intent when given a type and reworded', async () => {
    const finding = await addFinding();

    expect((await put(finding, {status: 'active', type: 'find-a-way-invariant'})).status).toBe(400);
    const resolved = await put(finding, {
      status: 'active',
      type: 'find-a-way-invariant',
      statement: 'A usable briefing is delivered by 08:00',
    });

    expect(resolved.body).toMatchObject({id: finding.id, status: 'active', finding: {count: 1}});
    expect((await collection()).version).toBe(1);
  });

  it('is retired only with a note of what was done', async () => {
    const finding = await addFinding();

    expect((await put(finding, {status: 'retired'})).body).toEqual({error: 'resolution-required'});
    const retired = await put(finding, {status: 'retired', finding: {resolution: 'Added a retry'}});

    expect(retired.status).toBe(200);
    expect((await collection()).version).toBe(0);
  });

  it('cannot be made out of an ordinary intent', async () => {
    const intent = await add();

    expect((await put(intent, {status: 'waiting'})).body).toEqual({error: 'not-a-finding'});
    expect((await put(intent, {finding: {count: 2}})).body).toEqual({error: 'not-a-finding'});
  });
});
