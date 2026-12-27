import type {Flowchart, IntentState} from '@df/types';

/**
 * Whether the active intents differ from those the chart was drawn from. The collection version also
 * rises when an intent is added and then retired, so it cannot answer this.
 */
export function isStale(chart: Flowchart, {version, items}: Pick<IntentState, 'version' | 'items'>): boolean {
  if (version === null) return false; // The intents are not loaded yet.
  // Charts drawn before `drawnFrom` was kept have only the version to go on.
  if (!chart.drawnFrom) return chart.intentVersion !== version;
  const key = (list: Array<{type?: string | null; statement: string}>) =>
    JSON.stringify(list.map(({type, statement}) => JSON.stringify([type, statement])).sort());
  return key(chart.drawnFrom) !== key(items.filter((intent) => intent.status === 'active'));
}
