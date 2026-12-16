"use client";

import { useMemo, useState } from "react";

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
const EXPANDED_PAGE_SIZE = 15;

/**
 * One holding, rendered as a table row. `rowNumber` is the 1-based position in
 * the full sorted list (already offset by the current page), shown in the `#`
 * column.
 */
function ShareholderRow({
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
}

function ShareholdersTable({
  loaded,
  total,
  pageSize,
  pinToolbar = false,
}: {
  loaded: CompanyHoldings;
  /** Every holding, loaded or not: what the loading note counts. */
  total: number;
  pageSize: number;
  /** Pin the search bar to the top of the enclosing modal body while it scrolls. */
  pinToolbar?: boolean;
}) {
  const { status, holdings, retry } = loaded;
  // Search, sort and paging wait for the full list: run on the preview, a
  // search would report no match for a holder that is there.
  const ready = status === "ready";
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [sort, setSort] = useState<SortState>(DEFAULT_SORT);

  const filtered = useMemo(
    () => filterShareholders(holdings, query),
    [holdings, query],
  );
  const sorted = useMemo(
    () => sortShareholders(filtered, sort),
    [filtered, sort],
  );
  const totalPages = Math.max(1, Math.ceil(sorted.length / pageSize));
  const currentPage = ready ? Math.min(page, totalPages) : 1;
  const start = (currentPage - 1) * pageSize;
  const visible = sorted.slice(start, start + pageSize);

  // Clicking the active column flips its direction; clicking a new column
  // starts it at the sensible default — numbers largest-first, text A→Z.
  const toggleSort = (key: SortKey) =>
    setSort((prev) =>
      prev.key === key
        ? { key, direction: prev.direction === "desc" ? "asc" : "desc" }
        : { key, direction: NUMERIC_KEYS.has(key) ? "desc" : "asc" },
    );
  const sortProps = (key: SortKey) =>
    ready
      ? {
          sortable: true,
          sortDirection: sort.key === key ? sort.direction : null,
          onSort: () => toggleSort(key),
        }
      : {};

  return (
    <div>
      <Table.Toolbar
        // See the subsidiaries section's pinned filter for why the margin and padding
        // straddle the modal body's top padding.
        className={cn(
          pinToolbar && "sticky -top-6 z-10 -mt-6 pt-6 bg-background",
        )}
      >
        <SearchInput
          value={query}
          onValueChange={(next) => {
            setQuery(next);
            setPage(1);
          }}
          placeholder={
            ready
              ? "Search holders by name, type, or country…"
              : "Search is available once every holding has loaded…"
          }
          disabled={!ready}
        />
      </Table.Toolbar>
      {/* Widths are set here so sorting cannot reflow the columns (see
          `Table`); Holder takes the rest. The # column fits five digits, as a
          mega-cap runs to thousands of holdings. The fixed columns add up to
          672px, so the minimum (896px) is what leaves Holder its 224px: at
          `min-w-2xl` it got nothing on a phone and broke one letter a line.
          Below that the table scrolls sideways instead. */}
      <Table className={cn("min-w-4xl")}>
        <Table.Head>
          <tr>
            <Table.HeaderCell className={cn("w-16")}>#</Table.HeaderCell>
            <Table.HeaderCell {...sortProps("holder")}>Holder</Table.HeaderCell>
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
        <Table.Body>
          {status === "error" ? (
            <HoldingsError colSpan={7} onRetry={retry} />
          ) : visible.length === 0 ? (
            <Table.Empty colSpan={7}>No holdings match your search.</Table.Empty>
          ) : (
            visible.map((holding, i) => (
              <ShareholderRow
                key={`${holding.investor.name}-${start + i}`}
                holding={holding}
                rowNumber={start + i + 1}
              />
            ))
          )}
        </Table.Body>
      </Table>
      {status === "loading" ? (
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
 * view paginates 5-per-page; the fullscreen view paginates 15-per-page.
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
        <ShareholdersTable
          loaded={loaded}
          total={summary.count}
          pageSize={EXPANDED_PAGE_SIZE}
          pinToolbar
        />
      }
    >
      <ShareholdersTable
        loaded={loaded}
        total={summary.count}
        pageSize={INLINE_PAGE_SIZE}
      />
    </SectionCard>
  );
}
