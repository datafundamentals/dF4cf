import {SignalWatcher} from '@lit-labs/signals';
import {css, html, LitElement, nothing} from 'lit';
import {customElement, state} from 'lit/decorators.js';
import type {
  ExampleKvCrudCreateInput,
  ExampleKvCrudUpdateInput,
  ExampleSqlCrudCreateInput,
  ExampleSqlCrudUpdateInput,
  InventoryPart,
} from '@df/types';
import {
  appTemplateState,
  createBucket,
  createExampleKvCrud,
  createExampleSqlCrud,
  createLocation,
  createTag,
  deleteBucket,
  deleteExampleKvCrud,
  deleteExampleSqlCrud,
  deleteExampleStorageCrd,
  deleteLocation,
  deletePart,
  deleteTag,
  decrementPart,
  intakePart,
  loadAppTemplate,
  loadExampleKvCrud,
  loadExampleSqlCrud,
  loadExampleStorageCrd,
  moveBucket,
  updatePart,
  updateBucket,
  updateExampleKvCrud,
  updateExampleSqlCrud,
  updateLocation,
  updateTag,
} from '@df/state';
import '@df/ui-lit/df-example-sql-crud';
import '@df/ui-lit/df-example-kv-crud';
import '@df/ui-lit/df-example-storage-crd';
import './app-template-panels.js';
import './bucket-record-manager.js';
import './part-edit-dialog.js';

@customElement('df-app-template')
export class AppTemplateApp extends SignalWatcher(LitElement) {
  @state() declare private assignedBucket: string;
  @state() declare private editingPart: InventoryPart | null;

  constructor() {
    super(); this.assignedBucket = ''; this.editingPart = null;
  }

  static override styles = css`
    :host { display: block; color: var(--md-sys-color-on-surface, #202824); }
    .page { max-width: 1440px; margin: 0 auto; padding: 24px clamp(16px, 3vw, 44px) 56px; }
    .masthead { display: flex; align-items: end; justify-content: space-between; gap: 18px; padding: 10px 0 24px; border-bottom: 1px solid #c9d0c8; }
    h1, p { margin-top: 0; }
    h1 { margin-bottom: 0; color: #174c3d; font: 500 clamp(2rem, 5vw, 3.4rem) Georgia, serif; }
    .eyebrow { margin-bottom: 8px; color: #9d442f; font-size: .75rem; font-weight: 700; text-transform: uppercase; }
    .identity { color: #4d5d54; font-size: .9rem; text-align: right; }
    .workspace { display: grid; grid-template-columns: minmax(300px, .8fr) minmax(0, 1.5fr); gap: clamp(22px, 4vw, 54px); padding-top: 26px; }
    .column { min-width: 0; }
    .error { margin: 12px 0; padding: 14px; border-left: 3px solid #a33e2b; background: #f8e9e5; color: #812f22; }
    @media (max-width: 820px) { .workspace { grid-template-columns: 1fr; } .masthead { align-items: start; flex-direction: column; } .identity { text-align: left; } }
    @media (max-width: 560px) { .page { padding-top: 14px; } }
  `;

  private readonly authChanged = (event: Event): void => {
    const detail = (event as CustomEvent<{newValue: unknown}>).detail;
    if (detail?.newValue) {
      void loadAppTemplate();
      void loadExampleSqlCrud();
      void loadExampleKvCrud();
      void loadExampleStorageCrd();
    }
  };

  override connectedCallback(): void {
    super.connectedCallback();
    document.addEventListener('df-standard-pioneer-auth-wrapper-user-changed', this.authChanged);
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    document.removeEventListener('df-standard-pioneer-auth-wrapper-user-changed', this.authChanged);
  }

