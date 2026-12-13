import {SignalWatcher} from '@lit-labs/signals';
import {css, html, LitElement, nothing} from 'lit';
import {customElement, state} from 'lit/decorators.js';
import {exampleKvCrudState} from '@df/state';
import type {ExampleKvCrudRecord} from '@df/types';
import './material-design-init.js';
import './df-example-kv-crud-form.js';
import './df-example-kv-crud-list.js';

/**
 * Reusable `myExampleKV_CRUD` widget demonstrating signals-first KV CRUD:
 * reads `exampleKvCrudState` via SignalWatcher and relays user intent via events.
 */
@customElement('df-example-kv-crud')
export class DfExampleKvCrud extends SignalWatcher(LitElement) {
  @state() declare private editingItem: ExampleKvCrudRecord | null;

  constructor() {
    super();
    this.editingItem = null;
  }

  static override styles = css`
    :host {
      display: block;
    }

    .card {
      margin: 12px 0 8px;
      padding: 18px 20px;
      border-radius: 14px;
      background: var(--md-sys-color-surface-container, #e9eee7);
      border: 1px solid var(--md-sys-color-outline-variant, #c9d0c8);
      display: grid;
      gap: 14px;
    }

    .header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 12px;
      flex-wrap: wrap;
    }

    h2 {
      margin: 0;
      font-size: 1.15rem;
      color: var(--md-sys-color-primary, #174c3d);
    }

    .subtitle {
      margin: 2px 0 0;
      font-size: 0.85rem;
      color: var(--md-sys-color-on-surface-variant, #4d5d54);
    }

    .error {
      margin: 0;
      padding: 10px 12px;
      border-left: 3px solid var(--md-sys-color-error, #812f22);
      background: #f8e9e5;
      color: var(--md-sys-color-error, #812f22);
      font-size: 0.9rem;
    }
  `;

  public resetForm(): void {
    this.editingItem = null;
    this.renderRoot.querySelector('df-example-kv-crud-form')?.reset();
  }

  override render() {
    const crudState = exampleKvCrudState.get();
    return html`
      <section class="card" aria-labelledby="example-kv-crud-heading">
        <div class="header">
          <div>
            <h2 id="example-kv-crud-heading">myExampleKV_CRUD</h2>
            <p class="subtitle">
              Reusable @df/ui-lit widgets + @df/state Signals + Workers KV CRUD (${crudState.items.length} records)
            </p>
          </div>
          <md-outlined-button
            type="button"
            ?disabled=${crudState.loading || crudState.saving}
            @click=${this.handleRefresh}
          >
            Refresh
          </md-outlined-button>
        </div>

        ${crudState.loading || crudState.saving
          ? html`<md-linear-progress indeterminate></md-linear-progress>`
          : nothing}
        ${crudState.error
          ? html`<p class="error" role="alert">${crudState.error}</p>`
          : nothing}

        <df-example-kv-crud-form
          .editingItem=${this.editingItem}
          .saving=${crudState.saving}
          @df-example-kv-crud-form-submit=${this.handleFormSubmit}
          @df-example-kv-crud-form-cancel=${this.handleFormCancel}
        ></df-example-kv-crud-form>

        <df-example-kv-crud-list
          .items=${crudState.items}
          .loading=${crudState.loading}
          .saving=${crudState.saving}
          @df-example-kv-crud-list-edit=${this.handleListEdit}
          @df-example-kv-crud-list-delete=${this.handleListDelete}
        ></df-example-kv-crud-list>
      </section>
    `;
  }

  private handleRefresh = (): void => {
    this.dispatchEvent(
      new CustomEvent('df-example-kv-crud-refresh', {
        detail: {},
        bubbles: true,
        composed: true,
      })
    );
  };

  private handleFormSubmit = (
    event: CustomEvent<{id: string | null; title: string; notes: string}>
  ): void => {
    const {id, title, notes} = event.detail;
    if (id) {
      this.dispatchEvent(
        new CustomEvent('df-example-kv-crud-update', {
          detail: {id, title, notes},
          bubbles: true,
          composed: true,
        })
      );
      return;
    }
    this.dispatchEvent(
      new CustomEvent('df-example-kv-crud-create', {
        detail: {title, notes},
        bubbles: true,
        composed: true,
      })
    );
  };

  private handleFormCancel = (): void => {
    this.editingItem = null;
  };

  private handleListEdit = (
    event: CustomEvent<{item: ExampleKvCrudRecord}>
  ): void => {
    this.editingItem = event.detail.item;
  };

  private handleListDelete = (event: CustomEvent<{id: string}>): void => {
    if (this.editingItem?.id === event.detail.id) {
      this.editingItem = null;
    }
    this.dispatchEvent(
      new CustomEvent('df-example-kv-crud-delete', {
        detail: {id: event.detail.id},
        bubbles: true,
        composed: true,
      })
    );
  };
}

declare global {
  interface HTMLElementTagNameMap {
    'df-example-kv-crud': DfExampleKvCrud;
  }
}
