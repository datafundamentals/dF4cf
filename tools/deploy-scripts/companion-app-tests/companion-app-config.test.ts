import {describe, expect, it} from 'vitest';
import {
  approvedUsersWarning,
  createWranglerConfigs,
  loadConfig,
  placeholderProblems,
  resourceProblems,
  validateConfig,
  type CompanionConfig,
} from '../src/companion-app-config.ts';

// A fixture, so that an instance changing its own settings does not break these tests.
const config: CompanionConfig = {
  schemaVersion: 2,
  name: 'my-process',
  storage: 'local',
  accountId: 'a'.repeat(32),
  d1DatabaseId: 'a4d72b14-2764-47df-9863-b84e94e92507',
  kvNamespaceId: 'b'.repeat(32),
  ports: {app: 4200, auth: 8800, api: 8801},
  deployment: {siteOrigin: 'https://app.foo.test', zoneName: 'foo.test', accessAudience: 'c'.repeat(64)},
  approvedUsers: ['one@foo.test'],
  localIdentity: {email: 'local@foo.test', name: 'Local'},
  usingExampleUsers: false,
};

const account = {
  d1: [{name: 'my-process', uuid: config.d1DatabaseId}],
  r2Names: ['my-process'],
  kv: [{id: config.kvNamespaceId, title: 'my-process'}],
};

describe('Companion App settings', () => {
  it('accepts the checked-in settings', () => {
    expect(() => loadConfig()).not.toThrow();
  });

  it('accepts one approved user or several, but not none', () => {
    expect(() => validateConfig({...config, approvedUsers: ['a@b.co', 'c@d.co', 'e@f.co']})).not.toThrow();
    expect(() => validateConfig({...config, approvedUsers: []})).toThrow(/approvedUsers/);
  });

  it('rejects localhost, a foreign zone and clashing ports', () => {
    const deployment = (change: object) => ({...config, deployment: {...config.deployment, ...change}});
    expect(() => validateConfig(deployment({siteOrigin: 'http://localhost:4178'}))).toThrow(/siteOrigin/);
    expect(() => validateConfig(deployment({zoneName: 'bar.test'}))).toThrow(/zoneName/);
    expect(() => validateConfig({...config, ports: {app: 4200, auth: 4200, api: 8801}})).toThrow(/ports/);
  });

  it('reports placeholders, and the example users only for production', () => {
    const template = {...config, accountId: `${'0'.repeat(28)}f001`, usingExampleUsers: true};
    expect(placeholderProblems(template, 'local')).toEqual(['accountId is a placeholder']);
    expect(placeholderProblems(template, 'production')).toContain('companion.users.json is missing');
    expect(placeholderProblems(config, 'production')).toEqual([]);
  });

  it('simulates storage locally unless remote storage is selected', () => {
    const local = createWranglerConfigs(config, 'local').api;
    expect(local.d1_databases[0]).not.toHaveProperty('remote');
    expect(local).not.toHaveProperty('account_id');
    expect(local.vars.ALLOWED_USERS).toBe('local@foo.test');

    const remote = createWranglerConfigs({...config, storage: 'remote'}, 'local').api;
    expect(remote.d1_databases[0]).toMatchObject({remote: true});
    expect(remote.r2_buckets[0]).toMatchObject({remote: true});
    expect(remote.kv_namespaces[0]).toMatchObject({remote: true});
    expect(remote.account_id).toBe(config.accountId);

    // Models cannot be simulated, so local storage gets no binding and needs no sign-in.
    expect(local).not.toHaveProperty('ai');
    expect(remote).toHaveProperty('ai', {binding: 'AI', remote: true});
    expect(createWranglerConfigs(config).api).toHaveProperty('ai', {binding: 'AI'});
  });

  it('deploys with KV, routes in the zone, and names unique to the instance', () => {
    const {api, auth} = createWranglerConfigs(config);
    expect([api.name, auth.name]).toEqual(['my-process-api', 'my-process-auth']);
    expect(api).toHaveProperty('routes', [{pattern: 'app.foo.test/api/*', zone_name: 'foo.test'}]);
    expect(api.kv_namespaces[0]).toEqual({binding: 'KV', id: config.kvNamespaceId});
    expect(api.vars.ALLOWED_USERS).toBe('one@foo.test');
    expect(api).not.toHaveProperty('access');
  });
});

describe('Cloudflare resource check', () => {
  it('passes when every ID belongs to a resource of the expected name', () => {
    expect(resourceProblems(config, account)).toEqual([]);
  });

  it("refuses an ID that belongs to another application's database", () => {
    const other = {...account, d1: [{name: 'someone-else', uuid: config.d1DatabaseId}]};
    expect(resourceProblems(config, other)).toEqual([
      "d1DatabaseId belongs to D1 database 'someone-else', not 'my-process'",
    ]);
  });

  it('matches R2 bucket names exactly', () => {
    const r2Names = ['my-process-photos'];
    expect(resourceProblems(config, {...account, r2Names})).toEqual(["R2 bucket 'my-process' was not found"]);
  });

  it('publishes the page to the whole hostname, with no unprotected addresses', () => {
    const {app, api, auth} = createWranglerConfigs(config);
    expect(app.name).toBe('my-process-app');
    expect(app.routes).toEqual([{pattern: 'app.foo.test', custom_domain: true}]);
    for (const worker of [app, api, auth]) {
      expect(worker).toMatchObject({workers_dev: false, preview_urls: false});
    }
  });
});

describe('approvedUsersWarning', () => {
  it('warns when every approved user is a placeholder', () => {
    for (const email of ['admin@example.com', 'a@team.example.org', 'b@foo.test', 'c@x.invalid']) {
      expect(approvedUsersWarning([email])).toContain('no real person can sign in');
    }
  });

  it('says nothing when one of them can receive mail', () => {
    expect(approvedUsersWarning(['admin@example.com', 'sam@company.co'])).toBeUndefined();
    expect(approvedUsersWarning(['sam@notexample.com'])).toBeUndefined();
  });
});
