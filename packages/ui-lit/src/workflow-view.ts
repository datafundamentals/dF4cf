/** Turns a workflow record into what the tab shows. It can leave things out, never add them. */
import type {Intent, WorkflowRecord, WorkflowTask} from '@df/types';

/** Removes the characters that Mermaid could read as part of the chart instead of the label. */
const safe = (text: string) => text.replace(/["`<>#|]/g, ' ').replace(/\s+/g, ' ').trim();
const yoursClass = '  classDef yours fill:#f6d98f,stroke:#7a5a00,stroke-width:2px,color:#000';
const elsewhereClass = '  classDef elsewhere fill:none,stroke-dasharray:4 3';

const shown = (record: WorkflowRecord) => record.tasks.filter((task) => task.graphic !== false);

/** The stages in their own order, with how many tasks in each are the person's. */
export function stageSummary(record: WorkflowRecord) {
  return record.stages.map((stage) => ({
    ...stage,
    yours: record.tasks.filter((task) => task.stage === stage.id && task.actorType === 'HitL').length,
  }));
}

/** The tasks of one stage, with the stages that work arrives from and leaves for. */
export function stageChart(record: WorkflowRecord, stageId: string): string {
  const tasks = shown(record);
  const names = new Map(tasks.map((task, index) => [task.id, `n${index}`]));
  const stageOf = new Map(tasks.map((task) => [task.id, task.stage]));
  const titles = new Map(record.stages.map((stage) => [stage.id, safe(stage.title)]));
  const inside = tasks.filter((task) => task.stage === stageId);
  const outside = new Map<string, string>();
  const edge = (side: 'from' | 'to', stage: string) => {
    const name = `${side}${record.stages.findIndex((entry) => entry.id === stage)}`;
    outside.set(name, `  ${name}(["${side} ${titles.get(stage)}"]):::elsewhere`);
    return name;
  };
  const links = new Set<string>();
  for (const {from, to, when, rare} of record.handoffs) {
    const [a, b] = [stageOf.get(from), stageOf.get(to)];
    if (rare || !a || !b || (a !== stageId && b !== stageId)) continue;
    const label = when ? `|"${safe(when)}"|` : '';
    links.add(`  ${a === stageId ? names.get(from) : edge('from', a)} -->${label} ${b === stageId ? names.get(to) : edge('to', b)}`);
  }
  const node = (task: WorkflowTask) => {
    const [open, close] = task.actorType === 'HitL' ? ['[/', '/]'] : ['[', ']'];
    return `  ${names.get(task.id)}${open}"${safe(task.title)}"${close}${task.actorType === 'HitL' ? ':::yours' : ''}`;
  };
  return [
    'flowchart TD',
    ...inside.map(node),
    ...inside.flatMap((task) => task.entry
      ? [`  e${names.get(task.id)}(["${safe(task.entry)}"]) --> ${names.get(task.id)}`]
      : []),
    ...outside.values(),
    ...links,
    yoursClass,
    elsewhereClass,
  ].join('\n');
}

/** How the active intents differ from those the workflow was designed from. */
export function intentDrift(record: WorkflowRecord, intents: Intent[]) {
  const active = intents.filter((intent) => intent.status === 'active');
  const designed = new Map(Object.values(record.intents).map((intent) => [intent.id, intent]));
  const current = new Set(active.map((intent) => intent.id));
  return {
    added: active.filter((intent) => !designed.has(intent.id)).map((intent) => intent.statement),
    changed: active
      .filter((intent) => designed.has(intent.id) && designed.get(intent.id)!.revision !== intent.revision)
      .map((intent) => intent.statement),
    retired: [...designed.values()].filter((intent) => !current.has(intent.id)).map((intent) => intent.title),
  };
}

/** Task titles added, changed or removed since the version before. A changed path changes its task. */
export function taskChanges(previous: WorkflowRecord, latest: WorkflowRecord) {
  const signature = (record: WorkflowRecord) => new Map(record.tasks.map((task) => [task.id, {
    title: task.title,
    all: JSON.stringify([task, record.handoffs.filter((handoff) => handoff.from === task.id)]),
  }]));
  const [before, after] = [signature(previous), signature(latest)];
  return {
    added: [...after].filter(([id]) => !before.has(id)).map(([, task]) => task.title),
    changed: [...after].filter(([id, task]) => before.has(id) && before.get(id)!.all !== task.all).map(([, task]) => task.title),
    removed: [...before].filter(([id]) => !after.has(id)).map(([, task]) => task.title),
  };
}

/** What a drafted workflow would do to the current one, task by task and step by step. */
export function draftChanges(current: WorkflowRecord, draft: WorkflowRecord) {
  const before = new Map(current.tasks.map((task) => [task.id, task]));
  const after = new Set(draft.tasks.map((task) => task.id));
  const steps = (task?: WorkflowTask) => task?.microtasks.map((entry) => entry.text) ?? [];
  const paths = (record: WorkflowRecord) => {
    const titles = new Map(record.tasks.map((task) => [task.id, task.title]));
    return record.handoffs.map(({from, to, when}) =>
      `${titles.get(from)} → ${titles.get(to)}${when ? ` (${when})` : ''}`);
  };
  const [was, will] = [paths(current), paths(draft)];
  return {
    tasks: draft.tasks.flatMap((task) => {
      const old = before.get(task.id);
      const added = steps(task).filter((step) => !steps(old).includes(step));
      const removed = steps(old).filter((step) => !steps(task).includes(step));
      const renamed = old && old.title !== task.title ? old.title : '';
      const handed = old && old.actorType !== task.actorType;
      if (old && !added.length && !removed.length && !renamed && !handed) return [];
      return [{title: task.title, isNew: !old, yours: task.actorType === 'HitL', renamed, added, removed}];
    }),
    removedTasks: current.tasks.filter((task) => !after.has(task.id)).map((task) => task.title),
    addedPaths: will.filter((path) => !was.includes(path)),
    removedPaths: was.filter((path) => !will.includes(path)),
  };
}
