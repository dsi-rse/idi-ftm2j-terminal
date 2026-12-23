import { useCallback, useEffect, useMemo, useState } from "react";

import {
  allCompanies,
  type CompanyHit,
  prefetchCompanySearch,
  preloadCompanySearch,
  searchCompanies,
} from "@/lib/company-search";

/**
 * How long a new query waits for its subsidiary chunks before showing
 * anything. Company names are ready at once, but a subsidiary match can rank
 * above them ("geico" puts Berkshire Hathaway first), so showing company rows
 * first and merging subsidiary rows in later would move rows under the
 * reader's pointer. Most chunks arrive well inside this, having been preloaded
 * on the keystroke; past it, company rows show and subsidiary rows join them.
 */
const FIRST_RENDER_WAIT_MS = 150;

type UseCompanySearchOptions = {
  /** Rows per page. */
  limit?: number;
  /** First row of the page. */
  offset?: number;
  /**
   * What an empty query shows: nothing (`"empty"`, the default, for an
   * autocomplete) or every company sorted by name (`"all"`, for browsing).
   */
  emptyQuery?: "empty" | "all";
};

type UseCompanySearchReturn = {
  /** Sets the query to search. Debounce before calling. */
  handleSearch: (query: string) => void;
  /**
   * Starts loading what `query` will need. Call on every keystroke, before
   * the debounce, so the files are there when the search runs.
   */
  preload: (query: string) => void;
  /** Starts loading the company file. Call when the search box gets focus. */
  prefetch: () => void;
  /** The current page of results. */
  results: CompanyHit[];
  /**
   * The query `results` were found for. It trails the query passed to
   * `handleSearch` while the next search runs: highlight against this, or old
   * rows get marked for new words.
   */
  resultsQuery: string;
  /** How many companies the query found in all. */
  totalCount: number;
  isLoading: boolean;
  /**
   * True when the search for `resultsQuery` failed, usually on the network.
   * `results` then holds what the company file alone could answer, or
   * nothing: never an older query's rows.
   */
  failed: boolean;
};

/**
 * Company search over the static name index (`lib/company-search`): company
 * names, tickers, PermIDs and subsidiary names, ranked by the rules in
 * `lib/name-search.ts`. The whole ranked list is kept, so paging is a slice.
 */
export function useCompanySearch(
  options: UseCompanySearchOptions = {},
): UseCompanySearchReturn {
  const { limit = 3, offset = 0, emptyQuery = "empty" } = options;
  const [query, setQuery] = useState("");
  const [found, setFound] = useState<{
    query: string;
    hits: CompanyHit[];
    failed: boolean;
  }>({ query: "", hits: [], failed: false });
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    let cancelled = false;
    let settled = false;
    const show = (hits: CompanyHit[], failed = false) => {
      if (!cancelled) setFound({ query, hits, failed });
    };

    if (query.trim() === "") {
      if (emptyQuery === "all") {
        setIsLoading(true);
        allCompanies()
          .then((companies) => {
            show(
              companies.map((company) => ({
                company,
                name: company.name,
                subsidiary: false,
              })),
            );
            if (!cancelled) setIsLoading(false);
          })
          .catch((error: unknown) => {
            console.error("Company search failed to load", error);
            show([], true);
            if (!cancelled) setIsLoading(false);
          });
      } else {
        show([]);
        setIsLoading(false);
      }
      return () => {
        cancelled = true;
      };
    }

    setIsLoading(true);
    // Company rows alone, if the full search is still running by then and
    // there are any: an empty interim list would flash "no matches" for a
    // query only a subsidiary answers ("geico").
    const timer = setTimeout(() => {
      searchCompanies(query, { subsidiaries: false })
        .then((hits) => {
          if (!settled && hits.length > 0) show(hits);
        })
        .catch(() => {});
    }, FIRST_RENDER_WAIT_MS);
    searchCompanies(query)
      .then((hits) => {
        settled = true;
        clearTimeout(timer);
        show(hits);
      })
      .catch(async (error: unknown) => {
        settled = true;
        clearTimeout(timer);
        console.error("Company search failed", error);
        // A subsidiary chunk is the usual casualty; the company file may well
        // be loaded already and can still answer. Either way the rows shown
        // must be this query's, not the last one's.
        const hits = await searchCompanies(query, {
          subsidiaries: false,
        }).catch(() => []);
        show(hits, true);
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query, emptyQuery]);

  const handleSearch = useCallback((next: string) => setQuery(next), []);
  // Kept stable between renders so callers can memoize on it.
  const results = useMemo(
    () => found.hits.slice(offset, offset + limit),
    [found, offset, limit],
  );

  return {
    handleSearch,
    preload: preloadCompanySearch,
    prefetch: prefetchCompanySearch,
    results,
    resultsQuery: found.query,
    totalCount: found.hits.length,
    isLoading,
    failed: found.failed,
  };
}
