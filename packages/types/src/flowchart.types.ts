/** A flow chart of the work, generated from the active intents. */
export type FlowStepKind = 'start' | 'agent' | 'decision' | 'human' | 'end';

export interface FlowStep {
  id: string;
  label: string;
  kind: FlowStepKind;
  /** The intents this step serves. */
  intentIds: string[];
}

export interface FlowLink {
  from: string;
  to: string;
  label?: string;
}

export interface Flowchart {
  /** The intent collection version it was drawn from. */
  intentVersion: number;
  /** What the model was given, to tell whether the chart is out of date. */
  drawnFrom?: Array<{type: string | null; statement: string}>;
  generatedAt: string;
  model: string;
  steps: FlowStep[];
  links: FlowLink[];
  /** Active intents that no step shows. They still apply to the whole flow. */
  uncharted: Array<{id: string; statement: string}>;
}

export interface FlowchartState {
  chart: Flowchart | null;
  loading: boolean;
  generating: boolean;
  error: string | null;
}
