import {afterEach, describe, expect, it, vi} from 'vitest';
import {loadExampleStorageCrd} from '@df/state';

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

import '../df-example-storage-crd.js';
import type {DfExampleStorageCrd} from '../df-example-storage-crd.js';

describe('df-example-storage-crd', () => {
  afterEach(() => {
    document.body.innerHTML = '';
    vi.unstubAllGlobals();
  });

  it('renders myExampleStorage_CRD with df-upload-link, image preview, and delete event (no edit)', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValueOnce(
        new Response(
          JSON.stringify([
            {
              key: 'example-storage/1-demo.png',
              fileName: 'demo.png',
              contentType: 'image/png',
              size: 2048,
              uploadedAt: 100,
              downloadUrl: '/api/example-storage-crd/blob/example-storage%2F1-demo.png',
            },
          ]),
          {status: 200}
        )
      )
    );
    await loadExampleStorageCrd();

    const element = document.createElement('df-example-storage-crd') as DfExampleStorageCrd;
    document.body.appendChild(element);
    await element.updateComplete;

    expect(element.shadowRoot?.querySelector('h2')?.textContent).toBe('myExampleStorage_CRD');
    expect(element.shadowRoot?.querySelector('df-upload-link')).not.toBeNull();

    const list = element.shadowRoot?.querySelector('df-example-storage-crd-list');
    await list?.updateComplete;
    expect(list?.shadowRoot?.textContent).toContain('demo.png');
    expect(list?.shadowRoot?.querySelector('img.preview')).not.toBeNull();
    expect(list?.shadowRoot?.querySelector('md-outlined-button')).toBeNull();

    const deleteEvents: string[] = [];
    element.addEventListener('df-example-storage-crd-delete', (event) => {
      deleteEvents.push((event as CustomEvent<{key: string}>).detail.key);
    });

    const deleteButton = list?.shadowRoot?.querySelector('md-text-button') as HTMLElement | null;
    deleteButton?.click();
    expect(deleteEvents).toEqual(['example-storage/1-demo.png']);
  });
});
