#!/usr/bin/env node
/**
 * Starts the app, creates, reads, updates and deletes in D1, KV and R2, adds, edits, retires and
 * restores an intent, then stops it. Works against local or remote storage, and removes only the
 * records it made.
 */
import {execFileSync, spawn, type ChildProcess} from 'node:child_process';
import {randomUUID} from 'node:crypto';
import {createServer} from 'node:net';
import {join} from 'node:path';
import process from 'node:process';
import {loadConfig, projectRoot} from './companion-app-config.ts';

const config = loadConfig();
const base = `http://127.0.0.1:${config.ports.app}`;
const marker = `smoke-${randomUUID()}`;
// Cloudflare KV may serve an old value for a minute after a change.
const kvWaitMs = config.storage === 'remote' ? 90_000 : 5_000;

interface Server {
  label: string;
  child: ChildProcess;
  output: string;
}

const servers: Server[] = [];
const cleanups: Array<() => Promise<unknown>> = [];

async function assertPortFree(port: number): Promise<void> {
  await new Promise<void>((done, reject) => {
    const probe = createServer();
    probe.once('error', () => reject(new Error(`Port ${port} is in use. Stop the running app first.`)));
    probe.listen(port, '127.0.0.1', () => probe.close(() => done()));
  });
}

function start(label: string, command: string, args: string[]): void {
  // Its own process group, so that stopping it also stops Wrangler and Vite beneath it.
  const child = spawn(command, args, {cwd: projectRoot, detached: true, stdio: ['ignore', 'pipe', 'pipe']});
  const server: Server = {label, child, output: ''};
  const keep = (chunk: Buffer) => {
    server.output = (server.output + chunk.toString()).slice(-4000);
  };
  child.stdout?.on('data', keep);
  child.stderr?.on('data', keep);
  servers.push(server);
}

function stopServers(): void {
  for (const {child} of servers) {
    if (child.pid === undefined || child.exitCode !== null) continue;
    try {
      process.kill(-child.pid, 'SIGTERM');
    } catch {
      // Already gone.
    }
  }
}

function request(path: string, init: RequestInit = {}): Promise<Response> {
  return fetch(new URL(path, base), {...init, signal: AbortSignal.timeout(30_000)});
}

function sendJson(path: string, method: string, body: unknown): Promise<Response> {
  return request(path, {method, headers: {'Content-Type': 'application/json'}, body: JSON.stringify(body)});
}

async function expectOk(response: Response, what: string): Promise<Response> {
  if (!response.ok) throw new Error(`${what} failed: ${response.status} ${await response.text()}`);
  return response;
}

const sleep = (ms: number) => new Promise((done) => setTimeout(done, ms));

async function eventually(what: string, waitMs: number, test: () => Promise<boolean>): Promise<void> {
  const deadline = Date.now() + waitMs;
  while (!(await test())) {
    if (Date.now() > deadline) throw new Error(`${what} did not happen within ${waitMs / 1000}s`);
    await sleep(1000);
  }
}

async function waitUntilReady(): Promise<void> {
  await eventually('The app answering', 90_000, async () => {
    const stopped = servers.find(({child}) => child.exitCode !== null);
    if (stopped) throw new Error(`The ${stopped.label} stopped while starting`);
    try {
      // The API probe is an unknown route: it needs no database, so a missing table
      // is reported by the D1 check instead of looking like a server that never started.
      const answers = await Promise.all(
        ['/', '/cf-auth/_protected/whoami', '/api/ready'].map((path) => request(path))
      );
      // The proxy answers 500 until the Worker behind it is listening.
      return answers.every((response) => response.status !== 500 && response.status !== 502);
    } catch {
      return false;
    }
  });
}

async function checkIdentity(): Promise<void> {
  const response = await expectOk(await request('/cf-auth/_protected/whoami'), 'Sign-in');
  const {email} = (await response.json()) as {email?: string};
  if (email !== config.localIdentity.email) throw new Error(`Signed in as '${email}', not the local identity`);
}

async function checkRecords(label: string, path: string, waitMs: number): Promise<void> {
  const created = await expectOk(await sendJson(path, 'POST', {title: marker, notes: 'created'}), `${label} create`);
  const {id} = (await created.json()) as {id: string};
  const item = `${path}/${encodeURIComponent(id)}`;
  const remove = () => request(item, {method: 'DELETE'});
  cleanups.push(remove);

  const find = async () => {
    const list = await expectOk(await request(path), `${label} read`);
    return ((await list.json()) as Array<{id: string; notes: string}>).find((record) => record.id === id);
  };
  await eventually(`${label} read`, waitMs, async () => (await find()) !== undefined);
  await expectOk(await sendJson(item, 'PATCH', {title: marker, notes: 'updated'}), `${label} update`);
  await eventually(`${label} update`, waitMs, async () => (await find())?.notes === 'updated');
  await expectOk(await remove(), `${label} delete`);
  cleanups.splice(cleanups.indexOf(remove), 1);
  await eventually(`${label} delete`, waitMs, async () => (await find()) === undefined);
}

