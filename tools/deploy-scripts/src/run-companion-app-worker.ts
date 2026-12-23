#!/usr/bin/env node
import {execFileSync} from 'node:child_process';
import {existsSync, unlinkSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';
import process from 'node:process';
import {
  createWranglerConfigs,
  loadConfig,
  placeholderProblems,
  projectRoot,
  resourceProblems,
  type Environment,
} from './companion-app-config.ts';

type Worker = 'api' | 'auth';

const usage = `Usage:
  pnpm --filter @df/companion-api-worker dev [wrangler args]
  pnpm --filter @df/companion-auth-worker dev [wrangler args]
  pnpm --filter @df/companion-api-worker db:migrate
  pnpm --filter @df/companion-api-worker preflight
  pnpm deploy:companion-app-workers --confirm-access-policy [--apply-migrations]`;

const args = process.argv.slice(2).filter((arg) => arg !== '--');
const [action, target, ...flags] = args;

function workerDirectory(worker: Worker): string {
  return join(projectRoot, 'services/workers', `companion-${worker}`);
}

function wrangler(commandArgs: string[], worker: Worker): void {
  execFileSync('pnpm', ['exec', 'wrangler', ...commandArgs], {
    cwd: workerDirectory(worker),
    stdio: 'inherit',
  });
}

function readWrangler(commandArgs: string[]): string {
  return execFileSync('pnpm', ['exec', 'wrangler', ...commandArgs], {
    cwd: workerDirectory('api'),
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  });
}

/**
 * Asks for the one bucket by name, because `wrangler r2 bucket list` returns only its first page.
 */
function findBucket(name: string): string[] {
  try {
    readWrangler(['r2', 'bucket', 'info', name, '--json']);
    return [name];
  } catch (error) {
    // 10006 is Cloudflare's "bucket does not exist"; anything else is a real failure.
    const {stdout, stderr} = error as {stdout?: string; stderr?: string};
    if (`${stdout}${stderr}`.includes('10006')) return [];
    throw error;
  }
}

/** Writes a generated Wrangler config for the duration of one command. */
function withConfig(worker: Worker, environment: Environment, use: (path: string) => void): void {
  const path = join(workerDirectory(worker), 'wrangler.generated.jsonc');
  const configs = createWranglerConfigs(loadConfig(), environment);
  writeFileSync(path, `${JSON.stringify(configs[worker], null, 2)}\n`);
  try {
    use(path);
  } finally {
    if (existsSync(path)) unlinkSync(path);
  }
}

function fail(problems: string[]): void {
  if (problems.length) throw new Error(`Not ready:\n- ${problems.join('\n- ')}`);
}

/** Stops before anything connects to Cloudflare resources that are not this application's. */
function assertRemoteResources(environment: Environment): void {
  const config = loadConfig();
  fail(placeholderProblems(config, environment));
  if (!readWrangler(['whoami']).toLowerCase().includes(config.accountId.toLowerCase())) {
    fail([`Wrangler is not signed in to account ${config.accountId}`]);
  }
  fail(resourceProblems(config, {
    d1: JSON.parse(readWrangler(['d1', 'list', '--json'])),
    r2Names: findBucket(config.name),
    kv: JSON.parse(readWrangler(['kv', 'namespace', 'list'])),
  }));
}

function migrate(environment: Environment): void {
  const config = loadConfig();
  const where = environment === 'production' || config.storage === 'remote' ? '--remote' : '--local';
  withConfig('api', environment, (path) => {
    wrangler(['d1', 'migrations', 'apply', config.name, where, '--config', path], 'api');
  });
}

function dev(worker: Worker): void {
  const config = loadConfig();
  if (worker === 'api' && config.storage === 'remote') assertRemoteResources('local');
  const port = config.ports[worker];
  // Each Worker needs its own debugger port, or two started together both claim 9229.
  const ports = ['--port', String(port), '--inspector-port', String(port + 1000)];
  withConfig(worker, 'local', (path) => {
    wrangler(['dev', '--config', path, ...ports, ...flags], worker);
  });
}

function deploy(worker: Worker | 'all'): void {
  if (!flags.includes('--confirm-access-policy')) {
    throw new Error('Verify the Cloudflare Access policy for the approved users, then pass --confirm-access-policy.');
  }
  const workers: Worker[] = worker === 'all' ? ['api', 'auth'] : [worker];
  if (workers.includes('api') && !flags.includes('--apply-migrations')) {
    throw new Error('Pass --apply-migrations to apply pending remote D1 migrations before the API deployment.');
  }
  assertRemoteResources('production');
  if (workers.includes('api')) migrate('production');
  for (const name of workers) {
    withConfig(name, 'production', (path) => wrangler(['deploy', '--config', path], name));
  }
}

try {
  const isWorker = action === 'api' || action === 'auth';
  if (action === '--validate') {
    const config = loadConfig();
    console.log(`Settings are structurally valid for '${config.name}' (${config.storage} storage).`);
    for (const problem of placeholderProblems(config, 'production')) {
      console.log(`Before deployment: ${problem}`);
    }
  } else if (isWorker && target === 'dev') {
    dev(action);
  } else if (isWorker && target === 'typegen') {
    withConfig(action, 'local', (path) => wrangler(['types', '--config', path], action));
  } else if (action === 'migrate') {
    if (loadConfig().storage === 'remote') assertRemoteResources('local');
    migrate('local');
  } else if (action === 'preflight') {
    assertRemoteResources('local');
    console.log('The account, D1 database, R2 bucket and KV namespace match the settings.');
  } else if (action === 'deploy' && (target === 'api' || target === 'auth' || target === 'all')) {
    deploy(target);
  } else {
    console.log(usage);
    process.exitCode = 2;
  }
} catch (error) {
  console.error((error as Error).message);
  process.exitCode = 1;
}
