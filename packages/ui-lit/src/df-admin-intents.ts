import {SignalWatcher} from '@lit-labs/signals';
import {css, html, LitElement, nothing} from 'lit';
import {customElement, state} from 'lit/decorators.js';
import {addIntent, intentState, loadIntentHistory, loadIntents, reviseIntent} from '@df/state';
import type {Intent, IntentChanges} from '@df/types';
import './material-design-init.js';
import './df-admin-intent-form.js';
import type {IntentFormValue} from './df-admin-intent-form.js';
import {typeLabel} from './intent-labels.js';

/**
 * The Admin panel: the only place intents are created or changed. See docs/ADMIN_PANEL_SPEC.md.
 * Loading the list is left to the app, which knows when someone has signed in.
 */
@customElement('df-admin-intents')
export class DfAdminIntents extends SignalWatcher(LitElement) {
  @state() declare private editingItem: Intent | null;
  /** The rule whose "what should still happen?" question is open. */
  @state() declare private asking: Intent | null;
  @state() declare private answer: string;
  @state() declare private showRetired: boolean;
  @state() declare private history: {id: string; revisions: Intent[]} | null;

  constructor() {
    super();
    this.editingItem = null;
    this.asking = null;
    this.answer = '';
    this.showRetired = false;
    this.history = null;
  }

  static override styles = css`
    :host { display: block; }
    .card {
      margin: 20px 0 8px; padding: 18px 20px; display: grid; gap: 14px; border-radius: 14px;
      background: var(--md-sys-color-surface-container, #e9eee7);
      border: 1px solid var(--md-sys-color-outline-variant, #c9d0c8);
    }
    .header { display: flex; justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap; }
    .tools { display: flex; align-items: center; gap: 14px; flex-wrap: wrap; }
    label { display: flex; align-items: center; gap: 8px; font-size: 0.9rem; }
    h2 { margin: 0; font-size: 1.15rem; color: var(--md-sys-color-primary, #174c3d); }
    .subtitle, .meta, .empty { margin: 2px 0 0; font-size: 0.85rem; color: var(--md-sys-color-on-surface-variant, #4d5d54); }
    .error {
      margin: 0; padding: 10px 12px; font-size: 0.9rem; background: #f8e9e5;
      border-left: 3px solid var(--md-sys-color-error, #812f22); color: var(--md-sys-color-error, #812f22);
    }
    .question {
      display: grid; gap: 10px; padding: 12px 14px; border-radius: 10px;
      border: 2px solid var(--md-sys-color-primary, #174c3d); background: var(--md-sys-color-surface, #fff);
    }
    .question p { margin: 0; }
    ul { list-style: none; margin: 0; padding: 0; display: grid; gap: 10px; }
    li.intent {
      display: grid; gap: 8px; padding: 12px 14px; border-radius: 10px;
      background: var(--md-sys-color-surface, #fff);
      border: 1px solid var(--md-sys-color-outline-variant, #c9d0c8);
    }
    li.waiting { border-left: 4px solid #9d442f; }
    li.retired .statement { text-decoration: line-through; }
    .kind { font-size: 0.75rem; font-weight: 700; text-transform: uppercase; color: #9d442f; }
    .statement { font-weight: 600; white-space: pre-wrap; word-break: break-word; }
    .actions { display: flex; flex-wrap: wrap; gap: 6px; justify-content: flex-end; }
    ol { margin: 0; padding-left: 20px; display: grid; gap: 6px; font-size: 0.88rem; }
  `;

  override render() {
    const {items, version, loading, saving, error} = intentState.get();
    const shown = items.filter((item) => this.showRetired || item.status !== 'retired');
    return html`
      <section class="card" aria-labelledby="admin-intents-heading">
        <div class="header">
          <div>
            <h2 id="admin-intents-heading">Intents</h2>
            <p class="subtitle">
              What should be true, not how to do it.${version === null ? nothing : ` Version ${version}.`}
            </p>
          </div>
          <div class="tools">
            <label>
              <md-switch
                aria-label="Show retired"
                ?selected=${this.showRetired}
                @change=${(event: Event) => {
                  this.showRetired = (event.target as unknown as {selected: boolean}).selected;
                }}
              ></md-switch>
              Show retired
            </label>
            <md-outlined-button type="button" ?disabled=${loading || saving} @click=${() => loadIntents()}>
              Refresh
            </md-outlined-button>
          </div>
        </div>

        ${loading || saving ? html`<md-linear-progress indeterminate></md-linear-progress>` : nothing}
        ${error ? html`<p class="error" role="alert">${error}</p>` : nothing}

        <df-admin-intent-form
          .editingItem=${this.editingItem}
          .saving=${saving}
          @df-admin-intent-form-submit=${this.handleSubmit}
          @df-admin-intent-form-cancel=${() => (this.editingItem = null)}
        ></df-admin-intent-form>

        ${this.asking ? this.renderQuestion(this.asking, saving) : nothing}

        ${shown.length === 0
          ? html`<p class="empty">${loading ? 'Loading intents…' : 'No intents yet. Add the first one above.'}</p>`
          : html`<ul>${shown.map((item) => this.renderIntent(item, saving))}</ul>`}
      </section>
    `;
  }

