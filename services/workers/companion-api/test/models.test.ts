import {describe, expect, it, vi} from 'vitest';
import {CHECK_MODEL} from '../src/models';
import {handleRequest, type WorkerEnv} from '../src/worker';

const owner = {
  access: {getIdentity: vi.fn().mockResolvedValue({email: 'owner@example.com'})},
};

const check = (ai?: WorkerEnv['AI'], context = owner) =>
  handleRequest(
    new Request('https://example.com/api/models/check', {method: 'POST'}),
    {ALLOWED_USERS: 'owner@example.com', DB: {} as never, STORAGE: {} as never, AI: ai},
    context
  );

describe('model connection check', () => {
  it('calls the model through the default gateway and returns its reply', async () => {
    const run = vi.fn().mockResolvedValue({choices: [{message: {content: ' ready\n'}}]});
    const response = await check({run});

    expect(await response.json()).toEqual({model: CHECK_MODEL, reply: 'ready'});
    expect(run).toHaveBeenCalledWith(CHECK_MODEL, expect.anything(), {gateway: {id: 'default'}});
  });

  it('says when there is no binding, and when the call fails or returns nothing', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    expect((await check()).status).toBe(503);
    expect((await check({run: vi.fn().mockRejectedValue(new Error('no'))})).status).toBe(502);
    expect((await check({run: vi.fn().mockResolvedValue({})})).status).toBe(502);
    vi.restoreAllMocks();
  });

  it('spends nothing for someone who is not signed in', async () => {
    const run = vi.fn();
    const response = await check({run}, {} as never);

    expect(response.status).toBe(401);
    expect(run).not.toHaveBeenCalled();
  });
});
