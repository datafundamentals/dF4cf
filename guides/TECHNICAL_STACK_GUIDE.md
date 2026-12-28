# Technical Stack Guide — Companion App

**Audience:** LLM coding agents first, humans second (see `## For Humans Only`).
**Scope:** The exact technology consumed by the two deployable work products in this repository:

```html
<df-standard-pioneer-auth-wrapper headless>
  <df-companion-app></df-companion-app>
</df-standard-pioneer-auth-wrapper>
```

This guide is distilled from every guide in the source monorepo's `guides/` folder. Only content
that applies to the technology these two components actually consume is retained; everything else
(Firebase, Storybook, VS Code extensions, agent-workflow process docs, etc.) is intentionally absent.

The repository additionally carries two reusable `@df/ui-lit` components that are the canonical
MD3 spec-only reference implementations (see §5 step 2): `<df-segmented-button>` and
`<df-upload-link>` (§6.3). They are not part of the Companion App deployable, but they define
how spec-only MD3 patterns are built here.

---

## 1. Repository Model

- **pnpm + Turbo monorepo.** Workspaces: `apps/*`, `packages/*`, `services/workers/*`, `tools/*`.
- **Build dependency order (strict):** `@df/types` → `@df/state` → `@df/ui-lit` → `apps/*`.
  Turbo resolves this automatically (`"build": {"dependsOn": ["^build"]}` in `turbo.json`);
  manual builds must respect the order:
  ```bash
  pnpm --filter @df/types run build
  pnpm --filter @df/state run build
  pnpm --filter @df/ui-lit run build
  ```
- **Where code belongs (strict separation of containers vs. widgets):**
  | Kind | Location | Import as |
  |---|---|---|
  | Shared types/interfaces | `packages/types/src/` | `@df/types` |
  | Signals + stores (all side effects) | `packages/state/src/stores/`, `packages/state/src/utils/` | `@df/state` |
  | **All UI widgets & reusable components** | `packages/ui-lit/src/` | `@df/ui-lit` or `@df/ui-lit/<component>` |
  | **Top-level app container & bootstrap only** | `apps/<app>/src/` (e.g., `apps/companion-app/src/`) | relative imports (only `main.ts`, `configure-backend.ts`, and `<app-name>.ts`) |
  | Backend (servers) | `services/workers/*` | never imported by browser code |
  | Build/deploy/maintenance scripts | `tools/*` (each a pnpm workspace) | run via root `package.json` scripts or `pnpm --filter` |
- **Container vs. widget rule (mandatory):** `apps/<app>/src/` is strictly limited to the single
  top-level app container element (e.g., `<df-companion-app>`), the `main.ts` entry point, and
  app-level bootstrap/configuration (`configure-backend.ts`). **Never** place individual UI widgets,
  panels, cards, dialogs, forms, or managers inside `apps/<app>/src/`. Every UI widget belongs in
  `packages/ui-lit/src/` so that virtually all UI widgets are built, exported, and treated as
  reusable, composable components—even if initially used by only one app.
- **No root `scripts/` directory.** All meta-code lives in `tools/`.
- **Export checklist when adding any UI widget (`packages/ui-lit/src/`):** export its types from
  `packages/types/src/index.ts`, its store (if any) from `packages/state/src/index.ts`, the
  component from `packages/ui-lit/src/index.ts`, AND add the subpath to
  `packages/ui-lit/package.json` `exports`. Then rebuild in dependency order.

## 2. Language and Component Framework

- **TypeScript everywhere, strict mode** (see `ts.config.base.json`: `strict`, `noUnusedLocals`,
  `noImplicitOverride`, `experimentalDecorators`, `moduleResolution: "Bundler"`).
- **Lit 3** (`lit@^3.3.1`) for all web components; **`useDefineForClassFields: false`** is required
  in tsconfigs that compile decorated Lit components.
