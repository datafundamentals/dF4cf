# companion-app-auth Worker

This Worker exposes the Cloudflare Access session used by
`df-standard-pioneer-auth-wrapper`.

## Routes

- `GET /cf-auth/_protected/whoami` returns the authenticated user's non-sensitive profile.
- `GET /cf-auth/_protected/login` returns to the requesting same-origin page after Access login.
- `GET /cf-auth/_protected/login?mode=popup` completes the optional popup flow.

## Configuration

Do not edit `wrangler.jsonc` for hosts or identities. A config is generated for each command from
`companion.config.json` and `companion.users.json`.

- **Local:** the signed-in identity is simulated, using `localIdentity` from the users file.
- **Deployed:** `pnpm deploy:companion-app --apply-migrations` creates the Cloudflare Access
  application for `/api/*` and `/cf-auth/_protected/*` and routes this Worker to the second.
  The page itself is public. See the [app's README](../../../apps/companion-app/README.md#deployment).

Cloudflare provides the authenticated identity through `ctx.access`. The Worker
does not store tokens or secrets and all identity responses are marked `no-store`.
