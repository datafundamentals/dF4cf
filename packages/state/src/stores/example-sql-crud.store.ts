import {computed, signal} from '@lit-labs/signals';
import type {
  ExampleSqlCrudCreateInput,
  ExampleSqlCrudDeleteResponse,
  ExampleSqlCrudRecord,
  ExampleSqlCrudState,
  ExampleSqlCrudUpdateInput,
} from '@df/types';
import {resolveBackendUrl} from '../utils/companion-app-backend-url.js';
import {fetchWithStartupRetry} from '../utils/fetch-with-startup-retry.js';

const itemsSignal = signal<ExampleSqlCrudRecord[]>([]);
const loadingSignal = signal(false);
const savingSignal = signal(false);
const errorSignal = signal<string | null>(null);

export const exampleSqlCrudState = computed<ExampleSqlCrudState>(() => ({
  items: itemsSignal.get(),
  loading: loadingSignal.get(),
  saving: savingSignal.get(),
  error: errorSignal.get(),
}));

export async function loadExampleSqlCrud(): Promise<void> {
  loadingSignal.set(true);
  errorSignal.set(null);
  try {
    const items = await api<ExampleSqlCrudRecord[]>('/example-sql-crud');
    itemsSignal.set(items);
  } catch (error) {
    errorSignal.set(toMessage(error));
  } finally {
    loadingSignal.set(false);
  }
}

export async function createExampleSqlCrud(
  input: ExampleSqlCrudCreateInput
): Promise<ExampleSqlCrudRecord> {
  return withSaving(async () => {
    const created = await api<ExampleSqlCrudRecord>('/example-sql-crud', {
      method: 'POST',
      body: JSON.stringify(input),
    });
    itemsSignal.set([created, ...itemsSignal.get()]);
    return created;
  });
}

export async function updateExampleSqlCrud(
  input: ExampleSqlCrudUpdateInput
): Promise<ExampleSqlCrudRecord> {
  return withSaving(async () => {
    const updated = await api<ExampleSqlCrudRecord>(
      `/example-sql-crud/${encodeURIComponent(input.id)}`,
      {
        method: 'PATCH',
        body: JSON.stringify({title: input.title, notes: input.notes}),
      }
    );
    itemsSignal.set(
      itemsSignal.get().map((item) => (item.id === updated.id ? updated : item))
    );
    return updated;
  });
}

export async function deleteExampleSqlCrud(id: string): Promise<void> {
  await withSaving(async () => {
    await api<ExampleSqlCrudDeleteResponse>(
      `/example-sql-crud/${encodeURIComponent(id)}`,
      {method: 'DELETE'}
    );
    itemsSignal.set(itemsSignal.get().filter((item) => item.id !== id));
  });
}

export function clearExampleSqlCrudError(): void {
  errorSignal.set(null);
}

async function withSaving<T>(operation: () => Promise<T>): Promise<T> {
  savingSignal.set(true);
  errorSignal.set(null);
  try {
    return await operation();
  } catch (error) {
    errorSignal.set(toMessage(error));
    throw error;
  } finally {
    savingSignal.set(false);
  }
}

async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  // Reading is safe to repeat, so a list waits for an API that is still starting.
  const send = init.method ? fetch : fetchWithStartupRetry;
  const response = await send(resolveBackendUrl(`/api${path}`), {
    ...init,
    credentials: 'include',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      ...init.headers,
    },
  });
  if (!response.ok) {
    const payload = (await response.json().catch(() => null)) as
      | {error?: string}
      | null;
    throw new Error(payload?.error ?? `Request failed (${response.status})`);
  }
  return response.json() as Promise<T>;
}

function toMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'The request failed';
}
