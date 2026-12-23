/**
 * The static files company search runs on (#100): their paths, their row
 * shapes and the sizes that govern them. `scripts/write-search-index.ts`
 * writes them and `lib/company-search.ts` reads them; both import this, so a
 * change to the format is one edit that both sides compile against.
 *
 * Under `public/search/` (served at `/search/`):
 *
 * - `current.json`: `{ version }`, the one file fetched without caching.
 * - `<version>/companies.json`: every company with a page, sorted by name.
 * - `<version>/manifest.json`: one `ManifestEntry` per chunk.
 * - `<version>/chunks/<n>.json`: subsidiary names, `ChunkRow`s, grouped by
 *   the sorted words they're filed under.
 *
 * `<version>` is a hash of the content, so everything under it can be cached
 * forever and a deploy can't mix old and new files.
 */

/** The folder under `public/`, and the URL path it's served at. */
export const SEARCH_DIR = "search";

/** Paths relative to `SEARCH_DIR`. */
export const searchFiles = {
  current: "current.json",
  companies: (version: string) => `${version}/companies.json`,
  manifest: (version: string) => `${version}/manifest.json`,
  chunk: (version: string, i: number) => `${version}/chunks/${i}.json`,
};

export type CurrentFile = { version: string };

/** One company. Country and sectors point into `CompaniesFile`'s label lists. */
export type CompanyRow = [
  permId: string,
  name: string,
  tickers: string[],
  /** Index into `countries`, or -1 for none. */
  country: number,
  /** Indexes into `sectors`, most specific first. */
  sectors: number[],
];

export type CompaniesFile = {
  countries: string[];
  sectors: string[];
  companies: CompanyRow[];
};

/**
 * One chunk: the first and last word it covers, and the length of its JSON
 * text (UTF-16 code units, which is within a few KB of its bytes).
 */
export type ManifestEntry = [first: string, last: string, size: number];

/** One subsidiary name and the indexes of the companies that disclose it. */
export type ChunkRow = [name: string, owners: number[]];

/** Chunk size the build aims for: about 40 KB gzipped. */
export const CHUNK_TARGET = 150_000;

/**
 * Subsidiary lookups whose chunks add up to more than this are skipped, and
 * the query searches company names only. About two chunks of `CHUNK_TARGET`,
 * with room for one to run past its target. Measured in size rather than
 * chunk count because one very common word, like "llc", fills a chunk of its
 * own many times the target.
 */
export const MAX_LOOKUP_SIZE = 320_000;
