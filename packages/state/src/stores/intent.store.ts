import {computed, signal} from '@lit-labs/signals';
import type {Intent, IntentChanges, IntentCreateInput, IntentState} from '@df/types';
import {resolveBackendUrl} from '../utils/companion-app-backend-url.js';
import {fetchWithStartupRetry} from '../utils/fetch-with-startup-retry.js';

const itemsSignal = signal<Intent[]>([]);
const versionSignal = signal<number | null>(null);
const loadingSignal = signal(false);
const savingSignal = signal(false);
const errorSignal = signal<string | null>(null);

export const intentState = computed<IntentState>(() => ({
  items: itemsSignal.get(),
  version: versionSignal.get(),
  loading: loadingSignal.get(),
  saving: savingSignal.get(),
  error: errorSignal.get(),
}));

const messages: Record<string, string> = {
  'stale-revision':
    'Someone else changed this intent. Check its current wording, then save again to replace it.',
  'invalid-statement':
    'A statement needs 1 to 1000 characters and cannot start with "Finding. Please resolve:".',
  'invalid-reason': 'A reason can be at most 500 characters.',
  'resolution-required': 'Say what was done about it.',
  unauthorized: 'You are not signed in as an approved user.',
};

export async function loadIntents(): Promise<void> {
  loadingSignal.set(true);
  errorSignal.set(null);
  try {
    await refresh();
  } catch (error) {
    errorSignal.set(toMessage(error));
  } finally {
    loadingSignal.set(false);
  }
}

export function addIntent(input: IntentCreateInput): Promise<Intent> {
  return save(() => api<Intent>('/intents', {method: 'POST', body: JSON.stringify(input)}));
}

/** `revision` is the one being changed; the save is refused if a newer one exists. */
export function reviseIntent(
  id: string,
  revision: number,
  changes: IntentChanges
): Promise<Intent> {
  return save(() =>
    api<Intent>(`/intents/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify({revision, ...changes}),
    })
  );
}

/** Every revision of one intent, oldest first. */
export async function loadIntentHistory(id: string): Promise<Intent[]> {
  errorSignal.set(null);
  try {
    const {revisions} = await api<{revisions: Intent[]}>(`/intents/${encodeURIComponent(id)}`);
    return revisions;
  } catch (error) {
    errorSignal.set(toMessage(error));
    throw error;
  }
}

/** The list is read again after a save, so that its order and version are the server's. */
async function save(operation: () => Promise<Intent>): Promise<Intent> {
  savingSignal.set(true);
  errorSignal.set(null);
  try {
    const saved = await operation();
    // The save has happened; a failed re-read must not report it as failed.
    await refresh().catch((error) => errorSignal.set(toMessage(error)));
    return saved;
  } catch (error) {
    // Show what is there now, such as the change that made this one stale.
    await refresh().catch(() => {});
    errorSignal.set(toMessage(error));
    throw error;
  } finally {
    savingSignal.set(false);
  }
}

async function refresh(): Promise<void> {
  const {version, intents} = await api<{version: number; intents: Intent[]}>('/intents');
  itemsSignal.set(intents);
  versionSignal.set(version);
}

async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  // Reading is safe to repeat, so a list waits for an API that is still starting.
  const send = init.method ? fetch : fetchWithStartupRetry;
  const response = await send(resolveBackendUrl(`/api${path}`), {
    ...init,
    credentials: 'include',
    headers: {Accept: 'application/json', 'Content-Type': 'application/json'},
  });
  if (!response.ok) {
    const payload = (await response.json().catch(() => null)) as {error?: string} | null;
    throw new Error(payload?.error ?? `Request failed (${response.status})`);
  }
  return response.json() as Promise<T>;
}

function toMessage(error: unknown): string {
  if (!(error instanceof Error)) return 'The request failed';
  return messages[error.message] ?? error.message;
}