- **Type rules:**
  - `interface` for object shapes; `type` for unions/intersections/primitives.
  - A shared or persisted shape is defined **exactly once** in `@df/types`; consumers
    `import type {...} from '@df/types'`. Never re-declare a parallel copy — extend instead:
    `interface Local extends Canonical { ...delta only... }`. Red flag: `as unknown as SomeType`
    casts bridging two shapes that "should" be the same.
  - Types used by only one file may be co-located in that file or a sibling `*.types.ts`.
- **File naming:** custom elements `kebab-case.ts` matching the tag name; utilities
  `kebab-case.ts`; types `kebab-case.types.ts`; configs follow ecosystem conventions.
- **Size limits:** keep components under ~200 lines; split responsibilities before 300.
  Prefer many small, nameable components over one monolith; when in doubt, create a new component
  in `packages/ui-lit/src/` (never as extra widget files inside `apps/<app>/src/`).

## 3. Signals-First State Architecture (mandatory)

- **All reactive state uses `@lit-labs/signals`** (`signal`, `computed`). State lives in
  `packages/state/src/stores/*.store.ts`, never in components.
- **Components are presentation-only:** no business logic, no data ownership, no fetching.
  They read signals in `render()` and dispatch events; stores perform all side effects
  (`fetch`, mutation, persistence).
- **Component pattern:**
  ```typescript
  import {SignalWatcher} from '@lit-labs/signals';
  import {companionAppState} from '@df/state';

  @customElement('my-component')
  export class MyComponent extends SignalWatcher(LitElement) {
    override render() {
      const state = companionAppState.get();
      return html`...`;
    }
  }
  ```
  No manual subscriptions; `SignalWatcher` re-renders on any signal read in `render()`.
- **Store pattern:** internal writable signals named `camelCaseSignal`; exported computeds named
  `somethingState`; exported action functions with clear verbs (`setX`, `updateX`, `deleteX`,
  `loadX`). Async work is encapsulated inside store functions; templates never `await`.
- **Signal return types:** when exporting a computed from a factory, prefer
  `ReturnType<typeof createState>` over referencing the `Signal` namespace — bundlers strip
  namespace types.
- **Properties (`@property`) are for static configuration only** (variants, labels, identifiers
  like `headless`), never for reactive shared data.
- **Events relay user intent only.** Naming: `df-[component-name]-[action-type]`, e.g.
  `df-companion-app-intake`, `df-standard-pioneer-auth-wrapper-user-changed`. Always
  `{detail, bubbles: true, composed: true}` with a typed payload.
- **Reference implementations in this repo:**
  `packages/ui-lit/src/df-standard-pioneer-auth-wrapper.ts` (auth boundary, SignalWatcher),
  `packages/ui-lit/src/df-segmented-button.ts` and `packages/ui-lit/src/df-upload-link.ts` (reusable UI widgets),
  `packages/state/src/stores/companion-app.store.ts` and `cf-auth.store.ts` (stores),
  `apps/companion-app/src/df-companion-app.ts` (top-level app container + event wiring).

## 4. Lit Implementation Rules

- **Property declaration (avoid shadowing):**
  ```typescript
  // ✅ CORRECT
  @property({type: String}) declare variant: 'compact' | 'full';
  constructor() { super(); this.variant = 'full'; }

  // ❌ WRONG — class field shadows the reactive property
  @property({type: String}) variant: 'compact' | 'full' = 'full';
  ```
  The same `declare` + constructor rule applies to `@state()` members.
- **CSS custom properties:** fallbacks belong at usage sites, never in definitions:
  ```css
  /* ✅ */ .button { background: var(--my-color, #1763d4); }
  /* ❌ circular */ :host { --my-color: var(--my-color, #1763d4); }
  ```
- Mobile-first CSS; keep layout CSS minimal (spacing, flex/grid, surfaces).
- Internal, non-persisted UI state (dialog open, toggles) may live in the component via `@state`.
- Debug hygiene: remove `console.log`/`console.debug`/`console.warn` before completion;
  `console.error` is allowed for production error context. No commented-out code.

## 5. Material Design 3: The Specification Is the Standard

