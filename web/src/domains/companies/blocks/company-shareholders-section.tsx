"use client";

import { useMemo, useState } from "react";

import { SectionCard } from "@/blocks/section-card";
import { Pagination } from "@/components/pagination";
import { SearchInput } from "@/components/search-input";
import { RowIndex, Table } from "@/components/table";
import { formatAmountShort } from "@/lib/format-currency";
import { cn } from "@/lib/utils";
import type { Company, CurrentShareholder } from "@/types/domain";

type CompanyShareholdersSectionProps = {
  company: Company;
};

/** Every column that can be sorted; the `#` position column cannot. */
type SortKey =
  | "holder"
  | "country"
  | "security"
  | "reported"
  | "shares"
  | "value";
type SortState = { key: SortKey; direction: "asc" | "desc" };

/** Keys whose values are numbers; the rest sort as text. */
const NUMERIC_KEYS: ReadonlySet<SortKey> = new Set(["shares", "value"]);

const INLINE_PAGE_SIZE = 5;
const EXPANDED_PAGE_SIZE = 15;

/**
 * Largest USD market value first. There is no percent-ownership column to sort
 * on — the shareholder-tracker reports no shares-outstanding denominator — so
 * value is the natural default order, but every other column is sortable too.
 */
const DEFAULT_SORT: SortState = { key: "value", direction: "desc" };

function filterShareholders(
  holdings: CurrentShareholder[],
  query: string,
): CurrentShareholder[] {
  const q = query.trim().toLowerCase();
  if (!q) return holdings;
  return holdings.filter(
    (holding) =>
      (holding.investor.name ?? "").toLowerCase().includes(q) ||
      holding.investorType.toLowerCase().includes(q) ||
      (holding.investorCountry ?? "").toLowerCase().includes(q),
  );
}

/**
 * The sortable value for one column, normalizing "missing" to null: a blank
 * `securityType` ("") and an absent date/name are all treated as no value so
 * they can be forced last.
 */
function sortValue(
  holding: CurrentShareholder,
  key: SortKey,
): string | number | null {
  switch (key) {
    case "holder":
      return holding.investor.name;
    case "country":
      return holding.investorCountry;
    case "security":
      return holding.securityType || null;
    case "reported":
      return holding.asOf || null;
    case "shares":
      return holding.sharesOwned;
    case "value":
      return holding.marketValueUsd;
  }
}

/**
 * Sorts by the active column, keeping holdings with no value for that column
 * last in **both** directions. An absent value is missing information, not a
 * zero or an empty string, so neither direction should open with blank cells.
 * Numeric columns compare as numbers; the rest compare as localized text.
 */
