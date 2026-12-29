import {expect, test, type Page} from 'playwright/test';

/** The app opens on the first tab, and the Examples tab is hidden from users. */
async function openExamples(page: Page): Promise<void> {
  await page.goto('/');
  const examples = page.locator('md-primary-tab', {hasText: 'Examples'});
  await examples.evaluate((tab) => tab.removeAttribute('hidden'));
  await examples.click();
}

test('supports myExampleSQL_CRUD create, read, update, and delete at top of view', async ({page}) => {
  let rows = [
    {
      id: 'row-1',
      title: 'Existing SQL Item',
      notes: 'Seeded note',
      created_by: 'owner@example.com',
      created_at: 100,
      updated_at: 100,
    },
  ];
  await page.route('**/cf-auth/_protected/whoami', async (route) => {
    await route.fulfill({json: {email: 'owner@example.com', sub: 'owner-1'}});
  });
  await page.route(/\/api\/example-kv-crud(\/|$)/, async (route) => {
    await route.fulfill({json: []});
  });
  await page.route(/\/api\/example-storage-crd(\/|$)/, async (route) => {
    await route.fulfill({json: []});
  });
  await page.route(/\/api\/example-sql-crud(\/|$)/, async (route) => {
    const method = route.request().method();
    if (method === 'GET') {
      await route.fulfill({json: rows});
      return;
    }
    if (method === 'POST') {
      const body = route.request().postDataJSON() as {title: string; notes: string};
      const created = {
        id: 'row-2',
        title: body.title,
        notes: body.notes,
        created_by: 'owner@example.com',
        created_at: 200,
        updated_at: 200,
      };
      rows = [created, ...rows];
      await route.fulfill({status: 201, json: created});
      return;
    }
    if (method === 'PATCH') {
      const body = route.request().postDataJSON() as {title: string; notes: string};
      const id = route.request().url().split('/').pop() ?? '';
      rows = rows.map((row) =>
        row.id === id ? {...row, title: body.title, notes: body.notes, updated_at: 300} : row
      );
      await route.fulfill({json: rows.find((row) => row.id === id)});
      return;
    }
    if (method === 'DELETE') {
      const id = route.request().url().split('/').pop() ?? '';
      rows = rows.filter((row) => row.id !== id);
      await route.fulfill({json: {success: true, deleted: true}});
      return;
    }
    await route.fulfill({status: 405, json: {error: 'method-not-allowed'}});
  });

  await openExamples(page);
  const crud = page.locator('df-example-sql-crud');
  await expect(crud.getByRole('heading', {name: 'myExampleSQL_CRUD'})).toBeVisible();
  await expect(crud.getByText('Existing SQL Item')).toBeVisible();

  await crud.getByLabel('Title').fill('New SQL Row');
  await crud.getByLabel('Notes').fill('Created via widget');
  await crud.getByRole('button', {name: 'Add SQL record'}).click();
  await expect(crud.getByText('New SQL Row')).toBeVisible();

  const newRow = crud.locator('li').filter({hasText: 'New SQL Row'});
  await newRow.getByRole('button', {name: 'Edit'}).click();
  await crud.getByLabel('Title').fill('Updated SQL Row');
  await crud.getByRole('button', {name: 'Save changes'}).click();
  await expect(crud.getByText('Updated SQL Row')).toBeVisible();

  const updatedRow = crud.locator('li').filter({hasText: 'Updated SQL Row'});
  await updatedRow.getByRole('button', {name: 'Delete'}).click();
  await expect(crud.getByText('Updated SQL Row')).toBeHidden();
});

test('supports myExampleKV_CRUD create, read, update, and delete below SQL CRUD', async ({page}) => {
  let rows = [
    {
      id: 'kv-1',
      title: 'Existing KV Item',
      notes: 'Seeded KV note',
      created_by: 'owner@example.com',
      created_at: 100,
      updated_at: 100,
    },
  ];
  await page.route('**/cf-auth/_protected/whoami', async (route) => {
    await route.fulfill({json: {email: 'owner@example.com', sub: 'owner-1'}});
  });
  await page.route(/\/api\/example-sql-crud(\/|$)/, async (route) => {
    await route.fulfill({json: []});
  });
  await page.route(/\/api\/example-storage-crd(\/|$)/, async (route) => {
    await route.fulfill({json: []});
  });
  await page.route(/\/api\/example-kv-crud(\/|$)/, async (route) => {
    const method = route.request().method();
    if (method === 'GET') {
      await route.fulfill({json: rows});
      return;
    }
    if (method === 'POST') {
      const body = route.request().postDataJSON() as {title: string; notes: string};
      const created = {
        id: 'kv-2',
        title: body.title,
        notes: body.notes,
        created_by: 'owner@example.com',
        created_at: 200,
        updated_at: 200,
      };
      rows = [created, ...rows];
      await route.fulfill({status: 201, json: created});
      return;
    }
    if (method === 'PATCH') {
      const body = route.request().postDataJSON() as {title: string; notes: string};
      const id = route.request().url().split('/').pop() ?? '';
      rows = rows.map((row) =>
        row.id === id ? {...row, title: body.title, notes: body.notes, updated_at: 300} : row
      );
      await route.fulfill({json: rows.find((row) => row.id === id)});
      return;
    }
    if (method === 'DELETE') {
      const id = route.request().url().split('/').pop() ?? '';
      rows = rows.filter((row) => row.id !== id);
      await route.fulfill({json: {success: true, deleted: true}});
      return;
    }
    await route.fulfill({status: 405, json: {error: 'method-not-allowed'}});
  });

  await openExamples(page);
  const sqlCrud = page.locator('df-example-sql-crud');
  const kvCrud = page.locator('df-example-kv-crud');
  await expect(kvCrud.getByRole('heading', {name: 'myExampleKV_CRUD'})).toBeVisible();
  await expect(kvCrud.getByText('Existing KV Item')).toBeVisible();

  const sqlBox = await sqlCrud.boundingBox();
  const kvBox = await kvCrud.boundingBox();
  expect(sqlBox && kvBox).toBeTruthy();
  expect(kvBox!.y).toBeGreaterThan(sqlBox!.y);

  await kvCrud.getByLabel('Title').fill('New KV Row');
  await kvCrud.getByLabel('Notes').fill('Created via KV widget');
  await kvCrud.getByRole('button', {name: 'Add KV record'}).click();
  await expect(kvCrud.getByText('New KV Row')).toBeVisible();

  const newRow = kvCrud.locator('li').filter({hasText: 'New KV Row'});
  await newRow.getByRole('button', {name: 'Edit'}).click();
  await kvCrud.getByLabel('Title').fill('Updated KV Row');
  await kvCrud.getByRole('button', {name: 'Save changes'}).click();
  await expect(kvCrud.getByText('Updated KV Row')).toBeVisible();

  const updatedRow = kvCrud.locator('li').filter({hasText: 'Updated KV Row'});
  await updatedRow.getByRole('button', {name: 'Delete'}).click();
  await expect(kvCrud.getByText('Updated KV Row')).toBeHidden();
});

