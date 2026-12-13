import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {
  clearExampleKvCrudError,
  createExampleKvCrud,
  deleteExampleKvCrud,
  exampleKvCrudState,
  loadExampleKvCrud,
  updateExampleKvCrud,
} from '../example-kv-crud.store.js';

describe('example-kv-crud.store', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('loads, creates, updates, and deletes KV CRUD records', async () => {
    const row = {
      id: 'kv-1',
      title: 'First KV entry',
      notes: 'Stored in KV',
      created_by: 'owner@example.com',
      created_at: 100,
      updated_at: 100,
    };
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response(JSON.stringify([]), {status: 200}))
      .mockResolvedValueOnce(new Response(JSON.stringify(row), {status: 201}))
      .mockResolvedValueOnce(
        new Response(JSON.stringify({...row, title: 'Updated KV entry'}), {status: 200})
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({success: true, deleted: true}), {status: 200})
      );
    vi.stubGlobal('fetch', fetchMock);

    await loadExampleKvCrud();
    expect(exampleKvCrudState.get().items).toEqual([]);
    expect(exampleKvCrudState.get().loading).toBe(false);

    await createExampleKvCrud({title: 'First KV entry', notes: 'Stored in KV'});
    expect(exampleKvCrudState.get().items).toEqual([row]);

    await updateExampleKvCrud({
      id: 'kv-1',
      title: 'Updated KV entry',
      notes: 'Stored in KV',
    });
    expect(exampleKvCrudState.get().items[0]?.title).toBe('Updated KV entry');

    await deleteExampleKvCrud('kv-1');
    expect(exampleKvCrudState.get().items).toEqual([]);
    expect(exampleKvCrudState.get().error).toBeNull();
  });

  it('records API errors and allows clearing them', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValueOnce(
        new Response(JSON.stringify({error: 'invalid-title'}), {status: 400})
      )
    );

    await expect(
      createExampleKvCrud({title: '', notes: ''})
    ).rejects.toThrow('invalid-title');
    expect(exampleKvCrudState.get().error).toBe('invalid-title');
    expect(exampleKvCrudState.get().saving).toBe(false);

    clearExampleKvCrudError();
    expect(exampleKvCrudState.get().error).toBeNull();
  });
});