- **The binding standard is Material Design 3 — the design specification at
  https://m3.material.io — not any particular component library.** `@material/web` (Material Web,
  "MWC") is the *default implementation* of that specification and MUST be used wherever it
  provides the needed component. But compliance is defined by the spec, not by the presence of an
  `<md-*>` tag. Do not conflate the two; the conflation produces wrong decisions in exactly the
  cases below.
- **Decision procedure (follow in order, stop at the first match):**
  1. **`@material/web` ships a component for this pattern** (~99% of cases) → use it.
     Hand-building a duplicate of an existing MWC component is a violation.
  2. **MD3 specifies the pattern, but `@material/web` ships no implementation** (a "spec-only"
     pattern — e.g. segmented buttons, some file-upload and FAB variants) → **implement the MD3
     specification yourself.** This is NOT an exception to the design standard; it is full
     compliance with it. Requirements for a spec-only build:
     - follow the MD3 spec exactly: layout metrics, typography, color roles, state layers;
     - style only with MD3 tokens (`--md-sys-color-*`, `--md-sys-typescale-*`);
     - preserve native semantics for accessibility (e.g. `role="radio"` for segmented buttons,
       a real but visually hidden `<input type="file">` for uploads);
     - add the inline lint exemption described below, with a link to the MD3 spec page;
     - explain the rationale in a code comment for future maintainers.
     Reference implementations in THIS repo: `packages/ui-lit/src/df-segmented-button.ts`
     (segmented-button spec, no MWC component) and `packages/ui-lit/src/df-upload-link.ts`
     (MD3 specifies the upload
     design but ships no component; built as MD3 button + hidden native file input).
  3. **MD3 does not specify the pattern at all** → design it using MD3 tokens and conventions so
     it belongs visually to the system, and document the design decision in the component.
- **Two forbidden misreadings of "no `<md-*>` tag exists":** it does NOT mean "fall back to a
  bare native element," and it does NOT mean "the pattern cannot be built." It means "implement
  the specification yourself" (step 2). An agent that refuses to build a spec-only pattern, or
  ships an unstyled native element because MWC lacks a tag, has misunderstood this standard.
- **What the linter enforces — and what it cannot:** the ESLint rule `@df/md3/enforce-md3`
  (source: `packages/config/eslint-rules/enforce-md3.js`, wired in root `eslint.config.js`)
  mechanically blocks native `<button>`, `<input>`, `<select>`, `<textarea>` inside Lit templates.
  That is all a linter can verify. It cannot judge whether a custom build follows the MD3 spec —
  humans and review do that. The inline exemption comment is therefore the **designed interface**
  between the mechanical rule and the real (spec-level) standard, not a code smell. Two sanctioned
  mechanisms:
  ```ts
  // md3-gap: <reason> + <m3.material.io spec link>   (recognized by the rule itself when it
  //           appears within ~200 chars before the native element; see df-segmented-button.ts)

  // eslint-disable-next-line @df/md3/enforce-md3 -- <reason + spec link>   (generic ESLint escape)
  ```
  Every exemption must state the reason and link the spec. Exemptions are legitimate for
  spec-only patterns (step 2), required-native browser APIs kept visually hidden (file inputs —
  `<input type="file">` is additionally allowed by the rule itself), and accessibility probes —
  and for nothing else.
- **MWC component mapping (step 1 cases):**
  | Interaction | Use |
  |---|---|
  | Primary/secondary actions | `<md-filled-button>`, `<md-outlined-button>`, `<md-filled-tonal-button>` |
  | Tertiary actions | `<md-text-button>` |
  | Text input / textarea | `<md-outlined-text-field>` / `<md-filled-text-field>` (`type="textarea"` for multiline) |
  | Dropdown | `<md-filled-select>` / `<md-outlined-select>` + `<md-select-option>` (`slot="headline"`) |
  | Dialogs | `<md-dialog>` |
  | Progress | `<md-circular-progress>`, `<md-linear-progress>` |
  | File upload | spec-only (step 2): MD3 button + visually hidden native `<input type="file">` |