function sortShareholders(
  holdings: CurrentShareholder[],
  sort: SortState,
): CurrentShareholder[] {
  const factor = sort.direction === "desc" ? -1 : 1;
  const numeric = NUMERIC_KEYS.has(sort.key);
  return [...holdings].sort((a, b) => {
    const av = sortValue(a, sort.key);
    const bv = sortValue(b, sort.key);
    if (av === null || bv === null) {
      if (av === bv) return 0;
      return av === null ? 1 : -1;
    }
    if (numeric) return ((av as number) - (bv as number)) * factor;
    return String(av).localeCompare(String(bv)) * factor;
  });
}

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
  holdings,
  pageSize,
  pinToolbar = false,
}: {
  holdings: CurrentShareholder[];
  pageSize: number;
  /** Pin the search bar to the top of the enclosing modal body while it scrolls. */
  pinToolbar?: boolean;
}) {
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
  const currentPage = Math.min(page, totalPages);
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
          placeholder="Search holders by name, type, or country…"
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
            <Table.HeaderCell
              sortable
              sortDirection={sort.key === "holder" ? sort.direction : null}
              onSort={() => toggleSort("holder")}
            >
              Holder
            </Table.HeaderCell>
            <Table.HeaderCell
              className={cn("w-32")}
              sortable
              sortDirection={sort.key === "country" ? sort.direction : null}
              onSort={() => toggleSort("country")}
            >
              Country
            </Table.HeaderCell>
            <Table.HeaderCell
              className={cn("w-24")}
              sortable
              sortDirection={sort.key === "security" ? sort.direction : null}
              onSort={() => toggleSort("security")}
            >
              Security
            </Table.HeaderCell>
            <Table.HeaderCell
              className={cn("w-36")}
              sortable
              sortDirection={sort.key === "reported" ? sort.direction : null}
              onSort={() => toggleSort("reported")}
            >
              Reported
            </Table.HeaderCell>
            <Table.HeaderCell
              // 128px, not 112: in a monospace figure font the largest share
              // counts (Vanguard's 1.4B in Apple) all but fill 112px, and a
              // longer one would wrap mid-number.
              className={cn("w-32")}
              align="right"
              sortable
              sortDirection={sort.key === "shares" ? sort.direction : null}
              onSort={() => toggleSort("shares")}
            >
              Shares
            </Table.HeaderCell>
            <Table.HeaderCell
              className={cn("w-28")}
              align="right"
              sortable
              sortDirection={sort.key === "value" ? sort.direction : null}
              onSort={() => toggleSort("value")}
            >
              Value
            </Table.HeaderCell>
          </tr>
        </Table.Head>
        <Table.Body>
          {visible.length === 0 ? (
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
      {totalPages > 1 ? (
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

const INFO_COPY =
  "Holdings in this company, one row per disclosed holding. Institutional holdings come from SEC Form 13-F. Only investment managers with at least $100 million in U.S.-listed securities must file a 13-F, so smaller holders don't appear. A holding appears only when its security's CUSIP can be matched to this company.";

/**
 * The count line under the section title: how many holdings (table rows), and
 * the report date they were disclosed as of. This counts holdings, not
 * distinct holders or filings. A 13-F often reports one stock on several
 * lines -- split across the funds or sub-managers that hold it, or across
 * share classes -- and each line is its own row, so this can exceed the filing
 * count on the source line. The date is the latest across holdings; today's
 * data reports a single quarter-end, but a mix would show the most recent.
 */
function subtitle(holdings: CurrentShareholder[]): string {
  const latest = holdings.reduce(
    (newest, holding) => (holding.asOf > newest ? holding.asOf : newest),
    "",
  );
  const count = `${holdings.length.toLocaleString("en-US")} holding${holdings.length === 1 ? "" : "s"}`;
  return latest ? `${count} · reported ${latest}` : count;
}

/**
 * The "retrieved" clause of the source footer, honest across all holdings
 * rather than reading one arbitrary row.
 *
 * `lastAccessed` is a real per-holding retrieval date, not a uniform build
 * stamp (unlike the debt section, where every row shares the pipeline run
 * date). Today every attached holding carries the same processor stamp, so
 * this collapses to one date — but a company mixing sources with different
 * access dates renders the full range instead of misrepresenting the rest with
 * the first value. Mirrors the subsidiaries section's earliest–latest treatment.
 */
function retrievedLabel(holdings: CurrentShareholder[]): string {
  const dates = holdings
    .map((holding) => holding.sources[0]?.lastAccessed)
    .filter((date): date is string => Boolean(date))
    .sort();
  if (dates.length === 0) return "";
  const earliest = dates[0];
  const latest = dates[dates.length - 1];
  return earliest === latest
    ? `, retrieved ${earliest}`
    : `, retrieved ${earliest}–${latest}`;
}

/**
 * The "Shareholders" section: searchable, sortable, paginated table of the
 * institutional and pension-fund holders disclosed against this company. Inline
 * view paginates 5-per-page; the fullscreen view paginates 15-per-page.
 *
 * Value leads rather than stake percent, which is the reverse of the original
 * design. The shares-outstanding denominator now arrives with company-facts (on
 * the primary registrant, via the passed `company`), but it is the 10-K
 * cover-date common-share count, which does not line up with each holding's own
 * report date and share class. So the percent-of-outstanding column and the
 * quarter-over-quarter delta beside it stay deferred pending review — see the
 * multi-CIK / company-facts plan's open question — rather than rendering a
 * mismatched ratio. Value continues to lead.
 */
export function CompanyShareholdersSection({
  company,
}: CompanyShareholdersSectionProps) {
  const holdings = company.currentShareholders;

  if (holdings.length === 0) {
    return (
      <SectionCard
        id="holders"
        title="Shareholders"
        // No subtitle: the body already says no holding is attached, and
        // "No disclosed shareholders" contradicted its point that holders
        // may exist.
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
  const filings = new Set(
    holdings.map((holding) => holding.sources[0]?.url).filter(Boolean),
  ).size;

  return (
    <SectionCard
      id="holders"
      title="Shareholders"
      subtitle={subtitle(holdings)}
      info={INFO_COPY}
      source={
        <>
          {filings.toLocaleString("en-US")} filing{filings === 1 ? "" : "s"}
          {retrievedLabel(holdings)}.
        </>
      }
      expanded={
        <ShareholdersTable holdings={holdings} pageSize={EXPANDED_PAGE_SIZE} pinToolbar />
      }
    >
      <ShareholdersTable holdings={holdings} pageSize={INLINE_PAGE_SIZE} />
    </SectionCard>
  );
}
