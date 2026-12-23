export interface CompanionAppRuntimeConfig {
  backendOrigin: string;
}

declare global {
  interface Window {
    __DF_COMPANION_APP_CONFIG__?: CompanionAppRuntimeConfig;
  }
}
