import type { CurrentShareholder } from "@/types/domain";

import { detailShard } from "./shard";
import { sortByValue } from "./shareholder-sort";

/**
 * How a company's holdings are split between its page and a separate file.
 *
 * A large company's holdings are nearly all of its record (Alphabet: 8,598
 * rows, 3.5 MB), and every client component handed the record serialized them
 * into the page. So the page carries a summary and a preview, and the full
 * list of a large company is a static file the browser fetches
 * (`scripts/write-holdings.ts` writes it, `useCompanyHoldings` reads it).
 *
 * Pure and free of `fs`: the page, the build script and the browser all use
 * it, so the three cannot disagree about which companies have a file.
 */

/**
 * A company with this many holdings or fewer keeps all of them in its page and
 * gets no file. That is 58% of companies with holdings on the 2026-12-09 data,
 * at no more than ~35 KB of page weight; they never wait for a download.
 */
export const INLINE_HOLDINGS_LIMIT = 100;

/**
 * How many holdings a larger company's page carries for the section to show
 * before its file arrives: a full page of the inline table and then some.
 */
export const PREVIEW_HOLDINGS = 15;

/**
 * The counts and dates the Shareholders section states, computed from the full
 * list at build time so the page can state them without carrying it.
 */
export type ShareholderSummary = {
  /** Holdings (table rows), not distinct holders. */
  count: number;
  /** Distinct filings (`sources[0].url`) the holdings come from. */
  filings: number;
  /** The newest report date across holdings, or null if none has one. */
  latestAsOf: string | null;
  retrievedEarliest: string | null;
  retrievedLatest: string | null;
};

/**
 * The counts and dates the section states without the full list.
 *
 * `count` is holdings (table rows), not distinct holders or filings. A 13-F
 * often reports one stock on several lines -- split across the funds or
 * sub-managers that hold it, or across share classes -- so `filings`, the
 * distinct filing URLs, is counted apart. `latestAsOf` is the newest report
 * date. The retrieved pair is the range of each holding's `lastAccessed`,
 * which is a real per-holding retrieval date rather than a build stamp. Dates
 * are null when no holding carries one.
 */
export function shareholderSummary(
  holdings: CurrentShareholder[],
): ShareholderSummary {
  const sources = holdings.flatMap((holding) =>
    holding.sources[0] ? [holding.sources[0]] : [],
  );
  const filings = new Set(
    sources.map((source) => source.url).filter(Boolean),
  ).size;
  const retrieved = sources
    .map((source) => source.lastAccessed)
    .filter((date): date is string => Boolean(date))
    .sort();
  const latestAsOf = holdings.reduce<string | null>(
    (newest, holding) =>
      holding.asOf && (newest === null || holding.asOf > newest)
        ? holding.asOf
        : newest,
    null,
  );
  return {
    count: holdings.length,
    filings,
    latestAsOf,
    retrievedEarliest: retrieved[0] ?? null,
    retrievedLatest: retrieved[retrieved.length - 1] ?? null,
  };
}

/**
 * The holdings a page carries: all of them for a small company, otherwise the
 * top {@link PREVIEW_HOLDINGS} by value.
 */
export function shareholderPreview(
  holdings: CurrentShareholder[],
): CurrentShareholder[] {
  const sorted = sortByValue(holdings);
  return holdings.length <= INLINE_HOLDINGS_LIMIT
    ? sorted
    : sorted.slice(0, PREVIEW_HOLDINGS);
}

/** Whether a company's full list lives in a file rather than its page. */
export function hasHoldingsFile(count: number): boolean {
  return count > INLINE_HOLDINGS_LIMIT;
}

/** The site path of a company's holdings file, relative to `public/`. */
export function holdingsPath(permId: string): string {
  return `holdings/${detailShard(permId)}/${permId}.json`;
}

/** The URL the browser fetches a company's holdings file from. */
export function holdingsUrl(permId: string): string {
  return `/${holdingsPath(permId)}`;
}
