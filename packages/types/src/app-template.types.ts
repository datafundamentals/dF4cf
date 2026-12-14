export interface AppTemplateRuntimeConfig {
  backendOrigin: string;
}

declare global {
  interface Window {
    __DF_APP_TEMPLATE_CONFIG__?: AppTemplateRuntimeConfig;
  }
}