- **Centralized registration — the single most error-prone area:**
  `packages/ui-lit/src/material-design-init.ts` is the ONLY file that imports
  `@material/web/*` modules. It is auto-loaded by `packages/ui-lit/src/index.ts` and by
  `df-standard-pioneer-auth-wrapper.ts`. Components USE `<md-*>` tags but never import
  `@material/web` (type-only imports are the sole exception). Never create an app-level
  `material-design-init.ts`. Violation symptom:
  `NotSupportedError: ... the name "md-..." has already been used with this registry`.
  If a component needs an MD3 element type not yet registered, add its import to
  `material-design-init.ts` and rebuild `@df/ui-lit`.
- **Styling:** use MD3 design tokens (`--md-sys-color-*`, `--md-sys-typescale-*`) in component
  CSS; do not override component internals.
- **Tree-shaking:** centralized MD3 imports add zero production bundle cost; Rollup + Terser
  remove unregistered-but-unused elements. Do not "optimize" by scattering imports.
- **Version pin:** `@material/web` is pinned to `2.4.0` and `happy-dom` to `20.0.1`. Newer
  `@material/web` 2.5.x calls `ElementInternals.attachInternals` in ways happy-dom's test
  environment does not support, breaking the Vitest suite. Upgrade both together and re-run
  `pnpm --filter @df/ui-lit test` before accepting a bump.

## 6. The Two Work Products

### 6.1 `<df-standard-pioneer-auth-wrapper>` (`packages/ui-lit`)

- Protects slotted content behind a **Cloudflare Access** session. Attributes: `headless`
  (suppress built-in header), `show-hide-user`.
- Consumes `cfAuthState`, `initializeCfAuth`, `cfLogout`, `startCfLoginPopup`,
  `startCfLoginRedirect` from `@df/state` (`cf-auth.store.ts`); user type is `CfUser` from
  `@df/types`.
- Emits `df-standard-pioneer-auth-wrapper-user-changed` (`detail: {newValue}`) on auth state
  transitions; `df-companion-app` listens on `document` for it to trigger data loading.
- Auth boundary rule: authentication guards belong in wrappers/host shells like this component,
  never inside presentation components.
- Standalone bundle: `packages/ui-lit/dist/df-standard-pioneer-auth-wrapper.bundled.js`
  (built by `packages/ui-lit/rollup.config.js`). **Do not** include it on a page that already
  loads the Companion App app bundle — the app bundle registers the wrapper itself.

### 6.2 `<df-companion-app>` (`apps/companion-app`)

- **Top-level container only:** `apps/companion-app/src/` is the app shell/container
  (`df-companion-app.ts`), entry point (`main.ts`), and backend bootstrap (`configure-backend.ts`).
  All reusable UI widgets (panels, managers, dialogs, forms, cards) belong in `packages/ui-lit/src/`
  and are imported from `@df/ui-lit/...`, not authored inside `apps/companion-app/src/`.
  *(Note: any legacy sub-component files currently in `apps/companion-app/src/` are slated for
  removal and must not be copied or extended as a pattern.)*
- Entry point `src/main.ts` imports, in order: `configure-backend.js`,
  `@df/ui-lit/df-standard-pioneer-auth-wrapper`, any `@df/ui-lit/*` widgets used by the shell,
  then `df-companion-app.js`, and injects global styles + MD3 tokens.
- Backend origin resolution: `src/configure-backend.ts` sets
  `window.__DF_COMPANION_APP_CONFIG__ = {backendOrigin: import.meta.env.VITE_COMPANION_APP_BACKEND_ORIGIN || window.location.origin}`.
  All store requests go through `resolveBackendUrl()`
  (`packages/state/src/utils/companion-app-backend-url.ts`), keeping requests same-origin by
  default.

### 6.3 MD3 spec-only reference components (`packages/ui-lit`)

Not part of the Companion App deployable; included as reusable components and as the canonical
examples of §5 step 2 (implementing an MD3-specified pattern that `@material/web` does not ship).

