import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {intentState, loadIntents} from '@df/state';
import type {Intent} from '@df/types';

if (typeof HTMLElement.prototype.attachInternals !== 'function') {
  HTMLElement.prototype.attachInternals = () =>
    ({
      setFormValue: vi.fn(),
      setValidity: vi.fn(),
      checkValidity: () => true,
      reportValidity: () => true,
      form: null,
      validity: {} as ValidityState,
      validationMessage: '',
      willValidate: false,
      shadowRoot: null,
      labels: [] as unknown as NodeListOf<HTMLLabelElement>,
      role: null,
      states: new Set(),
    }) as unknown as ElementInternals;
}

// The simulated browser has no animations, which Material text fields use for their labels.
Element.prototype.animate ??= () =>
  ({cancel: () => {}, finished: Promise.resolve(), addEventListener: () => {}}) as unknown as Animation;

import '../df-admin-intents.js';
import type {DfAdminIntents} from '../df-admin-intents.js';

const intent = (fields: Partial<Intent>): Intent => ({
  id: 'a',
  revision: 1,
  status: 'active',
  type: 'invariant',
  statement: 'Never lose a file',
  reason: null,
  relatedTo: [],
  finding: null,
  author: 'owner@example.com',
  date: '2026-12-23T12:00:00.000Z',
  ...fields,
});

/** What the server holds, and what was sent to change it. */
let items: Intent[];
let sent: Array<{method: string; url: string; body: any}>;
let refusal: {status: number; error: string} | null;

beforeEach(() => {
  items = [];
  sent = [];
  refusal = null;
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init: RequestInit) => {
      if (!init.method) return Response.json({version: 3, intents: items});
      const body = JSON.parse(init.body as string);
      sent.push({method: init.method, url: new URL(url).pathname, body});
      if (refusal) return Response.json({error: refusal.error}, {status: refusal.status});
      const old = items.find((item) => url.endsWith(`/${item.id}`));
      const saved = old
        ? intent({...old, ...body, revision: old.revision + 1})
        : intent({id: `new-${sent.length}`, ...body});
      items = [...items.filter((item) => item.id !== saved.id), saved];
      return Response.json(saved);
    })
  );
});

afterEach(() => {
  document.body.innerHTML = '';
  vi.unstubAllGlobals();
});

async function panel() {
  await loadIntents();
  const element = document.createElement('df-admin-intents') as DfAdminIntents;
  document.body.appendChild(element);
  await element.updateComplete;
  const root = element.shadowRoot!;
  const settle = async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
    await element.updateComplete;
    await form().updateComplete;
  };
  const form = () => root.querySelector('df-admin-intent-form')!;
  const click = async (selector: string) => {
    root.querySelector<HTMLElement>(selector)!.click();
    await settle();
  };
  const submit = async (detail: object) => {
    form().dispatchEvent(new CustomEvent('df-admin-intent-form-submit', {detail}));
    await settle();
  };
  const statements = () =>
    [...root.querySelectorAll('li.intent .statement')].map((node) => node.textContent);
  await settle();
  return {element, root, settle, form, click, submit, statements};
}

const rule = {type: 'invariant', statement: 'Never lose a file', reason: ''};

describe('df-admin-intents', () => {
  it('adds an intent and asks what should happen when the rule blocks', async () => {
    const {root, submit, click, settle, statements} = await panel();

    await submit(rule);
    expect(statements()).toEqual(['Never lose a file']);
    expect(root.querySelector('.question')).not.toBeNull();

    const field = root.querySelector<HTMLInputElement>('.question md-outlined-text-field')!;
    field.value = 'Work on a copy';
    field.dispatchEvent(new Event('input'));
    await settle();
    await click('.save-answer');

    expect(sent[1].body).toEqual({
      type: 'find-a-way-invariant',
      statement: 'Work on a copy',
      relatedTo: ['new-1'],
    });
    expect(root.querySelector('.question')).toBeNull();
  });

  it('lets the question be skipped and does not ask about other kinds', async () => {
    const {root, submit, click} = await panel();

    await submit(rule);
    await click('.skip');
    expect(root.querySelector('.question')).toBeNull();

    await submit({type: 'best-effort', statement: 'Short videos', reason: ''});
    expect(root.querySelector('.question')).toBeNull();
    expect(sent).toHaveLength(2);
  });

  it('saves an edit against the revision being edited', async () => {
    items = [intent({type: 'best-effort', revision: 4})];
    const {click, submit, form} = await panel();

    await click('.edit');
    expect(form().editingItem?.revision).toBe(4);
    await submit({type: 'best-effort', statement: 'Rarely lose a file', reason: 'Too strict'});

    expect(sent).toEqual([{
      method: 'PUT',
      url: '/api/intents/a',
      body: {revision: 4, type: 'best-effort', statement: 'Rarely lose a file', reason: 'Too strict'},
    }]);
    expect(form().editingItem).toBeNull();
  });

  it('keeps what was typed when someone else saved first', async () => {
    items = [intent({})];
    const {root, click, submit, form} = await panel();
    await click('.edit');
    const statement = form().shadowRoot!.querySelector<HTMLInputElement>('.statement')!;
    statement.value = 'My wording';
    statement.dispatchEvent(new Event('input'));

    items = [intent({revision: 2, statement: 'Their wording'})];
    refusal = {status: 409, error: 'stale-revision'};
    await submit({...rule, statement: 'My wording'});

    expect(root.querySelector('.error')?.textContent).toContain('Someone else changed');
    expect(form().editingItem?.revision).toBe(2);
    expect(form().shadowRoot!.querySelector<HTMLInputElement>('.statement')!.value).toBe('My wording');
  });

  it('retires, hides what is retired, and restores it', async () => {
    items = [intent({})];
    const {root, click, settle, statements} = await panel();

    await click('.retire');
    expect(statements()).toEqual([]);

    const toggle = root.querySelector<HTMLElement & {selected: boolean}>('md-switch')!;
    toggle.selected = true;
    toggle.dispatchEvent(new Event('change'));
    await settle();
    await click('.restore');

    expect(sent.map((request) => request.body.status)).toEqual(['retired', 'active']);
    expect(intentState.get().items[0].status).toBe('active');
  });

  it('shows a waiting finding without offering to change it', async () => {
    items = [intent({status: 'waiting', type: null, statement: 'Finding. Please resolve: x'})];
    const {root} = await panel();

    expect(root.querySelector('li.waiting .kind')?.textContent).toContain('Waiting for you');
    expect(root.querySelector('.edit, .retire, .restore')).toBeNull();
  });
});
