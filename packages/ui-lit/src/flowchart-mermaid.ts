import type {Flowchart, FlowStepKind} from '@df/types';

const shapes: Record<FlowStepKind, [string, string]> = {
  start: ['([', '])'],
  agent: ['[', ']'],
  decision: ['{', '}'],
  human: ['[/', '/]'],
  end: ['([', '])'],
};

/** Removes the characters that Mermaid could read as part of the chart instead of the label. */
const safe = (text: string) => text.replace(/["`<>#|]/g, ' ').replace(/\s+/g, ' ').trim();

export function toMermaid({steps, links}: Pick<Flowchart, 'steps' | 'links'>): string {
  // Our own node names: a model's ids could be words that Mermaid reserves, such as "end".
  const names = new Map(steps.map((step, index) => [step.id, `n${index}`]));
  return [
    'flowchart TD',
    ...steps.map((step) => {
      const [open, close] = shapes[step.kind];
      const human = step.kind === 'human' ? ':::human' : '';
      return `  ${names.get(step.id)}${open}"${safe(step.label)}"${close}${human}`;
    }),
    ...links.map((link) => {
      const label = link.label ? `|"${safe(link.label)}"|` : '';
      return `  ${names.get(link.from)} -->${label} ${names.get(link.to)}`;
    }),
    '  classDef human fill:#f8e9e5,stroke:#9d442f,stroke-width:2px',
  ].join('\n');
}
