export interface ExampleStorageCrdRecord {
  key: string;
  fileName: string;
  contentType: string;
  size: number;
  uploadedAt: number;
  downloadUrl: string;
}

export interface ExampleStorageCrdUploadResponse {
  downloadUrl: string;
  storagePath: string;
  record: ExampleStorageCrdRecord;
}

export interface ExampleStorageCrdState {
  items: ExampleStorageCrdRecord[];
  loading: boolean;
  deletingKey: string | null;
  error: string | null;
}

export interface ExampleStorageCrdDeleteResponse {
  success: true;
  deleted: boolean;
}
