const PHOTO_LIMIT_BYTES = 12 * 1024 * 1024;
const EXAMPLE_KV_PREFIX = 'item:';
const EXAMPLE_STORAGE_PREFIX = 'example-storage/';

interface AccessIdentity {
  email?: string;
  user_uuid?: string;
  sub?: string;
}

interface AccessBinding {
  getIdentity(): Promise<AccessIdentity | null>;
}

interface D1Result<T = Record<string, unknown>> {
  success: boolean;
  results?: T[];
  meta?: {changes?: number};
}

interface D1Statement {
  bind(...values: unknown[]): D1Statement;
  first<T = Record<string, unknown>>(): Promise<T | null>;
  all<T = Record<string, unknown>>(): Promise<D1Result<T>>;
  run(): Promise<D1Result>;
}

interface D1Database {
  prepare(sql: string): D1Statement;
}

interface R2ObjectBody {
  body: ReadableStream;
  httpMetadata?: {contentType?: string};
  customMetadata?: Record<string, string>;
}

interface R2ListedObject {
  key: string;
  size: number;
  uploaded?: Date;
  httpMetadata?: {contentType?: string};
  customMetadata?: Record<string, string>;
}

interface R2Bucket {
  put(key: string, value: ArrayBuffer | ReadableStream, options?: unknown): Promise<unknown>;
  get(key: string): Promise<R2ObjectBody | null>;
  delete(key: string): Promise<void>;
  list?(options?: {prefix?: string; include?: string[]}): Promise<{objects: R2ListedObject[]}>;
}

interface KVNamespaceListResult {
  keys: Array<{name: string}>;
}

interface KVNamespace {
  get<T = unknown>(key: string, type: 'json'): Promise<T | null>;
  get(key: string): Promise<string | null>;
  put(key: string, value: string): Promise<void>;
  delete(key: string): Promise<void>;
  list(options?: {prefix?: string}): Promise<KVNamespaceListResult>;
}

export interface WorkerEnv {
  DB: D1Database;
  STORAGE: R2Bucket;
  KV?: KVNamespace;
  ALLOWED_USERS: string;
}

export interface WorkerContext {
  access?: AccessBinding;
}

interface ExampleKvRecord {
  id: string;
  title: string;
  notes: string;
  created_by: string;
  created_at: number;
  updated_at: number;
}

const jsonHeaders = {
  'Cache-Control': 'no-store',
  'Content-Type': 'application/json; charset=utf-8',
  'X-Content-Type-Options': 'nosniff',
};

export default {
  fetch(request: Request, env: WorkerEnv, context: WorkerContext): Promise<Response> {
    return handleRequest(request, env, context);
  },
};

