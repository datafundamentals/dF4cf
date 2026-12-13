import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {
  clearExampleStorageCrdError,
  deleteExampleStorageCrd,
  exampleStorageCrdState,
  loadExampleStorageCrd,
  uploadExampleStorageBlob,
} from '../example-storage-crd.store.js';

describe('example-storage-crd.store', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('loads, uploads (creates), and deletes storage blobs (CRD)', async () => {
    const record = {
      key: 'example-storage/1-demo.png',
      fileName: 'demo.png',
      contentType: 'image/png',
      size: 128,
      uploadedAt: 100,
      downloadUrl: '/api/example-storage-crd/blob/example-storage%2F1-demo.png',
    };
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response(JSON.stringify([]), {status: 200}))
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            downloadUrl: record.downloadUrl,
            storagePath: record.key,
            record,
          }),
          {status: 201}
        )
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({success: true, deleted: true}), {status: 200})
      );
    vi.stubGlobal('fetch', fetchMock);

    await loadExampleStorageCrd();
    expect(exampleStorageCrdState.get().items).toEqual([]);

    const onProgress = vi.fn();
    const file = new File([new Uint8Array([1, 2, 3])], 'demo.png', {type: 'image/png'});
    const uploaded = await uploadExampleStorageBlob(file, onProgress);
    expect(uploaded.storagePath).toBe(record.key);
    expect(onProgress).toHaveBeenCalledWith(1);
    expect(exampleStorageCrdState.get().items).toHaveLength(1);

    await deleteExampleStorageCrd(record.key);
    expect(exampleStorageCrdState.get().items).toEqual([]);
    expect(exampleStorageCrdState.get().error).toBeNull();
  });

  it('records upload errors and allows clearing them', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValueOnce(
        new Response(JSON.stringify({error: 'file-too-large'}), {status: 413})
      )
    );

    const file = new File([new Uint8Array([1])], 'big.png', {type: 'image/png'});
    await expect(uploadExampleStorageBlob(file)).rejects.toThrow('file-too-large');
    expect(exampleStorageCrdState.get().error).toBe('file-too-large');

    clearExampleStorageCrdError();
    expect(exampleStorageCrdState.get().error).toBeNull();
  });
});
