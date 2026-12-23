import {computed, signal} from '@lit-labs/signals';
import type {
  ExampleStorageCrdDeleteResponse,
  ExampleStorageCrdRecord,
  ExampleStorageCrdState,
  ExampleStorageCrdUploadResponse,
} from '@df/types';
import {resolveBackendUrl} from '../utils/companion-app-backend-url.js';
import {fetchWithStartupRetry} from '../utils/fetch-with-startup-retry.js';

const itemsSignal = signal<ExampleStorageCrdRecord[]>([]);
const loadingSignal = signal(false);
const deletingKeySignal = signal<string | null>(null);
const errorSignal = signal<string | null>(null);

export const exampleStorageCrdState = computed<ExampleStorageCrdState>(() => ({
  items: itemsSignal.get(),
  loading: loadingSignal.get(),
  deletingKey: deletingKeySignal.get(),
  error: errorSignal.get(),
}));

export async function loadExampleStorageCrd(): Promise<void> {
  loadingSignal.set(true);
  errorSignal.set(null);
  try {
    const items = await api<ExampleStorageCrdRecord[]>('/example-storage-crd');
    itemsSignal.set(items.map(withResolvedDownloadUrl));
  } catch (error) {
    errorSignal.set(toMessage(error));
  } finally {
    loadingSignal.set(false);
  }
}

/**
 * Upload handler for `setUploadHandler()` in `@df/ui-lit/df-upload-link-store`.
 * Creates a stored blob in R2 via the Worker and updates `exampleStorageCrdState`.
 */
export async function uploadExampleStorageBlob(
  file: File,
  onProgress?: (fraction: number) => void
): Promise<{downloadUrl: string; storagePath: string}> {
  errorSignal.set(null);
  onProgress?.(0.2);
  try {
    const body = new FormData();
    body.set('file', file);
    const response = await fetch(resolveBackendUrl('/api/example-storage-crd'), {
      method: 'POST',
      credentials: 'include',
      body,
    });
    if (!response.ok) {
      const payload = (await response.json().catch(() => null)) as
        | {error?: string}
        | null;
      throw new Error(payload?.error ?? `Upload failed (${response.status})`);
    }
    const payload = (await response.json()) as ExampleStorageCrdUploadResponse;
    onProgress?.(1);
    const resolvedRecord = withResolvedDownloadUrl(payload.record);
    itemsSignal.set([resolvedRecord, ...itemsSignal.get()]);
    return {
      downloadUrl: resolvedRecord.downloadUrl,
      storagePath: payload.storagePath,
    };
  } catch (error) {
    errorSignal.set(toMessage(error));
    throw error;
  }
}

export async function deleteExampleStorageCrd(key: string): Promise<void> {
  deletingKeySignal.set(key);
  errorSignal.set(null);
  try {
    await api<ExampleStorageCrdDeleteResponse>(
      `/example-storage-crd/${encodeURIComponent(key)}`,
      {method: 'DELETE'}
    );
    itemsSignal.set(itemsSignal.get().filter((item) => item.key !== key));
  } catch (error) {
    errorSignal.set(toMessage(error));
    throw error;
  } finally {
    deletingKeySignal.set(null);
  }
}

export function clearExampleStorageCrdError(): void {
  errorSignal.set(null);
}

function withResolvedDownloadUrl(
  record: ExampleStorageCrdRecord
): ExampleStorageCrdRecord {
  return {
    ...record,
    downloadUrl: resolveBackendUrl(record.downloadUrl),
  };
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
