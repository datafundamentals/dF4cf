import {SignalWatcher} from '@lit-labs/signals';
import {css, html, LitElement, nothing} from 'lit';
import {customElement, state} from 'lit/decorators.js';
import type {WorkflowRecord, WorkflowTask} from '@df/types';
import {acceptDraft, discardDraft, draftWorkflow, intentState, workflowState} from '@df/state';
import './material-design-init.js';
import {draftChanges, intentDrift, stageChart, stageSummary, taskChanges} from './workflow-view.js';

let drawings = 0;

/** The Orchestrator's workflow, by stage. Loading it is left to the app. */
@customElement('df-workflow')
export class DfWorkflow extends SignalWatcher(LitElement) {
  @state() declare private stageId: string | null;
  @state() declare private taskId: string | null;
  private drawn = '';

  constructor() {
    super();
    this.stageId = null;
    this.taskId = null;
  }

  static override styles = css`
    :host { display: block; }
    .card {
      margin: 20px 0 8px; padding: 18px 20px; display: grid; gap: 14px; border-radius: 14px;
      background: var(--md-sys-color-surface-container, #e9eee7);
      border: 1px solid var(--md-sys-color-outline-variant, #c9d0c8);
    }
    h2 { margin: 0; font-size: 1.15rem; color: var(--md-sys-color-primary, #174c3d); }
    h3 { margin: 0 0 6px; font-size: 0.75rem; text-transform: uppercase; color: #9d442f; }
    p { margin: 0; font-size: 0.85rem; color: var(--md-sys-color-on-surface-variant, #4d5d54); }
    .error, .stale {
      padding: 10px 12px; font-size: 0.9rem; background: #f8e9e5;
      border-left: 3px solid var(--md-sys-color-error, #812f22); color: var(--md-sys-color-error, #812f22);
    }
    .panel, .drawing {
      padding: 12px 14px; border-radius: 10px; background: var(--md-sys-color-surface, #fff);
      border: 1px solid var(--md-sys-color-outline-variant, #c9d0c8);
    }
    ul { margin: 0; padding-left: 18px; font-size: 0.85rem; display: grid; gap: 4px; }
    .stages { display: flex; flex-wrap: wrap; gap: 8px; }
    .stages button {
      flex: 1 1 130px; display: grid; gap: 4px; padding: 12px; border-radius: 10px; cursor: pointer;
      font: inherit; font-weight: 600; color: var(--md-sys-color-on-surface, #202824);
      background: var(--md-sys-color-surface, #fff); border: 1px solid var(--md-sys-color-outline-variant, #c9d0c8);
    }
    .stages small { font-weight: 400; }
    .stages button[aria-pressed='true'] {
      background: var(--md-sys-color-primary, #174c3d); color: var(--md-sys-color-on-primary, #fff);
    }
    .actions { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; }
    .draft { display: grid; gap: 12px; }
    .choices { display: flex; flex-wrap: wrap; gap: 8px; }
    .drawing { overflow: auto; }
    .drawing svg { display: block; margin: 0 auto; }
    .yours { background: #f6d98f; color: #000; border-radius: 999px; }
  `;

  private selected(record: WorkflowRecord): string {
    return record.stages.some((stage) => stage.id === this.stageId) ? this.stageId! : record.stages[0].id;
  }

  override render() {
    const {latest, previous, loading, error} = workflowState.get();
    const intents = intentState.get();
    const drift = latest && intents.version !== null ? intentDrift(latest.record, intents.items) : null;
    const changes = latest && previous ? taskChanges(previous.record, latest.record) : null;
    return html`<section class="card">
      <div>
        <h2>Workflow</h2>
        <p>${latest
          ? `Version ${latest.version}, saved ${new Date(latest.savedAt).toLocaleString()}.`
          : loading ? 'Loading…' : intents.items.some((intent) => intent.status === 'active')
            ? 'No workflow yet.' : 'No workflow yet. Add an intent on the Admin tab, then design one here.'}</p>
      </div>
      ${error ? html`<p class="error" role="alert">${error}</p>` : nothing}
      ${drift && drift.added.length + drift.changed.length + drift.retired.length
        ? html`<div class="stale">The intents have changed since this was designed.
            ${list('Added', drift.added)}${list('Changed', drift.changed)}${list('Retired', drift.retired)}</div>
            ${this.updateOffer(latest!.record, intents.version)}`
        : nothing}
      ${!latest && !loading && intents.items.some((intent) => intent.status === 'active')
        ? this.updateOffer(null, intents.version) : nothing}
      ${changes && changes.added.length + changes.changed.length + changes.removed.length
        ? html`<div class="panel"><h3>Since version ${previous!.version}</h3>
            ${list('Tasks added', changes.added)}${list('Tasks changed', changes.changed)}${list('Tasks removed', changes.removed)}</div>`
        : nothing}
      ${latest ? this.stages(latest.record) : nothing}
    </section>`;
  }

