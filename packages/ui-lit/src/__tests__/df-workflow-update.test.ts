import {afterEach, describe, expect, it, vi} from 'vitest';
import {loadIntents, loadWorkflow} from '@df/state';
import '../df-workflow';

// The test page lacks this browser feature that the Material controls ask for.
vi.hoisted(() => {
  HTMLElement.prototype.attachInternals = () => ({form: null, labels: [], setFormValue() {}, setValidity() {}, states: new Set()}) as never;
});
// The chart is not what is tested here, and cannot be drawn without a browser.
vi.mock('mermaid', () => ({default: {initialize() {}, render: async () => ({svg: ''})}}));
afterEach(() => vi.unstubAllGlobals());

const task = (steps: string[]) => ({id: 'finish', title: 'Finish', stage: 's', actorType: 'Agent', actorTier: 'code',
  microtasks: steps.map((text) => ({text})), intents: ['a'], entry: 'asked', end: 'done'});
const record = (version: number, steps: string[]) => ({intentVersion: version,
  intents: {a: {id: 'one', revision: 1, title: 'Finish'}}, stages: [{id: 's', title: 'Stage'}],
  tasks: [task(steps)], handoffs: []});
const saved = (version: number, value: object) => ({version, savedAt: '2027-01-01T00:00:00Z', savedBy: 'me', record: value});
const intent = (id: string, statement: string) => ({id, revision: 1, status: 'active', type: 'invariant', statement});

const pause = () => new Promise((resolve) => setTimeout(resolve, 20));

describe('the Workflow tab when intents have changed', () => {
  it('shows what would change, and saves only on Accept', async () => {
    const sent: string[] = [];
    vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit = {}) => {
      const path = new URL(url, 'http://localhost').pathname;
      sent.push(`${init.method ?? 'GET'} ${path}`);
      if (path === '/api/intents') {
        return Response.json({version: 2, intents: [intent('one', 'Finish the job.'), intent('two', 'Say when done.')]});
      }
      if (path === '/api/workflow/proposal') {
        return Response.json({intentVersion: 2, notes: ['Nothing checks this.'], record: record(2, ['finish it', 'say so'])});
      }
      return Response.json(init.method === 'PUT'
        ? {latest: saved(2, record(2, ['finish it', 'say so'])), previous: saved(1, record(1, ['finish it']))}
        : {latest: saved(1, record(1, ['finish it'])), previous: null});
    }));
    await Promise.all([loadIntents(), loadWorkflow()]);
    const view = document.createElement('df-workflow');
    document.body.replaceChildren(view);
    await pause();
    const text = () => view.shadowRoot!.textContent!.replace(/\s+/g, ' ');
    const press = async () => {
      view.shadowRoot!.querySelector<HTMLElement>('md-filled-button')!.click();
      await pause();
    };
    await press();
    expect(text()).toContain('What would change');
    expect(text()).toContain('say so');
    expect(text()).toContain('Nothing checks this.');
    expect(sent.filter((call) => call.startsWith('PUT'))).toEqual([]);
    await press();
    expect(sent).toContain('PUT /api/workflow');
    expect(text()).toContain('Version 2');
  });

  it('offers to design the first one, and saves it on Accept', async () => {
    let stored: object | null = null;
    vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit = {}) => {
      const path = new URL(url, 'http://localhost').pathname;
      if (path === '/api/intents') return Response.json({version: 2, intents: [intent('one', 'Finish the job.')]});
      if (path === '/api/workflow/proposal') {
        return Response.json({intentVersion: 2, notes: [], record: record(2, ['finish it'])});
      }
      if (init.method === 'PUT') stored = saved(1, record(2, ['finish it']));
      return Response.json({latest: stored, previous: null});
    }));
    await Promise.all([loadIntents(), loadWorkflow()]);
    const view = document.createElement('df-workflow');
    document.body.replaceChildren(view);
    await pause();
    const button = () => view.shadowRoot!.querySelector<HTMLElement>('md-filled-button')!;
    expect(button().textContent).toContain('Design the workflow');
    button().click();
    await pause();
    expect(view.shadowRoot!.textContent).toContain('The proposed workflow');
    expect(stored).toBeNull();
    button().click();
    await pause();
    expect(view.shadowRoot!.textContent).toContain('Version 1');
  });
});
