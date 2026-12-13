import {css, html, LitElement} from 'lit';
import {customElement, property} from 'lit/decorators.js';
import type {ExampleStorageCrdRecord} from '@df/types';

/**
 * Reusable presentation list for Storage CRD blobs (Retrieve + Delete only; no Update).
 * Emits `df-example-storage-crd-list-delete`.
 */
@customElement('df-example-storage-crd-list')
export class DfExampleStorageCrdList extends LitElement {
  @property({attribute: false}) declare items: ExampleStorageCrdRecord[];
  @property({type: Boolean}) declare loading: boolean;
  @property({type: String}) declare deletingKey: string | null;

  constructor() {
    super();
    this.items = [];
    this.loading = false;
    this.deletingKey = null;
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

    .lead {
      display: flex;
      align-items: center;
      gap: 12px;
      min-width: 0;
    }

    .preview {
      width: 56px;
      height: 56px;
      object-fit: cover;
      border-radius: 8px;
      border: 1px solid var(--md-sys-color-outline-variant, #c9d0c8);
      flex-shrink: 0;
      background: var(--md-sys-color-surface-container, #e9eee7);
    }

    .file-badge {
      width: 56px;
      height: 56px;
      border-radius: 8px;
      border: 1px solid var(--md-sys-color-outline-variant, #c9d0c8);
      background: var(--md-sys-color-surface-container, #e9eee7);
      display: grid;
      place-items: center;
      font-size: 0.72rem;
      font-weight: 700;
      color: var(--md-sys-color-primary, #174c3d);
      flex-shrink: 0;
    }

    .copy {
      min-width: 0;
    }

    .title {
      font-weight: 600;
      color: var(--md-sys-color-on-surface, #202824);
      word-break: break-word;
    }

    .meta {
      margin-top: 3px;
      font-size: 0.8rem;
      color: var(--md-sys-color-on-surface-variant, #5b6961);
    }

    .row-actions {
      display: flex;
      align-items: center;
      gap: 8px;
      flex-shrink: 0;
    }

    .download-link {
      font-size: 0.86rem;
      font-weight: 600;
      color: var(--md-sys-color-primary, #174c3d);
      text-decoration: none;
      padding: 6px 10px;
      border-radius: 8px;
      border: 1px solid var(--md-sys-color-outline-variant, #c9d0c8);
    }

    .download-link:hover {
      background: var(--md-sys-color-surface-container, #e9eee7);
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
      return html`<p class="empty">Loading stored blobs…</p>`;
    }
    if (this.items.length === 0) {
      return html`<p class="empty">No stored blobs yet. Upload one above via df-upload-link.</p>`;
    }
    return html`
      <ul>
        ${this.items.map((item) => {
          const isImage =
            item.contentType.startsWith('image/') ||
            /\.(png|jpe?g|gif|webp|svg)(\?|$)/i.test(item.fileName);
          const isDeleting = this.deletingKey === item.key;
          return html`
            <li>
              <div class="lead">
                ${isImage
                  ? html`<img
                      class="preview"
                      src=${item.downloadUrl}
                      alt=${item.fileName}
                    />`
                  : html`<div class="file-badge">BLOB</div>`}
                <div class="copy">
                  <div class="title">${item.fileName}</div>
                  <div class="meta">
                    ${item.contentType} · ${formatBytes(item.size)}
                  </div>
                </div>
              </div>
              <div class="row-actions">
                <a
                  class="download-link"
                  href=${item.downloadUrl}
                  download=${item.fileName}
                  target="_blank"
                  rel="noopener"
                >
                  Download
                </a>
                <md-text-button
                  type="button"
                  ?disabled=${isDeleting}
                  @click=${() => this.emitDelete(item.key)}
                >
                  ${isDeleting ? 'Deleting…' : 'Delete'}
                </md-text-button>
              </div>
            </li>
          `;
        })}
      </ul>
    `;
  }

  private emitDelete(key: string): void {
    this.dispatchEvent(
      new CustomEvent('df-example-storage-crd-list-delete', {
        detail: {key},
        bubbles: true,
        composed: true,
      })
    );
  }
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

declare global {
  interface HTMLElementTagNameMap {
    'df-example-storage-crd-list': DfExampleStorageCrdList;
  }
}
