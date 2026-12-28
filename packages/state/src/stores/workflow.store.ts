import {computed, signal} from '@lit-labs/signals';
import type {Workflow, WorkflowState} from '@df/types';
import {resolveBackendUrl} from '../utils/companion-app-backend-url.js';
import {fetchWithStartupRetry} from '../utils/fetch-with-startup-retry.js';

const latestSignal = signal<Workflow | null>(null);
const previousSignal = signal<Workflow | null>(null);
const loadingSignal = signal(false);
const errorSignal = signal<string | null>(null);

export const workflowState = computed<WorkflowState>(() => ({
  latest: latestSignal.get(),
  previous: previousSignal.get(),
  loading: loadingSignal.get(),
  error: errorSignal.get(),
}));

/** The app only reads workflows; the Workflow Orchestrator saves them. */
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
