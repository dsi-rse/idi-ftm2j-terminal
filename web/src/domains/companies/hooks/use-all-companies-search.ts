"use client";

import { useEffect, useMemo, useState } from "react";

import { PAGE_SIZE } from "@/domains/companies/browse-page";
import {
  type CompanySearchMeta,
  useCompaniesStore,
} from "@/domains/companies/stores/companies";
import { useCompanySearch } from "@/hooks/use-company-search";
import { type CompanyHit, hitHighlights } from "@/lib/company-search";
import type { MatchSegment, SubsidiaryMatch } from "@/lib/name-search";

const DEBOUNCE_MS = 200;


/**
 * One result as the rail renders it, highlighted against `query`, the query
 * the result was found for. A row shows the name that matched: the company's
 * own, or a subsidiary on its own line. An empty query (browsing every
 * company) highlights nothing.
 */
function toResultItem(hit: CompanyHit, query: string): CompanySearchResultItem {
  const { company } = hit;
  const highlights = hitHighlights(hit, query);
  return {
    permId: company.permId,
    companyName: company.name,
    sector: company.sectors[0],
    country: company.country ?? undefined,
    tickers: company.tickers,
    matches: highlights.subsidiary ? [highlights.subsidiary] : [],
    nameSegments: highlights.name,
    tickerSegments: company.tickers.map((text, i) => [
      { text, matched: highlights.tickers[i] },
    ]),
    permIdSegments: [{ text: company.permId, matched: highlights.permId }],
  };
}

export type CompanySearchResultItem = CompanySearchMeta & {
  viewedAt?: number;
  /**
   * The subsidiary this result matched through, pre-segmented for
   * highlighting: at most one, since a company ranks by its single best name.
   * Empty when the company's own name, ticker or PermID matched. Derived here
   * rather than in the row because the debounced query lives here — a row
   * would otherwise recompute on every keystroke instead of every settled
   * search.
   */
  matches?: SubsidiaryMatch[];
  /**
   * The company's own name, segmented against the query so the row can mark the
   * hit in the title the same way it marks a subsidiary. Derived alongside
   * `matches` for the same reason. A name the query does not touch comes back as
   * one unmatched segment, which the row renders as plain text.
   */
  nameSegments?: MatchSegment[];
  /**
   * Each ticker, segmented for the same in-place highlight the name gets.
   * Derived here alongside `matches` so the row stays a pure renderer and
   * nothing recomputes per keystroke.
   */
  tickerSegments?: MatchSegment[][];
  /**
   * The PermID, segmented. The row shows it on its own labeled line only when it
   * is what matched — the PermID is otherwise off the card.
   */
  permIdSegments?: MatchSegment[];
  /**
   * A one-line cue for a row nothing visible on it explains. The name index
   * always shows the name that matched, so this is unset; the row still
   * accepts one.
   */
  matchHint?: string;
};

export type CompanySearchHookReturn = {
  results: CompanySearchResultItem[];
  totalCount: number;
  totalPages: number;
  currentPage: number;
  /**
   * Where `results` start in the full list -- what the rail numbers rows from.
   * The whole ranked list is in memory, so a page is a slice and this always
   * equals the current page's start.
   */
  resultsOffset: number;
  isLoading: boolean;
  onNextPage: () => void;
  onPreviousPage: () => void;
  onPageChange: (page: number) => void;
};

export function useAllCompaniesSearch(): CompanySearchHookReturn {
  const searchQuery = useCompaniesStore((s) => s.searchQuery);
  const allPage = useCompaniesStore((s) => s.allPage);
  const setPage = useCompaniesStore((s) => s.setPage);

  const [debouncedQuery, setDebouncedQuery] = useState(searchQuery);
  useEffect(() => {
    const t = setTimeout(() => setDebouncedQuery(searchQuery), DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [searchQuery]);

  const offset = (allPage - 1) * PAGE_SIZE;
  // An empty query lists every company by name; any other is ranked by how
  // closely each company's best name matches (#100).
  const { handleSearch, preload, results, resultsQuery, totalCount, isLoading } =
    useCompanySearch({ limit: PAGE_SIZE, offset, emptyQuery: "all" });

  // Fetch what the query will need on the keystroke, ahead of the debounce.
  useEffect(() => {
    preload(searchQuery);
  }, [searchQuery, preload]);

  useEffect(() => {
    handleSearch(debouncedQuery);
  }, [debouncedQuery, handleSearch]);

  // Highlighted against the query the rows were found for, which trails
  // `debouncedQuery` while the next search runs.
  const items = useMemo(
    () => results.map((hit) => toResultItem(hit, resultsQuery)),
    [results, resultsQuery],
  );
  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));

  return {
    results: items,
    totalCount,
    totalPages,
    currentPage: allPage,
    resultsOffset: offset,
    isLoading,
    onNextPage: () => setPage("all", Math.min(allPage + 1, totalPages)),
    onPreviousPage: () => setPage("all", Math.max(allPage - 1, 1)),
    onPageChange: (page) =>
      setPage("all", Math.min(Math.max(page, 1), totalPages)),
  };
}
