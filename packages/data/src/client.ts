import { createClient, type SupabaseClient, type SupabaseClientOptions } from '@supabase/supabase-js';

import type { Database } from './database.types';

/** Supabase client typed on the generated schema. */
export type LibrescaClient = SupabaseClient<Database>;

export interface LibrescaClientConfig {
  /** Project URL, for example `NEXT_PUBLIC_SUPABASE_URL`. */
  url: string;
  /**
   * Publishable key in the browser and on the phone. The secret key is only
   * for server code under `/api/v1` and must never reach a client.
   */
  key: string;
  options?: SupabaseClientOptions<'public'>;
}

/**
 * Creates a typed client. Platform specifics (cookies in Next.js, secure
 * storage in Expo) arrive through `options`, so this package stays free of them.
 */
export function createLibrescaClient({ url, key, options }: LibrescaClientConfig): LibrescaClient {
  if (!url) throw new Error('Missing Supabase URL.');
  if (!key) throw new Error('Missing Supabase key.');
  return createClient<Database>(url, key, options);
}

/** The shape of a query's error that `rowOrNull` looks at. */
type QueryError = { code?: string; message?: string } | null;

/**
 * The row a page is about: `null` when there is no such row, or the id in the address is not
 * one. A query that fails throws instead, so the page can offer to try again: a book must
 * not look gone, nor a Tana empty, because the database did not answer.
 */
export function rowOrNull<R extends { data: unknown; error: QueryError }>({ data, error }: R): R['data'] | null {
  if (error && error.code !== '22P02') throw queryFailed(error);
  return error ? null : data;
}

/** The rows of a query, or an exception when it fails: never an empty list instead. */
export function rowsOrThrow<T>({ data, error }: { data: T[] | null; error: QueryError }): T[] {
  if (error || !data) throw queryFailed(error);
  return data;
}

function queryFailed(error: QueryError): Error {
  return new Error(`Query failed: ${error?.code || 'no code'} ${error?.message ?? ''}`.trim());
}
