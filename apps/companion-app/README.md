# Companion App

## Workflow

1. Start the API Worker and the pioneer Access session Worker locally.
2. Start this Vite app and authenticate with the locally configured Access identity.
3. [your own CRUD and storage functionality here]

## Local Development

## Settings

| File | Holds | In Git |
|---|---|---|
| `companion.config.json` | Name, account ID, resource IDs, ports, domain | Yes |
| `companion.users.json` | Approved users and the local test identity | No |
| `companion.users.example.json` | Placeholder users, used when the private file is missing | Yes |

Worker configs are generated from these for each command; do not copy settings into Wrangler configs. `name` is also the name of the D1 database, R2 bucket and KV namespace.

`storage` is `local` (D1, R2 and KV simulated on your computer) or `remote` (the real Cloudflare resources, which local test writes then change). Remote storage and deployment are refused while placeholders remain, or when an ID does not belong to a resource called `name`.

With remote storage, and when deployed, the API Worker also has an `AI` binding, which calls models through the AI Gateway called `default` (`services/workers/companion-api/src/models.ts`). Every call runs on Cloudflare and counts against your account, including from your own computer. `POST /api/models/check` asks a small model for one word, to prove the connection. With local storage there is no binding, and the check answers `models-not-configured`.

The Workflow tab shows the latest workflow saved by the Workflow Orchestrator (`GET /api/workflow`), by stage, with your own tasks highlighted. `PUT /api/workflow` saves a new version; it is refused if a path dead-ends or an active intent has no task. The chart is drawn from the record, with no model.

The app listens on `ports.app` (4178) and proxies `/api` to the API Worker on `ports.api` (8788), plus `/cf-auth` and `/cdn-cgi` to the auth Worker on `ports.auth` (8787), so app and auth requests stay same-origin.

```sh
pnpm --filter @df/companion-api-worker db:migrate
pnpm --filter @df/companion-api-worker dev
pnpm --filter @df/companion-auth-worker dev
pnpm --filter @df/companion-app dev
```

## Checks

| Command | Checks |
|---|---|
| `pnpm test:unit` | Every package's unit tests; needs no browser |
| `pnpm smoke` | Starts the app, creates, reads, updates and deletes in D1, KV and R2, adds, edits, retires and restores an intent, then stops it. Uses the storage mode in the settings and removes its own records. Needs `pnpm build` and `db:migrate` first. |
| `pnpm test` | Unit and browser tests. It stops whatever is using the app's port. |

## Deployment

Check the settings with `pnpm validate:companion-app-profile`, and the Cloudflare resources with `pnpm --filter @df/companion-api-worker preflight`.

Before deploying: the domain must be active on Cloudflare in the same account, Zero Trust must be turned on with a login method, the D1 database, R2 bucket and KV namespace must exist, and `deployment.siteOrigin` and `deployment.zoneName` must name your domain. Create a Cloudflare API token with `Access: Apps and Policies > Edit` and save it as `CF_ACCESS_API_TOKEN=<token>` in `~/.config/companion-app/.env`, outside any repository.

The command protects `<origin>/api/*` and `<origin>/cf-auth/_protected/*` with Cloudflare Access for the approved users, publishes the page and both Workers, and fails unless a signed-out visitor is sent to the login page. The page itself is public.

```sh
pnpm deploy:companion-app --apply-migrations
```

Keep public `workers.dev` access disabled. The Workers trust only `context.access.getIdentity()` from Cloudflare Access, never a header supplied by the browser. A local build or a simulated identity does not verify production sign-in; test it on the real site.

## 11ty MPA Release

Companion App follows the repo's MPA Rollup deployment convention. The build artifact is `dist/bundle/companion-app.js`; `_bundle/inner.html` and `_bundle/outer.html` provide the inner app page and outer iframe wrapper.

```sh
pnpm bundle:release companion-app
pnpm deploy:copy-bundle companion-app /absolute/path/to/11ty/site/static/wc
```

The copy command places the app under a `companion-app/` directory at the target and generates the site's `inner.html` plus `move-me/companion-app/index.html`. Configure the destination site and its iframe height in `.env.deploy` or pass the target directory explicitly. The Rollup bundle embeds `deployment.siteOrigin` from `companion.config.json` and initializes `window.__DF_COMPANION_APP_CONFIG__` before registering the auth wrapper; the HTML does not duplicate the origin. Configure same-origin Cloudflare routes `<your-domain>/api/*` and `<your-domain>/cf-auth/_protected/*`, plus the Access-managed logout endpoint at `<your-domain>/cdn-cgi/access/logout`; Eleventy does not proxy these paths or host backend code.

## Checks

```sh
pnpm --filter @df/companion-app build
pnpm --filter @df/companion-app build:rollup
pnpm --filter @df/companion-app test
pnpm --filter @df/deploy-scripts test
pnpm --filter @df/companion-api-worker build
pnpm --filter @df/companion-api-worker test
```

Companion App deployment tests live in `tools/deploy-scripts/companion-app-tests/`.
The same-origin URL helper is `packages/state/src/utils/companion-app-backend-url.ts`,
with its test in the existing `packages/state/src/stores/__tests__/companion-app-backend-url.test.ts`.

For an 11ty page, copy `apps/companion-app/dist/bundle/companion-app.js` to the site's static directory and use:

```html
<df-standard-pioneer-auth-wrapper headless>
	<df-companion-app></df-companion-app>
</df-standard-pioneer-auth-wrapper>
<script type="module" src="/wc/companion-app.js"></script>
```

The app bundle includes the pioneer auth wrapper registration and injects the app stylesheet. The standalone wrapper bundle is `packages/ui-lit/dist/df-standard-pioneer-auth-wrapper.bundled.js`; do not include that second bundle on the same page as the Companion App bundle. Configure the public site's same-origin `/api`, `/cf-auth`, and `/cdn-cgi` routes to Cloudflare before expecting authentication or data requests to work.