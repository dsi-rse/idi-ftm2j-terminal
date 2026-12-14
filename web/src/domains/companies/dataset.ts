import fs from "fs";
import path from "path";

import type { Company } from "@/types/domain";

import { PRIORITY_CIKS } from "./priority-ciks";

/**
 * Build-time access to the company dataset the static site is generated from.
 *
 * Server-only (`fs`): imported by the companies route at build time, never by a
 * client component. `build_dataset.py` writes `index.ndjson` (one light record
 * per company) plus one `detail/<shard>/<permId>.json` per company; this module
 * reads the index to pick and order the pages that get prerendered, then reads
 * only each rendered page's own detail file. Keeping every shareholding makes
 * the full array exceed Node's ~536 MB single-string cap, so the dataset can no
 * longer be read as one string.
 */

/**
 * How many company pages to prerender.
 *
 * The Workers Free plan caps the number of static asset files per Worker
 * *version*, and Next emits several files per page (`.html`, `.rsc`, and
 * per-segment prefetch payloads under `.segments/`), so the full dataset's
 * asset count exceeds that cap and Cloudflare refuses the deploy (API error
 * 10304). Prerendering a capped subset keeps the deploy under the limit.
 *
 * This is a billing constraint, not a data or product decision. Workers Paid
 * raises the limit enough to fit the whole dataset; at that point this
 * constant, `rankForDeploy`, and the slice in `selectedIndex` should all be
 * deleted rather than retuned. Until then `MAX_COMPANY_PAGES` overrides the
 * default without a code change, and the rejection message reports the exact
 * asset count, so the true ceiling is measurable rather than guessed.
 *
 * Within the cap, the companies in `priority-ciks.ts` are always kept and the
 * remaining budget is filled by `rankForDeploy`.
 */
const MAX_COMPANY_PAGES = Number(process.env.MAX_COMPANY_PAGES ?? 2000);

const DATA_DIR = process.env.INPUT_DATA_DIR;

/**
 * The light per-company record in `index.ndjson`: identity, the registrant
 * CIKs `pinnedEntries` matches the allowlist against, and the content-depth
 * counts `rankForDeploy` sorts on. The heavy nested lists live in the detail
 * file and are never loaded to pick or order pages.
 */