- **`<df-segmented-button>`** — implements the MD3 segmented-button spec
  (https://m3.material.io/components/segmented-buttons/specs) as native
  `<button role="radio" aria-checked>` elements carrying inline `md3-gap` exemption comments,
  styled with MD3 tokens. Pure presentation: API is the `selected` property plus
  `.disabledOptions`; emits `df-segmented-button-change`. The current implementation renders a
  fixed option set (`0`/`Upload`/`Site`/`Add`) sized for `<df-upload-link>`.
  Companion signal store: `packages/state/src/stores/segmented-button.store.ts`; types in
  `@df/types` (`SegmentedButtonOption`, `SegmentedButtonConfig`).
- **`<df-upload-link>`** — implements the MD3 upload design (spec-only: MD3 button + visually
  hidden native `<input type="file">`, which the lint rule explicitly permits). Composes
  `<df-segmented-button>` for mode selection; emits `upload-link-gather-url` and
  `upload-link-allocate`. Types in `@df/types` (`UploadMode`, `UploadLinkConfig`, ...) and local
  `df-upload-link-types.ts`; companion signal store in `@df/state`
  (`upload-link.store.ts`).
- **Upload backend is pluggable — THIS REPO SHIPS NO BACKEND FOR IT.**
  `packages/ui-lit/src/df-upload-link-store.ts` exposes `setUploadHandler(handler)`;
  `uploadFileTask()` delegates to the registered handler and throws
  `"No upload backend configured"` until one is registered from app initialization code:
  ```typescript
  import {setUploadHandler} from '@df/ui-lit/df-upload-link-store';

  setUploadHandler(async (file, uploadIdentifier, onProgress) => {
    // e.g. POST to a Cloudflare Worker that writes to R2 (mirror the companion-app
    // worker's photo pattern), reporting onProgress(0..1) as bytes are sent.
    return {downloadUrl, storagePath};
  });
  ```
  The parent monorepo's handler targeted Firebase Storage; that coupling was removed here by
  design. Signals (`fileToUpload`, `fileUploadProgress`), progress semantics, and the component
  itself are otherwise unchanged. Tests:
  `packages/ui-lit/src/__tests__/df-upload-link-store.test.ts`.
- Subpath imports: `@df/ui-lit/df-segmented-button`, `@df/ui-lit/df-upload-link`,
  `@df/ui-lit/df-upload-link-store` (all also exported from the package root).

## 7. Backend: Cloudflare Workers (servers live in `services/workers/`)

- **Two Workers, both TypeScript + Wrangler (`wrangler` CLI, `vitest` tests, `tsc --noEmit` build):**
  - `services/workers/companion-api` — app API on `/api/*`; bindings: **D1** (`DB`,
    SQL schema in `migrations/`), **R2** (`STORAGE`, files), **KV** (`KV`) and **AI** (`AI`, models
    through AI Gateway; only with remote storage or when deployed).
  - `services/workers/companion-auth` — Access session endpoints:
    `GET /cf-auth/_protected/whoami`, `GET /cf-auth/_protected/login` (`?mode=popup` optional).
    Logout is Cloudflare's own `/cdn-cgi/access/logout`.
- **Intents and workflow:** `/api/intents` (Admin tab, `df-admin-intents`; behavior in
  `docs/ADMIN_PANEL_SPEC.md`), `GET`/`PUT /api/workflow` (Workflow tab, `df-workflow`; every saved
  version is kept in D1 and drawn with Mermaid, with no model), `POST /api/models/check`. Model
  names live in `models.ts`; models need remote storage or deployment.
- **Identity rule (security-critical):** Workers trust ONLY `context.access.getIdentity()` from
  Cloudflare's Access binding — never a browser-supplied header. Identity responses are `no-store`;
  no tokens or secrets are stored.
- **Settings are the single source of truth:** `companion.config.json` (schemaVersion 2: name,
  storage mode, account ID, resource IDs, ports, domain) and the git-ignored
  `companion.users.json` (approved users, local-dev simulated identity; the committed
  `companion.users.example.json` is the fallback).
  `tools/deploy-scripts/src/companion-app-config.ts` validates them and
  `run-companion-app-worker.ts` generates `wrangler.generated.jsonc` per command (gitignored,
  deleted after use). Never hand-edit hosts, users or IDs into `wrangler.jsonc`.
- **Storage mode:** `"local"` simulates D1/R2/KV; `"remote"` binds the real resources. Remote use
  and deployment are refused while placeholders remain or an ID belongs to a differently named
  resource.
- **Scripts are TypeScript run directly by Node (22.18+)**, using erasable syntax only.
- **Commands:**
  ```bash
  pnpm --filter @df/companion-api-worker db:migrate         # local or remote, per storage mode
  pnpm --filter @df/companion-api-worker dev                # API worker on ports.api (8788)
  pnpm --filter @df/companion-auth-worker dev               # auth worker on ports.auth (8787)
  pnpm validate:companion-app-profile                       # non-destructive settings check
  pnpm --filter @df/companion-api-worker preflight          # account/resource check
  pnpm test:unit                                            # unit tests, no browser
  pnpm smoke                                                # live create/read/update/delete
  pnpm deploy:companion-app --apply-migrations               # publish to deployment.siteOrigin
  ```
- **Deployment:** `deploy:companion-app` creates or updates one Access application (named after
  the app, allowing the approved users) for `<origin>/api/*` and `<origin>/cf-auth/_protected/*`,
  writes its audience tag to `companion.config.json`, builds, migrates, publishes the page to the
  custom domain and both Workers to routes on it, then fails unless a signed-out visitor is sent to
  the Access login. The page itself is public. `workers.dev` and preview addresses stay disabled.
- **Production prerequisites (account-owner tasks):** domain active on Cloudflare in the same
  account; Zero Trust turned on with a login method (such as one-time PIN); D1 database, R2 bucket
  and KV namespace created; an API token with `Access: Apps and Policies > Edit`, saved as
  `CF_ACCESS_API_TOKEN=...` in `~/.config/companion-app/.env` (never in a repository).
  A passing local build does NOT verify production auth.

## 8. Dev Servers and Local Workflow (Vite)

- Each app exposes `dev` / `start:test` scripts launching **Vite** on a dedicated strict port.
  `companion-app` uses **port 4178** and proxies `/api` → `127.0.0.1:8788`,
  `/cf-auth` and `/cdn-cgi` → `127.0.0.1:8787` (see `vite.config.ts`), so everything is
  same-origin locally.
- Full local loop:
  ```bash
  pnpm --filter @df/companion-api-worker db:migrate
  pnpm --filter @df/companion-api-worker dev
  pnpm --filter @df/companion-auth-worker dev
  pnpm --filter @df/companion-app dev   # http://127.0.0.1:4178
  ```
- Environment detection in browser code uses `import.meta.env` (`DEV`/`PROD`/`MODE`); Rollup
  production builds replace `import.meta.env` wholesale (see §9), so only statically replaceable
  accesses are safe.

## 9. Production Bundling (Rollup) and MPA/11ty Deployment

- **Architecture: MPA, not SPA.** Each shipped feature is a web-component bundle consumed by an
  external static site (11ty by convention). Browser-native navigation; no client-side router.
- **Two build paths per app:**
  - `build` = `tsc && vite build` (dev/preview/Playwright artifact, hashed assets).
  - `build:rollup` = `tsc` then Rollup → **single self-contained file**
    `dist/bundle/companion-app.js` (resolve + replace + terser + summary + visualizer;
    `inlineDynamicImports: true`, sourcemap, `Reflect.decorate` nulled).
- The app's `rollup.config.js` injects `VITE_COMPANION_APP_BACKEND_ORIGIN` from `companion.config.json`
  profile's public `siteOrigin` — the HTML never duplicates the origin.
- **Release + copy pipeline (from repo root):**
  ```bash
  pnpm bundle:release companion-app        # build:rollup + .bundle-manifest.json (YYMMDDHHMM tag)
  pnpm deploy:copy-bundle companion-app /absolute/path/to/site/static/wc
  ```
  `deploy:copy-bundle` auto-detects `build:rollup` vs `build:bundle`, copies artifacts, and
  generates the site's `inner.html` + `move-me/companion-app/index.html`. Defaults
  (`DEFAULT_MPA_PATH`, `BUNDLE_IFRAME_HEIGHT`) come from root `.env.deploy`, overridable per-app
  in `apps/<app>/.env.deploy` or by an explicit target argument.
- **Host-page integration (consuming site):**
  ```html
  <df-standard-pioneer-auth-wrapper headless>
    <df-companion-app></df-companion-app>
  </df-standard-pioneer-auth-wrapper>
  <script type="module" src="/wc/companion-app.js"></script>
  ```
  `_bundle/inner.html` is the minimal inner page; `_bundle/outer.html` is the iframe wrapper
  (height from `BUNDLE_IFRAME_HEIGHT`). Loading options by use case: `<iframe loading="lazy">`
  (default; fixed height, full isolation), IntersectionObserver-injected script (dynamic height /
  mobile), or `<script type="module" defer>` when the component IS the page. Never put the bundle
  script in a global site-wide layout head. Cache-bust manually when updating (`?v=2`).
  The consuming site must route `/api/*`, `/cf-auth/_protected/*`, and `/cdn-cgi/access/logout`
  through Cloudflare on the same origin; the static site hosts no backend code.
- **Images in bundled components:** prefer path-based references (`/images/foo.jpg`) managed at
  the deployment target; avoid base64 inlining (>2KB).

## 10. Testing

- **Vitest** (unit; `environment: 'happy-dom'`, globals on):
  - `packages/state` — store tests in `src/stores/__tests__/` (mock `fetch` with
    `vi.stubGlobal('fetch', vi.fn())`); setup file `vitest.setup.ts` provides storage mocks.
  - `packages/ui-lit` — component tests in `src/__tests__/` (instantiate element, await
    `updateComplete`, assert rendered state).
  - Workers — pure `handleRequest(...)` unit tests in `services/workers/*/test/`.
  - Deploy scripts — `tools/deploy-scripts/companion-app-tests/`.
- **Playwright** (integration): specs in `apps/<app>/tests/integration/*.spec.ts`; root
  `playwright.config.ts` **auto-discovers** every app that has `vite.config.ts` plus a
  `start:test` script and a detectable port — no manual project registration needed. Cloudflare
  Access and API calls are mocked at the network layer via `page.route` so tests are
  deterministic while still exercising real state transitions. Cover success AND failure paths.
- **Required script trio per app:** `build`, `start:test`
  (`pnpm build && vite preview --strictPort --port <unique> --host 127.0.0.1`), and
  `test` (`playwright test --config ../../playwright.config.ts --project=<app-name>`).
- **Commands:**
  ```bash
  pnpm exec playwright install --with-deps   # once per machine
  pnpm test                                  # clean ports, then all workspace tests via Turbo
  pnpm test:integration                      # Playwright layer only
  pnpm --filter @df/companion-app test   # this app's integration suite (port 4178)
  ```
- Integration-test definition: render from the real entry point, components wired to real stores,
  only external network traffic mocked.

## 11. Verification Matrix (run before declaring work complete)

```bash
pnpm build                                        # full graph, dependency-ordered
pnpm lint                                         # ESLint incl. @df/md3/enforce-md3
pnpm --filter @df/state test
pnpm --filter @df/ui-lit test
pnpm --filter @df/companion-api-worker test
pnpm --filter @df/companion-auth-worker test
pnpm --filter @df/deploy-scripts test
pnpm --filter @df/companion-app test          # Playwright
pnpm --filter @df/companion-app build:rollup  # production bundle
pnpm validate:companion-app-profile              # settings check
```

## 12. Common Pitfalls (ranked by frequency of damage)

1. **Putting UI widgets in `apps/*/src/` instead of `packages/ui-lit/src/`** — `apps/<app>/src/`
   is strictly for the top-level app container, `main.ts`, and `configure-backend.ts`; every UI
   widget belongs in `packages/ui-lit/src/` to enforce componentization and reuse.
2. **Property shadowing** — forgetting `declare` with `@property`/`@state` → component renders empty.
3. **Side effects in components** — fetch/mutation belongs in `@df/state` stores only.
4. **Direct `@material/web` imports** — causes duplicate `CustomElementRegistry` registration;
   only `material-design-init.ts` imports MD3.
5. **Treating `@material/web` as the standard instead of the MD3 spec** — native form elements
   are blocked by lint; use the `<md-*>` equivalent when one exists, and when MD3 specifies a
   pattern that MWC does not ship, implement the spec yourself with a documented exemption (§5
   decision procedure). Never ship a bare native element, and never refuse a pattern merely
   because no `<md-*>` tag exists.
6. **Wrong build order** — rebuild `types → state → ui-lit` after cross-package changes.
7. **Missing package export** — new `@df/ui-lit` subpath imports require a `package.json`
   `exports` entry, not just an `index.ts` export.
8. **Duplicate type declarations** — import from `@df/types`; extend, never re-declare.
9. **Double-loading the wrapper** — never include the standalone wrapper bundle alongside the app
   bundle on one page.
10. **Trusting browser-supplied identity** — Workers must read identity from the Access binding only.
11. **Unpinned UI deps** — `@material/web` 2.4.0 + `happy-dom` 20.0.1 must move together (§5).
12. **Stale docs** — update the workspace README and this guide immediately after changing any
    script or command; verify commands against `package.json` before documenting them.

---

## For Humans Only

### Three Tab Dev Launch

1. pnpm --filter @df/companion-api-worker dev
2. pnpm --filter @df/companion-auth-worker dev
3. pnpm --filter @df/companion-app dev

- **Why signals-first?** The architecture follows Justin Fagnani's
  [Reactive State with Signals in Lit](https://justinfagnani.com/2024/10/09/reactive-state-with-signals-in-lit/).
  The repo favors technologies in aggressive pursuit of web standards (Lit, Signals, WAAPI,
  Material Web) over framework lock-in; MPA + static hosting is a deliberate rejection of SPA
  complexity for Lighthouse-friendly deployments.
- **Manual production QA** cannot be automated away: after provisioning Cloudflare Access, D1, and
  R2, a human must verify sign-in/return, reads/writes, photo upload/read, logout, and
  unauthorized-user rejection on the real origin page. Bundle deployment to the consuming 11ty
  site is likewise a human operations task.
- **Git policy:** coding agents never commit or push; all changes stay in the working tree for
  human review.
- **Terminology:** a "ticket" is any defined unit of work (≈ PR/issue/story); "WIP" is the ticket
  currently in progress.
- **Source-guide provenance:** this document distills, from the parent monorepo,
  `WC_SHARED_DEFAULTS`, `STANDARDS_STYLES`, `MATERIAL_DESIGN_INITIALIZATION`,
  `CREATING_COMPLIANT_UI_COMPONENTS`, `CANONICAL_TYPE_DEFINITIONS`, `WC_NEW_V_EXISTING`,
  `TESTING_INTEGRATION`, `TESTING_ARCHITECTURE_PATTERNS`, `BUNDLE_DEPLOYMENT`,
  `BUNDLE_PERFORMANCE_AND_IMPORTS`, `WC_APP_DEPLOYMENT`, `STANDARDS_COMPLIANCE_TROUBLESHOOTING`,
  `STANDARDS_EXEMPTION_PROCESS`, `GLOSSARY`, and `README` (tier system), plus the Companion App
  app and pioneer-auth Worker READMEs. Guides covering Firebase, RBAC/Firestore, Storybook,
  VS Code extensions, markdown tooling, OpenClaw, and multi-agent workflow process were reviewed
  and excluded as out of scope for these two work products.
