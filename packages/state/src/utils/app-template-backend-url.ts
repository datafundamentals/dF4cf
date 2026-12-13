/** Resolve a App Template backend path using same-origin Access cookies. */
export function resolveBackendUrl(path: string): string {
  const configuredOrigin = window.__DF_APP_TEMPLATE_CONFIG__?.backendOrigin;
  const backendUrl = new URL(configuredOrigin || window.location.origin, window.location.origin);

  if (backendUrl.origin !== window.location.origin) {
    throw new Error(
      `App Template requires its backend to share the page origin (${window.location.origin}); received ${backendUrl.origin}`
    );
  }

  return new URL(path, `${backendUrl.origin}/`).toString();
}