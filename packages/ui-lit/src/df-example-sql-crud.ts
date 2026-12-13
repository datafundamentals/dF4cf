import {SignalWatcher} from '@lit-labs/signals';
import {css, html, LitElement, nothing} from 'lit';
import {customElement, state} from 'lit/decorators.js';
import {exampleSqlCrudState} from '@df/state';
import type {ExampleSqlCrudRecord} from '@df/types';
import './material-design-init.js';
import './df-example-sql-crud-form.js';
import './df-example-sql-crud-list.js';

/**
 * Reusable `myExampleSQL_CRUD` widget demonstrating signals-first SQL CRUD:
 * reads `exampleSqlCrudState` via SignalWatcher and relays user intent via events.
 */
@customElement('df-example-sql-crud')
export class DfExampleSqlCrud extends SignalWatcher(LitElement) {
  @state() declare private editingItem: ExampleSqlCrudRecord | null;

  constructor() {
    super();
    this.editingItem = null;
  }

  static override styles = css`
    :host {
      display: block;
    }

    .card {
      margin: 20px 0 8px;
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
    this.renderRoot.querySelector('df-example-sql-crud-form')?.reset();
  }

  override render() {
    const crudState = exampleSqlCrudState.get();
    return html`
      <section class="card" aria-labelledby="example-sql-crud-heading">
        <div class="header">
          <div>
            <h2 id="example-sql-crud-heading">myExampleSQL_CRUD</h2>
            <p class="subtitle">
              Reusable @df/ui-lit widgets + @df/state Signals + D1 SQL CRUD (${crudState.items.length} records)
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

        <df-example-sql-crud-form
          .editingItem=${this.editingItem}
          .saving=${crudState.saving}
          @df-example-sql-crud-form-submit=${this.handleFormSubmit}
          @df-example-sql-crud-form-cancel=${this.handleFormCancel}
        ></df-example-sql-crud-form>

        <df-example-sql-crud-list
          .items=${crudState.items}
          .loading=${crudState.loading}
          .saving=${crudState.saving}
          @df-example-sql-crud-list-edit=${this.handleListEdit}
          @df-example-sql-crud-list-delete=${this.handleListDelete}
        ></df-example-sql-crud-list>
      </section>
    `;
  }

  private handleRefresh = (): void => {
    this.dispatchEvent(
      new CustomEvent('df-example-sql-crud-refresh', {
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
        new CustomEvent('df-example-sql-crud-update', {
          detail: {id, title, notes},
          bubbles: true,
          composed: true,
        })
      );
      return;
    }
    this.dispatchEvent(
      new CustomEvent('df-example-sql-crud-create', {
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
    event: CustomEvent<{item: ExampleSqlCrudRecord}>
  ): void => {
    this.editingItem = event.detail.item;
  };

  private handleListDelete = (event: CustomEvent<{id: string}>): void => {
    if (this.editingItem?.id === event.detail.id) {
      this.editingItem = null;
    }
    this.dispatchEvent(
      new CustomEvent('df-example-sql-crud-delete', {
        detail: {id: event.detail.id},
        bubbles: true,
        composed: true,
      })
    );
  };
}

declare global {
  interface HTMLElementTagNameMap {
    'df-example-sql-crud': DfExampleSqlCrud;
  }
}
