const configuredBackendOrigin = import.meta.env.VITE_APP_TEMPLATE_BACKEND_ORIGIN;

window.__DF_APP_TEMPLATE_CONFIG__ = {
  backendOrigin: configuredBackendOrigin || window.location.origin,
};