  override render() {
    const state = appTemplateState.get();
    return html`<main class="page">
      <header class="masthead">
        <div><p class="eyebrow">Storage index · ${state.buckets.length} buckets</p><h1>App Template</h1></div>
        <p class="identity">${state.loading ? 'Connecting to your store…' : `${state.locations.length} locations · ${state.parts.length} matches`}</p>
      </header>
      ${state.error ? html`<p class="error" role="alert">${state.error}</p>` : nothing}
      <df-example-sql-crud
        @df-example-sql-crud-refresh=${this.refreshExampleCrud}
        @df-example-sql-crud-create=${this.addExampleCrud}
        @df-example-sql-crud-update=${this.editExampleCrud}
        @df-example-sql-crud-delete=${this.removeExampleCrud}
      ></df-example-sql-crud>
      <df-example-kv-crud
        @df-example-kv-crud-refresh=${this.refreshExampleKvCrud}
        @df-example-kv-crud-create=${this.addExampleKvCrud}
        @df-example-kv-crud-update=${this.editExampleKvCrud}
        @df-example-kv-crud-delete=${this.removeExampleKvCrud}
      ></df-example-kv-crud>
      <df-example-storage-crd
        @df-example-storage-crd-refresh=${this.refreshExampleStorageCrd}
        @df-example-storage-crd-delete=${this.removeExampleStorageCrd}
      ></df-example-storage-crd>
      <div class="workspace">
        <div class="column">
          <bucket-intake-panel @df-app-template-intake=${this.saveIntake}></bucket-intake-panel>
          <bucket-storage-panel .assignedBucket=${this.assignedBucket}
            @df-app-template-location-create=${this.addLocation}
            @df-app-template-bucket-create=${this.addBucket}
            @df-app-template-bucket-move=${this.relocateBucket}></bucket-storage-panel>
          <bucket-record-manager
            @df-app-template-location-update=${this.editLocation}
            @df-app-template-location-delete=${this.removeLocation}
            @df-app-template-bucket-update=${this.editBucket}
            @df-app-template-bucket-delete=${this.removeBucket}
            @df-app-template-tag-create=${this.addTag}
            @df-app-template-tag-update=${this.editTag}
            @df-app-template-tag-delete=${this.removeTag}></bucket-record-manager>
        </div>
        <bucket-search-panel @df-app-template-part-take=${this.takeOne}
          @df-app-template-part-edit-open=${this.openEdit}
          @df-app-template-part-delete=${this.removePart}></bucket-search-panel>
      </div>
      <part-edit-dialog .currentPart=${this.editingPart}
        @df-app-template-part-edit=${this.savePartEdit}
        @df-app-template-edit-close=${() => { this.editingPart = null; }}></part-edit-dialog>
    </main>`;
  }

  private saveIntake = async (event: CustomEvent): Promise<void> => {
    try {
      await intakePart(event.detail as Parameters<typeof intakePart>[0]);
      this.renderRoot.querySelector('bucket-intake-panel')?.resetIntake();
    } catch { /* The store publishes the request error. */ }
  };

  private addLocation = async (event: CustomEvent): Promise<void> => {
    const detail = event.detail as {name: string; description: string};
    try {
      await createLocation(detail.name, detail.description);
      this.renderRoot.querySelector('bucket-storage-panel')?.resetLocation();
    }
    catch { /* The store publishes the request error. */ }
  };

  private addBucket = async (event: CustomEvent): Promise<void> => {
    const detail = event.detail as {locationId: string; description: string};
    try {
      this.assignedBucket = (await createBucket(detail.locationId, detail.description)).bucket_id;
      this.renderRoot.querySelector('bucket-storage-panel')?.resetBucket();
    }
    catch { /* The store publishes the request error. */ }
  };

  private relocateBucket = async (event: CustomEvent): Promise<void> => {
    const detail = event.detail as {bucketId: string; locationId: string};
    try {
      await moveBucket(detail.bucketId, detail.locationId);
      this.renderRoot.querySelector('bucket-storage-panel')?.resetMove();
    }
    catch { /* The store publishes the request error. */ }
  };

  private editLocation = async (event: CustomEvent): Promise<void> => {
    const detail = event.detail as {id: string; name: string; description: string};
    try {
      await updateLocation(detail);
      this.renderRoot.querySelector('bucket-record-manager')?.resetLocationEdit();
    } catch { /* The store publishes the request error. */ }
  };

  private removeLocation = async (event: CustomEvent): Promise<void> => {
    const detail = event.detail as {id: string; name: string};
    if (!window.confirm(`Delete location "${detail.name}"?`)) return;
    try { await deleteLocation(detail.id); }
    catch { /* The store publishes the request error. */ }
  };

  private editBucket = async (event: CustomEvent): Promise<void> => {
    const detail = event.detail as {id: string; locationId: string; description: string};
    try {
      await updateBucket(detail);
      this.renderRoot.querySelector('bucket-record-manager')?.resetBucketEdit();
    } catch { /* The store publishes the request error. */ }
  };

  private removeBucket = async (event: CustomEvent): Promise<void> => {
    const detail = event.detail as {id: string};
    if (!window.confirm(`Delete empty bucket ${detail.id}?`)) return;
    try { await deleteBucket(detail.id); }
    catch { /* The store publishes the request error. */ }
  };

