"use client";

import {
  memo,
  type ReactNode,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import { SectionCard } from "@/blocks/section-card";
import { Pagination } from "@/components/pagination";
import { SearchInput } from "@/components/search-input";
import { RowIndex, Table } from "@/components/table";
import { formatAmountShort } from "@/lib/format-currency";
import { cn } from "@/lib/utils";
import type { CurrentShareholder } from "@/types/domain";

import {
  type CompanyHoldings,
  useCompanyHoldings,
} from "../hooks/use-company-holdings";
import type { ShareholderSummary } from "../shareholder-preview";
import {
  DEFAULT_SORT,
  filterShareholders,
  NUMERIC_KEYS,
  type SortKey,
  type SortState,
  sortShareholders,
} from "../shareholder-sort";

type CompanyShareholdersSectionProps = {
  permId: string;
  /** Counts and dates for the full list, which the page doesn't carry. */
  summary: ShareholderSummary;
  /**
   * The holdings the page carries: all of them for a small company, otherwise
   * the top few by value (see `shareholderPreview`).
   */
  preview: CurrentShareholder[];
};

const INLINE_PAGE_SIZE = 5;

/**
 * Rows the expanded view adds at a time as the reader scrolls. Rendering all
 * of Alphabet's 8,598 at once took ~2.1 s to open and ~1.8 s per sort in a
 * production build; with batches of a hundred, opening took ~35 ms and a sort
 * ~20 ms.
 */
const EXPANDED_CHUNK = 100;

/**
 * One holding, rendered as a table row. `rowNumber` is the 1-based position in
 * the full sorted list (already offset by the current page), shown in the `#`
 * column.
 *
 * Memoized because the expanded view keeps every batch it has added: without
 * it, each new batch and each search keystroke re-rendered every row shown so
 * far, thousands deep in a large list. A row's props are the same object and
 * position from one render to the next, so the rows already shown are skipped.
 */
const ShareholderRow = memo(function ShareholderRow({
  holding,
  rowNumber,
}: {
  holding: CurrentShareholder;
  rowNumber: number;
}) {
  const [source] = holding.sources;
  return (
    <Table.Row>
      <Table.Cell>
        <RowIndex index={rowNumber} />
      </Table.Cell>
      <Table.Cell
        primary={
          // Names are the display voice; the rest of the table is data.
          <span className={cn("type-display")}>
            {holding.investor.name ?? "Unnamed holder"}
          </span>
        }
        secondary={holding.investorType}
      />
      <Table.Cell>
        <span className="type-caption">
          {holding.investorCountry ?? "—"}
        </span>
      </Table.Cell>
      <Table.Cell>
        <span className="type-caption">
          {holding.securityType || "—"}
        </span>
      </Table.Cell>
      <Table.Cell
        primary={
          // Per-row click-through to the filing the holding was extracted from.
          // Holders draw on many filings, so the row is where the citation
          // belongs.
          <span className="type-figure">
            {source ? (
              <a
                href={source.url}
                title={`${source.name} — ${source.url}`}
                target="_blank"
                rel="noreferrer"
                className="underline hover:text-foreground"
              >
                {holding.asOf}
              </a>
            ) : (
              holding.asOf
            )}
          </span>
        }
        secondary={source?.name}
      />
      <Table.Cell
        align="right"
        primary={
          holding.sharesOwned === null ? (
            "Not reported"
          ) : (
            <span className="type-figure">
              {holding.sharesOwned.toLocaleString()}
            </span>
          )
        }
      />
      <Table.Cell
        align="right"
        primary={
          holding.marketValueUsd === null ? (
            "Not reported"
          ) : (
            <span className="type-figure">
              {formatAmountShort(holding.marketValueUsd, "USD")}
            </span>
          )
        }
      />
    </Table.Row>
  );
});

/** The sort headers' hover text until the full list has loaded. */
const SORT_WAITING = "Available once all holdings are loaded…";

/**
 * Search and sort state for one table, over whatever list is loaded.
 *
 * Search, sort and paging wait for the full list (`ready`): run on the
 * preview, a search would report no match for a holder that is there. The
 * search text is deferred, so typing stays responsive while a list of
 * thousands re-filters behind it.
 */
function useShareholderTable({ status, holdings }: CompanyHoldings) {
  const ready = status === "ready";
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<SortState>(DEFAULT_SORT);
  const deferredQuery = useDeferredValue(query);

  const filtered = useMemo(
    () => filterShareholders(holdings, deferredQuery),
    [holdings, deferredQuery],
  );
  const sorted = useMemo(
    () => sortShareholders(filtered, sort),
    [filtered, sort],
  );

  // Clicking the active column flips its direction; clicking a new column
  // starts it at the sensible default — numbers largest-first, text A→Z.
  const toggleSort = (key: SortKey) =>
    setSort((prev) =>
      prev.key === key
        ? { key, direction: prev.direction === "desc" ? "asc" : "desc" }
        : { key, direction: NUMERIC_KEYS.has(key) ? "desc" : "asc" },
    );
  // Until then the headers stay in place, greyed out: the preview is already
  // in the default order, so the Value caret is accurate while it loads.
  const sortProps = (key: SortKey) => ({
    sortable: true,
    sortDirection: sort.key === key ? sort.direction : null,
    onSort: () => toggleSort(key),
    sortDisabledReason: ready ? undefined : SORT_WAITING,
  });

  return { ready, query, setQuery, deferredQuery, sort, sorted, sortProps };
}

/**
 * The search box. While the full list loads it is disabled and its
 * placeholder carries the same loading note as the inline table's footer.
 */
function ShareholdersSearch({
  value,
  onValueChange,
  status,
  total,
}: {
  value: string;
  onValueChange: (value: string) => void;
  status: CompanyHoldings["status"];
  /** Every holding, loaded or not: what the loading note counts. */
  total: number;
}) {
  return (
    <SearchInput
      value={value}
      onValueChange={onValueChange}
      placeholder={
        status === "ready"
          ? "Search holders by name, type, or country…"
          : status === "loading"
            ? `Loading ${total.toLocaleString("en-US")} holdings…`
            : "Search is available once every holding has loaded…"
      }
      disabled={status !== "ready"}
    />
  );
}

/**
 * The header row, shared by the inline and expanded tables. Widths are set
 * here so sorting cannot reflow the columns (see `Table`); Holder takes the
 * rest. The # column fits five digits, as a mega-cap runs to thousands of
 * holdings.
 */
function ShareholdersHead({
  sortProps,
  sticky = false,
}: {
  sortProps: ReturnType<typeof useShareholderTable>["sortProps"];
  /** Pin the header while the rows scroll (see `Table.Head`). */
  sticky?: boolean;
}) {
  return (
    <Table.Head sticky={sticky}>
      <tr>
        <Table.HeaderCell className={cn("w-16")}>#</Table.HeaderCell>
        <Table.HeaderCell {...sortProps("holder")}>
          Holder
        </Table.HeaderCell>
        <Table.HeaderCell className={cn("w-32")} {...sortProps("country")}>
          Country
        </Table.HeaderCell>
        <Table.HeaderCell className={cn("w-24")} {...sortProps("security")}>
          Security
        </Table.HeaderCell>
        <Table.HeaderCell className={cn("w-36")} {...sortProps("reported")}>
          Reported
        </Table.HeaderCell>
        <Table.HeaderCell
          // 128px, not 112: in a monospace figure font the largest share
          // counts (Vanguard's 1.4B in Apple) all but fill 112px, and a
          // longer one would wrap mid-number.
          className={cn("w-32")}
          align="right"
          {...sortProps("shares")}
        >
          Shares
        </Table.HeaderCell>
        <Table.HeaderCell
          className={cn("w-28")}
          align="right"
          {...sortProps("value")}
        >
          Value
        </Table.HeaderCell>
      </tr>
    </Table.Head>
  );
}

/** The table body for a page or a whole list of rows. */
function ShareholdersBody({
  loaded,
  rows,
  start,
  trailing,
}: {
  loaded: CompanyHoldings;
  rows: CurrentShareholder[];
  /** Offset of the first row in the sorted list, for the `#` column. */
  start: number;
  /** A row after the holdings, such as the expanded view's loading note. */
  trailing?: ReactNode;
}) {
  return (
    <Table.Body>
      {loaded.status === "error" ? (
        <HoldingsError colSpan={7} onRetry={loaded.retry} />
      ) : rows.length === 0 ? (
        <Table.Empty colSpan={7}>No holdings match your search.</Table.Empty>
      ) : (
        <>
          {rows.map((holding, i) => (
            <ShareholderRow
              key={`${holding.investor.name}-${start + i}`}
              holding={holding}
              rowNumber={start + i + 1}
            />
          ))}
          {trailing}
        </>
      )}
    </Table.Body>
  );
}

/**
 * The inline table: five holdings a page. Until the full list loads it shows
 * the first preview rows with the pager hidden and a loading note in its place.
 */
function InlineShareholdersTable({
  loaded,
  total,
}: {
  loaded: CompanyHoldings;
  /** Every holding, loaded or not: what the loading note counts. */
  total: number;
}) {
  const table = useShareholderTable(loaded);
  const [page, setPage] = useState(1);
  const { sorted, ready } = table;
  const totalPages = Math.max(1, Math.ceil(sorted.length / INLINE_PAGE_SIZE));
  const currentPage = ready ? Math.min(page, totalPages) : 1;
  const start = (currentPage - 1) * INLINE_PAGE_SIZE;
  const visible = sorted.slice(start, start + INLINE_PAGE_SIZE);

  return (
    <div>
      <Table.Toolbar>
        <ShareholdersSearch
          value={table.query}
          onValueChange={(next) => {
            table.setQuery(next);
            setPage(1);
          }}
          status={loaded.status}
          total={total}
        />
      </Table.Toolbar>
      {/* The fixed columns add up to 672px, so the minimum (896px) is what
          leaves Holder its 224px: at `min-w-2xl` it got nothing on a phone and
          broke one letter a line. Below that the table scrolls sideways. */}
      <Table className={cn("min-w-4xl")}>
        <ShareholdersHead sortProps={table.sortProps} />
        <ShareholdersBody loaded={loaded} rows={visible} start={start} />
      </Table>
      {loaded.status === "loading" ? (
        <Table.Footer>
          <p className={cn("type-caption m-0")} role="status">
            Loading {total.toLocaleString("en-US")} holdings…
          </p>
        </Table.Footer>
      ) : ready && totalPages > 1 ? (
        <Table.Footer>
          <Pagination
            variant="subtle"
            currentPage={currentPage}
            totalPages={totalPages}
            onPageChange={setPage}
          />
        </Table.Footer>
      ) : null}
    </div>
  );
}

/**
 * The expanded view: every holding in one scrolling list, no pages. The
 * expand arrows are where a reader drills into the section, so it scrolls
 * through the whole list (#96).
 *
 * It fills the modal: the search bar stays on top and the table scrolls in a
 * box of its own beneath it, with the header row pinned. That box has to be
 * the table's own scroller, in both directions: `Table` wraps itself in a
 * sideways-scrolling box, and `position: sticky` sticks to the nearest
 * scrolling ancestor, so a header inside that wrapper would never pin to the
 * modal. The wrapper's overflow is turned off here and this box scrolls
 * instead.
 *
 * Rows are added {@link EXPANDED_CHUNK} at a time: the last row says how many
 * are showing, and adds the next batch as it nears the bottom of the box (its
 * button does the same from the keyboard). A new search or sort starts again
 * from the top with the first batch, so it never re-renders thousands of rows.
 */
function ExpandedShareholdersTable({
  loaded,
  total,
}: {
  loaded: CompanyHoldings;
  total: number;
}) {
  const table = useShareholderTable(loaded);
  const scroller = useRef<HTMLDivElement>(null);
  const sentinel = useRef<HTMLTableRowElement>(null);
  const { deferredQuery, sort, sorted } = table;

  // How many rows show, reset whenever the list they come from changes. Held
  // with the list's identity and adjusted during render (React's pattern for
  // state that resets on a prop), so a new sort renders one batch straight
  // away instead of first re-rendering however many rows were showing.
  const [shown, setShown] = useState({ list: sorted, limit: EXPANDED_CHUNK });
  if (shown.list !== sorted) setShown({ list: sorted, limit: EXPANDED_CHUNK });
  const limit = shown.list === sorted ? shown.limit : EXPANDED_CHUNK;
  const rows = sorted.slice(0, limit);
  const more = sorted.length > limit;
  const showMore = () =>
    setShown((prev) => ({ ...prev, limit: prev.limit + EXPANDED_CHUNK }));

  useEffect(() => {
    scroller.current?.scrollTo({ top: 0 });
  }, [deferredQuery, sort]);

  // A fresh observer per batch: one reports the row's state when it starts,
  // so if the row is still in reach after a batch renders (a fast scroll, a
  // tall screen), the next batch follows without waiting for another scroll.
  useEffect(() => {
    const row = sentinel.current;
    if (!more || !row) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) showMore();
      },
      { root: scroller.current, rootMargin: "0px 0px 600px 0px" },
    );
    observer.observe(row);
    return () => observer.disconnect();
  }, [more, limit]);

  return (
    <div className={cn("flex h-full flex-col")}>
      <Table.Toolbar>
        <ShareholdersSearch
          value={table.query}
          onValueChange={table.setQuery}
          status={loaded.status}
          total={total}
        />
      </Table.Toolbar>
      <div ref={scroller} className={cn("min-h-0 flex-1 overflow-auto")}>
        <Table
          className={cn("min-w-4xl")}
          containerClassName={cn("overflow-x-visible")}
        >
          <ShareholdersHead sortProps={table.sortProps} sticky />
          <ShareholdersBody
            loaded={loaded}
            rows={rows}
            start={0}
            trailing={
              loaded.status === "loading" ? (
                <Table.Empty colSpan={7}>
                  <span role="status">
                    Loading all {total.toLocaleString("en-US")} holdings…
                  </span>
                </Table.Empty>
              ) : more ? (
                <tr ref={sentinel}>
                  <td colSpan={7} className={cn("px-3 py-4 text-center type-caption")}>
                    <span role="status">
                      Showing {limit.toLocaleString("en-US")} of{" "}
                      {sorted.length.toLocaleString("en-US")}.{" "}
                    </span>
                    <button
                      type="button"
                      onClick={showMore}
                      className={cn(
                        "type-caption cursor-pointer underline",
                        "hover:text-foreground rounded-control",
                        "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary",
                      )}
                    >
                      Show more
                    </button>
                  </td>
                </tr>
              ) : null
            }
          />
        </Table>
      </div>
    </div>
  );
}

