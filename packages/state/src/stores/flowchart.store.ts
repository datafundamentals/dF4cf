import {computed, signal} from '@lit-labs/signals';
import type {Flowchart, FlowchartState} from '@df/types';
import {resolveBackendUrl} from '../utils/companion-app-backend-url.js';
import {fetchWithStartupRetry} from '../utils/fetch-with-startup-retry.js';

const chartSignal = signal<Flowchart | null>(null);
const loadingSignal = signal(false);
const generatingSignal = signal(false);
const errorSignal = signal<string | null>(null);

export const flowchartState = computed<FlowchartState>(() => ({
  chart: chartSignal.get(),
  loading: loadingSignal.get(),
  generating: generatingSignal.get(),
  error: errorSignal.get(),
}));

const messages: Record<string, string> = {
  'no-active-intents': 'Add at least one intent first.',
  'models-not-configured': 'This app uses local storage, so it cannot call a model.',
  'model-call-failed': 'The model could not be reached. Try again.',
  'model-reply-invalid': 'The model did not return a usable chart. Try again.',
  unauthorized: 'You are not signed in as an approved user.',
};

export function loadFlowchart(): Promise<void> {
  return request(loadingSignal, {});
}

/** Draws a new chart from the active intents. This calls a model, and takes a while. */
export function generateFlowchart(): Promise<void> {
  return request(generatingSignal, {method: 'POST'});
}

async function request(busy: {set(value: boolean): void}, init: RequestInit): Promise<void> {
  busy.set(true);
  errorSignal.set(null);
  try {
    // Reading is safe to repeat; drawing costs money, so it is sent once.
    const send = init.method ? fetch : fetchWithStartupRetry;
    const response = await send(resolveBackendUrl('/api/flowchart'), {
      ...init,
      credentials: 'include',
      headers: {Accept: 'application/json'},
    });
    const payload = (await response.json().catch(() => null)) as
      | {chart?: Flowchart | null; error?: string}
      | null;
    if (!response.ok) throw new Error(payload?.error ?? `Request failed (${response.status})`);
    chartSignal.set(payload?.chart ?? null);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'The request failed';
    errorSignal.set(messages[message] ?? message);
  } finally {
    busy.set(false);
  }
}
