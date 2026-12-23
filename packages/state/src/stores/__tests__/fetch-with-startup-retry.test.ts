import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {createExampleSqlCrud, exampleSqlCrudState, loadExampleSqlCrud} from '../example-sql-crud.store';

const list = () => new Response('[]', {status: 200});
const unavailable = () => new Response(null, {status: 500});

describe('waiting for an API that is still starting', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('fetch', vi.fn());
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('asks for a list again until the API answers', async () => {
    vi.mocked(fetch).mockResolvedValueOnce(unavailable()).mockResolvedValueOnce(list());

    const done = loadExampleSqlCrud();
    await vi.runAllTimersAsync();
    await done;

    expect(exampleSqlCrudState.get().error).toBeNull();
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it('never repeats a request that creates', async () => {
    vi.mocked(fetch).mockResolvedValue(unavailable());

    const done = expect(createExampleSqlCrud({title: 'once', notes: ''})).rejects.toThrow('500');
    await vi.runAllTimersAsync();
    await done;

    expect(fetch).toHaveBeenCalledTimes(1);
  });
});
