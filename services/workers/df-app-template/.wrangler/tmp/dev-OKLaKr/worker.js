var __defProp = Object.defineProperty;
var __name = (target, value) => __defProp(target, "name", { value, configurable: true });

// src/worker.ts
var TAG_LIMIT = 20;
var PHOTO_LIMIT_BYTES = 12 * 1024 * 1024;
var BUCKET_ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
var jsonHeaders = {
  "Cache-Control": "no-store",
  "Content-Type": "application/json; charset=utf-8",
  "X-Content-Type-Options": "nosniff"
};
var worker_default = {
  fetch(request, env, context) {
    return handleRequest(request, env, context);
  },
  async scheduled(_event, env) {
    await retryPhotoCleanup(env);
  }
};
async function handleRequest(request, env, context) {
  if (request.method === "OPTIONS") return new Response(null, { status: 204 });
  const identity = await resolveAllowedIdentity(context, env.ALLOWED_USERS);
  if (!identity) return jsonResponse({ error: "unauthorized" }, 401);
  const url = new URL(request.url);
  try {
    if (url.pathname === "/api/locations" && request.method === "GET")
      return await listLocations(env.DB);
    if (url.pathname === "/api/locations" && request.method === "POST")
      return await createLocation(request, env.DB, identity);
    const locationMatch = url.pathname.match(/^\/api\/locations\/([^/]+)$/);
    if (locationMatch && request.method === "PATCH")
      return await updateLocation(request, env.DB, decodeURIComponent(locationMatch[1]), identity);
    if (locationMatch && request.method === "DELETE")
      return await deleteLocation(env.DB, decodeURIComponent(locationMatch[1]), identity);
    if (url.pathname === "/api/buckets" && request.method === "GET")
      return await listBuckets(env.DB);
    if (url.pathname === "/api/buckets" && request.method === "POST")
      return await createBucket(request, env.DB, identity);
    const bucketLocation = url.pathname.match(/^\/api\/buckets\/([^/]+)\/location$/);
    if (bucketLocation && request.method === "PATCH")
      return await moveBucket(request, env.DB, decodeURIComponent(bucketLocation[1]), identity);
    const bucketMatch = url.pathname.match(/^\/api\/buckets\/([^/]+)$/);
    if (bucketMatch && request.method === "PATCH")
      return await updateBucket(request, env.DB, decodeURIComponent(bucketMatch[1]), identity);
    if (bucketMatch && request.method === "DELETE")
      return await deleteBucket(env.DB, decodeURIComponent(bucketMatch[1]), identity);
    if (url.pathname === "/api/tags" && request.method === "GET")
      return await listTags(env.DB);
    if (url.pathname === "/api/tags" && request.method === "POST")
      return await createTag(request, env.DB, identity);
    const tagMatch = url.pathname.match(/^\/api\/tags\/([^/]+)$/);
    if (tagMatch && request.method === "PATCH")
      return await updateTag(request, env.DB, decodeURIComponent(tagMatch[1]), identity);
    if (tagMatch && request.method === "DELETE")
      return await deleteTag(env.DB, decodeURIComponent(tagMatch[1]), identity);
    if (url.pathname === "/api/parts" && request.method === "GET")
      return await searchParts(url, env.DB, identity);
    if (url.pathname === "/api/parts/intake" && request.method === "POST")
      return await intakePart(request, env, identity);
    const decrementMatch = url.pathname.match(/^\/api\/parts\/([^/]+)\/decrement$/);
    if (decrementMatch && request.method === "POST")
      return await decrementPart(request, env, decodeURIComponent(decrementMatch[1]), identity);
    const partMatch = url.pathname.match(/^\/api\/parts\/([^/]+)$/);
    if (partMatch && request.method === "PATCH")
      return await updatePart(request, env, decodeURIComponent(partMatch[1]), identity);
    if (partMatch && request.method === "DELETE")
      return await deletePart(env, decodeURIComponent(partMatch[1]), identity);
    const photoMatch = url.pathname.match(/^\/api\/photos\/(.+)$/);
    if (photoMatch && request.method === "GET")
      return await getPhoto(env, decodeURIComponent(photoMatch[1]));
    if (url.pathname === "/api/example-sql-crud" && request.method === "GET")
      return await listExampleSqlCrud(env.DB);
    if (url.pathname === "/api/example-sql-crud" && request.method === "POST")
      return await createExampleSqlCrud(request, env.DB, identity);
    const exampleCrudMatch = url.pathname.match(/^\/api\/example-sql-crud\/([^/]+)$/);
    if (exampleCrudMatch && request.method === "PATCH")
      return await updateExampleSqlCrud(request, env.DB, decodeURIComponent(exampleCrudMatch[1]));
    if (exampleCrudMatch && request.method === "DELETE")
      return await deleteExampleSqlCrud(env.DB, decodeURIComponent(exampleCrudMatch[1]));
    if (url.pathname === "/api/example-kv-crud" && request.method === "GET")
      return await listExampleKvCrud(env.EXAMPLE_KV);
    if (url.pathname === "/api/example-kv-crud" && request.method === "POST")
      return await createExampleKvCrud(request, env.EXAMPLE_KV, identity);
    const exampleKvMatch = url.pathname.match(/^\/api\/example-kv-crud\/([^/]+)$/);
    if (exampleKvMatch && request.method === "PATCH")
      return await updateExampleKvCrud(request, env.EXAMPLE_KV, decodeURIComponent(exampleKvMatch[1]));
    if (exampleKvMatch && request.method === "DELETE")
      return await deleteExampleKvCrud(env.EXAMPLE_KV, decodeURIComponent(exampleKvMatch[1]));
    if (url.pathname === "/api/example-storage-crd" && request.method === "GET")
      return await listExampleStorageCrd(env.PHOTOS);
    if (url.pathname === "/api/example-storage-crd" && request.method === "POST")
      return await createExampleStorageCrd(request, env.PHOTOS);
    const exampleStorageBlobMatch = url.pathname.match(/^\/api\/example-storage-crd\/blob\/(.+)$/);
    if (exampleStorageBlobMatch && request.method === "GET")
      return await getExampleStorageBlob(env.PHOTOS, decodeURIComponent(exampleStorageBlobMatch[1]));
    const exampleStorageDeleteMatch = url.pathname.match(/^\/api\/example-storage-crd\/(.+)$/);
    if (exampleStorageDeleteMatch && request.method === "DELETE")
      return await deleteExampleStorageCrd(
        env.PHOTOS,
        decodeURIComponent(exampleStorageDeleteMatch[1])
      );
    return jsonResponse({ error: "not-found" }, 404);
  } catch (error) {
    if (error instanceof HttpError)
      return jsonResponse({ error: error.message }, error.status);
    console.error("App template API request failed", error);
    return jsonResponse({ error: "internal-server-error" }, 500);
  }
}
__name(handleRequest, "handleRequest");
function generateBucketCode() {
  let code = "";
  const random = new Uint8Array(8);
  while (code.length < 4) {
    crypto.getRandomValues(random);
    for (const byte of random) {
      if (byte >= 224) continue;
      code += BUCKET_ALPHABET[byte % BUCKET_ALPHABET.length];
      if (code.length === 4) break;
    }
  }
  return code;
}
__name(generateBucketCode, "generateBucketCode");
async function resolveAllowedIdentity(context, allowlist) {
  if (!context.access || !allowlist.trim()) return null;
  try {
    const identity = await context.access.getIdentity();
    const email = identity?.email?.trim().toLowerCase();
    if (!email) return null;
    const allowed = new Set(
      allowlist.split(",").map((value) => value.trim().toLowerCase()).filter(Boolean)
    );
    return allowed.has(email) ? email : null;
  } catch {
    return null;
  }
}
__name(resolveAllowedIdentity, "resolveAllowedIdentity");
async function listLocations(db) {
  const result = await db.prepare(
    `SELECT l.id, l.name, l.description,
       COUNT(DISTINCT b.id) AS bucket_count
     FROM locations l LEFT JOIN buckets b ON b.location_id = l.id
     WHERE l.is_active = 1 GROUP BY l.id ORDER BY l.name`
  ).all();
  return jsonResponse(result.results ?? []);
}
__name(listLocations, "listLocations");
async function createLocation(request, db, user) {
  const body = await jsonBody(request);
  const name = text(body.name, "name", 2, 80);
  const description = optionalText(body.description, 500);
  const id = crypto.randomUUID();
  try {
    await db.batch([
      db.prepare("INSERT INTO locations (id, name, description) VALUES (?, ?, ?)").bind(id, name, description),
      logStatement(db, id, "LOCATION", "CREATE", { name }, user)
    ]);
  } catch (error) {
    if (isConstraintError(error)) throw new HttpError(409, "location-name-already-exists");
    throw error;
  }
  return jsonResponse({ id, name }, 201);
}
__name(createLocation, "createLocation");
async function updateLocation(request, db, locationId, user) {
  const body = await jsonBody(request);
  const current = await db.prepare("SELECT name, description FROM locations WHERE id = ? AND is_active = 1").bind(locationId).first();
  if (!current) throw new HttpError(404, "location-not-found");
  const name = body.name === void 0 ? current.name : text(body.name, "name", 2, 80);
  const description = body.description === void 0 ? current.description : optionalText(body.description, 500);
  try {
    const result = await db.batch([
      db.prepare("UPDATE locations SET name = ?, description = ? WHERE id = ? AND is_active = 1").bind(name, description, locationId),
      db.prepare(
        `INSERT INTO inventory_logs (entity_type, entity_id, action, details, user_id)
         SELECT 'LOCATION', ?, 'UPDATE_METADATA', ?, ? WHERE changes() > 0`
      ).bind(locationId, JSON.stringify({ name, description }), user)
    ]);
    if (!result[0]?.meta?.changes) throw new HttpError(404, "location-not-found");
  } catch (error) {
    if (isConstraintError(error)) throw new HttpError(409, "location-name-already-exists");
    throw error;
  }
  return jsonResponse({ success: true, id: locationId, name });
}
__name(updateLocation, "updateLocation");
async function deleteLocation(db, locationId, user) {
  const result = await db.batch([
    db.prepare("DELETE FROM locations WHERE id = ? AND is_active = 1 AND NOT EXISTS (SELECT 1 FROM buckets WHERE location_id = ?)").bind(locationId, locationId),
    db.prepare(
      `INSERT INTO inventory_logs (entity_type, entity_id, action, details, user_id)
       SELECT 'LOCATION', ?, 'DELETE', '{}', ? WHERE changes() > 0`
    ).bind(locationId, user)
  ]);
  if (!result[0]?.meta?.changes) {
    const location = await db.prepare("SELECT id FROM locations WHERE id = ? AND is_active = 1").bind(locationId).first();
    if (!location) throw new HttpError(404, "location-not-found");
    throw new HttpError(409, "location-has-buckets");
  }
  return jsonResponse({ success: true, deleted: true });
}
__name(deleteLocation, "deleteLocation");
async function listBuckets(db) {
  const result = await db.prepare(
    `SELECT b.id, b.location_id, l.name AS location_name, b.description,
       COUNT(p.id) AS part_count
     FROM buckets b JOIN locations l ON l.id = b.location_id
     LEFT JOIN parts p ON p.bucket_id = b.id
     GROUP BY b.id ORDER BY b.created_at DESC`
  ).all();
  return jsonResponse(result.results ?? []);
}
__name(listBuckets, "listBuckets");
async function createBucket(request, db, user) {
  const body = await jsonBody(request);
  const locationId = text(body.location_id, "location_id", 1, 128);
  const description = optionalText(body.description, 500);
  const location = await db.prepare(
    "SELECT name FROM locations WHERE id = ? AND is_active = 1"
  ).bind(locationId).first();
  if (!location) throw new HttpError(400, "invalid-location-id");
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const bucketId = generateBucketCode();
    try {
      await db.batch([
        db.prepare("INSERT INTO buckets (id, location_id, description, created_by) VALUES (?, ?, ?, ?)").bind(bucketId, locationId, description, user),
        logStatement(db, bucketId, "BUCKET", "CREATE", { location_id: locationId }, user)
      ]);
      return jsonResponse({ success: true, bucket_id: bucketId, location_name: location.name }, 201);
    } catch (error) {
      if (!isConstraintError(error)) throw error;
      const collision = await db.prepare("SELECT id FROM buckets WHERE id = ?").bind(bucketId).first();
      if (!collision) throw new HttpError(400, "invalid-location-id");
    }
  }
  throw new HttpError(503, "bucket-code-collision-retry-limit");
}
__name(createBucket, "createBucket");
async function moveBucket(request, db, bucketId, user) {
  const body = await jsonBody(request);
  const locationId = text(body.location_id, "location_id", 1, 128);
  const location = await db.prepare(
    "SELECT name FROM locations WHERE id = ? AND is_active = 1"
  ).bind(locationId).first();
  if (!location) throw new HttpError(400, "invalid-location-id");
  const result = await db.batch([
    db.prepare("UPDATE buckets SET location_id = ?, updated_at = unixepoch() WHERE id = ?").bind(locationId, bucketId),
    db.prepare(
      `INSERT INTO inventory_logs (entity_type, entity_id, action, details, user_id)
       SELECT 'BUCKET', ?, 'MOVE_LOCATION', ?, ? WHERE changes() > 0`
    ).bind(bucketId, JSON.stringify({ location_id: locationId }), user)
  ]);
  if (!result[0]?.meta?.changes) throw new HttpError(404, "bucket-not-found");
  return jsonResponse({ success: true, bucket_id: bucketId, new_location: location.name });
}
__name(moveBucket, "moveBucket");
async function updateBucket(request, db, bucketId, user) {
  const body = await jsonBody(request);
  const current = await db.prepare("SELECT location_id, description FROM buckets WHERE id = ?").bind(bucketId).first();
  if (!current) throw new HttpError(404, "bucket-not-found");
  const locationId = body.location_id === void 0 ? current.location_id : text(body.location_id, "location_id", 1, 128);
  const description = body.description === void 0 ? current.description : optionalText(body.description, 500);
  const location = await db.prepare("SELECT name FROM locations WHERE id = ? AND is_active = 1").bind(locationId).first();
  if (!location) throw new HttpError(400, "invalid-location-id");
  const result = await db.batch([
    db.prepare("UPDATE buckets SET location_id = ?, description = ?, updated_at = unixepoch() WHERE id = ?").bind(locationId, description, bucketId),
    db.prepare(
      `INSERT INTO inventory_logs (entity_type, entity_id, action, details, user_id)
       SELECT 'BUCKET', ?, 'UPDATE_METADATA', ?, ? WHERE changes() > 0`
    ).bind(bucketId, JSON.stringify({ location_id: locationId, description }), user)
  ]);
  if (!result[0]?.meta?.changes) throw new HttpError(404, "bucket-not-found");
  return jsonResponse({ success: true, bucket_id: bucketId, new_location: location.name });
}
__name(updateBucket, "updateBucket");
async function deleteBucket(db, bucketId, user) {
  const result = await db.batch([
    db.prepare("DELETE FROM buckets WHERE id = ? AND NOT EXISTS (SELECT 1 FROM parts WHERE bucket_id = ?)").bind(bucketId, bucketId),
    db.prepare(
      `INSERT INTO inventory_logs (entity_type, entity_id, action, details, user_id)
       SELECT 'BUCKET', ?, 'DELETE', '{}', ? WHERE changes() > 0`
    ).bind(bucketId, user)
  ]);
  if (!result[0]?.meta?.changes) {
    const bucket = await db.prepare("SELECT id FROM buckets WHERE id = ?").bind(bucketId).first();
    if (!bucket) throw new HttpError(404, "bucket-not-found");
    throw new HttpError(409, "bucket-has-parts");
  }
  return jsonResponse({ success: true, deleted: true });
}
__name(deleteBucket, "deleteBucket");
async function listTags(db) {
  const result = await db.prepare(
    `SELECT t.id, t.label, COUNT(pt.part_id) AS count
     FROM tags t LEFT JOIN part_tags pt ON pt.tag_id = t.id
     GROUP BY t.id ORDER BY t.label`
  ).all();
  return jsonResponse(result.results ?? []);
}
__name(listTags, "listTags");
async function createTag(request, db, user) {
  const body = await jsonBody(request);
  const label = text(body.label, "label", 1, 40);
  const id = slug(label);
  try {
    await db.batch([
      db.prepare("INSERT INTO tags (id, label) VALUES (?, ?)").bind(id, label),
      logStatement(db, id, "TAG", "CREATE", { label }, user)
    ]);
  } catch (error) {
    if (isConstraintError(error)) throw new HttpError(409, "tag-label-or-slug-already-exists");
    throw error;
  }
  return jsonResponse({ success: true, id, label }, 201);
}
__name(createTag, "createTag");
async function updateTag(request, db, tagId, user) {
  const body = await jsonBody(request);
  const label = text(body.label, "label", 1, 40);
  try {
    const result = await db.batch([
      db.prepare("UPDATE tags SET label = ? WHERE id = ?").bind(label, tagId),
      db.prepare(
        `INSERT INTO inventory_logs (entity_type, entity_id, action, details, user_id)
         SELECT 'TAG', ?, 'UPDATE_METADATA', ?, ? WHERE changes() > 0`
      ).bind(tagId, JSON.stringify({ label }), user)
    ]);
    if (!result[0]?.meta?.changes) throw new HttpError(404, "tag-not-found");
  } catch (error) {
    if (isConstraintError(error)) throw new HttpError(409, "tag-label-already-exists");
    throw error;
  }
  return jsonResponse({ success: true, id: tagId, label });
}
__name(updateTag, "updateTag");
async function deleteTag(db, tagId, user) {
  const result = await db.batch([
    db.prepare("DELETE FROM tags WHERE id = ?").bind(tagId),
    db.prepare(
      `INSERT INTO inventory_logs (entity_type, entity_id, action, details, user_id)
       SELECT 'TAG', ?, 'DELETE', '{}', ? WHERE changes() > 0`
    ).bind(tagId, user)
  ]);
  if (!result[0]?.meta?.changes) throw new HttpError(404, "tag-not-found");
  return jsonResponse({ success: true, deleted: true });
}
__name(deleteTag, "deleteTag");
async function searchParts(url, db, authenticatedUser) {
  const query = url.searchParams.get("q")?.trim() ?? "";
  const bucketId = url.searchParams.get("bucket_id");
  const locationId = url.searchParams.get("location_id");
  const selectedTags = [...new Set(url.searchParams.getAll("tag").filter(Boolean))];
  const where = ["(p.name LIKE ? OR p.description LIKE ?)"];
  const values = [`%${query}%`, `%${query}%`];
  if (bucketId) {
    where.push("p.bucket_id = ?");
    values.push(bucketId);
  }
  if (locationId) {
    where.push("b.location_id = ?");
    values.push(locationId);
  }
  if (url.searchParams.get("my_buckets") === "true") {
    where.push("b.created_by = ?");
    values.push(authenticatedUser);
  }
  let having = "";
  if (selectedTags.length) {
    where.push(`EXISTS (SELECT 1 FROM part_tags pt JOIN tags t ON t.id = pt.tag_id WHERE pt.part_id = p.id AND t.id IN (${placeholders(selectedTags.length)}))`);
    values.push(...selectedTags);
    having = ` HAVING COUNT(DISTINCT CASE WHEN selected_tags.tag_id IN (${placeholders(selectedTags.length)}) THEN selected_tags.tag_id END) = ?`;
  }
  if (selectedTags.length) values.push(...selectedTags, selectedTags.length);
  const sql = `SELECT p.id, p.created_by, p.name, p.description, p.quantity, p.bucket_id,
       l.name AS location_name, GROUP_CONCAT(DISTINCT t.label) AS tag_labels,
       p.photo_r2_key
     FROM parts p JOIN buckets b ON b.id = p.bucket_id
     JOIN locations l ON l.id = b.location_id
     LEFT JOIN part_tags all_tags ON all_tags.part_id = p.id
     LEFT JOIN tags t ON t.id = all_tags.tag_id
     LEFT JOIN part_tags selected_tags ON selected_tags.part_id = p.id
     WHERE ${where.join(" AND ")}
    GROUP BY p.id${having}
    ORDER BY lower(p.created_by), lower(l.name), lower(b.id), lower(p.name), p.id`;
  const result = await db.prepare(sql).bind(...values).all();
  const parts = (result.results ?? []).map((row) => ({
    id: row.id,
    created_by: row.created_by,
    name: row.name,
    description: row.description,
    quantity: row.quantity,
    bucket_id: row.bucket_id,
    location_name: row.location_name,
    tags: typeof row.tag_labels === "string" && row.tag_labels ? row.tag_labels.split(",") : [],
    photo_url: `/api/photos/${String(row.photo_r2_key).split("/").map(encodeURIComponent).join("/")}`
  }));
  return jsonResponse(parts);
}
__name(searchParts, "searchParts");
async function intakePart(request, env, user) {
  const form = await request.formData();
  const file = form.get("file");
  const bucketId = text(form.get("bucket_id"), "bucket_id", 4, 4).toUpperCase();
  const name = text(form.get("name"), "name", 2, 120);
  const description = text(form.get("description"), "description", 3, 2e3);
  const quantity = positiveInteger(form.get("quantity"), "quantity");
  const tags = parseTags(form.get("tags"));
  if (!(file instanceof File) || file.type !== "image/jpeg")
    throw new HttpError(400, "photo-required");
  if (file.size > PHOTO_LIMIT_BYTES) throw new HttpError(413, "photo-too-large");
  const bucket = await env.DB.prepare("SELECT id FROM buckets WHERE id = ?").bind(bucketId).first();
  if (!bucket) throw new HttpError(400, "invalid-bucket-id");
  const bytes = await file.arrayBuffer();
  const partId = crypto.randomUUID();
  const photoKey = `parts/${await sha256Hex(bytes)}-${partId}.jpg`;
  await env.PHOTOS.put(photoKey, bytes, { httpMetadata: { contentType: "image/jpeg" } });
  try {
    const statements = [
      env.DB.prepare("INSERT INTO parts (id, bucket_id, name, description, photo_r2_key, quantity, created_by) VALUES (?, ?, ?, ?, ?, ?, ?)").bind(partId, bucketId, name, description, photoKey, quantity, user),
      logStatement(env.DB, partId, "PART", "CREATE", { bucket_id: bucketId, quantity }, user),
      ...tagInsertStatements(env.DB, tags),
      ...partTagInsertStatements(env.DB, partId, tags)
    ];
    await env.DB.batch(statements);
  } catch (error) {
    await queuePhotoCleanup(env, photoKey);
    throw error;
  }
  return jsonResponse({ success: true, part_id: partId }, 201);
}
__name(intakePart, "intakePart");
async function decrementPart(request, env, partId, user) {
  const body = await jsonBody(request);
  const count = positiveInteger(body.count, "count");
  const part = await env.DB.prepare("SELECT photo_r2_key FROM parts WHERE id = ?").bind(partId).first();
  if (!part) throw new HttpError(404, "part-not-found");
  const results = await env.DB.batch([
    env.DB.prepare("UPDATE parts SET quantity = quantity - ?, updated_at = unixepoch() WHERE id = ? AND quantity >= ?").bind(count, partId, count),
    env.DB.prepare(
      `INSERT INTO inventory_logs (entity_type, entity_id, action, details, user_id)
       SELECT 'PART', ?, 'DECREMENT', ?, ? WHERE changes() > 0`
    ).bind(partId, JSON.stringify({ count }), user),
    env.DB.prepare("INSERT OR IGNORE INTO photo_cleanup_queue (photo_r2_key) SELECT photo_r2_key FROM parts WHERE id = ? AND quantity = 0").bind(partId),
    env.DB.prepare("DELETE FROM parts WHERE id = ? AND quantity = 0").bind(partId)
  ]);
  if (!results[0]?.meta?.changes) {
    const exists = await env.DB.prepare("SELECT id FROM parts WHERE id = ?").bind(partId).first();
    if (!exists) throw new HttpError(404, "part-not-found");
    throw new HttpError(409, "decrement-exceeds-quantity");
  }
  const remaining = await env.DB.prepare("SELECT quantity FROM parts WHERE id = ?").bind(partId).first();
  if (!remaining) await retryPhotoCleanup(env);
  return jsonResponse({ success: true, remaining: remaining?.quantity ?? 0, deleted: !remaining });
}
__name(decrementPart, "decrementPart");
async function updatePart(request, env, partId, user) {
  const body = await jsonBody(request);
  const current = await env.DB.prepare("SELECT * FROM parts WHERE id = ?").bind(partId).first();
  if (!current) throw new HttpError(404, "part-not-found");
  const name = body.name === void 0 ? String(current.name) : text(body.name, "name", 2, 120);
  const description = body.description === void 0 ? String(current.description) : text(body.description, "description", 3, 2e3);
  const quantity = body.quantity === void 0 ? Number(current.quantity) : nonNegativeInteger(body.quantity, "quantity");
  const bucketId = body.bucket_id === void 0 ? String(current.bucket_id) : text(body.bucket_id, "bucket_id", 4, 4).toUpperCase();
  const tags = body.tags === void 0 ? null : parseTags(body.tags);
  const bucket = await env.DB.prepare("SELECT id FROM buckets WHERE id = ?").bind(bucketId).first();
  if (!bucket) throw new HttpError(400, "invalid-bucket-id");
  const statements = [
    env.DB.prepare("UPDATE parts SET name = ?, description = ?, quantity = ?, bucket_id = ?, updated_at = unixepoch() WHERE id = ? AND EXISTS (SELECT 1 FROM parts WHERE id = ?)").bind(name, description, quantity, bucketId, partId, partId),
    env.DB.prepare(
      `INSERT INTO inventory_logs (entity_type, entity_id, action, details, user_id)
       SELECT 'PART', ?, ?, ?, ? WHERE changes() > 0`
    ).bind(partId, quantity === 0 ? "DECREMENT" : "UPDATE_METADATA", JSON.stringify({ name, description, quantity, bucket_id: bucketId }), user)
  ];
  if (tags) statements.push(...tagInsertStatements(env.DB, tags));
  if (tags) statements.push(env.DB.prepare("DELETE FROM part_tags WHERE part_id = ?").bind(partId), ...partTagInsertStatements(env.DB, partId, tags));
  if (quantity === 0) {
    statements.push(
      env.DB.prepare("INSERT OR IGNORE INTO photo_cleanup_queue (photo_r2_key) SELECT photo_r2_key FROM parts WHERE id = ?").bind(partId),
      env.DB.prepare("DELETE FROM parts WHERE id = ?").bind(partId)
    );
  }
  const results = await env.DB.batch(statements);
  if (!results[0]?.meta?.changes) throw new HttpError(404, "part-not-found");
  if (quantity === 0) await retryPhotoCleanup(env);
  return jsonResponse({ success: true, ...quantity === 0 ? { deleted: true } : { part_id: partId } });
}
__name(updatePart, "updatePart");
async function deletePart(env, partId, user) {
  const results = await env.DB.batch([
    env.DB.prepare("INSERT OR IGNORE INTO photo_cleanup_queue (photo_r2_key) SELECT photo_r2_key FROM parts WHERE id = ?").bind(partId),
    env.DB.prepare("DELETE FROM parts WHERE id = ?").bind(partId),
    env.DB.prepare(
      `INSERT INTO inventory_logs (entity_type, entity_id, action, details, user_id)
       SELECT 'PART', ?, 'DELETE', '{}', ? WHERE changes() > 0`
    ).bind(partId, user)
  ]);
  if (!results[1]?.meta?.changes) throw new HttpError(404, "part-not-found");
  await retryPhotoCleanup(env);
  return jsonResponse({ success: true, deleted: true });
}
__name(deletePart, "deletePart");
async function getPhoto(env, key) {
  if (!key.startsWith("parts/") || key.includes("..")) throw new HttpError(400, "invalid-photo-key");
  const photo = await env.PHOTOS.get(key);
  if (!photo) throw new HttpError(404, "photo-not-found");
  return new Response(photo.body, {
    headers: {
      "Cache-Control": "private, max-age=300",
      "Content-Type": photo.httpMetadata?.contentType ?? "image/jpeg",
      "X-Content-Type-Options": "nosniff"
    }
  });
}
__name(getPhoto, "getPhoto");
async function retryPhotoCleanup(env) {
  const queued = await env.DB.prepare("SELECT photo_r2_key FROM photo_cleanup_queue ORDER BY queued_at LIMIT 100").all();
  for (const item of queued.results ?? []) {
    try {
      await env.PHOTOS.delete(item.photo_r2_key);
      await env.DB.prepare("DELETE FROM photo_cleanup_queue WHERE photo_r2_key = ?").bind(item.photo_r2_key).run();
    } catch (error) {
      console.error("R2 photo cleanup will be retried", error);
    }
  }
}
__name(retryPhotoCleanup, "retryPhotoCleanup");
async function queuePhotoCleanup(env, key) {
  await env.DB.prepare("INSERT OR IGNORE INTO photo_cleanup_queue (photo_r2_key) VALUES (?)").bind(key).run();
  await retryPhotoCleanup(env);
}
__name(queuePhotoCleanup, "queuePhotoCleanup");
function tagInsertStatements(db, tags) {
  return tags.map((label) => {
    const id = slug(label);
    return db.prepare("INSERT OR IGNORE INTO tags (id, label) VALUES (?, ?)").bind(id, label);
  });
}
__name(tagInsertStatements, "tagInsertStatements");
function partTagInsertStatements(db, partId, tags) {
  return tags.map((label) => db.prepare(
    "INSERT OR IGNORE INTO part_tags (part_id, tag_id) SELECT ?, ? WHERE EXISTS (SELECT 1 FROM parts WHERE id = ?)"
  ).bind(partId, slug(label), partId));
}
__name(partTagInsertStatements, "partTagInsertStatements");
function logStatement(db, entityId, entityType, action, details, user) {
  return db.prepare("INSERT INTO inventory_logs (entity_type, entity_id, action, details, user_id) VALUES (?, ?, ?, ?, ?)").bind(entityType, entityId, action, JSON.stringify(details), user);
}
__name(logStatement, "logStatement");
function parseTags(value) {
  let parsed = value;
  if (typeof value === "string") {
    try {
      parsed = JSON.parse(value);
    } catch {
      throw new HttpError(400, "tags-must-be-json-array");
    }
  }
  if (!Array.isArray(parsed) || parsed.some((tag) => typeof tag !== "string"))
    throw new HttpError(400, "tags-must-be-string-array");
  const tags = [...new Set(parsed.map((tag) => tag.trim()).filter(Boolean))];
  if (tags.length > TAG_LIMIT || tags.some((tag) => tag.length > 40))
    throw new HttpError(400, "invalid-tags");
  return tags;
}
__name(parseTags, "parseTags");
async function jsonBody(request) {
  try {
    const value = await request.json();
    if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error();
    return value;
  } catch {
    throw new HttpError(400, "invalid-json-body");
  }
}
__name(jsonBody, "jsonBody");
function text(value, field, min, max) {
  if (typeof value !== "string" || value.trim().length < min || value.trim().length > max)
    throw new HttpError(400, `invalid-${field}`);
  return value.trim();
}
__name(text, "text");
function optionalText(value, max) {
  if (value === void 0 || value === null || value === "") return null;
  if (typeof value !== "string" || value.trim().length > max) throw new HttpError(400, "invalid-description");
  return value.trim() || null;
}
__name(optionalText, "optionalText");
function positiveInteger(value, field) {
  const number = typeof value === "number" ? value : Number(value);
  if (!Number.isSafeInteger(number) || number < 1) throw new HttpError(400, `invalid-${field}`);
  return number;
}
__name(positiveInteger, "positiveInteger");
function nonNegativeInteger(value, field) {
  const number = typeof value === "number" ? value : Number(value);
  if (!Number.isSafeInteger(number) || number < 0) throw new HttpError(400, `invalid-${field}`);
  return number;
}
__name(nonNegativeInteger, "nonNegativeInteger");
function slug(value) {
  return value.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "tag";
}
__name(slug, "slug");
function placeholders(count) {
  return Array.from({ length: count }, () => "?").join(", ");
}
__name(placeholders, "placeholders");
async function sha256Hex(bytes) {
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (value) => value.toString(16).padStart(2, "0")).join("");
}
__name(sha256Hex, "sha256Hex");
function isConstraintError(error) {
  return error instanceof Error && /constraint|unique/i.test(error.message);
}
__name(isConstraintError, "isConstraintError");
function jsonResponse(value, status = 200) {
  return new Response(JSON.stringify(value), { status, headers: jsonHeaders });
}
__name(jsonResponse, "jsonResponse");
var HttpError = class extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
  status;
  static {
    __name(this, "HttpError");
  }
};
async function listExampleSqlCrud(db) {
  const { results } = await db.prepare(
    "SELECT id, title, notes, created_by, created_at, updated_at FROM example_sql_crud ORDER BY updated_at DESC, created_at DESC"
  ).all();
  return jsonResponse(results ?? []);
}
__name(listExampleSqlCrud, "listExampleSqlCrud");
async function createExampleSqlCrud(request, db, identity) {
  const body = await jsonBody(request);
  const title = text(body.title, "title", 1, 120);
  const notes = optionalText(body.notes, 500) ?? "";
  const id = crypto.randomUUID();
  const now = Math.floor(Date.now() / 1e3);
  await db.prepare(
    "INSERT INTO example_sql_crud (id, title, notes, created_by, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)"
  ).bind(id, title, notes, identity, now, now).run();
  return jsonResponse({ id, title, notes, created_by: identity, created_at: now, updated_at: now }, 201);
}
__name(createExampleSqlCrud, "createExampleSqlCrud");
async function updateExampleSqlCrud(request, db, id) {
  const body = await jsonBody(request);
  const title = text(body.title, "title", 1, 120);
  const notes = optionalText(body.notes, 500) ?? "";
  const updatedAt = Math.floor(Date.now() / 1e3);
  const result = await db.prepare("UPDATE example_sql_crud SET title = ?, notes = ?, updated_at = ? WHERE id = ?").bind(title, notes, updatedAt, id).run();
  if (!result.meta?.changes) throw new HttpError(404, "example-sql-crud-not-found");
  const updated = await db.prepare("SELECT id, title, notes, created_by, created_at, updated_at FROM example_sql_crud WHERE id = ?").bind(id).first();
  return jsonResponse(updated);
}
__name(updateExampleSqlCrud, "updateExampleSqlCrud");
async function deleteExampleSqlCrud(db, id) {
  const result = await db.prepare("DELETE FROM example_sql_crud WHERE id = ?").bind(id).run();
  if (!result.meta?.changes) throw new HttpError(404, "example-sql-crud-not-found");
  return jsonResponse({ success: true, deleted: true });
}
__name(deleteExampleSqlCrud, "deleteExampleSqlCrud");
var EXAMPLE_KV_PREFIX = "item:";
function requireExampleKv(kv) {
  if (!kv) throw new HttpError(503, "example-kv-not-configured");
  return kv;
}
__name(requireExampleKv, "requireExampleKv");
async function listExampleKvCrud(kv) {
  const store = requireExampleKv(kv);
  const { keys } = await store.list({ prefix: EXAMPLE_KV_PREFIX });
  const records = await Promise.all(
    keys.map((entry) => store.get(entry.name, "json"))
  );
  const items = records.filter((record) => record !== null).sort((a, b) => b.updated_at - a.updated_at || b.created_at - a.created_at);
  return jsonResponse(items);
}
__name(listExampleKvCrud, "listExampleKvCrud");
async function createExampleKvCrud(request, kv, identity) {
  const store = requireExampleKv(kv);
  const body = await jsonBody(request);
  const title = text(body.title, "title", 1, 120);
  const notes = optionalText(body.notes, 500) ?? "";
  const id = crypto.randomUUID();
  const now = Math.floor(Date.now() / 1e3);
  const record = {
    id,
    title,
    notes,
    created_by: identity,
    created_at: now,
    updated_at: now
  };
  await store.put(`${EXAMPLE_KV_PREFIX}${id}`, JSON.stringify(record));
  return jsonResponse(record, 201);
}
__name(createExampleKvCrud, "createExampleKvCrud");
async function updateExampleKvCrud(request, kv, id) {
  const store = requireExampleKv(kv);
  const existing = await store.get(`${EXAMPLE_KV_PREFIX}${id}`, "json");
  if (!existing) throw new HttpError(404, "example-kv-crud-not-found");
  const body = await jsonBody(request);
  const title = text(body.title, "title", 1, 120);
  const notes = optionalText(body.notes, 500) ?? "";
  const updated = {
    ...existing,
    title,
    notes,
    updated_at: Math.floor(Date.now() / 1e3)
  };
  await store.put(`${EXAMPLE_KV_PREFIX}${id}`, JSON.stringify(updated));
  return jsonResponse(updated);
}
__name(updateExampleKvCrud, "updateExampleKvCrud");
async function deleteExampleKvCrud(kv, id) {
  const store = requireExampleKv(kv);
  const existing = await store.get(`${EXAMPLE_KV_PREFIX}${id}`, "json");
  if (!existing) throw new HttpError(404, "example-kv-crud-not-found");
  await store.delete(`${EXAMPLE_KV_PREFIX}${id}`);
  return jsonResponse({ success: true, deleted: true });
}
__name(deleteExampleKvCrud, "deleteExampleKvCrud");
var EXAMPLE_STORAGE_PREFIX = "example-storage/";
function storageBlobUrl(key) {
  return `/api/example-storage-crd/blob/${encodeURIComponent(key)}`;
}
__name(storageBlobUrl, "storageBlobUrl");
function sanitizeFileName(name) {
  return name.replace(/[^a-zA-Z0-9._-]+/g, "-").replace(/^-|-$/g, "").slice(0, 80) || "blob";
}
__name(sanitizeFileName, "sanitizeFileName");
async function listExampleStorageCrd(photos) {
  if (!photos.list) return jsonResponse([]);
  const listed = await photos.list({
    prefix: EXAMPLE_STORAGE_PREFIX,
    include: ["httpMetadata", "customMetadata"]
  });
  const items = listed.objects.map((entry) => {
    const fileName = entry.customMetadata?.fileName ?? entry.key.slice(EXAMPLE_STORAGE_PREFIX.length).replace(/^[0-9a-f-]+-/, "");
    return {
      key: entry.key,
      fileName,
      contentType: entry.httpMetadata?.contentType ?? "application/octet-stream",
      size: entry.size,
      uploadedAt: entry.uploaded ? Math.floor(entry.uploaded.getTime() / 1e3) : 0,
      downloadUrl: storageBlobUrl(entry.key)
    };
  }).sort((a, b) => b.uploadedAt - a.uploadedAt);
  return jsonResponse(items);
}
__name(listExampleStorageCrd, "listExampleStorageCrd");
async function createExampleStorageCrd(request, photos) {
  const form = await request.formData();
  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0) throw new HttpError(400, "file-required");
  if (file.size > PHOTO_LIMIT_BYTES) throw new HttpError(413, "file-too-large");
  const safeName = sanitizeFileName(file.name);
  const key = `${EXAMPLE_STORAGE_PREFIX}${crypto.randomUUID()}-${safeName}`;
  const contentType = file.type || "application/octet-stream";
  const uploadedAt = Math.floor(Date.now() / 1e3);
  await photos.put(key, await file.arrayBuffer(), {
    httpMetadata: { contentType },
    customMetadata: { fileName: file.name }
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
        downloadUrl
      }
    },
    201
  );
}
__name(createExampleStorageCrd, "createExampleStorageCrd");
async function getExampleStorageBlob(photos, key) {
  if (!key.startsWith(EXAMPLE_STORAGE_PREFIX)) {
    throw new HttpError(400, "invalid-storage-key");
  }
  const object = await photos.get(key);
  if (!object) throw new HttpError(404, "storage-blob-not-found");
  const fileName = object.customMetadata?.fileName ?? sanitizeFileName(key.slice(EXAMPLE_STORAGE_PREFIX.length));
  return new Response(object.body, {
    status: 200,
    headers: {
      "Cache-Control": "private, max-age=60",
      "Content-Type": object.httpMetadata?.contentType ?? "application/octet-stream",
      "Content-Disposition": `inline; filename="${fileName.replace(/"/g, "")}"`,
      "X-Content-Type-Options": "nosniff"
    }
  });
}
__name(getExampleStorageBlob, "getExampleStorageBlob");
async function deleteExampleStorageCrd(photos, key) {
  if (!key.startsWith(EXAMPLE_STORAGE_PREFIX)) {
    throw new HttpError(400, "invalid-storage-key");
  }
  await photos.delete(key);
  return jsonResponse({ success: true, deleted: true });
}
__name(deleteExampleStorageCrd, "deleteExampleStorageCrd");