/**
 * The table body when the full list could not be loaded. It replaces the
 * preview rows rather than sitting under them, so a reader doesn't take the
 * top few for the whole list.
 */
function HoldingsError({
  colSpan,
  onRetry,
}: {
  colSpan: number;
  onRetry: () => void;
}) {
  return (
    <Table.Empty colSpan={colSpan}>
      <span role="alert">The full list of holdings could not be loaded. </span>
      <button
        type="button"
        onClick={onRetry}
        className={cn(
          "type-caption cursor-pointer underline",
          "hover:text-foreground rounded-control",
          "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary",
        )}
      >
        Retry
      </button>
    </Table.Empty>
  );
}

const INFO_COPY =
  "Holdings in this company, one row per disclosed holding. Institutional holdings come from SEC Form 13-F. Only investment managers with at least $100 million in U.S.-listed securities must file a 13-F, so smaller holders don't appear. A holding appears only when its security's CUSIP can be matched to this company.";

/**
 * The count line under the section title: how many holdings (table rows), and
 * the report date they were disclosed as of. This counts holdings, not
 * distinct holders or filings (see `shareholderSummary`), so it can exceed the
 * filing count on the source line. The date is the latest across holdings;
 * today's data reports a single quarter-end, but a mix would show the most
 * recent.
 */
