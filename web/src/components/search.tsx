"use client";

import { Autocomplete } from "@base-ui/react/autocomplete";
import { useMediaQuery } from "@base-ui/react/unstable-use-media-query";
import { ArrowRight, CornerDownRight, Dot, Search } from "lucide-react";
import { useRouter } from "next/navigation";
import {
  type Ref,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from "react";

import { useCompanySearch } from "@/hooks/use-company-search";
import { type CompanyHit, hitHighlights } from "@/lib/company-search";
import type { MatchSegment } from "@/lib/name-search";
import { cn } from "@/lib/utils";
import { windowToMatch } from "@/lib/window-to-match";

/**
 * Renders segmented text with the query's hits marked. A local copy rather than
 * a shared component on purpose: `match-fields` returns data, not markup, so the
 * drawer and this popup each own their renderer and neither `components/` nor
 * `domains/` imports the other's (see the note in `search-result.tsx`).
 */
function Marked({
  segments,
  tinted = true,
}: {
  segments: MatchSegment[];
  /** `false` where the container carries the tint, as a matched ticker chip does. */
  tinted?: boolean;
}) {
  return (
    <>
      {segments.map((segment, i) =>
        segment.matched ? (
          <mark
            key={i}
            className={cn(
              "rounded-chip text-inherit underline decoration-2 underline-offset-2",
              // Cleared explicitly: `<mark>` defaults to solid yellow.
              tinted ? "bg-primary/25" : "bg-transparent",
            )}
          >
            {segment.text}
          </mark>
        ) : (
          <span key={i}>{segment.text}</span>
        ),
      )}
    </>
  );
}

type ResponsivePlaceholder = string | { short: string; long: string };

/** What a {@link SearchBar} exposes through its `ref`. */
export type SearchBarHandle = {
  /** Moves focus into the search input. */
  focus: () => void;
};

type SearchBarProps = {
  placeholder: ResponsivePlaceholder;
  ref?: Ref<SearchBarHandle>;
  /**
   * Adds a last row, "See all N results", when the query matches more than
   * the popup shows. Called with the query and the top result's PermID.
   */
  onSeeAll?: (query: string, topPermId: string) => void;
};

/** The popup's "See all" row, kept in the item list so arrow keys reach it. */
const SEE_ALL = { seeAll: true } as const;
type PopupRow = CompanyHit | typeof SEE_ALL;
const isSeeAll = (row: PopupRow): row is typeof SEE_ALL => "seeAll" in row;

export function SearchBar({ placeholder, ref, onSeeAll }: SearchBarProps) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  useImperativeHandle(ref, () => ({ focus: () => inputRef.current?.focus() }), []);
  const [query, setQuery] = useState("");
  // The popup's 3 rows are the top of the same ranked list the rail pages
  // through (#100).
  const {
    results,
    resultsQuery,
    totalCount,
    handleSearch,
    preload,
    prefetch,
    isLoading,
    failed,
  } = useCompanySearch({ limit: 3 });
  const isDesktop = useMediaQuery("(min-width: 640px)", {
    defaultMatches: true,
  });

  useEffect(() => {
    const t = setTimeout(() => handleSearch(query), 200);
    return () => clearTimeout(t);
  }, [query, handleSearch]);

  const trimmed = query.trim();
  // The query the shown rows were found for. It trails `trimmed` while the
  // next search runs; highlighting against it keeps old rows from being
  // marked for words they weren't found by.
  const matchedQuery = resultsQuery.trim();

  // Derive each row's highlighting once per settled result set, keyed by
  // permId, rather than in the render prop, which reruns on every hover and
  // keyboard move. A row shows the name that matched: the company's own, or a
  // subsidiary on its own line under the company.
  const derivedByPermId = useMemo(() => {
    return new Map(
      results.map((hit) => {
        const { company } = hit;
        const highlights = hitHighlights(hit, matchedQuery);
        const subsidiary = highlights.subsidiary;
        return [
          company.permId,
          {
            sector: company.sectors[0],
            country: company.country,
            tickers: company.tickers,
            name: highlights.name,
            permIdMatched: highlights.permId,
            tickerMatched: highlights.tickers,
            match: subsidiary,
            // Window the subsidiary line so a deep hit is not truncated off the
            // right edge; the full name still reaches assistive tech.
            windowedMatch: subsidiary ? windowToMatch(subsidiary.segments) : null,
          },
        ] as const;
      }),
    );
  }, [results, matchedQuery]);

  const showSeeAll =
    onSeeAll !== undefined &&
    matchedQuery !== "" &&
    totalCount > results.length &&
    results.length > 0;
  const rows: PopupRow[] = showSeeAll ? [...results, SEE_ALL] : results;
  const seeAll = () => {
    if (onSeeAll && results[0]) onSeeAll(matchedQuery, results[0].company.permId);
  };

  const resolvedPlaceholder =
    typeof placeholder === "string"
      ? placeholder
      : isDesktop
        ? placeholder.long
        : placeholder.short;

  return (
    <Autocomplete.Root
      items={rows}
      mode="none"
      value={query}
      onValueChange={(next) => {
        setQuery(next);
        preload(next);
      }}
      itemToStringValue={(row: PopupRow) =>
        isSeeAll(row) ? matchedQuery : row.company.name
      }
    >
      <div className="flex w-full items-stretch gap-2">
        <div className="relative min-w-0 flex-1">
          <Search
            aria-hidden
            className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 size-4 text-muted"
          />
          <Autocomplete.Input
            ref={inputRef}
            onFocus={prefetch}
            placeholder={resolvedPlaceholder}
            className="bg-muted-foreground type-value text-sm max-md:text-base w-full pl-8 pr-2 py-3 placeholder:text-muted border border-muted/25 rounded-control outline-none focus:ring-0.5 focus:ring-primary focus:border-primary"
          />
        </div>
        {/* Opens the top hit for the current query. With nothing typed it
            just hands focus to the input: the popup is the search, and the
            button gives the bar a visible way to commit to it. */}
        <button
          type="button"
          onClick={() => {
            const top = results[0];
            if (trimmed && top) router.push(`/companies/${top.company.permId}`);
            else inputRef.current?.focus();
          }}
          className={cn(
            "shrink-0 inline-flex items-center gap-1.5 rounded-control px-4",
            "bg-primary type-caption text-primary-foreground",
            "hover:bg-primary-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary",
          )}
        >
          Search <ArrowRight aria-hidden className="size-3.5" />
        </button>
      </div>

      <Autocomplete.Portal>
        <Autocomplete.Positioner
          sideOffset={4}
          className="w-[var(--anchor-width)] z-50"
        >
          <Autocomplete.Popup className="bg-background border border-muted/25 rounded-card shadow-md overflow-hidden">
            <Autocomplete.List className="max-h-64 overflow-y-auto">
              {(row: PopupRow) => {
                if (isSeeAll(row)) {
                  return (
                    <Autocomplete.Item
                      key="see-all"
                      value={row}
                      onClick={seeAll}
                      className={cn(
                        "px-3 py-2 flex items-center justify-between gap-3 border-t border-muted/25",
                        "type-caption text-primary cursor-pointer data-[highlighted]:bg-overlay",
                      )}
                    >
                      <span className="truncate">
                        See all {totalCount.toLocaleString("en-US")} results
                      </span>
                      <ArrowRight aria-hidden className="size-3.5 shrink-0" />
                    </Autocomplete.Item>
                  );
                }
                const hit = row;
                const { company } = hit;
                // Precomputed once per result set in `derivedByPermId`. One
                // second line is deliberate: the popup shows three results in a
                // fixed-height scroller.
                const derived = derivedByPermId.get(company.permId);
                if (!derived) return null;
                const {
                  sector,
                  country,
                  tickers,
                  name,
                  permIdMatched,
                  tickerMatched,
                  match,
                  windowedMatch,
                } = derived;
                return (
                  <Autocomplete.Item
                    key={company.permId}
                    value={hit}
                    onClick={() => router.push(`/companies/${company.permId}`)}
                    className="px-3 py-2 flex items-start justify-between gap-3 text-sm cursor-pointer data-[highlighted]:bg-overlay"
                  >
                    <div className="flex flex-col min-w-0 flex-1">
                      <span className="type-display text-value truncate">
                        <Marked segments={name} />
                      </span>
                      {match ? (
                        <span
                          className={cn(
                            "type-caption text-foreground flex items-baseline gap-1 mt-0.5 min-w-0",
                          )}
                        >
                          <CornerDownRight
                            aria-hidden
                            className={cn(
                              "size-3 shrink-0 self-center text-primary",
                            )}
                          />
                          <span className={cn("sr-only")}>
                            Matched subsidiary: {match.name}
                          </span>
                          <span aria-hidden className={cn("truncate pb-0.5")}>
                            {windowedMatch?.leadingEllipsis && "…"}
                            {windowedMatch && (
                              <Marked segments={windowedMatch.segments} />
                            )}
                          </span>
                        </span>
                      ) : permIdMatched ? (
                        <span className="type-caption mt-0.5">
                          PermID:{" "}
                          <Marked
                            segments={[{ text: company.permId, matched: true }]}
                          />
                        </span>
                      ) : (
                        <>
                          {(sector || country) && (
                            <span className="type-caption flex items-center mt-0.5">
                              {sector && (
                                <span className="truncate">{sector}</span>
                              )}
                              {sector && country && (
                                <Dot aria-hidden className="size-3 shrink-0" />
                              )}
                              {country && (
                                <span className="truncate">{country}</span>
                              )}
                            </span>
                          )}
                        </>
                      )}
                    </div>
                    {tickers.length > 0 && (
                      <span
                        className={cn(
                          "type-chip text-muted whitespace-nowrap shrink-0",
                          // Matched: the name's gold replaces the gray fill and
                          // border, and the text matches the name, as on the rail.
                          tickerMatched.some(Boolean) &&
                            "bg-primary/25 border-transparent text-foreground",
                        )}
                      >
                        {tickers.map((ticker, i) => (
                          <span key={ticker}>
                            {i > 0 && ", "}
                            <Marked
                              tinted={false}
                              segments={[
                                { text: ticker, matched: tickerMatched[i] },
                              ]}
                            />
                          </span>
                        ))}
                      </span>
                    )}
                  </Autocomplete.Item>
                );
              }}
            </Autocomplete.List>

            <Autocomplete.Empty>
              {/* Only once the rows belong to what's typed: during the
                  debounce, and while a search runs, they are the last
                  query's, and an answer that needs a subsidiary chunk would
                  flash "no matches" first. */}
              {trimmed.length > 0 && !isLoading && trimmed === matchedQuery && (
                <div className="px-3 py-2 type-caption">
                  {failed
                    ? "Search couldn't load. Check your connection and try again."
                    : "No matches. Try a subsidiary name, PermID, or ticker."}
                </div>
              )}
            </Autocomplete.Empty>
          </Autocomplete.Popup>
        </Autocomplete.Positioner>
      </Autocomplete.Portal>
    </Autocomplete.Root>
  );
}
