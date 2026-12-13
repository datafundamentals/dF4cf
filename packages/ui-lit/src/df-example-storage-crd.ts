import {SignalWatcher} from '@lit-labs/signals';
import {css, html, LitElement, nothing} from 'lit';
import {customElement} from 'lit/decorators.js';
import {exampleStorageCrdState} from '@df/state';
import './material-design-init.js';
import './df-upload-link.js';
import './df-example-storage-crd-list.js';

/**
 * Reusable `myExampleStorage_CRD` widget demonstrating signals-first blob CRD
 * (Create via `<df-upload-link>`, Retrieve via image preview / download, Delete; no Update).
 */
@customElement('df-example-storage-crd')
export class DfExampleStorageCrd extends SignalWatcher(LitElement) {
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

    .upload-box {
      padding: 10px 12px;
      border-radius: 10px;
      background: var(--md-sys-color-surface, #ffffff);
      border: 1px solid var(--md-sys-color-outline-variant, #c9d0c8);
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

  override render() {
    const crdState = exampleStorageCrdState.get();
    return html`
      <section class="card" aria-labelledby="example-storage-crd-heading">
        <div class="header">
          <div>
            <h2 id="example-storage-crd-heading">myExampleStorage_CRD</h2>
            <p class="subtitle">
              Reusable @df/ui-lit widgets + df-upload-link + R2 Storage CRD (${crdState.items.length} blobs, no Update)
            </p>
          </div>
          <md-outlined-button
            type="button"
            ?disabled=${crdState.loading || crdState.deletingKey !== null}
            @click=${this.handleRefresh}
          >
            Refresh
          </md-outlined-button>
        </div>

        ${crdState.loading || crdState.deletingKey !== null
          ? html`<md-linear-progress indeterminate></md-linear-progress>`
          : nothing}
        ${crdState.error
          ? html`<p class="error" role="alert">${crdState.error}</p>`
          : nothing}

        <div class="upload-box">
          <df-upload-link
            label="Upload blob:"
            resourceLinkType="file"
            resourcePageType="resource"
            uploadSubpath="example-storage"
            @upload-link-gather-url=${this.handleUploadGathered}
          ></df-upload-link>
        </div>

        <df-example-storage-crd-list
          .items=${crdState.items}
          .loading=${crdState.loading}
          .deletingKey=${crdState.deletingKey}
          @df-example-storage-crd-list-delete=${this.handleListDelete}
        ></df-example-storage-crd-list>
      </section>
    `;
  }

  private handleRefresh = (): void => {
    this.dispatchEvent(
      new CustomEvent('df-example-storage-crd-refresh', {
        detail: {},
        bubbles: true,
        composed: true,
      })
    );
  };

  private handleUploadGathered = (event: CustomEvent): void => {
    this.dispatchEvent(
      new CustomEvent('df-example-storage-crd-created', {
        detail: event.detail,
        bubbles: true,
        composed: true,
      })
    );
  };

  private handleListDelete = (event: CustomEvent<{key: string}>): void => {
    this.dispatchEvent(
      new CustomEvent('df-example-storage-crd-delete', {
        detail: {key: event.detail.key},
        bubbles: true,
        composed: true,
      })
    );
  };
}

declare global {
  interface HTMLElementTagNameMap {
    'df-example-storage-crd': DfExampleStorageCrd;
  }
}
