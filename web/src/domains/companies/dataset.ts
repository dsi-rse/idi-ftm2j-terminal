import fs from "fs";
import path from "path";
import { cache } from "react";

import type { Company } from "@/types/domain";

import { PAGE_SIZE } from "./browse-page";

/**
 * Build-time access to the company dataset the static site is generated from.
 *
 * Server-only (`fs`): imported by the companies route at build time, never by a
 * client component. `build_dataset.py` writes `index.ndjson` (one light record
 * per company) plus one `detail/<shard>/<permId>.json` per company; this module
 * reads the index to pick the pages that get prerendered, then reads only each
 * rendered page's own detail file. Keeping every shareholding makes
 * the full array exceed Node's ~536 MB single-string cap, so the dataset can no
 * longer be read as one string.
 */

const DATA_DIR = process.env.INPUT_DATA_DIR;

/**
 * The light per-company record in `index.ndjson`: identity and the
 * content-depth counts that decide whether a company gets a page and feed the
 * landing page's totals. The heavy nested lists live in the detail file and
 * are never loaded to pick pages.
 */
export type CompanyIndexEntry = {
  permId: string;
  name: string;
  hqCountry: string | null;
  /** Open instruments only; closed ones are counted apart. */
  debtCount: number;
  /**
   * Closed instruments, shown behind the debt section's toggle. Absent from an
   * index written before the field existed, so read it as 0 then.
   */
  closedDebtCount?: number;
  subsidiaryCount: number;
  shareholderCount: number;
};

/**
 * Whether a company has anything to show beyond its company info: any debt
 * (open or closed), subsidiaries, or shareholders. Only those companies get a
 * page; the rest would render empty sections and only crowd search. Mirrors
 * `section_presence` in `jobs/output.py`, which logs how many companies fall
 * on each side, and the Methodology page states the rule.
 */
function hasPageContent(entry: CompanyIndexEntry): boolean {
  return (
    entry.debtCount + (entry.closedDebtCount ?? 0) > 0 ||
    entry.subsidiaryCount > 0 ||
    entry.shareholderCount > 0
  );
}

/**
 * The detail-file subdirectory for a PermID. Mirrors `index_shard` in
 * `jobs/output.py`; if one changes, the other must.
 */
function detailShard(permId: string): string {
  return permId.length >= 2 ? permId.slice(0, 2) : "_";
}

/**
 * Reads `index.ndjson` as a Buffer split on newlines rather than as one UTF-8
 * string: the index grows with the company count, and a single-string read
 * would reintroduce the ~536 MB cap this split exists to avoid. Each line is
 * one small record.
 */
function readIndex(): CompanyIndexEntry[] {
  if (!DATA_DIR) return [];
  const indexPath = path.join(DATA_DIR, "index.ndjson");
  if (!fs.existsSync(indexPath)) return [];
  const buffer = fs.readFileSync(indexPath);
  const entries: CompanyIndexEntry[] = [];
  let start = 0;
  for (let i = 0; i <= buffer.length; i++) {
    if (i === buffer.length || buffer[i] === 0x0a) {
      if (i > start) {
        const line = buffer.toString("utf8", start, i).trim();
        if (line) entries.push(JSON.parse(line) as CompanyIndexEntry);
      }
      start = i + 1;
    }
  }
  return entries;
}

/**
 * The index and the page set, read once per build worker.
 * `generateStaticParams` and every render share them.
 */
let indexCache: CompanyIndexEntry[] | undefined;
let pageableCache: CompanyIndexEntry[] | undefined;

function loadIndex(): CompanyIndexEntry[] {
  indexCache ??= readIndex();
  return indexCache;
}

/** Every company with something to show (see `hasPageContent`). */
function pageableIndex(): CompanyIndexEntry[] {
  pageableCache ??= loadIndex().filter(hasPageContent);
  return pageableCache;
}

/**
 * Corpus-wide counts for the landing page, summed from the index the build
 * already reads. "Companies" is every company that gets a page (see
 * `hasPageContent`); companies with company info only are left out.
 * Subsidiaries are relationship rows (a subsidiary
 * of two parents is two relationships) and shareholdings are holding rows, not
 * distinct investors -- the same definitions the Overview cards count by.
 */
export type CorpusStats = {
  companies: number;
  subsidiaries: number;
  shareholdings: number;
  debtInstruments: number;
};

/**
 * The corpus-wide counts, or `null` when no dataset is available (local
 * development without `INPUT_DATA_DIR`), so a build without data renders a
 * placeholder rather than a fabricated number.
 */
export function corpusStats(): CorpusStats | null {
  const all = pageableIndex();
  if (all.length === 0) return null;
  const stats: CorpusStats = {
    companies: all.length,
    subsidiaries: 0,
    shareholdings: 0,
    debtInstruments: 0,
  };
  for (const entry of all) {
    stats.subsidiaries += entry.subsidiaryCount;
    stats.shareholdings += entry.shareholderCount;
    stats.debtInstruments += entry.debtCount;
  }
  return stats;
}

/**
 * The companies that get a prerendered page: every company with something to
 * show (see `hasPageContent`).
 */
export function selectedIndex(): CompanyIndexEntry[] {
  return pageableIndex();
}

/**
 * The search rail's browse page (1-based) that holds a company, or `null` if
 * it has no page. The rail's ALL tab with an empty query lists every
 * prerendered company sorted by Pagefind on the `companyName` sort key, and
 * Pagefind sorts strings by code point -- "A-Smart" before "A2A", uppercase
 * before lowercase. Plain `<` comparison on the same names reproduces that
 * order, so the rail can open on the page holding the current company without
 * loading every result.
 *
 * The page number, not the company's position, is what goes into each
 * prerendered page. A position shifts for every company after any one that is
 * added, removed or renamed, so it would change nearly every page on a data
 * refresh and defeat uploading only the pages that changed. A page number
 * shifts only for the companies that cross a page boundary.
 */
let rankCache: Map<string, number> | undefined;
export function browsePage(permId: string): number | null {
  rankCache ??= new Map(
    [...selectedIndex()]
      .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))
      .map((entry, i) => [entry.permId, i] as const),
  );
  const rank = rankCache.get(permId);
  return rank == null ? null : Math.floor(rank / PAGE_SIZE) + 1;
}

/**
* Reads one company's full record from its detail file, uncached: every call
 * reads and parses the file again, and nothing is kept once the caller drops
 * the record. For code that walks many companies once, such as the bulk
 * export.
 */
export function readCompanyDetail(permId: string): Company | undefined {
  if (!DATA_DIR) return undefined;
  const detailPath = path.join(
    DATA_DIR,
    "detail",
    detailShard(permId),
    `${permId}.json`,
  );
  if (!fs.existsSync(detailPath)) {
    // Callers only ask for ids the index vouches for (a page is rendered only
    // for those: generateStaticParams + dynamicParams=false), so a missing
    // detail file is an index/detail mismatch in our own build, not a real
    // 404. Fail the build loudly rather than emit a broken page or download.
    throw new Error(
      `Company ${permId} is in the index but has no detail file at ` +
        `${detailPath}; index.ndjson and detail/ are out of sync.`,
    );
  }
  return JSON.parse(fs.readFileSync(detailPath, "utf-8")) as Company;
}

/**
 * Reads one company's full record for a page render.
 *
 * `cache` scopes the result to one render: `generateMetadata` and the page
 * both call this, and they share one read. A module-level map would also
 * dedupe them, but it would keep every company a build worker renders in
 * memory until the build ends. Use `readCompanyDetail` to walk many companies.
 */
export const findCompany = cache(readCompanyDetail);
