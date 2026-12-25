import { type HttpClient, createMetadataHttpClient, createWindowLimiter } from '@libresca/metadata';
import { createHash } from 'node:crypto';

/** Used in the Open Library User-Agent when OPEN_LIBRARY_CONTACT is not set. */
const fallbackContact = 'https://github.com/Vinavil334/libresca';

/**
 * `METADATA_SOURCES=off` makes every source unavailable: the end-to-end tests set it, so
 * they never depend on, or load, the real services.
 */
const sourcesOff = () => process.env.METADATA_SOURCES === 'off';
const offline: HttpClient = { getJson: async () => ({ status: 'unavailable' }) };

// One client per server instance, so pacing and cache are shared by its requests.
let client: HttpClient | undefined;

export function metadataHttp(): HttpClient {
  if (sourcesOff()) return offline;
  client ??= createMetadataHttpClient(process.env.OPEN_LIBRARY_CONTACT?.trim() || fallbackContact);
  return client;
}

/** Server-only. Without it Google Books is skipped. */
export function googleBooksKey(): string | undefined {
  if (sourcesOff()) return undefined;
  return process.env.GOOGLE_BOOKS_API_KEY?.trim() || undefined;
}

/** Opaque per-user id for Google's per-user quota: a hash, never the user id itself. */
export function quotaUserFor(userId: string): string {
  return createHash('sha256').update(`libresca:${userId}`).digest('hex').slice(0, 32);
}

/**
 * External lookups per account and minute, on this instance. Well below Google's
 * 100 per minute, and enough for a person scanning a shelf.
 */
export const externalLookups = createWindowLimiter(30, 60_000);

/**
 * Editions asked for a cover while someone browses, per account and day on this instance:
 * a part of Google's 1,000 requests a day, the rest is for searches and the scanner.
 */
export const coverLookups = createWindowLimiter(200, 24 * 60 * 60_000);

const missingCovers = new Map<string, number>();
const missingFor = 24 * 60 * 60_000;

/** Whether the sources said, within the last day on this instance, that they have no cover for this ISBN. */
export function coverIsMissing(isbn13: string): boolean {
  const since = missingCovers.get(isbn13);
  if (since === undefined) return false;
  if (Date.now() - since < missingFor) return true;
  missingCovers.delete(isbn13);
  return false;
}

export function rememberMissingCover(isbn13: string): void {
  // The oldest goes first: a Map keeps the order of insertion.
  if (missingCovers.size >= 5000) missingCovers.delete(missingCovers.keys().next().value!);
  missingCovers.set(isbn13, Date.now());
}
