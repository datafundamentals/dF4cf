import {existsSync, readFileSync} from 'node:fs';
import {join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

export const projectRoot = resolve(fileURLToPath(new URL('../../../', import.meta.url)));

export interface Settings {
  schemaVersion: number;
  /** Names the D1 database, R2 bucket and KV namespace, and prefixes the Worker names. */
  name: string;
  /** "local" simulates D1, R2 and KV; "remote" uses the real Cloudflare resources. */
  storage: 'local' | 'remote';
  accountId: string;
  d1DatabaseId: string;
  kvNamespaceId: string;
  ports: {app: number; auth: number; api: number};
  deployment: {siteOrigin: string; zoneName: string; accessAudience: string};
}

export interface Users {
  approvedUsers: string[];
  localIdentity: {email: string; name: string};
}

export interface CompanionConfig extends Settings, Users {
  /** True when no private users file exists and the committed example is in use. */
  usingExampleUsers: boolean;
}

export type Environment = 'local' | 'production';

export function loadConfig(root: string = projectRoot): CompanionConfig {
  const privateUsers = join(root, 'companion.users.json');
  const usingExampleUsers = !existsSync(privateUsers);
  const settings = readJson<Settings>(join(root, 'companion.config.json'));
  const users = readJson<Users>(
    usingExampleUsers ? join(root, 'companion.users.example.json') : privateUsers
  );
  const config = {...settings, ...users, usingExampleUsers};
  validateConfig(config);
  return config;
}

function readJson<T>(path: string): T {
  try {
    return JSON.parse(readFileSync(path, 'utf8')) as T;
  } catch (error) {
    throw new Error(`Cannot read ${path}: ${(error as Error).message}`);
  }
}

const emailPattern = /^[^\s@,]+@[^\s@,]+\.[^\s@,]+$/;

export function validateConfig(config: CompanionConfig): void {
  const errors: string[] = [];
  const check = (ok: boolean, message: string) => {
    if (!ok) errors.push(message);
  };

  check(config.schemaVersion === 2, 'schemaVersion must be 2');
  // 58 leaves room for the "-auth" suffix within Cloudflare's 63 characters.
  check(/^[a-z][a-z0-9-]{1,56}[a-z0-9]$/.test(config.name ?? ''),
    'name must be 3-58 lowercase letters, digits or hyphens');
  check(config.storage === 'local' || config.storage === 'remote', 'storage must be "local" or "remote"');
  check(/^[0-9a-f]{32}$/i.test(config.accountId ?? ''), 'accountId must be 32 hex characters');
  check(/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(config.d1DatabaseId ?? ''),
    'd1DatabaseId must be a UUID');
  check(/^[0-9a-f]{32}$/i.test(config.kvNamespaceId ?? ''), 'kvNamespaceId must be 32 hex characters');

  const ports = [config.ports?.app, config.ports?.auth, config.ports?.api];
  check(ports.every((port) => Number.isInteger(port) && port! > 1023 && port! < 65536),
    'ports.app, ports.auth and ports.api must be port numbers above 1023');
  check(new Set(ports).size === 3, 'ports must differ from each other');

  const {siteOrigin, zoneName, accessAudience} = config.deployment ?? {};
  let hostname = '';
  try {
    const url = new URL(siteOrigin);
    if (url.protocol === 'https:' && url.origin === siteOrigin) hostname = url.hostname;
  } catch {
    // Reported below.
  }
  check(hostname !== '' && hostname !== 'localhost' && !hostname.startsWith('127.'),
    'deployment.siteOrigin must be an HTTPS origin without a path, and not localhost');
  check(!hostname || hostname === zoneName || hostname.endsWith(`.${zoneName}`),
    'deployment.zoneName must be the site hostname or a parent domain of it');
  check(/^[0-9a-f]{64}$/i.test(accessAudience ?? ''), 'deployment.accessAudience must be 64 hex characters');

  const users = config.approvedUsers;
  check(Array.isArray(users) && users.length > 0 && users.every((email) => emailPattern.test(email)),
    'approvedUsers must list at least one email address');
  check(emailPattern.test(config.localIdentity?.email ?? ''), 'localIdentity.email must be an email address');
  check(Boolean(config.localIdentity?.name?.trim()), 'localIdentity.name is required');

  if (errors.length) throw new Error(`Invalid Companion App settings:\n- ${errors.join('\n- ')}`);
}

/** Names the settings that still hold template placeholders and must not reach Cloudflare. */
export function placeholderProblems(config: CompanionConfig, environment: Environment): string[] {
  const problems: string[] = [];
  const isPlaceholder = (value: string) => value.endsWith('f001') && /^[0-]+f001$/.test(value);
  if (isPlaceholder(config.accountId)) problems.push('accountId is a placeholder');
  if (isPlaceholder(config.d1DatabaseId)) problems.push('d1DatabaseId is a placeholder');
  if (isPlaceholder(config.kvNamespaceId)) problems.push('kvNamespaceId is a placeholder');
  if (environment === 'production') {
    if (config.usingExampleUsers) problems.push('companion.users.json is missing');
    if (config.deployment.zoneName === 'example.com') problems.push('deployment.siteOrigin is a placeholder');
  }
  return problems;
}

export function createWranglerConfigs(config: CompanionConfig, environment: Environment = 'production') {
  validateConfig(config);
  const isLocal = environment === 'local';
  const remote = isLocal && config.storage === 'remote' ? {remote: true} : {};
  const needsAccount = !isLocal || config.storage === 'remote';
  const {siteOrigin, zoneName, accessAudience} = config.deployment;
  const hostname = new URL(siteOrigin).hostname;
  const route = (path: string) => ({pattern: `${hostname}${path}`, zone_name: zoneName});
  const shared = (suffix: 'api' | 'auth', path: string) => ({
    $schema: 'node_modules/wrangler/config-schema.json',
    name: `${config.name}-${suffix}`,
    ...(needsAccount ? {account_id: config.accountId} : {}),
    main: 'src/worker.ts',
    compatibility_date: '2026-08-28',
    workers_dev: isLocal,
    // A preview address would reach the Worker without passing through Access.
    ...(isLocal ? {} : {preview_urls: false}),
    observability: {enabled: true},
    ...(isLocal
      ? {access: {dev: {aud: accessAudience, identity: config.localIdentity}}}
      : {routes: [route(path)]}),
  });

  return {
    // Serves the built page. The API and auth routes above take their paths ahead of it.
    app: {
      $schema: 'node_modules/wrangler/config-schema.json',
      name: `${config.name}-app`,
      account_id: config.accountId,
      compatibility_date: '2026-08-28',
      workers_dev: false,
      preview_urls: false,
      assets: {directory: 'dist'},
      routes: [{pattern: hostname, custom_domain: true}],
    },
    api: {
      ...shared('api', '/api/*'),
      vars: {ALLOWED_USERS: (isLocal ? [config.localIdentity.email] : config.approvedUsers).join(',')},
      d1_databases: [{
        binding: 'DB',
        database_name: config.name,
        database_id: config.d1DatabaseId,
        migrations_dir: 'migrations',
        ...remote,
      }],
      r2_buckets: [{binding: 'STORAGE', bucket_name: config.name, ...remote}],
      kv_namespaces: [{binding: 'KV', id: config.kvNamespaceId, ...remote}],
      // Models cannot be simulated. An app with local storage stays usable without a sign-in.
      ...(needsAccount ? {ai: {binding: 'AI', ...remote}} : {}),
    },
    auth: shared('auth', '/cf-auth/_protected/*'),
  };
}

export interface AccountResources {
  d1: Array<{name: string; uuid?: string; database_id?: string}>;
  r2Names: string[];
  kv: Array<{id: string; title: string}>;
}

/**
 * Every ID must belong to a resource with the expected name, so that settings copied or typed
 * wrongly can never read or write another application's data.
 */
export function resourceProblems(config: CompanionConfig, account: AccountResources): string[] {
  const problems: string[] = [];
  const database = account.d1.find((entry) => (entry.uuid ?? entry.database_id) === config.d1DatabaseId);
  if (!database) problems.push(`no D1 database has the ID in d1DatabaseId`);
  else if (database.name !== config.name) {
    problems.push(`d1DatabaseId belongs to D1 database '${database.name}', not '${config.name}'`);
  }
  if (!account.r2Names.includes(config.name)) problems.push(`R2 bucket '${config.name}' was not found`);
  const namespace = account.kv.find((entry) => entry.id === config.kvNamespaceId);
  if (!namespace) problems.push('no KV namespace has the ID in kvNamespaceId');
  else if (namespace.title !== config.name) {
    problems.push(`kvNamespaceId belongs to KV namespace '${namespace.title}', not '${config.name}'`);
  }
  return problems;
}

/** Domains kept for examples and tests, where nobody can receive a sign-in code. */
const reservedDomain = /@(.+\.)?(example\.(com|net|org)|example|test|invalid|localhost)$/i;

/** The deployed app admits only approved users, so one with placeholders only admits nobody. */
export function approvedUsersWarning(approvedUsers: string[]): string | undefined {
  if (approvedUsers.some((email) => !reservedDomain.test(email))) return undefined;
  return `WARNING: no real person can sign in. The only approved users are placeholders ` +
    `(${approvedUsers.join(', ')}).\nPut real email addresses in companion.users.json and deploy again.`;
}
