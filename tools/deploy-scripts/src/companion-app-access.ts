/**
 * Creates or updates the Cloudflare Access application that protects a deployed Companion App, and
 * checks that it is in force. Only the sign-in and data paths are protected: the page is public.
 */
import {existsSync, readFileSync} from 'node:fs';
import {homedir} from 'node:os';
import {join} from 'node:path';
import process from 'node:process';
import {parseEnv} from 'node:util';
import type {CompanionConfig} from './companion-app-config.ts';

/**
 * Deliberately not CLOUDFLARE_API_TOKEN, which Wrangler would use for everything in place of the
 * person's own sign-in.
 */
export const tokenVariable = 'CF_ACCESS_API_TOKEN';

/** Outside every repository, so the token cannot be committed and survives re-creating an app. */
export const tokenFile = join(homedir(), '.config', 'companion-app', '.env');

export function readAccessToken(
  environment: Record<string, string | undefined> = process.env,
  file: string = tokenFile
): string {
  const token = environment[tokenVariable] ??
    (existsSync(file) ? parseEnv(readFileSync(file, 'utf8'))[tokenVariable] : undefined);
  if (token?.trim()) return token.trim();
  throw new Error(`No Cloudflare API token for Access.
Create one with the permission "Account > Access: Apps and Policies > Edit", then save it as
  ${tokenVariable}=<token>
in ${file}`);
}

export const protectedPaths = ['/api/*', '/cf-auth/_protected/*'];

export function accessApplication(config: CompanionConfig) {
  const {hostname} = new URL(config.deployment.siteOrigin);
  return {
    type: 'self_hosted',
    name: config.name,
    domain: `${hostname}${protectedPaths[0]}`,
    destinations: protectedPaths.map((path) => ({type: 'public', uri: `${hostname}${path}`})),
    session_duration: '24h',
    policies: [{
      name: `${config.name} approved users`,
      decision: 'allow',
      include: config.approvedUsers.map((email) => ({email: {email}})),
    }],
  };
}

interface Application {
  id: string;
  aud: string;
  name: string;
  domain?: string;
  destinations?: Array<{uri?: string}>;
}

interface Envelope<T> {
  success: boolean;
  result: T;
  errors?: Array<{code: number; message: string}>;
  result_info?: {total_pages?: number};
}

/** Returns the audience tag of the application that now protects this app. */
export async function ensureAccessApplication(
  config: CompanionConfig,
  token: string,
  request: typeof fetch = fetch
): Promise<string> {
  const base = `https://api.cloudflare.com/client/v4/accounts/${config.accountId}/access/apps`;
  const call = async <T>(url: string, init: {method?: string; body?: unknown} = {}) => {
    const response = await request(url, {
      method: init.method ?? 'GET',
      headers: {Authorization: `Bearer ${token}`, 'Content-Type': 'application/json'},
      ...(init.body ? {body: JSON.stringify(init.body)} : {}),
    });
    const envelope = (await response.json().catch(() => undefined)) as Envelope<T> | undefined;
    if (!response.ok || !envelope?.success) {
      const reasons = envelope?.errors?.map((error) => `${error.message} (${error.code})`).join('; ');
      throw new Error(`Cloudflare Access refused the request: ${reasons || `HTTP ${response.status}`}`);
    }
    return envelope;
  };

  const applications: Application[] = [];
  for (let page = 1, pages = 1; page <= pages; page++) {
    const list = await call<Application[]>(`${base}?page=${page}&per_page=100`);
    applications.push(...list.result);
    pages = list.result_info?.total_pages ?? 1;
  }

  const wanted = accessApplication(config);
  const {hostname} = new URL(config.deployment.siteOrigin);
  const hosts = (application: Application) =>
    [application.domain, ...(application.destinations ?? []).map((entry) => entry.uri)]
      .filter((uri): uri is string => Boolean(uri))
      .map((uri) => uri.split('/')[0]);
  const existing = applications.filter((application) => application.name === config.name);
  if (existing.length > 1) {
    throw new Error(`Several Access applications are called '${config.name}'. Remove all but one.`);
  }
  // Only an application of this name for this hostname is ours to overwrite.
  if (existing[0] && !hosts(existing[0]).every((host) => host === hostname)) {
    throw new Error(`The Access application '${config.name}' protects another address. Nothing was changed.`);
  }

  const saved = existing[0]
    ? await call<Application>(`${base}/${existing[0].id}`, {method: 'PUT', body: wanted})
    : await call<Application>(base, {method: 'POST', body: wanted});
  return saved.result.aud;
}

/**
 * A visitor who is not signed in must be sent to the Access login. A bare 401 is not enough: the
 * Workers answer that way on their own, which would hide a missing Access application.
 */
export async function unprotectedPaths(
  siteOrigin: string,
  request: typeof fetch = fetch
): Promise<string[]> {
  const probes = ['/api/intents', '/cf-auth/_protected/whoami'];
  const results = await Promise.all(probes.map(async (path) => {
    const response = await request(`${siteOrigin}${path}`, {redirect: 'manual'});
    const location = response.headers.get('location');
    const toLogin = location !== null &&
      new URL(location, siteOrigin).hostname.endsWith('.cloudflareaccess.com');
    return toLogin ? undefined : `${path} answered ${response.status} without asking to sign in`;
  }));
  return results.filter((result): result is string => result !== undefined);
}
