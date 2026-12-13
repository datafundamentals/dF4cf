export interface ExampleSqlCrudRecord {
  id: string;
  title: string;
  notes: string;
  created_by: string;
  created_at: number;
  updated_at: number;
}

export interface ExampleSqlCrudCreateInput {
  title: string;
  notes: string;
}

export interface ExampleSqlCrudUpdateInput {
  id: string;
  title: string;
  notes: string;
}

export interface ExampleSqlCrudState {
  items: ExampleSqlCrudRecord[];
  loading: boolean;
  saving: boolean;
  error: string | null;
}

export interface ExampleSqlCrudDeleteResponse {
  success: true;
  deleted: boolean;
}