function subtitle(summary: ShareholderSummary): string {
  const count = `${summary.count.toLocaleString("en-US")} holding${summary.count === 1 ? "" : "s"}`;
  return summary.latestAsOf
    ? `${count} · reported ${summary.latestAsOf}`
    : count;
}

/**
 * The "retrieved" clause of the source footer, honest across all holdings
 * rather than reading one arbitrary row. `lastAccessed` is a real per-holding
 * retrieval date, not a uniform build stamp (unlike the debt section, where
 * every row shares the pipeline run date); today every holding carries the
 * same processor stamp, so this collapses to one date, but a mix renders the
 * full range. Mirrors the subsidiaries section's earliest–latest treatment.
 */
function retrievedLabel(summary: ShareholderSummary): string {
  const { retrievedEarliest: earliest, retrievedLatest: latest } = summary;
  if (!earliest || !latest) return "";
  return earliest === latest
    ? `, retrieved ${earliest}`
    : `, retrieved ${earliest}–${latest}`;
}

/**
 * The "Shareholders" section: searchable, sortable, paginated table of the
 * institutional and pension-fund holders disclosed against this company. Inline
 * view paginates 5-per-page; the fullscreen view scrolls through every holding.
 *
 * The page carries a summary and a preview rather than every holding; a large
 * company's full list loads in the browser (`useCompanyHoldings`), and search,
 * sort and paging wait for it.
 *
 * Value leads rather than stake percent, which is the reverse of the original
 * design. The shares-outstanding denominator now arrives with company-facts (on
 * the primary registrant), but it is the 10-K
 * cover-date common-share count, which does not line up with each holding's own
 * report date and share class. So the percent-of-outstanding column and the
 * quarter-over-quarter delta beside it stay deferred pending review — see the
 * multi-CIK / company-facts plan's open question — rather than rendering a
 * mismatched ratio. Value continues to lead.
 */
