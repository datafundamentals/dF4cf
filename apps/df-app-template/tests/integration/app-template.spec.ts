import {expect, test} from 'playwright/test';

test('loads behind Access and submits multi-tag search filters', async ({page}) => {
  const partSearches: URL[] = [];
  await page.addInitScript(() => {
    sessionStorage.setItem('df-bucket-locator-active-bucket', 'ABCD');
  });
  await page.route('**/cf-auth/_protected/whoami', async (route) => {
    await route.fulfill({json: {email: 'owner@example.com', sub: 'owner-1', name: 'Owner'}});
  });
  await page.route('**/api/locations', async (route) => {
    await route.fulfill({json: [{id: 'location-1', name: 'Workshop', description: null, bucket_count: 1}]});
  });
  await page.route('**/api/buckets', async (route) => {
    await route.fulfill({json: [{id: 'ABCD', location_id: 'location-1', location_name: 'Workshop', part_count: 0}]});
  });
  await page.route('**/api/tags', async (route) => {
    await route.fulfill({json: [{id: 'paint', label: 'paint', count: 0}, {id: 'remove', label: 'remove', count: 0}]});
  });
  await page.route(/\/api\/example-sql-crud(\/|$)/, async (route) => {
    await route.fulfill({json: []});
  });
  await page.route(/\/api\/example-kv-crud(\/|$)/, async (route) => {
    await route.fulfill({json: []});
  });
  await page.route(/\/api\/example-storage-crd(\/|$)/, async (route) => {
    await route.fulfill({json: []});
  });
  await page.route('**/api/parts**', async (route) => {
    partSearches.push(new URL(route.request().url()));
    await route.fulfill({json: [
      {id: 'part-1', created_by: 'owner@example.com', name: 'Anchor', description: 'Steel anchor', quantity: 3, bucket_id: 'ABCD', location_name: 'Workshop', tags: ['hardware'], photo_url: '/photo-1'},
      {id: 'part-2', created_by: 'owner@example.com', name: 'Bolt', description: 'Short bolt', quantity: 8, bucket_id: 'ABCD', location_name: 'Workshop', tags: ['hardware'], photo_url: '/photo-2'},
    ]});
  });

  await page.goto('/');
  await expect(page.getByRole('heading', {name: 'App Template'})).toBeVisible();
  await expect(page.getByText('Location:', {exact: false})).toContainText('Workshop');
  await expect(page.getByRole('table')).toBeVisible();
  await expect(page.getByRole('row').nth(1)).toContainText('owner@example.com');
  await expect(page.getByRole('row').nth(1)).toContainText('Anchor');
  await expect(page.getByRole('row').nth(2)).toContainText('Bolt');

  const tagFilters = page.getByLabel('Filter by tags');
  await tagFilters.getByRole('button', {name: 'paint', exact: true}).click();
  await tagFilters.getByRole('button', {name: 'remove', exact: true}).click();
  await expect.poll(() => partSearches.at(-1)?.searchParams.getAll('tag')).toEqual(['paint', 'remove']);

  const myBucketsSwitch = page.getByRole('switch', {name: 'Show only buckets I created'});
  await myBucketsSwitch.click();
  await expect.poll(() => partSearches.at(-1)?.searchParams.get('my_buckets')).toBe('true');

  await page.setViewportSize({width: 390, height: 844});
  await expect(page.getByRole('heading', {name: 'App Template'})).toBeVisible();
  const dimensions = await page.evaluate(() => ({
    documentWidth: document.documentElement.scrollWidth,
    viewportWidth: document.documentElement.clientWidth,
  }));
  expect(dimensions.documentWidth).toBeLessThanOrEqual(dimensions.viewportWidth);
});

test('accepts a desktop image drop for part intake', async ({page}) => {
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
    await route.fulfill({json: []});
  });
  await page.route('**/api/locations', async (route) => { await route.fulfill({json: []}); });
  await page.route('**/api/buckets', async (route) => { await route.fulfill({json: []}); });
  await page.route('**/api/tags', async (route) => { await route.fulfill({json: []}); });
  await page.route(/\/api\/example-sql-crud(\/|$)/, async (route) => { await route.fulfill({json: []}); });
  await page.route('**/api/parts**', async (route) => { await route.fulfill({json: []}); });

  await page.goto('/');
  await page.getByRole('heading', {name: 'App Template'}).waitFor();
  await page.locator('bucket-intake-panel').evaluate((panel) => {
    const target = panel.shadowRoot?.querySelector('.capture');
    if (!target) throw new Error('Photo drop target was not rendered');
    const canvas = document.createElement('canvas');
    canvas.width = 2;
    canvas.height = 2;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Canvas was unavailable');
    context.fillStyle = '#174c3d';
    context.fillRect(0, 0, 2, 2);
    const bytes = Uint8Array.from(atob(canvas.toDataURL('image/png').split(',')[1]), (char) => char.charCodeAt(0));
    const transfer = new DataTransfer();
    transfer.items.add(new File([bytes], 'part.png', {type: 'image/png'}));
    target.dispatchEvent(new DragEvent('dragover', {bubbles: true, cancelable: true, dataTransfer: transfer}));
    target.dispatchEvent(new DragEvent('drop', {bubbles: true, cancelable: true, dataTransfer: transfer}));
  });
  await expect(page.locator('bucket-intake-panel').locator('img[alt="Part photo preview"]')).toBeVisible();
});

