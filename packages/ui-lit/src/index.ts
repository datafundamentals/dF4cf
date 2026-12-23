/**
 * @df/ui-lit - Shared UI Components Library
 *
 * IMPORTANT: This module automatically imports Material Design 3 components
 * on load to prevent CustomElementRegistry duplicate registration errors.
 * See material-design-init.ts for details.
 */

// Import Material Design 3 components ONCE, before exporting any components
import './material-design-init.js';

export * from './df-standard-pioneer-auth-wrapper.js';
export * from './df-segmented-button.js';
export * from './df-upload-link.js';
export * from './df-example-sql-crud-form.js';
export * from './df-example-sql-crud-list.js';
export * from './df-example-sql-crud.js';
export * from './df-example-kv-crud-form.js';
export * from './df-example-kv-crud-list.js';
export * from './df-example-kv-crud.js';
export * from './df-example-storage-crd-list.js';
export * from './df-example-storage-crd.js';
export * from './df-admin-intent-form.js';
export * from './df-admin-intents.js';
