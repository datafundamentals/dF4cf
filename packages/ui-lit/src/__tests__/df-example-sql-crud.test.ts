import {afterEach, describe, expect, it, vi} from 'vitest';
import {loadExampleSqlCrud} from '@df/state';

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

import '../df-example-sql-crud.js';
import type {DfExampleSqlCrud} from '../df-example-sql-crud.js';

describe('df-example-sql-crud', () => {
  afterEach(() => {
    document.body.innerHTML = '';
    vi.unstubAllGlobals();
  });

  it('renders myExampleSQL_CRUD heading and relays create/delete events', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValueOnce(
        new Response(
          JSON.stringify([
            {
              id: 'row-1',
              title: 'Sample D1 Row',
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
    await loadExampleSqlCrud();

    const element = document.createElement('df-example-sql-crud') as DfExampleSqlCrud;
    document.body.appendChild(element);
    await element.updateComplete;

    const heading = element.shadowRoot?.querySelector('h2');
    expect(heading?.textContent).toBe('myExampleSQL_CRUD');

    const list = element.shadowRoot?.querySelector('df-example-sql-crud-list');
    await list?.updateComplete;
    expect(list?.shadowRoot?.textContent).toContain('Sample D1 Row');

    const deleteEvents: string[] = [];
    element.addEventListener('df-example-sql-crud-delete', (event) => {
      deleteEvents.push((event as CustomEvent<{id: string}>).detail.id);
    });

    const deleteButton = list?.shadowRoot?.querySelector('md-text-button') as HTMLElement | null;
    deleteButton?.click();
    expect(deleteEvents).toEqual(['row-1']);
  });
});