export async function handleRequest(
  request: Request,
  env: WorkerEnv,
  context: WorkerContext
): Promise<Response> {
  if (request.method === 'OPTIONS') return new Response(null, {status: 204});
  const identity = await resolveAllowedIdentity(context, env.ALLOWED_USERS);
  if (!identity) return jsonResponse({error: 'unauthorized'}, 401);

  const url = new URL(request.url);
  try {
    if (url.pathname === '/api/example-sql-crud' && request.method === 'GET')
      return await listExampleSqlCrud(env.DB);
    if (url.pathname === '/api/example-sql-crud' && request.method === 'POST')
      return await createExampleSqlCrud(request, env.DB, identity);
    const exampleCrudMatch = url.pathname.match(/^\/api\/example-sql-crud\/([^/]+)$/);
    if (exampleCrudMatch && request.method === 'PATCH')
      return await updateExampleSqlCrud(request, env.DB, decodeURIComponent(exampleCrudMatch[1]));
    if (exampleCrudMatch && request.method === 'DELETE')
      return await deleteExampleSqlCrud(env.DB, decodeURIComponent(exampleCrudMatch[1]));

    if (url.pathname === '/api/example-kv-crud' && request.method === 'GET')
      return await listExampleKvCrud(env.KV);
    if (url.pathname === '/api/example-kv-crud' && request.method === 'POST')
      return await createExampleKvCrud(request, env.KV, identity);
    const exampleKvMatch = url.pathname.match(/^\/api\/example-kv-crud\/([^/]+)$/);
    if (exampleKvMatch && request.method === 'PATCH')
      return await updateExampleKvCrud(request, env.KV, decodeURIComponent(exampleKvMatch[1]));
    if (exampleKvMatch && request.method === 'DELETE')
      return await deleteExampleKvCrud(env.KV, decodeURIComponent(exampleKvMatch[1]));

    if (url.pathname === '/api/example-storage-crd' && request.method === 'GET')
      return await listExampleStorageCrd(env.STORAGE);
    if (url.pathname === '/api/example-storage-crd' && request.method === 'POST')
      return await createExampleStorageCrd(request, env.STORAGE);
    const exampleStorageBlobMatch = url.pathname.match(/^\/api\/example-storage-crd\/blob\/(.+)$/);
    if (exampleStorageBlobMatch && request.method === 'GET')
      return await getExampleStorageBlob(env.STORAGE, decodeURIComponent(exampleStorageBlobMatch[1]));
    const exampleStorageDeleteMatch = url.pathname.match(/^\/api\/example-storage-crd\/(.+)$/);
    if (exampleStorageDeleteMatch && request.method === 'DELETE')
      return await deleteExampleStorageCrd(
        env.STORAGE,
        decodeURIComponent(exampleStorageDeleteMatch[1])
      );

    return jsonResponse({error: 'not-found'}, 404);
  } catch (error) {
    if (error instanceof HttpError)
      return jsonResponse({error: error.message}, error.status);
    console.error('Companion app API request failed', error);
    return jsonResponse({error: 'internal-server-error'}, 500);
  }
}

async function resolveAllowedIdentity(
  context: WorkerContext,
  allowlist: string
): Promise<string | null> {
  if (!context.access || !allowlist.trim()) return null;
  try {
    const identity = await context.access.getIdentity();
    const email = identity?.email?.trim().toLowerCase();
    if (!email) return null;
    const allowed = new Set(
      allowlist.split(',').map((value) => value.trim().toLowerCase()).filter(Boolean)
    );
    return allowed.has(email) ? email : null;
  } catch {
    return null;
  }
}

async function listExampleSqlCrud(db: D1Database): Promise<Response> {
  const {results} = await db
    .prepare(
      'SELECT id, title, notes, created_by, created_at, updated_at FROM example_sql_crud ORDER BY updated_at DESC, created_at DESC'
    )
    .all();
  return jsonResponse(results ?? []);
}

async function createExampleSqlCrud(
  request: Request,
  db: D1Database,
  identity: string
): Promise<Response> {
  const body = await jsonBody(request);
  const title = text(body.title, 'title', 1, 120);
  const notes = optionalText(body.notes, 500) ?? '';
  const id = crypto.randomUUID();
  const now = Math.floor(Date.now() / 1000);
  await db
    .prepare(
      'INSERT INTO example_sql_crud (id, title, notes, created_by, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)'
    )
    .bind(id, title, notes, identity, now, now)
    .run();
  return jsonResponse({id, title, notes, created_by: identity, created_at: now, updated_at: now}, 201);
}

async function updateExampleSqlCrud(
  request: Request,
  db: D1Database,
  id: string
): Promise<Response> {
  const body = await jsonBody(request);
  const title = text(body.title, 'title', 1, 120);
  const notes = optionalText(body.notes, 500) ?? '';
  const updatedAt = Math.floor(Date.now() / 1000);
  const result = await db
    .prepare('UPDATE example_sql_crud SET title = ?, notes = ?, updated_at = ? WHERE id = ?')
    .bind(title, notes, updatedAt, id)
    .run();
  if (!result.meta?.changes) throw new HttpError(404, 'example-sql-crud-not-found');
  const updated = await db
    .prepare('SELECT id, title, notes, created_by, created_at, updated_at FROM example_sql_crud WHERE id = ?')
    .bind(id)
    .first();
  return jsonResponse(updated);
}

