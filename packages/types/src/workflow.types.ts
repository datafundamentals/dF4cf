/** The record format is SAitL's docs/WORKFLOW_FORMAT.md. */
export interface WorkflowTask {
  id: string;
  title: string;
  stage: string;
  actorType: 'HitL' | 'Agent';
  actorTier: string;
  microtasks: Array<{text: string}>;
  /** Keys into the record's intents. */
  intents: string[];
  /** What starts the workflow here. */
  entry?: string;
  /** How a run that finishes here turned out. */
  end?: string;
  /** Every one needs exactly one handoff. */
  outcomes?: string[];
  /** False leaves the task out of the chart. */
  graphic?: boolean;
}

export interface WorkflowHandoff {
  from: string;
  to: string;
  when?: string;
  /** True leaves the handoff out of the chart. */
  rare?: boolean;
}

/** An intent as it stood when the workflow was designed. */
export interface WorkflowIntent {
  id: string;
  revision: number;
  title: string;
}

export interface WorkflowRecord {
  intentVersion: number;
  intents: Record<string, WorkflowIntent>;
  stages: Array<{id: string; title: string}>;
  tasks: WorkflowTask[];
  handoffs: WorkflowHandoff[];
}

export interface Workflow {
  version: number;
  savedAt: string;
  savedBy: string;
  record: WorkflowRecord;
}

/** A workflow drafted to suit changed intents. Nothing is saved until the person accepts it. */
export interface WorkflowDraft {
  intentVersion: number;
  notes: string[];
  record: WorkflowRecord;
}

export interface WorkflowState {
  latest: Workflow | null;
  previous: Workflow | null;
  loading: boolean;
  error: string | null;
  draft: WorkflowDraft | null;
  /** True while a draft is being made or saved. */
  drafting: boolean;
  draftError: string | null;
}
