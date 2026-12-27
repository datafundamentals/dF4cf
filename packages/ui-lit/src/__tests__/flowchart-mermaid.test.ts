import {describe, expect, it} from 'vitest';
import {toMermaid} from '../flowchart-mermaid.js';

describe('flow chart source', () => {
  it('names nodes itself and keeps labels from changing the chart', () => {
    const source = toMermaid({
      steps: [
        {id: 'end', label: 'Pay "vendor" | <now>', kind: 'human', intentIds: []},
        {id: 'x', label: 'Done', kind: 'end', intentIds: []},
      ],
      links: [{from: 'end', to: 'x', label: 'yes|no'}],
    });

    expect(source).toContain('n0[/"Pay vendor now"/]:::human');
    expect(source).toContain('n1(["Done"])');
    expect(source).toContain('n0 -->|"yes no"| n1');
  });
});
