import {afterEach, describe, expect, it, vi} from 'vitest';
import {
  clearUploadObservables,
  fileToUpload,
  fileUploadProgress,
  setUploadHandler,
  uploadFileTask,
} from '../df-upload-link-store';

describe('df-upload-link-store (pluggable upload backend)', () => {
  afterEach(() => {
    setUploadHandler(null);
    clearUploadObservables();
  });

  it('throws when no file is selected', async () => {
    await expect(uploadFileTask('page|image')).rejects.toThrow('No file to upload');
  });

  it('throws when no upload backend is registered', async () => {
    fileToUpload.set(new File(['x'], 'photo.png', {type: 'image/png'}));
    await expect(uploadFileTask('page|image')).rejects.toThrow('No upload backend configured');
  });

  it('delegates to the registered handler and reports progress', async () => {
    const file = new File(['x'], 'photo.png', {type: 'image/png'});
    fileToUpload.set(file);

    const handler = vi.fn(
      async (f: File, identifier: string, onProgress: (fraction: number) => void) => {
        onProgress(0.5);
        expect(fileUploadProgress.get()).toBeCloseTo(0.6);
        onProgress(1);
        expect(fileUploadProgress.get()).toBe(0);
        return {downloadUrl: `https://cdn.example/${identifier}/${f.name}`, storagePath: `uploads/${identifier}/${f.name}`};
      }
    );
    setUploadHandler(handler);

    const result = await uploadFileTask('page|image');
    expect(handler).toHaveBeenCalledWith(file, 'page|image', expect.any(Function));
    expect(result).toEqual({
      downloadUrl: 'https://cdn.example/page|image/photo.png',
      storagePath: 'uploads/page|image/photo.png',
    });
    expect(fileUploadProgress.get()).toBe(0);
  });

  it('resets progress and rethrows when the handler fails', async () => {
    fileToUpload.set(new File(['x'], 'photo.png', {type: 'image/png'}));
    setUploadHandler(async (_file, _id, onProgress) => {
      onProgress(0.4);
      throw new Error('backend exploded');
    });

    await expect(uploadFileTask('page|image')).rejects.toThrow('backend exploded');
    expect(fileUploadProgress.get()).toBe(0);
  });
});
