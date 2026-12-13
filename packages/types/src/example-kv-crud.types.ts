export interface ExampleKvCrudRecord {
  id: string;
  title: string;
  notes: string;
  created_by: string;
  created_at: number;
  updated_at: number;
}

export interface ExampleKvCrudCreateInput {
  title: string;
  notes: string;
}

export interface ExampleKvCrudUpdateInput {
  id: string;
  title: string;
  notes: string;
}

export interface ExampleKvCrudState {
  items: ExampleKvCrudRecord[];
  loading: boolean;
  saving: boolean;
  error: string | null;
}

export interface ExampleKvCrudDeleteResponse {
  success: true;
  deleted: boolean;
}
