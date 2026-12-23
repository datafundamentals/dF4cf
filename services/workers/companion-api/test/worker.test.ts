import {describe, expect, it, vi} from 'vitest';
import {handleRequest, type WorkerEnv} from '../src/worker';

const request = (path: string) => new Request(`https://example.com${path}`);

const testEnv = (allowlist: string): WorkerEnv => ({
  ALLOWED_USERS: allowlist,
  DB: {prepare: vi.fn()} as never,
  STORAGE: {get: vi.fn(), put: vi.fn(), delete: vi.fn()} as never,
});

const owner = {
  access: {getIdentity: vi.fn().mockResolvedValue({email: 'owner@example.com'})},
};

describe('companion app Worker authorization', () => {
  it('fails closed when Access context or allowlist is missing', async () => {
    const noIdentity = await handleRequest(request('/api/example-sql-crud'), testEnv('user@example.com'), {});
    const noAllowlist = await handleRequest(request('/api/example-sql-crud'), testEnv(''), {
      access: {getIdentity: vi.fn().mockResolvedValue({email: 'user@example.com'})},
    });

    expect(noIdentity.status).toBe(401);
    expect(noAllowlist.status).toBe(401);
  });

  it('rejects identities outside the configured allowlist', async () => {
    const response = await handleRequest(
      request('/api/example-sql-crud'),
      testEnv('owner@example.com,partner@example.com'),
      {access: {getIdentity: vi.fn().mockResolvedValue({email: 'other@example.com'})}}
    );

    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({error: 'unauthorized'});
  });

  it('matches allowlisted identities case-insensitively', async () => {
    const db = {
      prepare: vi.fn().mockReturnValue({
        all: vi.fn().mockResolvedValue({results: []}),
      }),
    };
    const response = await handleRequest(
      request('/api/example-sql-crud'),
      {...testEnv('owner@example.com'), DB: db as never},
      {access: {getIdentity: vi.fn().mockResolvedValue({email: 'OWNER@example.com'})}}
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual([]);
  });
});

describe('example CRUD and CRD endpoints', () => {
  it('supports SQL CRUD list, create, update, and delete for example-sql-crud', async () => {
    const record = {
      id: 'row-1',
      title: 'Check D1',
      notes: 'Verify CRUD',
      created_by: 'owner@example.com',
      created_at: 100,
      updated_at: 100,
    };
    const db = {
      prepare: vi.fn((sql: string) => {
        if (sql.startsWith('SELECT') && !sql.includes('WHERE id = ?')) {
          return {all: vi.fn().mockResolvedValue({results: [record]})};
        }
        if (sql.startsWith('INSERT')) {
          return {bind: vi.fn().mockReturnValue({run: vi.fn().mockResolvedValue({success: true})})};
        }
        if (sql.startsWith('UPDATE')) {
          return {bind: vi.fn().mockReturnValue({run: vi.fn().mockResolvedValue({meta: {changes: 1}})})};
        }
        if (sql.startsWith('SELECT') && sql.includes('WHERE id = ?')) {
          return {bind: vi.fn().mockReturnValue({first: vi.fn().mockResolvedValue({...record, title: 'Updated'})})};
        }
        return {bind: vi.fn().mockReturnValue({run: vi.fn().mockResolvedValue({meta: {changes: 1}})})};
      }),
    };
    const env = {...testEnv('owner@example.com'), DB: db as never};

    const listRes = await handleRequest(request('/api/example-sql-crud'), env, owner);
    expect(listRes.status).toBe(200);
    expect(await listRes.json()).toEqual([record]);

    const badCreate = await handleRequest(
      new Request('https://example.com/api/example-sql-crud', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({title: '   ', notes: ''}),
      }),
      env,
      owner
    );
    expect(badCreate.status).toBe(400);

    const createRes = await handleRequest(
      new Request('https://example.com/api/example-sql-crud', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({title: 'Check D1', notes: 'Verify CRUD'}),
      }),
      env,
      owner
    );
    expect(createRes.status).toBe(201);
    const created = (await createRes.json()) as {title: string; created_by: string};
    expect(created.title).toBe('Check D1');
    expect(created.created_by).toBe('owner@example.com');

    const updateRes = await handleRequest(
      new Request('https://example.com/api/example-sql-crud/row-1', {
        method: 'PATCH',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({title: 'Updated', notes: 'New note'}),
      }),
      env,
      owner
    );
    expect(updateRes.status).toBe(200);
    expect(await updateRes.json()).toMatchObject({id: 'row-1', title: 'Updated'});

    const deleteRes = await handleRequest(
      new Request('https://example.com/api/example-sql-crud/row-1', {method: 'DELETE'}),
      env,
      owner
    );
    expect(deleteRes.status).toBe(200);
    expect(await deleteRes.json()).toEqual({success: true, deleted: true});
  });

  it('supports KV CRUD list, create, update, and delete for example-kv-crud', async () => {
    const kvData = new Map<string, string>();
    const kv = {
      list: vi.fn(async ({prefix = ''}: {prefix?: string} = {}) => ({
        keys: Array.from(kvData.keys())
          .filter((name) => name.startsWith(prefix))
          .map((name) => ({name})),
      })),
      get: vi.fn(async (key: string, type?: 'json') => {
        const raw = kvData.get(key) ?? null;
        if (!raw) return null;
        return type === 'json' ? JSON.parse(raw) : raw;
      }),
      put: vi.fn(async (key: string, value: string) => {
        kvData.set(key, value);
      }),
      delete: vi.fn(async (key: string) => {
        kvData.delete(key);
      }),
    };
    const env = {...testEnv('owner@example.com'), KV: kv as never};

    const createRes = await handleRequest(
      new Request('https://example.com/api/example-kv-crud', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({title: 'Check KV', notes: 'Stored in KV'}),
      }),
      env,
      owner
    );
    expect(createRes.status).toBe(201);
    const created = (await createRes.json()) as {id: string; title: string; created_by: string};
    expect(created.title).toBe('Check KV');
    expect(created.created_by).toBe('owner@example.com');

    const listRes = await handleRequest(request('/api/example-kv-crud'), env, owner);
    expect(listRes.status).toBe(200);
    expect(await listRes.json()).toHaveLength(1);

    const updateRes = await handleRequest(
      new Request(`https://example.com/api/example-kv-crud/${created.id}`, {
        method: 'PATCH',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({title: 'Updated KV', notes: 'Updated note'}),
      }),
      env,
      owner
    );
    expect(updateRes.status).toBe(200);
    expect(await updateRes.json()).toMatchObject({id: created.id, title: 'Updated KV'});

    const deleteRes = await handleRequest(
      new Request(`https://example.com/api/example-kv-crud/${created.id}`, {method: 'DELETE'}),
      env,
      owner
    );
    expect(deleteRes.status).toBe(200);
    expect(await deleteRes.json()).toEqual({success: true, deleted: true});
  });

  it('supports Storage CRD upload, list, retrieve, and delete (no update)', async () => {
    const blobs = new Map<
      string,
      {bytes: ArrayBuffer; contentType: string; fileName: string}
    >();
    const photos = {
      put: vi.fn(
        async (
          key: string,
          value: ArrayBuffer,
          options?: {httpMetadata?: {contentType?: string}; customMetadata?: Record<string, string>}
        ) => {
          blobs.set(key, {
            bytes: value,
            contentType: options?.httpMetadata?.contentType ?? 'application/octet-stream',
            fileName: options?.customMetadata?.fileName ?? 'blob',
          });
        }
      ),
      list: vi.fn(async () => ({
        objects: Array.from(blobs.entries()).map(([key, item]) => ({
          key,
          size: item.bytes.byteLength,
          uploaded: new Date(100_000),
          httpMetadata: {contentType: item.contentType},
          customMetadata: {fileName: item.fileName},
        })),
      })),
      get: vi.fn(async (key: string) => {
        const entry = blobs.get(key);
        if (!entry) return null;
        return {
          body: new ReadableStream({
            start(controller) {
              controller.enqueue(new Uint8Array(entry.bytes));
              controller.close();
            },
          }),
          httpMetadata: {contentType: entry.contentType},
          customMetadata: {fileName: entry.fileName},
        };
      }),
      delete: vi.fn(async (key: string) => {
        blobs.delete(key);
      }),
    };
    const env = {...testEnv('owner@example.com'), STORAGE: photos as never};

    const form = new FormData();
    form.append('file', new File([new Uint8Array([137, 80, 78, 71])], 'sample.png', {type: 'image/png'}));
    const createRes = await handleRequest(
      new Request('https://example.com/api/example-storage-crd', {
        method: 'POST',
        body: form,
      }),
      env,
      owner
    );
    expect(createRes.status).toBe(201);
    const created = (await createRes.json()) as {storagePath: string; downloadUrl: string};
    expect(created.storagePath).toContain('example-storage/');

    const listRes = await handleRequest(request('/api/example-storage-crd'), env, owner);
    expect(listRes.status).toBe(200);
    expect(await listRes.json()).toHaveLength(1);

    const getRes = await handleRequest(request(created.downloadUrl), env, owner);
    expect(getRes.status).toBe(200);
    expect(getRes.headers.get('Content-Type')).toBe('image/png');

    const stored = blobs.get(created.storagePath)!;
    stored.fileName = 'Shot "1" at 9.54\u202fAM.png';
    const namedRes = await handleRequest(request(created.downloadUrl), env, owner);
    expect(namedRes.headers.get('Content-Disposition')).toBe(
      `inline; filename="Shot _1_ at 9.54_AM.png"; filename*=UTF-8''Shot%20%221%22%20at%209.54%E2%80%AFAM.png`
    );

    const deleteRes = await handleRequest(
      new Request(
        `https://example.com/api/example-storage-crd/${encodeURIComponent(created.storagePath)}`,
        {method: 'DELETE'}
      ),
      env,
      owner
    );
    expect(deleteRes.status).toBe(200);
    expect(await deleteRes.json()).toEqual({success: true, deleted: true});
    expect(blobs.size).toBe(0);
  });
});
