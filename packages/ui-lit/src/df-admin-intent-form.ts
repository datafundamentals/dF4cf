import {css, html, LitElement, nothing, type PropertyValues} from 'lit';
import {customElement, property, state} from 'lit/decorators.js';
import type {Intent, IntentType} from '@df/types';
import './material-design-init.js';
import {offeredTypes, typeLabel} from './intent-labels.js';

export interface IntentFormValue {
  type: IntentType;
  statement: string;
  reason: string;
}

/**
 * Adds an intent, edits `editingItem`, or turns it into an intent if it is a waiting finding.
 * Emits `df-admin-intent-form-submit` and `df-admin-intent-form-cancel`.
 */
@customElement('df-admin-intent-form')
export class DfAdminIntentForm extends LitElement {
  @property({attribute: false}) declare editingItem: Intent | null;
  @property({type: Boolean}) declare saving: boolean;

  @state() declare private typeValue: IntentType;
  @state() declare private statementValue: string;
  @state() declare private reasonValue: string;

  constructor() {
    super();
    this.editingItem = null;
    this.saving = false;
    this.typeValue = 'invariant';
    this.statementValue = '';
    this.reasonValue = '';
  }

  static override styles = css`
    :host { display: block; }
    form { display: grid; gap: 12px; }
    md-outlined-select { max-width: 320px; }
    md-outlined-text-field { width: 100%; }
    .help { margin: -6px 0 0; font-size: 0.85rem; color: var(--md-sys-color-on-surface-variant, #4d5d54); }
    .resolving { margin: 0; font-weight: 600; white-space: pre-wrap; }
    .actions { display: flex; flex-wrap: wrap; gap: 10px; }
  `;

  override willUpdate(changed: PropertyValues<this>): void {
    if (!changed.has('editingItem')) return;
    // A newer revision of the same intent must not wipe what is being typed.
    const before = changed.get('editingItem') as Intent | null | undefined;
    if (before?.id === this.editingItem?.id) return;
    this.reset();
  }

  public reset(): void {
    // A finding describes what happened; the intent says what should be true instead.
    const finding = this.editingItem?.status === 'waiting' ? this.editingItem : null;
    this.typeValue = finding ? 'find-a-way-invariant' : (this.editingItem?.type ?? 'invariant');
    this.statementValue = finding
      ? (finding.finding?.wished ?? '')
      : (this.editingItem?.statement ?? '');
    this.reasonValue = '';
  }

  override render() {
    const isEditing = this.editingItem !== null;
    const isResolving = this.editingItem?.status === 'waiting';
    const offered = offeredTypes.some((entry) => entry.type === this.typeValue);
    const types = offered
      ? offeredTypes
      : [...offeredTypes, {type: this.typeValue, label: typeLabel(this.typeValue), help: ''}];
    return html`
      <form @submit=${this.handleSubmit}>
        ${isResolving
          ? html`<p class="resolving">${this.editingItem?.statement}</p>`
          : nothing}
        <md-outlined-select
          label="Kind"
          ?disabled=${this.saving}
          @change=${(event: Event) => {
            this.typeValue = (event.target as HTMLInputElement).value as IntentType;
          }}
        >
          ${types.map(
            (entry) => html`<md-select-option
              value=${entry.type}
              ?selected=${entry.type === this.typeValue}
            >
              <div slot="headline">${entry.label}</div>
            </md-select-option>`
          )}
        </md-outlined-select>
        <p class="help">${types.find((entry) => entry.type === this.typeValue)?.help}</p>
        <md-outlined-text-field
          class="statement"
          type="textarea"
          rows="2"
          label="What should be true"
          maxlength="1000"
          .value=${this.statementValue}
          ?disabled=${this.saving}
          @input=${(event: Event) => {
            this.statementValue = (event.target as HTMLInputElement).value;
          }}
        ></md-outlined-text-field>
        <md-outlined-text-field
          class="reason"
          label=${isEditing && !isResolving ? 'Why this change (optional)' : 'Because (optional)'}
          maxlength="500"
          .value=${this.reasonValue}
          ?disabled=${this.saving}
          @input=${(event: Event) => {
            this.reasonValue = (event.target as HTMLInputElement).value;
          }}
        ></md-outlined-text-field>
        <div class="actions">
          <md-filled-button type="submit" ?disabled=${this.saving || !this.statementValue.trim()}>
            ${isResolving ? 'Make it an intent' : isEditing ? 'Save changes' : 'Add intent'}
          </md-filled-button>
          ${isEditing
            ? html`<md-outlined-button type="button" ?disabled=${this.saving} @click=${this.handleCancel}>
                Cancel
              </md-outlined-button>`
            : nothing}
        </div>
      </form>
    `;
  }

  private handleSubmit = (event: Event): void => {
    event.preventDefault();
    const statement = this.statementValue.trim();
    if (!statement) return;
    this.dispatchEvent(
      new CustomEvent<IntentFormValue>('df-admin-intent-form-submit', {
        detail: {type: this.typeValue, statement, reason: this.reasonValue.trim()},
        bubbles: true,
        composed: true,
      })
    );
  };

  private handleCancel = (): void => {
    this.dispatchEvent(
      new CustomEvent('df-admin-intent-form-cancel', {bubbles: true, composed: true})
    );
  };
}

declare global {
  interface HTMLElementTagNameMap {
    'df-admin-intent-form': DfAdminIntentForm;
  }
}
