import {signal} from '@lit-labs/signals';

export const fileToUpload = signal<File | null>(null);
export const fileUploadProgress = signal<number>(0);

export interface UploadResult {
  downloadUrl: string;
  storagePath: string;
}

/**
 * Backend-agnostic upload handler contract.
 *
 * The handler receives the file, an upload identifier (e.g. "page|type" or a
 * subpath), and a progress callback reporting a 0..1 fraction. It resolves to
 * the public URL and storage path of the uploaded file.
 *
 * Register a concrete backend (Cloudflare Worker + R2, Firebase Storage, etc.)
 * from app initialization code via {@link setUploadHandler}. Components and
 * this store stay presentation/state-only and never know which backend is used.
 */
export type UploadHandler = (
  file: File,
  uploadIdentifier: string,
  onProgress: (fraction: number) => void
) => Promise<UploadResult>;

let uploadHandler: UploadHandler | null = null;

/** Register (or clear, with null) the active upload backend. */
export function setUploadHandler(handler: UploadHandler | null): void {
  uploadHandler = handler;
}

/**
 * Upload the currently selected file with real-time progress tracking.
 *
 * @param uploadIdentifier - Identifier for organizing uploads (e.g., "page|type" or a subpath)
 * @returns Promise resolving to `{ downloadUrl, storagePath }`
 * @throws if no file is selected or no upload backend has been registered
 */
export async function uploadFileTask(uploadIdentifier: string): Promise<UploadResult> {
  const file = fileToUpload.get();
  if (!file) {
    throw new Error('No file to upload');
  }
  if (!uploadHandler) {
    throw new Error(
      '[df-upload-link-store] No upload backend configured. Call setUploadHandler() during app initialization.'
    );
  }

  try {
    const result = await uploadHandler(file, uploadIdentifier, (fraction: number) => {
      fileUploadProgress.set(fraction === 1 ? 0 : Math.min(fraction + 0.1, 1));
    });
    fileUploadProgress.set(0);
    return result;
  } catch (error) {
    console.error('[df-upload-link-store] Upload failed:', error);
    fileUploadProgress.set(0);
    throw error;
  }
}

/**
 * Clear upload state signals
 */
export function clearUploadObservables(): void {
  fileToUpload.set(null);
  fileUploadProgress.set(0);
}