export function CompanyShareholdersSection({
  permId,
  summary,
  preview,
}: CompanyShareholdersSectionProps) {
  // One load shared by the inline table and the expanded view.
  const loaded = useCompanyHoldings(permId, summary.count, preview);

  if (summary.count === 0) {
    return (
      <SectionCard
        id="holders"
        title="Shareholders"
        subtitle="No disclosed shareholders"
        info={INFO_COPY}
      >
        <p className="type-body m-0">
          No shareholding is attached to this company. Holdings are attached by
          resolving the security a holder reported to a known issuer, and a
          company whose securities have not been resolved appears here even when
          holders exist. Coverage improves as issuer resolution fills in
          upstream.
        </p>
      </SectionCard>
    );
  }

  // Distinct filings, not holdings: one filing can contribute several rows
  // (see `subtitle`), so the two counts are labelled differently.
  const { filings } = summary;

  return (
    <SectionCard
      id="holders"
      title="Shareholders"
      subtitle={subtitle(summary)}
      info={INFO_COPY}
      source={
        <>
          {filings.toLocaleString("en-US")} filing{filings === 1 ? "" : "s"}
          {retrievedLabel(summary)}.
        </>
      }
      expanded={
        <ExpandedShareholdersTable loaded={loaded} total={summary.count} />
      }
    >
      <InlineShareholdersTable loaded={loaded} total={summary.count} />
    </SectionCard>
  );
}