test('edits storage records, manages tags, blocks unsafe deletes, and deletes a part', async ({page}) => {
  let locationName = 'Workshop';
  let bucketDescription = 'Initial description';
  let tagLabel = 'hardware';
  const tags = [{id: 'hardware', label: tagLabel, count: 1}];
  let parts = [{id: 'part-1', created_by: 'owner@example.com', name: 'Anchor', description: 'Steel anchor', quantity: 3, bucket_id: 'ABCD', location_name: locationName, tags: [tagLabel], photo_url: '/photo-1'}];
  const calls: string[] = [];
  page.on('dialog', (dialog) => dialog.accept());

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
    await route.fulfill({json: []});
  });
  await page.route('**/api/locations', async (route) => {
    if (route.request().method() === 'GET') {
      await route.fulfill({json: [{id: 'location-1', name: locationName, description: null, bucket_count: 1}]});
    } else {
      calls.push(`locations ${route.request().method()}`);
      await route.fulfill({status: 201, json: {id: 'location-2', name: 'Second'}});
    }
  });
  await page.route('**/api/locations/**', async (route) => {
    calls.push(`location ${route.request().method()}`);
    if (route.request().method() === 'PATCH') {
      locationName = (await route.request().postDataJSON()).name;
      await route.fulfill({json: {success: true, id: 'location-1', name: locationName}});
    } else {
      await route.fulfill({json: {success: true, deleted: true}});
    }
  });
  await page.route('**/api/buckets', async (route) => {
    if (route.request().method() === 'GET') {
      await route.fulfill({json: [{id: 'ABCD', location_id: 'location-1', location_name: locationName, description: bucketDescription, part_count: parts.length}]});
    } else {
      await route.fulfill({status: 201, json: {success: true, bucket_id: 'WXYZ', location_name: locationName}});
    }
  });
  await page.route('**/api/buckets/**', async (route) => {
    calls.push(`bucket ${route.request().method()}`);
    if (route.request().method() === 'PATCH') {
      bucketDescription = (await route.request().postDataJSON()).description;
      await route.fulfill({json: {success: true, bucket_id: 'ABCD', new_location: locationName}});
    } else {
      await route.fulfill({json: {success: true, deleted: true}});
    }
  });
  await page.route('**/api/tags', async (route) => {
    if (route.request().method() === 'POST') {
      const label = (await route.request().postDataJSON()).label as string;
      calls.push('tag POST');
      tags.push({id: label.toLowerCase(), label, count: 0});
      await route.fulfill({status: 201, json: {success: true, id: label.toLowerCase(), label}});
      return;
    }
    await route.fulfill({json: tags});
  });
  await page.route('**/api/tags/**', async (route) => {
    calls.push(`tag ${route.request().method()}`);
    if (route.request().method() === 'PATCH') {
      tagLabel = (await route.request().postDataJSON()).label;
      tags[0].label = tagLabel;
      await route.fulfill({json: {success: true, id: 'hardware', label: tagLabel}});
    } else {
      await route.fulfill({json: {success: true, deleted: true}});
    }
  });
  await page.route('**/api/parts**', async (route) => {
    await route.fulfill({json: parts});
  });
  await page.route('**/api/parts/part-1', async (route) => {
    const method = route.request().method();
    calls.push(`part ${method}`);
    if (method === 'PATCH') {
      const update = await route.request().postDataJSON();
      parts = parts.map((part) => ({...part, name: update.name, description: update.description, quantity: update.quantity}));
      await route.fulfill({json: {success: true, part_id: 'part-1'}});
      return;
    }
    if (method === 'DELETE') {
      parts = [];
      await route.fulfill({json: {success: true, deleted: true}});
      return;
    }
    await route.continue();
  });

  await page.goto('/');
  const manager = page.locator('bucket-record-manager');
  await expect(page.getByRole('table')).toBeVisible();
  const locationRecord = manager.locator('.record').filter({hasText: 'Workshop'}).first();
  await locationRecord.getByRole('button', {name: 'Edit', exact: true}).click();
  await manager.getByLabel('Location name').fill('Repair Room');
  await manager.getByRole('button', {name: 'Save location'}).click();
  await expect.poll(() => calls).toContain('location PATCH');

  const bucketRecord = manager.locator('.record').filter({hasText: 'ABCD'}).first();
  await bucketRecord.getByRole('button', {name: 'Edit', exact: true}).click();
  await manager.getByLabel('Bucket description').fill('Sorted fasteners');
  await manager.getByRole('button', {name: 'Save bucket'}).click();
  await expect.poll(() => calls).toContain('bucket PATCH');
  await expect(bucketRecord.getByRole('button', {name: 'Delete', exact: true})).toBeDisabled();
  await expect(manager.locator('.record').filter({hasText: 'Repair Room'}).first().getByRole('button', {name: 'Delete', exact: true})).toBeDisabled();

  const tagRecord = manager.locator('.record').filter({hasText: 'hardware'}).first();
  await tagRecord.getByRole('button', {name: 'Edit', exact: true}).click();
  await manager.getByLabel('Tag label').fill('tools');
  await manager.getByRole('button', {name: 'Save tag'}).click();
  await expect.poll(() => calls).toContain('tag PATCH');
  await manager.getByRole('button', {name: 'New tag'}).click();
  await manager.getByLabel('Tag label').fill('spare');
  await manager.getByRole('button', {name: 'Create tag'}).click();
  await expect.poll(() => calls).toContain('tag POST');

  await page.getByRole('button', {name: 'Edit Anchor', exact: true}).click();
  const editor = page.locator('part-edit-dialog');
  await editor.getByLabel('Part name').fill('Anchor corrected');
  await editor.getByRole('button', {name: 'Save changes'}).click();
  await expect.poll(() => calls).toContain('part PATCH');
  await expect(page.getByText('Anchor corrected')).toBeVisible();

  await page.getByRole('button', {name: 'Delete Anchor corrected', exact: true}).click();
  await expect.poll(() => calls).toContain('part DELETE');
  await expect(page.getByText('No parts match these filters.')).toBeVisible();
});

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
  await page.route(/\/api\/example-sql-crud(\/|$)/, async (route) => {
    await route.fulfill({json: []});
  });
  await page.route(/\/api\/example-kv-crud(\/|$)/, async (route) => {
    await route.fulfill({json: []});
  });
  await page.route(/\/api\/example-storage-crd(\/|$)/, async (route) => {
    await route.fulfill({json: []});
  });
  await page.route('**/api/locations', async (route) => { await route.fulfill({json: []}); });
  await page.route('**/api/buckets', async (route) => { await route.fulfill({json: []}); });
  await page.route('**/api/tags', async (route) => { await route.fulfill({json: []}); });
  await page.route('**/api/parts**', async (route) => { await route.fulfill({json: []}); });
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

  await page.goto('/');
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
  await page.route('**/api/locations', async (route) => { await route.fulfill({json: []}); });
  await page.route('**/api/buckets', async (route) => { await route.fulfill({json: []}); });
  await page.route('**/api/tags', async (route) => { await route.fulfill({json: []}); });
  await page.route('**/api/parts**', async (route) => { await route.fulfill({json: []}); });
  await page.route(/\/api\/example-sql-crud(\/|$)/, async (route) => {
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

  await page.goto('/');
  const sqlCrud = page.locator('df-example-sql-crud');
  const kvCrud = page.locator('df-example-kv-crud');
  const workspace = page.locator('df-app-template .workspace');
  await expect(kvCrud.getByRole('heading', {name: 'myExampleKV_CRUD'})).toBeVisible();
  await expect(kvCrud.getByText('Existing KV Item')).toBeVisible();

  const sqlBox = await sqlCrud.boundingBox();
  const kvBox = await kvCrud.boundingBox();
  const workspaceBox = await workspace.boundingBox();
  expect(sqlBox && kvBox && workspaceBox).toBeTruthy();
  expect(kvBox!.y).toBeGreaterThan(sqlBox!.y);
  expect(workspaceBox!.y).toBeGreaterThan(kvBox!.y);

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
  await page.route('**/api/locations', async (route) => { await route.fulfill({json: []}); });
  await page.route('**/api/buckets', async (route) => { await route.fulfill({json: []}); });
  await page.route('**/api/tags', async (route) => { await route.fulfill({json: []}); });
  await page.route('**/api/parts**', async (route) => { await route.fulfill({json: []}); });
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

  await page.goto('/');
  const kvCrud = page.locator('df-example-kv-crud');
  const storageCrd = page.locator('df-example-storage-crd');
  const workspace = page.locator('df-app-template .workspace');

  await expect(storageCrd.getByRole('heading', {name: 'myExampleStorage_CRD'})).toBeVisible();
  await expect(storageCrd.getByText('seeded.png')).toBeVisible();
  await expect(storageCrd.locator('img[alt="seeded.png"]')).toBeVisible();
  await expect(storageCrd.locator('df-example-storage-crd-list').getByRole('button', {name: 'Edit'})).toHaveCount(0);

  const kvBox = await kvCrud.boundingBox();
  const storageBox = await storageCrd.boundingBox();
  const workspaceBox = await workspace.boundingBox();
  expect(kvBox && storageBox && workspaceBox).toBeTruthy();
  expect(storageBox!.y).toBeGreaterThan(kvBox!.y);
  expect(workspaceBox!.y).toBeGreaterThan(storageBox!.y);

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