async function checkFiles(): Promise<void> {
  const path = '/api/example-storage-crd';
  const form = new FormData();
  form.append('file', new File([marker], `${marker}.txt`, {type: 'text/plain'}));
  const created = await expectOk(await request(path, {method: 'POST', body: form}), 'R2 upload');
  const {storagePath, downloadUrl} = (await created.json()) as {storagePath: string; downloadUrl: string};
  const remove = () => request(`${path}/${encodeURIComponent(storagePath)}`, {method: 'DELETE'});
  cleanups.push(remove);

  const listed = async () => {
    const list = await expectOk(await request(path), 'R2 list');
    return ((await list.json()) as Array<{key: string}>).some((entry) => entry.key === storagePath);
  };
  if (!(await listed())) throw new Error('R2 list does not include the uploaded file');
  const download = await expectOk(await request(downloadUrl), 'R2 download');
  if ((await download.text()) !== marker) throw new Error('R2 download does not match the upload');
  await expectOk(await remove(), 'R2 delete');
  cleanups.splice(cleanups.indexOf(remove), 1);
  if (await listed()) throw new Error('R2 list still includes the deleted file');
}

/**
 * The app has no way to delete an intent, so the test removes its own directly from D1, using
 * the settings the running API Worker was started with. The collection version stays raised.
 */
function removeIntent(id: string): void {
  if (!/^[0-9a-f-]{36}$/.test(id)) throw new Error(`Unexpected intent ID '${id}'`);
  execFileSync('pnpm', [
    'exec', 'wrangler', 'd1', 'execute', config.name,
    config.storage === 'remote' ? '--remote' : '--local',
    '--config', 'wrangler.generated.jsonc',
    '--command', `DELETE FROM intent_revisions WHERE id = '${id}'`,
  ], {cwd: join(projectRoot, 'services/workers/companion-api'), stdio: 'pipe'});
}

async function checkIntents(): Promise<void> {
  const path = '/api/intents';
  const created = await expectOk(
    await sendJson(path, 'POST', {type: 'best-effort', statement: marker}),
    'Intent add'
  );
  const {id} = (await created.json()) as {id: string};
  cleanups.push(async () => removeIntent(id));

  const revise = async (revision: number, changes: object) =>
    expectOk(
      await sendJson(`${path}/${id}`, 'PUT', {revision, ...changes}),
      `Intent revision ${revision + 1}`
    );
  await revise(1, {statement: `${marker} edited`});
  await revise(2, {status: 'retired'});
  await revise(3, {status: 'active'});

  const history = await expectOk(await request(`${path}/${id}`), 'Intent history');
  const {revisions} = (await history.json()) as {revisions: Array<{status: string}>};
  const statuses = revisions.map((entry) => entry.status).join(',');
  if (statuses !== 'active,active,retired,active') {
    throw new Error(`Intent history is wrong: ${statuses}`);
  }
}

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => {
    stopServers();
    process.exit(1);
  });
}

try {
  for (const port of Object.values(config.ports)) await assertPortFree(port);
  console.log(`Smoke test of '${config.name}' with ${config.storage} storage at ${base}`);

  const runner = join(projectRoot, 'tools/deploy-scripts/src/run-companion-app-worker.ts');
  start('API Worker', process.execPath, [runner, 'api', 'dev']);
  start('auth Worker', process.execPath, [runner, 'auth', 'dev']);
  start('app server', 'pnpm', ['--filter', './apps/*', 'dev']);
  await waitUntilReady();

  const checks: Array<[string, () => Promise<void>]> = [
    ['sign-in', checkIdentity],
    ['D1 create, read, update, delete', () => checkRecords('D1', '/api/example-sql-crud', 5_000)],
    ['KV create, read, update, delete', () => checkRecords('KV', '/api/example-kv-crud', kvWaitMs)],
    ['R2 upload, list, download, delete', checkFiles],
    ['intent add, edit, retire, restore', checkIntents],
  ];
  for (const [name, check] of checks) {
    await check();
    console.log(`  ok  ${name}`);
  }
  console.log('Smoke test passed.');
} catch (error) {
  console.error(`Smoke test failed: ${(error as Error).message}`);
  for (const {label, output} of servers) {
    if (output.trim()) console.error(`--- ${label}\n${output.trim().split('\n').slice(-15).join('\n')}`);
  }
  console.error("If a table is missing, run 'pnpm --filter @df/companion-api-worker db:migrate' first.");
  process.exitCode = 1;
} finally {
  for (const cleanup of cleanups) {
    await cleanup().catch(() => console.error(`Could not remove a test record marked ${marker}`));
  }
  stopServers();
}
