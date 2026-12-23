/** The parts of Cloudflare D1 that this Worker uses. */
export interface D1Result<T = Record<string, unknown>> {
  success: boolean;
  results?: T[];
  meta?: {changes?: number};
}

export interface D1Statement {
  bind(...values: unknown[]): D1Statement;
  first<T = Record<string, unknown>>(): Promise<T | null>;
  all<T = Record<string, unknown>>(): Promise<D1Result<T>>;
  run(): Promise<D1Result>;
}

export interface D1Database {
  prepare(sql: string): D1Statement;
  /** Runs the statements in one transaction. */
  batch(statements: D1Statement[]): Promise<D1Result[]>;
}
