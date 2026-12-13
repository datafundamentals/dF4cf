import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {
  clearExampleSqlCrudError,
  createExampleSqlCrud,
  deleteExampleSqlCrud,
  exampleSqlCrudState,
  loadExampleSqlCrud,
  updateExampleSqlCrud,
} from '../example-sql-crud.store.js';

describe('example-sql-crud.store', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('loads, creates, updates, and deletes SQL CRUD records', async () => {
    const row = {
      id: 'id-1',
      title: 'First note',
      notes: 'Stored in D1',
      created_by: 'owner@example.com',
      created_at: 100,
      updated_at: 100,
    };
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response(JSON.stringify([]), {status: 200}))
      .mockResolvedValueOnce(new Response(JSON.stringify(row), {status: 201}))
      .mockResolvedValueOnce(
        new Response(JSON.stringify({...row, title: 'Updated note'}), {status: 200})
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({success: true, deleted: true}), {status: 200})
      );
    vi.stubGlobal('fetch', fetchMock);

    await loadExampleSqlCrud();
    expect(exampleSqlCrudState.get().items).toEqual([]);
    expect(exampleSqlCrudState.get().loading).toBe(false);

    await createExampleSqlCrud({title: 'First note', notes: 'Stored in D1'});
    expect(exampleSqlCrudState.get().items).toEqual([row]);

    await updateExampleSqlCrud({
      id: 'id-1',
      title: 'Updated note',
      notes: 'Stored in D1',
    });
    expect(exampleSqlCrudState.get().items[0]?.title).toBe('Updated note');

    await deleteExampleSqlCrud('id-1');
    expect(exampleSqlCrudState.get().items).toEqual([]);
    expect(exampleSqlCrudState.get().error).toBeNull();
  });

  it('records API errors and allows clearing them', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValueOnce(
        new Response(JSON.stringify({error: 'invalid-title'}), {status: 400})
      )
    );

    await expect(
      createExampleSqlCrud({title: '', notes: ''})
    ).rejects.toThrow('invalid-title');
    expect(exampleSqlCrudState.get().error).toBe('invalid-title');
    expect(exampleSqlCrudState.get().saving).toBe(false);

    clearExampleSqlCrudError();
    expect(exampleSqlCrudState.get().error).toBeNull();
  });
});