async function deleteExampleSqlCrud(db: D1Database, id: string): Promise<Response> {
  const result = await db.prepare('DELETE FROM example_sql_crud WHERE id = ?').bind(id).run();
  if (!result.meta?.changes) throw new HttpError(404, 'example-sql-crud-not-found');
  return jsonResponse({success: true, deleted: true});
}

function requireExampleKv(kv?: KVNamespace): KVNamespace {
  if (!kv) throw new HttpError(503, 'example-kv-not-configured');
  return kv;
}

async function listExampleKvCrud(kv?: KVNamespace): Promise<Response> {
  const store = requireExampleKv(kv);
  const {keys} = await store.list({prefix: EXAMPLE_KV_PREFIX});
  const records = await Promise.all(
    keys.map((entry) => store.get<ExampleKvRecord>(entry.name, 'json'))
  );
  const items = records
    .filter((record): record is ExampleKvRecord => record !== null)
    .sort((a, b) => b.updated_at - a.updated_at || b.created_at - a.created_at);
  return jsonResponse(items);
}

async function createExampleKvCrud(
  request: Request,
  kv: KVNamespace | undefined,
  identity: string
): Promise<Response> {
  const store = requireExampleKv(kv);
  const body = await jsonBody(request);
  const title = text(body.title, 'title', 1, 120);
  const notes = optionalText(body.notes, 500) ?? '';
  const id = crypto.randomUUID();
  const now = Math.floor(Date.now() / 1000);
  const record: ExampleKvRecord = {
    id,
    title,
    notes,
    created_by: identity,
    created_at: now,
    updated_at: now,
  };
  await store.put(`${EXAMPLE_KV_PREFIX}${id}`, JSON.stringify(record));
  return jsonResponse(record, 201);
}

async function updateExampleKvCrud(
  request: Request,
  kv: KVNamespace | undefined,
  id: string
): Promise<Response> {
  const store = requireExampleKv(kv);
  const existing = await store.get<ExampleKvRecord>(`${EXAMPLE_KV_PREFIX}${id}`, 'json');
  if (!existing) throw new HttpError(404, 'example-kv-crud-not-found');
  const body = await jsonBody(request);
  const title = text(body.title, 'title', 1, 120);
  const notes = optionalText(body.notes, 500) ?? '';
  const updated: ExampleKvRecord = {
    ...existing,
    title,
    notes,
    updated_at: Math.floor(Date.now() / 1000),
  };
  await store.put(`${EXAMPLE_KV_PREFIX}${id}`, JSON.stringify(updated));
  return jsonResponse(updated);
}

async function deleteExampleKvCrud(kv: KVNamespace | undefined, id: string): Promise<Response> {
  const store = requireExampleKv(kv);
  const existing = await store.get<ExampleKvRecord>(`${EXAMPLE_KV_PREFIX}${id}`, 'json');
  if (!existing) throw new HttpError(404, 'example-kv-crud-not-found');
  await store.delete(`${EXAMPLE_KV_PREFIX}${id}`);
  return jsonResponse({success: true, deleted: true});
}

function storageBlobUrl(key: string): string {
  return `/api/example-storage-crd/blob/${encodeURIComponent(key)}`;
}

function sanitizeFileName(name: string): string {
  return name.replace(/[^a-zA-Z0-9._-]+/g, '-').replace(/^-|-$/g, '').slice(0, 80) || 'blob';
}

async function listExampleStorageCrd(photos: R2Bucket): Promise<Response> {
  if (!photos.list) return jsonResponse([]);
  const listed = await photos.list({
    prefix: EXAMPLE_STORAGE_PREFIX,
    include: ['httpMetadata', 'customMetadata'],
  });
  const items = listed.objects
    .map((entry) => {
      const fileName =
        entry.customMetadata?.fileName ??
        entry.key.slice(EXAMPLE_STORAGE_PREFIX.length).replace(/^[0-9a-f-]+-/, '');
      return {
        key: entry.key,
        fileName,
        contentType: entry.httpMetadata?.contentType ?? 'application/octet-stream',
        size: entry.size,
        uploadedAt: entry.uploaded ? Math.floor(entry.uploaded.getTime() / 1000) : 0,
        downloadUrl: storageBlobUrl(entry.key),
      };
    })
    .sort((a, b) => b.uploadedAt - a.uploadedAt);
  return jsonResponse(items);
}

