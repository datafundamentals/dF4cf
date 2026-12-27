import {describe, expect, it} from 'vitest';
import {
  accessApplication,
  ensureAccessApplication,
  readAccessToken,
  unprotectedPaths,
} from '../src/companion-app-access.ts';
import type {CompanionConfig} from '../src/companion-app-config.ts';

const config = {
  name: 'my-process',
  accountId: 'a'.repeat(32),
  deployment: {siteOrigin: 'https://app.foo.test', zoneName: 'foo.test', accessAudience: 'c'.repeat(64)},
  approvedUsers: ['one@foo.test'],
} as CompanionConfig;

/** Answers the list request with these applications, and records what was written. */
function cloudflare(applications: object[]) {
  const writes: Array<{method: string; url: string; body: any}> = [];
  const request = (async (url: string, init: RequestInit) => {
    if (init.method === 'GET') return Response.json({success: true, result: applications});
    writes.push({method: init.method!, url, body: JSON.parse(init.body as string)});
    return Response.json({success: true, result: {id: 'new', aud: 'd'.repeat(64)}});
  }) as typeof fetch;
  return {writes, request};
}

describe('Access application', () => {
  it('protects the sign-in and data paths for the approved users only', () => {
    const application = accessApplication(config);
    expect(application.destinations.map((entry) => entry.uri))
      .toEqual(['app.foo.test/api/*', 'app.foo.test/cf-auth/_protected/*']);
    expect(application.policies[0]).toMatchObject({decision: 'allow', include: [{email: {email: 'one@foo.test'}}]});
  });

  it('creates it once, and afterwards updates the same one', async () => {
    const first = cloudflare([]);
    expect(await ensureAccessApplication(config, 't', first.request)).toBe('d'.repeat(64));
    expect(first.writes[0].method).toBe('POST');

    const again = cloudflare([{id: 'abc', name: 'my-process', domain: 'app.foo.test/api/*'}]);
    await ensureAccessApplication(config, 't', again.request);
    expect(again.writes[0]).toMatchObject({method: 'PUT'});
    expect(again.writes[0].url.endsWith('/abc')).toBe(true);
  });

  it('never overwrites an application that protects another address', async () => {
    const other = cloudflare([{id: 'abc', name: 'my-process', domain: 'elsewhere.test'}]);
    await expect(ensureAccessApplication(config, 't', other.request)).rejects.toThrow(/another address/);
    expect(other.writes).toEqual([]);
  });

  it('accepts only a redirect to the Access login as protection', async () => {
    const answer = (status: number, headers: Record<string, string> = {}) =>
      (async () => new Response(null, {status, headers})) as typeof fetch;
    const login = {location: 'https://team.cloudflareaccess.com/cdn-cgi/access/login'};
    expect(await unprotectedPaths('https://app.foo.test', answer(302, login))).toEqual([]);
    expect(await unprotectedPaths('https://app.foo.test', answer(401))).toHaveLength(2);
  });

  it('explains how to supply a missing token', () => {
    expect(() => readAccessToken({}, '/nowhere/.env')).toThrow(/CF_ACCESS_API_TOKEN/);
    expect(readAccessToken({CF_ACCESS_API_TOKEN: ' abc '}, '/nowhere/.env')).toBe('abc');
  });
});
