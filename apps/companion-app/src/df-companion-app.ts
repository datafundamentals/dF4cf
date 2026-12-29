import {SignalWatcher} from '@lit-labs/signals';
import {css, html, LitElement} from 'lit';
import {customElement, state} from 'lit/decorators.js';
import type {
  ExampleKvCrudCreateInput,
  ExampleKvCrudUpdateInput,
  ExampleSqlCrudCreateInput,
  ExampleSqlCrudUpdateInput,
} from '@df/types';
import {
  createExampleKvCrud,
  createExampleSqlCrud,
  deleteExampleKvCrud,
  deleteExampleSqlCrud,
  deleteExampleStorageCrd,
  exampleKvCrudState,
  exampleSqlCrudState,
  exampleStorageCrdState,
  loadExampleKvCrud,
  loadExampleSqlCrud,
  loadExampleStorageCrd,
  loadIntents,
  loadWorkflow,
  updateExampleKvCrud,
  updateExampleSqlCrud,
} from '@df/state';
import '@df/ui-lit/df-admin-intents';
import '@df/ui-lit/df-example-sql-crud';
import '@df/ui-lit/df-workflow';
import '@df/ui-lit/df-example-kv-crud';
import '@df/ui-lit/df-example-storage-crd';

@customElement('df-companion-app')
export class CompanionApp extends SignalWatcher(LitElement) {
  @state() declare private tab: number;

  constructor() {
    super();
    this.tab = 0;
  }

  static override styles = css`
    :host { display: block; color: var(--md-sys-color-on-surface, #202824); }
    .page { max-width: 1440px; margin: 0 auto; padding: 24px clamp(16px, 3vw, 44px) 56px; }
    .masthead { display: flex; align-items: end; justify-content: space-between; gap: 18px; padding: 10px 0 24px; border-bottom: 1px solid #c9d0c8; }
    h1, p { margin-top: 0; }
    [hidden] { display: none; }
    h1 { margin-bottom: 0; color: #174c3d; font: 500 clamp(2rem, 5vw, 3.4rem) Georgia, serif; }
    .eyebrow { margin-bottom: 8px; color: #9d442f; font-size: .75rem; font-weight: 700; text-transform: uppercase; }
    .identity { color: #4d5d54; font-size: .9rem; text-align: right; }
    @media (max-width: 820px) { .masthead { align-items: start; flex-direction: column; } .identity { text-align: left; } }
    @media (max-width: 560px) { .page { padding-top: 14px; } }
  `;

  private readonly authChanged = (event: Event): void => {
    const detail = (event as CustomEvent<{newValue: unknown}>).detail;
    if (detail?.newValue) {
      void loadExampleSqlCrud();
      void loadExampleKvCrud();
      void loadExampleStorageCrd();
      void loadIntents();
      void loadWorkflow();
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
    const sqlCount = exampleSqlCrudState.get().items.length;
    const kvCount = exampleKvCrudState.get().items.length;
    const storageCount = exampleStorageCrdState.get().items.length;
    return html`<main class="page">
      <header class="masthead">
        <div>
          <p class="eyebrow">Companion App</p>
          <h1>${import.meta.env.VITE_COMPANION_APP_NAME}</h1>
        </div>
        <p class="identity" ?hidden=${this.tab !== 2}>${sqlCount} SQL · ${kvCount} KV · ${storageCount} Storage</p>
      </header>
      <md-tabs aria-label="Sections" .activeTabIndex=${this.tab} @change=${this.changeTab}>
        <!-- Order: the person's work first, then setup. A tab for doing the work goes on the left. -->
        <md-primary-tab>Workflow</md-primary-tab>
        <md-primary-tab>Admin</md-primary-tab>
        <!-- Sample code for whoever builds the app; not for the person using it. -->
        <md-primary-tab hidden>Examples</md-primary-tab>
      </md-tabs>
      <df-workflow ?hidden=${this.tab !== 0}></df-workflow>
      <df-admin-intents ?hidden=${this.tab !== 1}></df-admin-intents>
      <div ?hidden=${this.tab !== 2}>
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
      </div>
    </main>`;
  }

  private changeTab = (event: Event): void => {
    this.tab = (event.target as unknown as {activeTabIndex: number}).activeTabIndex;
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
    'df-companion-app': CompanionApp;
  }
}
