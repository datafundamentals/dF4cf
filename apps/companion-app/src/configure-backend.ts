import {uploadExampleStorageBlob} from '@df/state';
import {setUploadHandler} from '@df/ui-lit/df-upload-link-store';

const configuredBackendOrigin = import.meta.env.VITE_COMPANION_APP_BACKEND_ORIGIN;

window.__DF_COMPANION_APP_CONFIG__ = {
  backendOrigin: configuredBackendOrigin || window.location.origin,
};

setUploadHandler((file, _uploadIdentifier, onProgress) =>
  uploadExampleStorageBlob(file, onProgress)
);