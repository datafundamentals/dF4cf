import {describe, expect, it} from 'vitest';
import type {Intent, WorkflowRecord} from '@df/types';
import {intentDrift, stageChart, stageSummary, taskChanges} from '../workflow-view.js';

const task = (id: string, stage: string, actorType: 'HitL' | 'Agent', title = id) =>
  ({id, stage, actorType, title, actorTier: 'light', microtasks: [], intents: []});
const record: WorkflowRecord = {
  intentVersion: 1,
  intents: {a: {id: 'i1', revision: 1, title: 'Kept'}, b: {id: 'i2', revision: 1, title: 'Gone'}},
  stages: [{id: 'one', title: 'First'}, {id: 'end', title: 'Last'}],
  tasks: [task('draft', 'one', 'Agent', 'Draft "it"'), task('approve', 'one', 'HitL'), task('send', 'end', 'Agent')],
  handoffs: [{from: 'draft', to: 'approve'}, {from: 'approve', to: 'send', when: 'approved'}],
};

describe('workflow view', () => {
  it('lists stages in their own order, with how many tasks are yours', () => {
    expect(stageSummary(record).map((stage) => [stage.title, stage.yours])).toEqual([['First', 1], ['Last', 0]]);
  });

  it('shows one stage, highlights your tasks and names where work goes', () => {
    const chart = stageChart(record, 'one');
    expect(chart).toContain('n1[/"approve"/]:::yours');
    expect(chart).toContain('n1 -->|"approved"| to1');
    expect(chart).toContain('"Draft it"');
    expect(chart).not.toContain('"send"');
  });

  it('lists intents added, changed and retired since the design', () => {
    const intent = (id: string, revision: number, statement: string) =>
      ({id, revision, statement, status: 'active'}) as Intent;
    expect(intentDrift(record, [intent('i1', 2, 'edited'), intent('i3', 1, 'new')]))
      .toEqual({added: ['new'], changed: ['edited'], retired: ['Gone']});
  });

  it('counts a changed path as a changed task', () => {
    const latest = {...record, handoffs: [record.handoffs[0]], tasks: record.tasks.slice(0, 2)};
    expect(taskChanges(record, latest)).toEqual({added: [], changed: ['approve'], removed: ['send']});
  });
});