// ../../../node_modules/.pnpm/wrangler@4.128.0/node_modules/wrangler/templates/middleware/middleware-ensure-req-body-drained.ts
var drainBody = /* @__PURE__ */ __name(async (request, env, _ctx, middlewareCtx) => {
  try {
    return await middlewareCtx.next(request, env);
  } finally {
    try {
      if (request.body !== null && !request.bodyUsed) {
        const reader = request.body.getReader();
        while (!(await reader.read()).done) {
        }
      }
    } catch (e) {
      console.error("Failed to drain the unused request body.", e);
    }
  }
}, "drainBody");
var middleware_ensure_req_body_drained_default = drainBody;

// ../../../node_modules/.pnpm/wrangler@4.128.0/node_modules/wrangler/templates/middleware/middleware-miniflare3-json-error.ts
function reduceError(e) {
  return {
    name: e?.name,
    message: e?.message ?? String(e),
    stack: e?.stack,
    cause: e?.cause === void 0 ? void 0 : reduceError(e.cause)
  };
}
__name(reduceError, "reduceError");
var jsonError = /* @__PURE__ */ __name(async (request, env, _ctx, middlewareCtx) => {
  try {
    return await middlewareCtx.next(request, env);
  } catch (e) {
    const error = reduceError(e);
    const body = JSON.stringify(error);
    const headers = {
      "Content-Type": "application/json",
      "MF-Experimental-Error-Stack": "true"
    };
    const encoded = encodeURIComponent(body);
    if (encoded.length <= 8192) {
      headers["MF-Experimental-Error-Stack-Payload"] = encoded;
    }
    return new Response(body, { status: 500, headers });
  }
}, "jsonError");
var middleware_miniflare3_json_error_default = jsonError;

