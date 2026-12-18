import type { Company } from "@/types/domain";

/**
 * What company search knows about one company: the fields search rows and the
 * browse page show, plus the subsidiary names it matches against (#100).
 *
 * The company page and the search index build (`scripts/write-search-index.ts`)
 * both read companies through this, so what a search row says about a company
 * and what its page says can't drift apart.
 */
export type SearchRecord = {
  permId: string;
  name: string;
  country: string | null;
  tickers: string[];
  /** Most specific first. Renders the sector chip in search results. */
  sectors: string[];
  /** Every subsidiary the company disclosed, in disclosure order, blanks dropped. */
  subsidiaries: string[];
};

/** Every sector label for a company, most specific first. */
export function sectorNames(company: Company): string[] {
  const names = [
    company.currentIndustry?.name,
    ...company.currentSectors.map((s) => s.name),
  ];
  return names.filter((n): n is string => Boolean(n));
}

/**
 * Every subsidiary this company disclosed, in the order it disclosed them.
 * Uncapped: a row that matched on a dropped name couldn't explain itself.
 * Blank names are dropped, since they carry nothing to match or display.
 */
export function subsidiaryNames(company: Company): string[] {
  return company.currentCorporateRelationships
    .map((r) => r.child.name.trim())
    .filter((name) => name !== "");
}

export function searchRecord(company: Company): SearchRecord {
  const ticker = company.currentListing?.ticker;
  return {
    permId: company.permId,
    name: company.name,
    country: company.hqCountry ?? null,
    tickers: ticker ? [ticker] : [],
    sectors: sectorNames(company),
    subsidiaries: subsidiaryNames(company),
  };
}
