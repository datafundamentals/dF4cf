/** The record format is SAitL's docs/INTENT_FORMAT.md. */
export type IntentStatus = 'active' | 'waiting' | 'retired';

export type IntentType =
  | 'invariant'
  | 'find-a-way-invariant'
  | 'best-effort'
  | 'threshold'
  | 'preference'
  | 'judgment';

export interface IntentFinding {
  runId?: string;
  intentVersion?: number;
  workflowVersion?: string;
  wished?: string;
  count: number;
  resolution?: string;
}

export interface Intent {
  id: string;
  revision: number;
  status: IntentStatus;
  type: IntentType | null;
  statement: string;
  reason: string | null;
  relatedTo: string[];
  finding: IntentFinding | null;
  author: string;
  date: string;
}

export interface IntentCreateInput {
  /** Required unless a finding is being written, which has no type until it is resolved. */
  type?: IntentType;
  statement: string;
  reason?: string;
  relatedTo?: string[];
  status?: 'waiting';
  finding?: {wished?: string};
}

export interface IntentChanges {
  status?: IntentStatus;
  type?: IntentType;
  statement?: string;
  reason?: string;
  finding?: Partial<IntentFinding>;
}

export interface IntentState {
  items: Intent[];
  /** The collection version; null until the first load. */
  version: number | null;
  loading: boolean;
  saving: boolean;
  error: string | null;
}
