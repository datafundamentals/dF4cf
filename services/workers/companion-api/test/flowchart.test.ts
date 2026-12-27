import {describe, expect, it} from 'vitest';
import {readChart} from '../src/flowchart';

const intents = [
  {id: 'a', statement: 'Never pay without approval'},
  {id: 'b', statement: 'Keep it cheap'},
];
const step = (id: string, extra: object = {}) => ({id, label: `Step ${id}`, kind: 'agent', ...extra});
const reply = (value: object) => '```json\n' + JSON.stringify(value) + '\n```';

describe('reading a model chart', () => {
  it('keeps steps and links, and lists the intents that no step shows', () => {
    const chart = readChart(
      reply({steps: [step('s1', {intents: [1, 9]}), step('s2')], links: [{from: 's1', to: 's2'}]}),
      intents
    );

    expect(chart.steps[0].intentIds).toEqual(['a']);
    expect(chart.links).toEqual([{from: 's1', to: 's2'}]);
    expect(chart.uncharted).toEqual([intents[1]]);
  });

  it.each([
    ['not JSON', 'Here is your chart.'],
    ['no steps', reply({steps: [], links: []})],
    ['a link to nowhere', reply({steps: [step('s1')], links: [{from: 's1', to: 's9'}]})],
    ['a repeated id', reply({steps: [step('s1'), step('s1')], links: []})],
    ['an unknown kind', reply({steps: [step('s1', {kind: 'magic'})], links: []})],
  ])('refuses %s', (_name, text) => {
    expect(() => readChart(text, intents)).toThrow('model-reply-invalid');
  });
});