// .wrangler/tmp/bundle-05aLmH/middleware-insertion-facade.js
var __INTERNAL_WRANGLER_MIDDLEWARE__ = [
  middleware_ensure_req_body_drained_default,
  middleware_miniflare3_json_error_default
];
var middleware_insertion_facade_default = worker_default;

// ../../../node_modules/.pnpm/wrangler@4.128.0/node_modules/wrangler/templates/middleware/common.ts
var __facade_middleware__ = [];
function __facade_register__(...args) {
  __facade_middleware__.push(...args.flat());
}
__name(__facade_register__, "__facade_register__");
function __facade_invokeChain__(request, env, ctx, dispatch, middlewareChain) {
  const [head, ...tail] = middlewareChain;
  const middlewareCtx = {
    dispatch,
    next(newRequest, newEnv) {
      return __facade_invokeChain__(newRequest, newEnv, ctx, dispatch, tail);
    }
  };
  return head(request, env, ctx, middlewareCtx);
}
__name(__facade_invokeChain__, "__facade_invokeChain__");
function __facade_invoke__(request, env, ctx, dispatch, finalMiddleware) {
  return __facade_invokeChain__(request, env, ctx, dispatch, [
    ...__facade_middleware__,
    finalMiddleware
  ]);
}
__name(__facade_invoke__, "__facade_invoke__");

