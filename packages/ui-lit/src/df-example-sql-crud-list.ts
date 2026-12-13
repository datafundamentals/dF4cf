import {css, html, LitElement} from 'lit';
import {customElement, property} from 'lit/decorators.js';
import type {ExampleSqlCrudRecord} from '@df/types';

/**
 * Reusable presentation list for SQL CRUD records.
 * Emits `df-example-sql-crud-list-edit` and `df-example-sql-crud-list-delete`.
 */
@customElement('df-example-sql-crud-list')
export class DfExampleSqlCrudList extends LitElement {
  @property({attribute: false}) declare items: ExampleSqlCrudRecord[];
  @property({type: Boolean}) declare loading: boolean;
  @property({type: Boolean}) declare saving: boolean;

  constructor() {
    super();
    this.items = [];
    this.loading = false;
    this.saving = false;
  }

  static override styles = css`
    :host {
      display: block;
    }

    .empty {
      margin: 0;
      padding: 12px 0 4px;
      color: var(--md-sys-color-on-surface-variant, #4d5d54);
      font-size: 0.9rem;
    }

    ul {
      list-style: none;
      margin: 0;
      padding: 0;
      display: grid;
      gap: 10px;
    }

    li {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 12px;
      padding: 12px 14px;
      border-radius: 10px;
      background: var(--md-sys-color-surface, #ffffff);
      border: 1px solid var(--md-sys-color-outline-variant, #c9d0c8);
    }

    .copy {
      min-width: 0;
    }

    .title {
      font-weight: 600;
      color: var(--md-sys-color-on-surface, #202824);
      word-break: break-word;
    }

    .notes {
      margin-top: 2px;
      font-size: 0.88rem;
      color: var(--md-sys-color-on-surface-variant, #4d5d54);
      word-break: break-word;
    }

    .meta {
      margin-top: 4px;
      font-size: 0.78rem;
      color: var(--md-sys-color-on-surface-variant, #5b6961);
    }

    .row-actions {
      display: flex;
      gap: 6px;
      flex-shrink: 0;
    }

    @media (max-width: 600px) {
      li {
        flex-direction: column;
        align-items: stretch;
      }

      .row-actions {
        justify-content: flex-end;
      }
    }
  `;

  override render() {
    if (this.loading && this.items.length === 0) {
      return html`<p class="empty">Loading SQL records…</p>`;
    }
    if (this.items.length === 0) {
      return html`<p class="empty">No SQL records yet. Add one above to test D1 CRUD.</p>`;
    }
    return html`
      <ul>
        ${this.items.map(
          (item) => html`
            <li>
              <div class="copy">
                <div class="title">${item.title}</div>
                ${item.notes ? html`<div class="notes">${item.notes}</div>` : null}
                <div class="meta">by ${item.created_by}</div>
              </div>
              <div class="row-actions">
                <md-outlined-button
                  type="button"
                  ?disabled=${this.saving}
                  @click=${() => this.emitEdit(item)}
                >
                  Edit
                </md-outlined-button>
                <md-text-button
                  type="button"
                  ?disabled=${this.saving}
                  @click=${() => this.emitDelete(item.id)}
                >
                  Delete
                </md-text-button>
              </div>
            </li>
          `
        )}
      </ul>
    `;
  }

  private emitEdit(item: ExampleSqlCrudRecord): void {
    this.dispatchEvent(
      new CustomEvent('df-example-sql-crud-list-edit', {
        detail: {item},
        bubbles: true,
        composed: true,
      })
    );
  }

  private emitDelete(id: string): void {
    this.dispatchEvent(
      new CustomEvent('df-example-sql-crud-list-delete', {
        detail: {id},
        bubbles: true,
        composed: true,
      })
    );
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'df-example-sql-crud-list': DfExampleSqlCrudList;
  }
}