  private addTag = async (event: CustomEvent): Promise<void> => {
    const detail = event.detail as {label: string};
    try {
      await createTag(detail.label);
      this.renderRoot.querySelector('bucket-record-manager')?.resetTagEdit();
    } catch { /* The store publishes the request error. */ }
  };

  private editTag = async (event: CustomEvent): Promise<void> => {
    const detail = event.detail as {id: string; label: string};
    try {
      await updateTag(detail.id, detail.label);
      this.renderRoot.querySelector('bucket-record-manager')?.resetTagEdit();
    } catch { /* The store publishes the request error. */ }
  };

  private removeTag = async (event: CustomEvent): Promise<void> => {
    const detail = event.detail as {id: string; label: string; count: number};
    const effect = detail.count ? ` This also removes the tag from ${detail.count} part(s).` : '';
    if (!window.confirm(`Delete tag "${detail.label}"?${effect}`)) return;
    try { await deleteTag(detail.id); }
    catch { /* The store publishes the request error. */ }
  };

  private takeOne = async (event: CustomEvent<InventoryPart>): Promise<void> => {
    try { await decrementPart(event.detail.id); }
    catch { /* The store publishes the request error. */ }
  };

  private removePart = async (event: CustomEvent<InventoryPart>): Promise<void> => {
    const part = event.detail;
    if (!window.confirm(`Permanently delete "${part.name}" and its photo?`)) return;
    try { await deletePart(part.id); }
    catch { /* The store publishes the request error. */ }
  };

  private openEdit = (event: CustomEvent<InventoryPart>): void => {
    this.editingPart = event.detail;
    void this.updateComplete.then(() => this.renderRoot.querySelector('part-edit-dialog')?.show());
  };

  private savePartEdit = async (event: CustomEvent): Promise<void> => {
    const detail = event.detail as {id: string; name: string; description: string; quantity: number; bucketId: string; tags: string[]};
    try {
      await updatePart(detail);
      this.renderRoot.querySelector('part-edit-dialog')?.closeDialog();
      this.editingPart = null;
    } catch { /* The store publishes the request error. */ }
  };

  private refreshExampleCrud = async (): Promise<void> => {
    await loadExampleSqlCrud();
  };

  private addExampleCrud = async (
    event: CustomEvent<ExampleSqlCrudCreateInput>
  ): Promise<void> => {
    try {
      await createExampleSqlCrud(event.detail);
      this.renderRoot.querySelector('df-example-sql-crud')?.resetForm();
    } catch { /* The store publishes the request error. */ }
  };

  private editExampleCrud = async (
    event: CustomEvent<ExampleSqlCrudUpdateInput>
  ): Promise<void> => {
    try {
      await updateExampleSqlCrud(event.detail);
      this.renderRoot.querySelector('df-example-sql-crud')?.resetForm();
    } catch { /* The store publishes the request error. */ }
  };

  private removeExampleCrud = async (
    event: CustomEvent<{id: string}>
  ): Promise<void> => {
    try {
      await deleteExampleSqlCrud(event.detail.id);
    } catch { /* The store publishes the request error. */ }
  };

  private refreshExampleKvCrud = async (): Promise<void> => {
    await loadExampleKvCrud();
  };

  private addExampleKvCrud = async (
    event: CustomEvent<ExampleKvCrudCreateInput>
  ): Promise<void> => {
    try {
      await createExampleKvCrud(event.detail);
      this.renderRoot.querySelector('df-example-kv-crud')?.resetForm();
    } catch { /* The store publishes the request error. */ }
  };

  private editExampleKvCrud = async (
    event: CustomEvent<ExampleKvCrudUpdateInput>
  ): Promise<void> => {
    try {
      await updateExampleKvCrud(event.detail);
      this.renderRoot.querySelector('df-example-kv-crud')?.resetForm();
    } catch { /* The store publishes the request error. */ }
  };

  private removeExampleKvCrud = async (
    event: CustomEvent<{id: string}>
  ): Promise<void> => {
    try {
      await deleteExampleKvCrud(event.detail.id);
    } catch { /* The store publishes the request error. */ }
  };

  private refreshExampleStorageCrd = async (): Promise<void> => {
    await loadExampleStorageCrd();
  };

  private removeExampleStorageCrd = async (
    event: CustomEvent<{key: string}>
  ): Promise<void> => {
    try {
      await deleteExampleStorageCrd(event.detail.key);
    } catch { /* The store publishes the request error. */ }
  };
}

declare global {
  interface HTMLElementTagNameMap {
    'df-app-template': AppTemplateApp;
  }
}