// .wrangler/tmp/bundle-05aLmH/middleware-loader.entry.ts
var __Facade_ScheduledController__ = class ___Facade_ScheduledController__ {
  constructor(scheduledTime, cron, noRetry) {
    this.scheduledTime = scheduledTime;
    this.cron = cron;
    this.#noRetry = noRetry;
  }
  scheduledTime;
  cron;
  static {
    __name(this, "__Facade_ScheduledController__");
  }
  #noRetry;
  noRetry() {
    if (!(this instanceof ___Facade_ScheduledController__)) {
      throw new TypeError("Illegal invocation");
    }
    this.#noRetry();
  }
};
function wrapExportedHandler(worker) {
  if (__INTERNAL_WRANGLER_MIDDLEWARE__ === void 0 || __INTERNAL_WRANGLER_MIDDLEWARE__.length === 0) {
    return worker;
  }
  for (const middleware of __INTERNAL_WRANGLER_MIDDLEWARE__) {
    __facade_register__(middleware);
  }
  const fetchDispatcher = /* @__PURE__ */ __name(function(request, env, ctx) {
    if (worker.fetch === void 0) {
      throw new Error("Handler does not export a fetch() function.");
    }
    return worker.fetch(request, env, ctx);
  }, "fetchDispatcher");
  return {
    ...worker,
    fetch(request, env, ctx) {
      const dispatcher = /* @__PURE__ */ __name(function(type, init) {
        if (type === "scheduled" && worker.scheduled !== void 0) {
          const controller = new __Facade_ScheduledController__(
            Date.now(),
            init.cron ?? "",
            () => {
            }
          );
          return worker.scheduled(controller, env, ctx);
        }
      }, "dispatcher");
      return __facade_invoke__(request, env, ctx, dispatcher, fetchDispatcher);
    }
  };
}
__name(wrapExportedHandler, "wrapExportedHandler");
function wrapWorkerEntrypoint(klass) {
  if (__INTERNAL_WRANGLER_MIDDLEWARE__ === void 0 || __INTERNAL_WRANGLER_MIDDLEWARE__.length === 0) {
    return klass;
  }
  for (const middleware of __INTERNAL_WRANGLER_MIDDLEWARE__) {
    __facade_register__(middleware);
  }
  return class extends klass {
    #fetchDispatcher = /* @__PURE__ */ __name((request, env, ctx) => {
      this.env = env;
      this.ctx = ctx;
      if (super.fetch === void 0) {
        throw new Error("Entrypoint class does not define a fetch() function.");
      }
      return super.fetch(request);
    }, "#fetchDispatcher");
    #dispatcher = /* @__PURE__ */ __name((type, init) => {
      if (type === "scheduled" && super.scheduled !== void 0) {
        const controller = new __Facade_ScheduledController__(
          Date.now(),
          init.cron ?? "",
          () => {
          }
        );
        return super.scheduled(controller);
      }
    }, "#dispatcher");
    fetch(request) {
      return __facade_invoke__(
        request,
        this.env,
        this.ctx,
        this.#dispatcher,
        this.#fetchDispatcher
      );
    }
  };
}
__name(wrapWorkerEntrypoint, "wrapWorkerEntrypoint");
var WRAPPED_ENTRY;
if (typeof middleware_insertion_facade_default === "object") {
  WRAPPED_ENTRY = wrapExportedHandler(middleware_insertion_facade_default);
} else if (typeof middleware_insertion_facade_default === "function") {
  WRAPPED_ENTRY = wrapWorkerEntrypoint(middleware_insertion_facade_default);
}
var middleware_loader_entry_default = WRAPPED_ENTRY;
export {
  __INTERNAL_WRANGLER_MIDDLEWARE__,
  middleware_loader_entry_default as default,
  generateBucketCode,
  handleRequest
};
//# sourceMappingURL=worker.js.map
