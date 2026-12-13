import {afterEach, describe, expect, it, vi} from 'vitest';
import {loadExampleKvCrud} from '@df/state';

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

import '../df-example-kv-crud.js';
import type {DfExampleKvCrud} from '../df-example-kv-crud.js';

describe('df-example-kv-crud', () => {
  afterEach(() => {
    document.body.innerHTML = '';
    vi.unstubAllGlobals();
  });

  it('renders myExampleKV_CRUD heading and relays delete events', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValueOnce(
        new Response(
          JSON.stringify([
            {
              id: 'kv-1',
              title: 'Sample KV Row',
              notes: 'Initial notes',
              created_by: 'owner@example.com',
              created_at: 100,
              updated_at: 100,
            },
          ]),
          {status: 200}
        )
      )
    );
    await loadExampleKvCrud();

    const element = document.createElement('df-example-kv-crud') as DfExampleKvCrud;
    document.body.appendChild(element);
    await element.updateComplete;

    const heading = element.shadowRoot?.querySelector('h2');
    expect(heading?.textContent).toBe('myExampleKV_CRUD');

    const list = element.shadowRoot?.querySelector('df-example-kv-crud-list');
    await list?.updateComplete;
    expect(list?.shadowRoot?.textContent).toContain('Sample KV Row');

    const deleteEvents: string[] = [];
    element.addEventListener('df-example-kv-crud-delete', (event) => {
      deleteEvents.push((event as CustomEvent<{id: string}>).detail.id);
    });

    const deleteButton = list?.shadowRoot?.querySelector('md-text-button') as HTMLElement | null;
    deleteButton?.click();
    expect(deleteEvents).toEqual(['kv-1']);
  });
});