  /** Offers a first workflow, or to bring it up to date, and shows it before anything is saved. */
  private updateOffer(record: WorkflowRecord | null, intentVersion: number | null) {
    const {draft, drafting, draftError} = workflowState.get();
    const error = draftError ? html`<p class="error" role="alert">${draftError}</p>` : nothing;
    if (drafting) {
      return html`<div class="panel" role="status"><p>Working. This can take a minute or two.</p>
        <md-linear-progress indeterminate></md-linear-progress></div>`;
    }
    // A draft made before the latest change to the intents is of no use.
    if (!draft || draft.intentVersion !== intentVersion) {
      return html`${error}<div class="actions">
        <md-filled-button @click=${draftWorkflow}>${record ? 'Update' : 'Design'} the workflow</md-filled-button>
        <p>Claude drafts it. You see ${record ? 'what would change' : 'it'} before anything is saved.</p></div>`;
    }
    const changes = draftChanges(record ?? {...draft.record, tasks: [], handoffs: []}, draft.record);
    return html`${error}<div class="panel draft">
      <h3>${record ? 'What would change' : 'The proposed workflow'}</h3>
      ${changes.tasks.map((task) => html`<div>
        <p><strong>${task.isNew ? 'New task' : 'Changed'}: ${task.title}</strong>
          ${task.yours ? '(yours)' : ''}${task.renamed ? ` (was "${task.renamed}")` : ''}</p>
        ${list('Steps added', task.added)}${list('Steps removed', task.removed)}
      </div>`)}
      ${list('Tasks removed', changes.removedTasks)}
      ${list('Paths added', changes.addedPaths)}${list('Paths removed', changes.removedPaths)}
      ${changes.tasks.length + changes.removedTasks.length + changes.addedPaths.length + changes.removedPaths.length
        ? nothing : html`<p>No task or path changes. The workflow already covers these intents.</p>`}
      ${list('Worth knowing', draft.notes)}
      <div class="actions">
        <md-filled-button @click=${acceptDraft}>Accept</md-filled-button>
        <md-text-button @click=${discardDraft}>Not now</md-text-button>
      </div>
    </div>`;
  }

  private stages(record: WorkflowRecord) {
    const current = this.selected(record);
    const tasks = record.tasks.filter((task) => task.stage === current);
    const task = tasks.find((entry) => entry.id === this.taskId);
    return html`
      <div class="stages" role="group" aria-label="Stages">
        ${stageSummary(record).map((stage) => html`<button
          aria-pressed=${stage.id === current}
          @click=${() => { this.stageId = stage.id; this.taskId = null; }}
        >${stage.title}<small>${stage.yours ? `${stage.yours} yours` : 'agents only'}</small></button>`)}
      </div>
      <p>Slanted yellow boxes are yours. Select a task below for its details.</p>
      <div class="drawing"></div>
      <div class="choices" role="group" aria-label="Tasks in this stage">
        ${tasks.map((entry) => html`<md-text-button
          class=${entry.actorType === 'HitL' ? 'yours' : ''}
          aria-expanded=${entry === task}
          @click=${() => { this.taskId = entry === task ? null : entry.id; }}
        >${entry.title}</md-text-button>`)}
      </div>
      ${task ? this.detail(record, task) : nothing}
    `;
  }

  private detail(record: WorkflowRecord, task: WorkflowTask) {
    const titles = new Map(record.tasks.map((entry) => [entry.id, entry.title]));
    const next = record.handoffs
      .filter((handoff) => handoff.from === task.id)
      .map((handoff) => `${handoff.when ? `${handoff.when}: ` : ''}${titles.get(handoff.to)}`);
    return html`<div class="panel">
      <h3>${task.title}</h3>
      <p>${task.actorType === 'HitL' ? 'You' : `Agent (${task.actorTier})`}</p>
      ${list('Steps', task.microtasks.map((entry) => entry.text))}
      ${list('Then', next)}
      ${list('Serves', task.intents.map((key) => record.intents[key].title))}
    </div>`;
  }

  override updated(): void {
    const record = workflowState.get().latest?.record;
    void this.draw(record ? stageChart(record, this.selected(record)) : '');
  }

  private async draw(source: string): Promise<void> {
    const target = this.renderRoot.querySelector<HTMLElement>('.drawing');
    if (!target || (this.drawn === source && target.childElementCount)) return;
    this.drawn = source;
    try {
      // Mermaid is large, so it is fetched only when there is a chart to draw.
      const {default: mermaid} = await import('mermaid');
      mermaid.initialize({startOnLoad: false, securityLevel: 'strict', theme: 'neutral', flowchart: {useMaxWidth: false}});
      const {svg} = await mermaid.render(`df-workflow-${++drawings}`, source);
      if (this.drawn === source) target.innerHTML = svg;
    } catch (error) {
      console.error('The workflow could not be drawn', error);
      target.textContent = 'This chart could not be drawn.';
    }
  }
}

const list = (title: string, items: string[]) =>
  items.length ? html`<h3>${title}</h3><ul>${items.map((item) => html`<li>${item}</li>`)}</ul>` : nothing;

declare global {
  interface HTMLElementTagNameMap {
    'df-workflow': DfWorkflow;
  }
}
