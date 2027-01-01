/** The real workflow and intent tables in SQLite, and a pretend Claude, to draft an update against. */
import type {Answer} from '../src/redesign';
import {handleRequest, type WorkerEnv} from '../src/worker';

declare const process: {getBuiltinModule(id: string): any};
const {DatabaseSync} = process.getBuiltinModule('node:sqlite');
const {readFileSync} = process.getBuiltinModule('node:fs');

function database() {
  const sqlite = new DatabaseSync(':memory:');
  for (const file of ['0003_intents.sql', '0004_workflow.sql']) {
    sqlite.exec(readFileSync(new URL(`../migrations/${file}`, import.meta.url), 'utf8'));
  }
  const statement = (sql: string, values: unknown[] = []): any => {
    const rows = () => ({success: true, results: sqlite.prepare(sql).all(...values)});
    return {
      rows,
      bind: (...bound: unknown[]) => statement(sql, bound),
      first: async () => sqlite.prepare(sql).get(...values) ?? null,
      all: async () => rows(),
      run: async () => ({success: true, meta: sqlite.prepare(sql).run(...values)}),
    };
  };
  return {prepare: (sql: string) => statement(sql), batch: async (all: any[]) => all.map((entry) => entry.rows())};
}

const owner = {access: {getIdentity: async () => ({email: 'owner@example.com'})}};

const task = <T extends object>(id: string, more: T) => ({id, title: id, stage: 's', actorType: 'Agent', actorTier: 'code',
  microtasks: [{text: `${id} it`, actorType: 'Agent'}], intents: [] as string[], ...more});

/** What Claude would answer for one added intent: a step more on the last task. */
export const answerFor = (key: string): Answer => ({
  stages: [],
  tasks: [{...task('finish', {end: 'done', intents: ['a', key]}), microtasks:
    [{text: 'finish it', actorType: 'Agent'}, {text: 'and say so', actorType: 'Agent'}],
    entry: '', outcomes: [], graphic: true}],
  removeTasks: [],
  handoffs: [{from: 'start', to: 'finish', when: '', rare: false}],
  titles: [{key, title: 'Say so'}],
  notes: [],
});

/** What Claude would answer when there is no workflow, for one intent. */
export const firstFor = (key: string): Answer => ({
  stages: [{id: 's', title: 'Stage'}],
  tasks: [{...task('do', {intents: [key]}), entry: 'asked', end: 'done', outcomes: [], graphic: true}],
  removeTasks: [],
  handoffs: [],
  titles: [{key, title: 'Do it'}],
  notes: [],
});

/** An app with a saved workflow that one intent serves, or with no intent or workflow yet. */
export async function app(reply: (question: string) => Answer | string, empty = false) {
  const asked: string[] = [];
  const env: WorkerEnv = {
    ALLOWED_USERS: 'owner@example.com', DB: database() as never, STORAGE: {} as never,
    AI: {run: async (_: string, input: any) => {
      asked.push(input.messages[0].content);
      const answer = reply(input.messages[0].content);
      return {stop_reason: 'end_turn', content: [{type: 'text',
        text: typeof answer === 'string' ? answer : JSON.stringify(answer)}]};
    }},
  };
  const call = async (method: string, path: string, body?: unknown) => {
    const response = await handleRequest(new Request(`https://example.com${path}`,
      {method, ...(body ? {body: JSON.stringify(body)} : {})}), env, owner);
    return {status: response.status, body: (await response.json()) as any};
  };
  const addIntent = async (statement: string) =>
    (await call('POST', '/api/intents', {type: 'invariant', statement})).body;
  if (empty) return {asked, call, addIntent};
  const first = await addIntent('Finish the job.');
  await call('PUT', '/api/workflow', {
    intentVersion: 1,
    intents: {a: {id: first.id, revision: 1, title: 'Finish'}},
    stages: [{id: 's', title: 'Stage'}],
    tasks: [task('start', {entry: 'asked'}), task('finish', {end: 'done', intents: ['a']})],
    handoffs: [{from: 'start', to: 'finish'}],
  });
  return {asked, call, addIntent};
}