export type CompanyIndexEntry = {
  permId: string;
  name: string;
  hqCountry: string | null;
  ciks: string[];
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

const CONTENT_SECTIONS = [
  "debtCount",
  "subsidiaryCount",
  "shareholderCount",
] as const;

/**
 * Orders companies so the cap keeps the pages worth reviewing, richest first.
 *
 * Taking the dataset's own first N would be simpler and is wrong: most companies
 * render empty sections, so an arbitrary slice could contain almost none of a
 * given section -- and a deploy showing none of them cannot be used to review
 * that section.
 *
 * Ranking by one section (debt, then subsidiaries) was also wrong once
 * shareholders landed: most companies have subsidiaries, so every company with
 * them outranked every shareholder-only one, and the largest holder lists --
 * Alphabet (no debt, no subsidiaries), Apple, Amazon -- fell past the cap
 * entirely.
 *
 * So rank each company by its *best* standing in any one section: the top
 * holder pages, the top subsidiary pages, and all debt pages interleave at the
 * front, and no section is washed out by a section that happens to be more
 * common. Total
 * content and then `permId` break ties, keeping the surviving set stable build
 * to build so a page does not silently 404 between deploys.
 */
function rankForDeploy(entries: CompanyIndexEntry[]): CompanyIndexEntry[] {
  const bestRank = new Map<string, number>();
  for (const section of CONTENT_SECTIONS) {
    const ranked = entries
      .filter((e) => e[section] > 0)
      .sort(
        (a, b) => b[section] - a[section] || a.permId.localeCompare(b.permId),
      );
    ranked.forEach((entry, i) => {
      if (i < (bestRank.get(entry.permId) ?? Infinity)) {
        bestRank.set(entry.permId, i);
      }
    });
  }
  const total = (e: CompanyIndexEntry) =>
    e.debtCount + e.subsidiaryCount + e.shareholderCount;
  return [...entries].sort(
    (a, b) =>
      (bestRank.get(a.permId) ?? Infinity) -
        (bestRank.get(b.permId) ?? Infinity) ||
      total(b) - total(a) ||
      a.permId.localeCompare(b.permId),
  );
}

/**
 * The allowlisted companies, in allowlist order, deduplicated by PermID.
 *
 * A listed CIK is only as good as the dataset's CIK-to-PermID resolution:
 * foreign issuers in particular are often absent from the company-info
 * source. Those are reported rather than failed on, because the allowlist is
 * a review aid and a stale row in it must not block a deploy. An index written
 * before `ciks` existed cannot be matched at all, and that is reported too, so
 * a silently unpinned build is not mistaken for a resolution gap.
 */
function pinnedEntries(entries: CompanyIndexEntry[]): CompanyIndexEntry[] {
  if (entries.length > 0 && entries.every((e) => e.ciks === undefined)) {
    console.warn(
      "index.ndjson carries no `ciks`; rebuild the dataset to apply the " +
        "priority allowlist. Falling back to rank alone.",
    );
    return [];
  }
  const byCik = new Map<string, CompanyIndexEntry>();
  for (const entry of entries) {
    for (const cik of entry.ciks ?? []) byCik.set(cik, entry);
  }
  const pinned: CompanyIndexEntry[] = [];
  const seen = new Set<string>();
  const unresolved: string[] = [];
  for (const { company, cik } of PRIORITY_CIKS) {
    const entry = byCik.get(cik);
    if (!entry) {
      unresolved.push(`${company} (${cik})`);
      continue;
    }
    if (seen.has(entry.permId)) continue;
    seen.add(entry.permId);
    pinned.push(entry);
  }
  if (unresolved.length > 0) {
    console.warn(
      `${unresolved.length} of ${PRIORITY_CIKS.length} priority CIKs have no ` +
        `company in the dataset and get no page:\n  ${unresolved.join("\n  ")}`,
    );
  }
  return pinned;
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
 * The index and the selected page set, read once per build worker.
 * `generateStaticParams` and every render share them.
 */
let indexCache: CompanyIndexEntry[] | undefined;
let pageableCache: CompanyIndexEntry[] | undefined;
let selectedCache: CompanyIndexEntry[] | undefined;
const detailCache = new Map<string, Company>();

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
 * already reads. "Companies" is every company with something to show (see
 * `hasPageContent`), not the capped page set: the cap is a billing constraint
 * (see `MAX_COMPANY_PAGES`), not a statement about coverage. Companies with
 * company info only are left out, matching the rule for who gets a page.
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
 * The companies that get a prerendered page: of those with something to show
 * (see `hasPageContent`), the allowlist first, then the best-ranked of the
 * rest up to the cap.
 */
export function selectedIndex(): CompanyIndexEntry[] {
  selectedCache ??= (() => {
    const all = pageableIndex();
    if (all.length <= MAX_COMPANY_PAGES) return all;
    const pinned = pinnedEntries(all);
    if (pinned.length >= MAX_COMPANY_PAGES) {
      console.warn(
        `${pinned.length} priority companies meet or exceed the ` +
          `${MAX_COMPANY_PAGES}-page cap; no ranked pages fit.`,
      );
      return pinned;
    }
    const pinnedIds = new Set(pinned.map((e) => e.permId));
    const ranked = rankForDeploy(all.filter((e) => !pinnedIds.has(e.permId)));
    return [...pinned, ...ranked.slice(0, MAX_COMPANY_PAGES - pinned.length)];
  })();
  return selectedCache;
}

/**
 * A company's position in the search rail's browse order, or `null` if it has
 * no page. The rail's ALL tab with an empty query lists every prerendered
 * company sorted by Pagefind on the `companyName` sort key, and Pagefind sorts
 * strings by code point -- "A-Smart" before "A2A", uppercase before lowercase.
 * Plain `<` comparison on the same names reproduces that order, so the rail can
 * open on the page holding the current company without loading every result.
 */
let rankCache: Map<string, number> | undefined;
export function browseRank(permId: string): number | null {
  rankCache ??= new Map(
    [...selectedIndex()]
      .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))
      .map((entry, i) => [entry.permId, i] as const),
  );
  return rankCache.get(permId) ?? null;
}

/** Reads one company's full record from its detail file. */
export function findCompany(permId: string): Company | undefined {
  if (!DATA_DIR) return undefined;
  if (!detailCache.has(permId)) {
    const detailPath = path.join(
      DATA_DIR,
      "detail",
      detailShard(permId),
      `${permId}.json`,
    );
    if (!fs.existsSync(detailPath)) {
      // A page is only rendered for an id the index vouches for
      // (generateStaticParams + dynamicParams=false), so a missing detail file
      // is an index/detail mismatch in our own build, not a real 404. Fail the
      // build loudly rather than emit a broken page.
      throw new Error(
        `Company ${permId} is in the index but has no detail file at ` +
          `${detailPath}; index.ndjson and detail/ are out of sync.`,
      );
    }
    detailCache.set(
      permId,
      JSON.parse(fs.readFileSync(detailPath, "utf-8")) as Company,
    );
  }
  return detailCache.get(permId);
}