  private renderQuestion(rule: Intent, saving: boolean) {
    return html`
      <div class="question" role="group" aria-label="What should still happen">
        <p><strong>When this blocks the way, what should still happen?</strong></p>
        <p class="meta">${rule.statement}</p>
        <md-outlined-text-field
          label="What should still happen"
          maxlength="1000"
          .value=${this.answer}
          ?disabled=${saving}
          @input=${(event: Event) => {
            this.answer = (event.target as HTMLInputElement).value;
          }}
        ></md-outlined-text-field>
        <p class="meta">If you skip this: find another way, keep other work going, and ask you.</p>
        <div class="actions">
          <md-text-button type="button" class="skip" @click=${this.closeQuestion}>Skip</md-text-button>
          <md-filled-button
            type="button"
            class="save-answer"
            ?disabled=${saving || !this.answer.trim()}
            @click=${this.saveAnswer}
          >
            Save answer
          </md-filled-button>
        </div>
      </div>
    `;
  }

  private renderIntent(item: Intent, saving: boolean) {
    const open = this.history?.id === item.id ? this.history : null;
    return html`
      <li class="intent ${item.status}">
        <div>
          <div class="kind">
            ${item.status === 'waiting' ? 'Waiting for you' : typeLabel(item.type)}${item.status === 'retired'
              ? ' · retired'
              : ''}
          </div>
          <div class="statement">${item.statement}</div>
          <div class="meta">
            by ${item.author}, ${new Date(item.date).toLocaleString()}, revision ${item.revision}
          </div>
          ${item.status === 'waiting'
            ? html`<div class="meta">Resolving a finding here is not built yet.</div>`
            : nothing}
        </div>
        <div class="actions">
          <md-text-button type="button" class="history" @click=${() => this.toggleHistory(item.id)}>
            ${open ? 'Hide history' : 'History'}
          </md-text-button>
          ${item.status === 'active'
            ? html`
                <md-outlined-button type="button" class="edit" ?disabled=${saving} @click=${() => (this.editingItem = item)}>
                  Edit
                </md-outlined-button>
                <md-text-button type="button" class="retire" ?disabled=${saving} @click=${() => this.change(item, {status: 'retired'})}>
                  Retire
                </md-text-button>
              `
            : nothing}
          ${item.status === 'retired' && item.type
            ? html`<md-outlined-button type="button" class="restore" ?disabled=${saving} @click=${() => this.change(item, {status: 'active'})}>
                Restore
              </md-outlined-button>`
            : nothing}
        </div>
        ${open
          ? html`<ol>
              ${open.revisions.map(
                (entry) => html`<li>
                  ${entry.statement}
                  <div class="meta">
                    ${entry.status}, ${typeLabel(entry.type)} · ${entry.author},
                    ${new Date(entry.date).toLocaleString()}${entry.reason ? ` · because ${entry.reason}` : ''}
                  </div>
                </li>`
              )}
            </ol>`
          : nothing}
      </li>
    `;
  }

  private handleSubmit = async (event: CustomEvent<IntentFormValue>): Promise<void> => {
    const editing = this.editingItem;
    try {
      const saved = editing
        ? await reviseIntent(editing.id, editing.revision, event.detail)
        : await addIntent(event.detail);
      this.editingItem = null;
      // With no item being edited both before and after an add, the form must be told to clear.
      this.renderRoot.querySelector('df-admin-intent-form')?.reset();
      await this.refreshHistory(saved.id);
      this.askAbout(saved);
    } catch {
      // The store publishes the error. Keep the form, against the revision now current.
      if (editing) {
        this.editingItem = intentState.get().items.find((item) => item.id === editing.id) ?? null;
      }
    }
  };

  /** A rule with nothing promised for when it blocks prompts the question. */
  private askAbout(rule: Intent): void {
    const answered = intentState
      .get()
      .items.some(
        (item) =>
          item.status === 'active' &&
          item.type === 'find-a-way-invariant' &&
          item.relatedTo.includes(rule.id)
      );
    this.answer = '';
    this.asking = rule.type === 'invariant' && !answered ? rule : null;
  }

  private closeQuestion = (): void => {
    this.asking = null;
    this.answer = '';
  };

  private saveAnswer = async (): Promise<void> => {
    const rule = this.asking;
    if (!rule) return;
    try {
      await addIntent({
        type: 'find-a-way-invariant',
        statement: this.answer.trim(),
        relatedTo: [rule.id],
      });
      this.closeQuestion();
    } catch { /* The store publishes the error, and the answer stays for another try. */ }
  };

  private async change(item: Intent, changes: IntentChanges): Promise<void> {
    try {
      await reviseIntent(item.id, item.revision, changes);
      if (this.editingItem?.id === item.id) this.editingItem = null;
      if (this.asking?.id === item.id) this.closeQuestion();
      await this.refreshHistory(item.id);
    } catch { /* The store publishes the error. */ }
  }

  private async toggleHistory(id: string): Promise<void> {
    if (this.history?.id === id) {
      this.history = null;
      return;
    }
    try {
      this.history = {id, revisions: await loadIntentHistory(id)};
    } catch { /* The store publishes the error. */ }
  }

  private async refreshHistory(id: string): Promise<void> {
    if (this.history?.id !== id) return;
    try {
      this.history = {id, revisions: await loadIntentHistory(id)};
    } catch {
      this.history = null;
    }
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'df-admin-intents': DfAdminIntents;
  }
}
