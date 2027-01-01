import {describe, expect, it} from 'vitest';
import {answerFor, app, firstFor} from './redesign-stand-in';

describe('drafting a workflow again', () => {
  it('drafts for an added intent, saves nothing, and saves on accept', async () => {
    let key = '';
    const made = await app(() => answerFor(key));
    const intent = await made.addIntent('Say when it is done.');
    key = `i-${intent.id.slice(0, 8)}`;
    const draft = await made.call('POST', '/api/workflow/proposal');
    expect(draft.status).toBe(200);
    expect(made.asked[0]).toContain(`ADDED: ${key}`);
    expect(draft.body.record.intents[key]).toEqual({id: intent.id, revision: 1, title: 'Say so'});
    expect((await made.call('GET', '/api/workflow')).body.latest.version).toBe(1);
    const saved = await made.call('PUT', '/api/workflow', draft.body.record);
    expect(saved.status).toBe(201);
    expect(saved.body.latest.record.tasks[1].microtasks).toHaveLength(2);
    expect(saved.body.latest.record.tasks[1]).not.toHaveProperty('entry');
  });

  it('designs a first workflow, which saves once accepted', async () => {
    let key = '';
    const made = await app(() => firstFor(key), true);
    expect((await made.call('POST', '/api/workflow/proposal')).body.error).toBe('no-intents');
    key = `i-${(await made.addIntent('Do the job.')).id.slice(0, 8)}`;
    const draft = await made.call('POST', '/api/workflow/proposal');
    expect(draft.status).toBe(200);
    expect((await made.call('GET', '/api/workflow')).body.latest).toBeNull();
    expect((await made.call('PUT', '/api/workflow', draft.body.record)).status).toBe(201);
    expect((await made.call('GET', '/api/workflow')).body.latest.version).toBe(1);
  });

  it('offers no draft that would not hold together', async () => {
    const made = await app(() => ({...answerFor('none'), handoffs: []}));
    await made.addIntent('Say when it is done.');
    const draft = await made.call('POST', '/api/workflow/proposal');
    expect([draft.status, draft.body.error]).toEqual([502, 'draft-did-not-hold-together']);
  });

  it('says so when Claude gives no usable answer', async () => {
    const made = await app(() => 'not an answer');
    const draft = await made.call('POST', '/api/workflow/proposal');
    expect([draft.status, draft.body.error]).toEqual([502, 'draft-failed']);
  });
});
