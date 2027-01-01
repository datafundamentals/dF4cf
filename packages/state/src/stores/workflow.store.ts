import {computed, signal} from '@lit-labs/signals';
import type {Workflow, WorkflowDraft, WorkflowState} from '@df/types';
import {resolveBackendUrl} from '../utils/companion-app-backend-url.js';
import {fetchWithStartupRetry} from '../utils/fetch-with-startup-retry.js';

const latestSignal = signal<Workflow | null>(null);
const previousSignal = signal<Workflow | null>(null);
const loadingSignal = signal(false);
const errorSignal = signal<string | null>(null);
const draftSignal = signal<WorkflowDraft | null>(null);
const draftingSignal = signal(false);
const draftErrorSignal = signal<string | null>(null);

export const workflowState = computed<WorkflowState>(() => ({
  latest: latestSignal.get(),
  previous: previousSignal.get(),
  loading: loadingSignal.get(),
  error: errorSignal.get(),
  draft: draftSignal.get(),
  drafting: draftingSignal.get(),
  draftError: draftErrorSignal.get(),
}));

export async function loadWorkflow(): Promise<void> {
  loadingSignal.set(true);
  errorSignal.set(null);
  try {
    const response = await fetchWithStartupRetry(resolveBackendUrl('/api/workflow'), {
      credentials: 'include',
      headers: {Accept: 'application/json'},
    });
    const payload = (await response.json().catch(() => null)) as
      | {latest?: Workflow | null; previous?: Workflow | null; error?: string}
      | null;
    if (!response.ok) throw new Error(payload?.error ?? `Request failed (${response.status})`);
    latestSignal.set(payload?.latest ?? null);
    previousSignal.set(payload?.previous ?? null);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'The request failed';
    errorSignal.set(message === 'unauthorized' ? 'You are not signed in as an approved user.' : message);
  } finally {
    loadingSignal.set(false);
  }
}

const reasons: Record<string, string> = {
  'draft-failed': 'Claude could not draft the workflow. Try again.',
  'no-intents': 'Add an intent on the Admin tab first.',
  'draft-did-not-hold-together': 'The draft had a gap in it, so it is not offered. Try again.',
};

async function drafting(work: () => Promise<void>): Promise<void> {
  draftingSignal.set(true);
  draftErrorSignal.set(null);
  try {
    await work();
  } catch (error) {
    const message = error instanceof Error ? error.message : 'The request failed';
    draftErrorSignal.set(reasons[message] ?? message);
  } finally {
    draftingSignal.set(false);
  }
}

async function send<T>(path: string, method: string, body?: unknown): Promise<T> {
  const response = await fetch(resolveBackendUrl(path), {
    method,
    credentials: 'include',
    headers: {Accept: 'application/json', ...(body ? {'Content-Type': 'application/json'} : {})},
    ...(body ? {body: JSON.stringify(body)} : {}),
  });
  const payload = (await response.json().catch(() => null)) as (T & {error?: string}) | null;
  if (!response.ok || !payload) throw new Error(payload?.error ?? `Request failed (${response.status})`);
  return payload;
}

/** Asks for a workflow, or a new version of it, drafted to suit the intents as they now are. */
export function draftWorkflow(): Promise<void> {
  return drafting(async () => draftSignal.set(await send<WorkflowDraft>('/api/workflow/proposal', 'POST')));
}

/** Saves the draft as the next version. */
export function acceptDraft(): Promise<void> {
  return drafting(async () => {
    const draft = draftSignal.get();
    if (!draft) return;
    const saved = await send<{latest: Workflow; previous: Workflow | null}>('/api/workflow', 'PUT', draft.record);
    latestSignal.set(saved.latest);
    previousSignal.set(saved.previous);
    draftSignal.set(null);
  });
}

export function discardDraft(): void {
  draftSignal.set(null);
  draftErrorSignal.set(null);
}