async function createExampleStorageCrd(request: Request, photos: R2Bucket): Promise<Response> {
  const form = await request.formData();
  const file = form.get('file');
  if (!(file instanceof File) || file.size === 0) throw new HttpError(400, 'file-required');
  if (file.size > PHOTO_LIMIT_BYTES) throw new HttpError(413, 'file-too-large');

  const safeName = sanitizeFileName(file.name);
  const key = `${EXAMPLE_STORAGE_PREFIX}${crypto.randomUUID()}-${safeName}`;
  const contentType = file.type || 'application/octet-stream';
  const uploadedAt = Math.floor(Date.now() / 1000);
  await photos.put(key, await file.arrayBuffer(), {
    httpMetadata: {contentType},
    customMetadata: {fileName: file.name},
  });
  const downloadUrl = storageBlobUrl(key);
  return jsonResponse(
    {
      downloadUrl,
      storagePath: key,
      record: {
        key,
        fileName: file.name,
        contentType,
        size: file.size,
        uploadedAt,
        downloadUrl,
      },
    },
    201
  );
}

async function getExampleStorageBlob(photos: R2Bucket, key: string): Promise<Response> {
  if (!key.startsWith(EXAMPLE_STORAGE_PREFIX)) {
    throw new HttpError(400, 'invalid-storage-key');
  }
  const object = await photos.get(key);
  if (!object) throw new HttpError(404, 'storage-blob-not-found');
  const fileName = object.customMetadata?.fileName ?? sanitizeFileName(key.slice(EXAMPLE_STORAGE_PREFIX.length));
  return new Response(object.body, {
    status: 200,
    headers: {
      'Cache-Control': 'private, max-age=60',
      'Content-Type': object.httpMetadata?.contentType ?? 'application/octet-stream',
      'Content-Disposition': inlineDisposition(fileName),
      'X-Content-Type-Options': 'nosniff',
    },
  });
}

/**
 * Header values must be ASCII, but file names need not be: macOS screenshot names contain a
 * narrow no-break space. Send a plain fallback plus the exact name, encoded as in RFC 6266.
 */
function inlineDisposition(fileName: string): string {
  const fallback = fileName.replace(/[^\x20-\x7e]|["\\]/g, '_');
  const exact = encodeURIComponent(fileName).replace(
    /['()*]/g,
    (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`
  );
  return `inline; filename="${fallback}"; filename*=UTF-8''${exact}`;
}

async function deleteExampleStorageCrd(photos: R2Bucket, key: string): Promise<Response> {
  if (!key.startsWith(EXAMPLE_STORAGE_PREFIX)) {
    throw new HttpError(400, 'invalid-storage-key');
  }
  await photos.delete(key);
  return jsonResponse({success: true, deleted: true});
}

async function jsonBody(request: Request): Promise<Record<string, unknown>> {
  try {
    const value: unknown = await request.json();
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error();
    return value as Record<string, unknown>;
  } catch {
    throw new HttpError(400, 'invalid-json-body');
  }
}

function text(value: unknown, field: string, min: number, max: number): string {
  if (typeof value !== 'string' || value.trim().length < min || value.trim().length > max)
    throw new HttpError(400, `invalid-${field}`);
  return value.trim();
}

function optionalText(value: unknown, max: number): string | null {
  if (value === undefined || value === null || value === '') return null;
  if (typeof value !== 'string' || value.trim().length > max) throw new HttpError(400, 'invalid-notes');
  return value.trim() || null;
}

function jsonResponse(value: unknown, status = 200): Response {
  return new Response(JSON.stringify(value), {status, headers: jsonHeaders});
}

class HttpError extends Error {
  constructor(readonly status: number, message: string) { super(message); }
}