test('supports myExampleStorage_CRD upload, retrieve, and delete via df-upload-link (no update)', async ({page}) => {
  const pngBytes = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAEklEQVR42mNk+M9QzwAEjDAGACcEAf8M4w2WAAAAAElFTkSuQmCC',
    'base64'
  );
  let blobs = [
    {
      key: 'example-storage/1-seeded.png',
      fileName: 'seeded.png',
      contentType: 'image/png',
      size: pngBytes.byteLength,
      uploadedAt: 100,
      downloadUrl: '/api/example-storage-crd/blob/example-storage%2F1-seeded.png',
    },
  ];
  await page.route('**/cf-auth/_protected/whoami', async (route) => {
    await route.fulfill({json: {email: 'owner@example.com', sub: 'owner-1'}});
  });
  await page.route(/\/api\/example-sql-crud(\/|$)/, async (route) => {
    await route.fulfill({json: []});
  });
  await page.route(/\/api\/example-kv-crud(\/|$)/, async (route) => {
    await route.fulfill({json: []});
  });
  await page.route(/\/api\/example-storage-crd(\/|$)/, async (route) => {
    const url = new URL(route.request().url());
    const method = route.request().method();
    if (url.pathname.startsWith('/api/example-storage-crd/blob/') && method === 'GET') {
      await route.fulfill({
        status: 200,
        contentType: 'image/png',
        body: pngBytes,
      });
      return;
    }
    if (method === 'GET') {
      await route.fulfill({json: blobs});
      return;
    }
    if (method === 'POST') {
      const created = {
        key: 'example-storage/2-uploaded.png',
        fileName: 'uploaded.png',
        contentType: 'image/png',
        size: pngBytes.byteLength,
        uploadedAt: 200,
        downloadUrl: '/api/example-storage-crd/blob/example-storage%2F2-uploaded.png',
      };
      blobs = [created, ...blobs];
      await route.fulfill({
        status: 201,
        json: {
          downloadUrl: created.downloadUrl,
          storagePath: created.key,
          record: created,
        },
      });
      return;
    }
    if (method === 'DELETE') {
      const key = decodeURIComponent(url.pathname.slice('/api/example-storage-crd/'.length));
      blobs = blobs.filter((blob) => blob.key !== key);
      await route.fulfill({json: {success: true, deleted: true}});
      return;
    }
    await route.fulfill({status: 405, json: {error: 'method-not-allowed'}});
  });

  await openExamples(page);
  const kvCrud = page.locator('df-example-kv-crud');
  const storageCrd = page.locator('df-example-storage-crd');

  await expect(storageCrd.getByRole('heading', {name: 'myExampleStorage_CRD'})).toBeVisible();
  await expect(storageCrd.getByText('seeded.png')).toBeVisible();
  await expect(storageCrd.locator('img[alt="seeded.png"]')).toBeVisible();
  await expect(storageCrd.locator('df-example-storage-crd-list').getByRole('button', {name: 'Edit'})).toHaveCount(0);

  const kvBox = await kvCrud.boundingBox();
  const storageBox = await storageCrd.boundingBox();
  expect(kvBox && storageBox).toBeTruthy();
  expect(storageBox!.y).toBeGreaterThan(kvBox!.y);

  const uploadLink = storageCrd.locator('df-upload-link');
  await uploadLink.locator('df-segmented-button').getByRole('radio').nth(1).click();
  await uploadLink.locator('input[type="file"]').setInputFiles({
    name: 'uploaded.png',
    mimeType: 'image/png',
    buffer: pngBytes,
  });

  const uploadedRow = storageCrd.locator('li').filter({hasText: 'uploaded.png'});
  await expect(uploadedRow).toBeVisible();
  await expect(uploadedRow.getByRole('link', {name: 'Download'})).toBeVisible();
  await uploadedRow.getByRole('button', {name: 'Delete'}).click();
  await expect(uploadedRow).toBeHidden();
});
