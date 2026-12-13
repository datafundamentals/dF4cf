import {css, html, LitElement, nothing, type PropertyValues} from 'lit';
import {customElement, property, state} from 'lit/decorators.js';
import type {ExampleSqlCrudRecord} from '@df/types';

/**
 * Reusable MD3 form widget for creating or editing a SQL CRUD record.
 * Emits `df-example-sql-crud-form-submit` and `df-example-sql-crud-form-cancel`.
 */
@customElement('df-example-sql-crud-form')
export class DfExampleSqlCrudForm extends LitElement {
  @property({attribute: false}) declare editingItem: ExampleSqlCrudRecord | null;
  @property({type: Boolean}) declare saving: boolean;

  @state() declare private titleValue: string;
  @state() declare private notesValue: string;

  constructor() {
    super();
    this.editingItem = null;
    this.saving = false;
    this.titleValue = '';
    this.notesValue = '';
  }

  static override styles = css`
    :host {
      display: block;
    }

    form {
      display: grid;
      gap: 12px;
    }

    .fields {
      display: grid;
      grid-template-columns: minmax(0, 1fr) minmax(0, 1.4fr);
      gap: 12px;
    }

    md-outlined-text-field {
      width: 100%;
    }

    .actions {
      display: flex;
      flex-wrap: wrap;
      gap: 10px;
      align-items: center;
    }

    @media (max-width: 720px) {
      .fields {
        grid-template-columns: 1fr;
      }
    }
  `;

  override willUpdate(changed: PropertyValues<this>): void {
    if (changed.has('editingItem')) {
      this.titleValue = this.editingItem?.title ?? '';
      this.notesValue = this.editingItem?.notes ?? '';
    }
  }

  public reset(): void {
    this.titleValue = '';
    this.notesValue = '';
  }

  override render() {
    const isEditing = this.editingItem !== null;
    const canSubmit = !this.saving && this.titleValue.trim().length > 0;
    return html`
      <form @submit=${this.handleSubmit}>
        <div class="fields">
          <md-outlined-text-field
            label="Title"
            required
            maxlength="120"
            .value=${this.titleValue}
            ?disabled=${this.saving}
            @input=${(event: Event) => {
              this.titleValue = (event.target as HTMLInputElement).value;
            }}
          ></md-outlined-text-field>
          <md-outlined-text-field
            label="Notes"
            maxlength="500"
            .value=${this.notesValue}
            ?disabled=${this.saving}
            @input=${(event: Event) => {
              this.notesValue = (event.target as HTMLInputElement).value;
            }}
          ></md-outlined-text-field>
        </div>
        <div class="actions">
          <md-filled-button type="submit" ?disabled=${!canSubmit}>
            ${isEditing ? 'Save changes' : 'Add SQL record'}
          </md-filled-button>
          ${isEditing
            ? html`<md-outlined-button
                type="button"
                ?disabled=${this.saving}
                @click=${this.handleCancel}
              >
                Cancel
              </md-outlined-button>`
            : nothing}
        </div>
      </form>
    `;
  }

  private handleSubmit = (event: Event): void => {
    event.preventDefault();
    const title = this.titleValue.trim();
    if (!title) return;
    this.dispatchEvent(
      new CustomEvent('df-example-sql-crud-form-submit', {
        detail: {
          id: this.editingItem?.id ?? null,
          title,
          notes: this.notesValue.trim(),
        },
        bubbles: true,
        composed: true,
      })
    );
  };

  private handleCancel = (): void => {
    this.reset();
    this.dispatchEvent(
      new CustomEvent('df-example-sql-crud-form-cancel', {
        detail: {},
        bubbles: true,
        composed: true,
      })
    );
  };
}

declare global {
  interface HTMLElementTagNameMap {
    'df-example-sql-crud-form': DfExampleSqlCrudForm;
  }
}
