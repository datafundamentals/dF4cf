import {describe, expect, it} from 'vitest';
import type {Flowchart, Intent} from '@df/types';
import {isStale} from '../flowchart-stale.js';

const intent = (statement: string, status = 'active') =>
  ({type: 'invariant', statement, status}) as Intent;
const chart = {
  intentVersion: 1,
  drawnFrom: [{type: 'invariant', statement: 'Never pay without approval'}],
} as Flowchart;

describe('telling whether a chart is out of date', () => {
  it('is current when only the version has moved', () => {
    const items = [intent('Never pay without approval'), intent('A test intent', 'retired')];
    expect(isStale(chart, {version: 5, items})).toBe(false);
  });

  it.each([
    ['reworded', [intent('Never pay')]],
    ['added to', [intent('Never pay without approval'), intent('Keep it cheap')]],
    ['retired', [intent('Never pay without approval', 'retired')]],
  ])('is out of date when the intents are %s', (_name, items) => {
    expect(isStale(chart, {version: 2, items})).toBe(true);
  });
});
