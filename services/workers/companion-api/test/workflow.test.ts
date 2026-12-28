/** Saves workflows through the API against the real migrations in SQLite. */
import {beforeEach, describe, expect, it} from 'vitest';
import {handleRequest, type WorkerEnv} from '../src/worker';
import {workflowProblems} from '../src/workflow';

declare const process: {getBuiltinModule(id: string): any};
const {DatabaseSync} = process.getBuiltinModule('node:sqlite');
const {readFileSync} = process.getBuiltinModule('node:fs');

function database() {
  const sqlite = new DatabaseSync(':memory:');
  for (const file of ['0003_intents.sql', '0004_workflow.sql']) {
    sqlite.exec(readFileSync(new URL(`../migrations/${file}`, import.meta.url), 'utf8'));
  }
  const statement = (sql: string, values: unknown[] = []) => {
    const rows = () => ({success: true, results: sqlite.prepare(sql).all(...values)});
    return {
      rows,
      bind: (...bound: unknown[]): any => statement(sql, bound),
      all: async () => rows(),
      run: async () => ({success: true, meta: sqlite.prepare(sql).run(...values)}),
    };
  };
  return {
    prepare: (sql: string) => statement(sql),
    batch: async (statements: Array<ReturnType<typeof statement>>) => statements.map((entry) => entry.rows()),
  };
}

const owner = {access: {getIdentity: async () => ({email: 'owner@example.com'})}};
let env: WorkerEnv;
beforeEach(() => {
  env = {ALLOWED_USERS: 'owner@example.com', DB: database() as never, STORAGE: {} as never};
});

async function call(method: string, body?: unknown, context: object = owner) {
  const response = await handleRequest(
    new Request('https://example.com/api/workflow', {method, ...(body ? {body: JSON.stringify(body)} : {})}),
    env,
    context
  );
  return {status: response.status, body: (await response.json()) as any};
}

const record = () => ({
  intentVersion: 1,
  intents: {a: {id: 'i1', revision: 1, title: 'A'}},
  stages: [{id: 's', title: 'Stage'}],
  tasks: [
    {id: 'ask', title: 'Ask', stage: 's', actorType: 'HitL', actorTier: 'owner', microtasks: [{text: 'x'}], intents: ['a'], entry: 'start', outcomes: ['yes', 'no']},
    {id: 'done', title: 'Done', stage: 's', actorType: 'Agent', actorTier: 'light', microtasks: [{text: 'y'}], intents: [], end: 'done'},
  ],
  handoffs: [{from: 'ask', to: 'done', when: 'yes'}, {from: 'ask', to: 'done', when: 'no'}],
});

describe('workflow API', () => {
  it('keeps each version and returns the latest two', async () => {
    expect((await call('GET')).body).toEqual({latest: null, previous: null});
    expect((await call('PUT', record())).status).toBe(201);
    const second = await call('PUT', record());
    expect([second.body.latest.version, second.body.previous.version]).toEqual([2, 1]);
    expect(second.body.latest.savedBy).toBe('owner@example.com');
    expect(second.body.latest.record.tasks).toHaveLength(2);
  });

  it('refuses a workflow with a dead end, and keeps the last one', async () => {
    await call('PUT', record());
    const broken = record();
    broken.handoffs.pop();
    const refused = await call('PUT', broken);
    expect(refused.status).toBe(400);
    expect(refused.body.error).toMatch(/one path for "no"/);
    expect((await call('GET')).body.latest.version).toBe(1);
  });

  it('refuses a missing task, an endless loop, an unstaged task and an unserved intent', () => {
    const problems = (change: (value: any) => void, active: string[] = []) => {
      const value: any = record();
      change(value);
      return workflowProblems(value, active).join();
    };
    expect(problems(() => {}, ['i1'])).toBe('');
    expect(problems((value) => value.handoffs.push({from: 'ask', to: 'ghost'}))).toMatch(/missing task/);
    expect(problems((value) => { delete value.tasks[1].end; value.handoffs.push({from: 'done', to: 'ask'}); })).toMatch(/never finish/);
    expect(problems((value) => { value.tasks[0].stage = 'other'; })).toMatch(/no known stage/);
    expect(problems(() => {}, ['i1', 'i2'])).toMatch(/serves active intent i2/);
  });

  it('refuses anyone not approved', async () => {
    expect((await call('PUT', record(), {})).status).toBe(401);
  });
});
