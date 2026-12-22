"use client";

import { useMemo, useState } from "react";

import { SectionCard } from "@/blocks/section-card";
import { SourceCitation } from "@/blocks/source-citation";
import { TreeBranchIcon } from "@/components/icon";
import { Pagination } from "@/components/pagination";
import { SearchInput } from "@/components/search-input";
import {
  nameMatcher,
  type NameReadings,
  nameReadings,
} from "@/lib/name-search";
import { normalizeName } from "@/lib/name-tokens";
import { cn } from "@/lib/utils";
import type {
  PageCompany,
  CurrentCorporateRelationship,
  Source,
} from "@/types/domain";

type CompanySubsidiariesSectionProps = {
  company: PageCompany;
};

const SUBSIDIARIES_PER_PAGE = 10;

/** Reg S-K Item 601(b)(21), the rule that says what an Exhibit 21 must list. */
const EXHIBIT_21_RULE_URL =
  "https://www.ecfr.gov/current/title-17/section-229.601#p-229.601(b)(21)";

/** Reg S-X Rule 1-02(w), the SEC's definition of a significant subsidiary. */
const SIGNIFICANT_SUBSIDIARY_URL =
  "https://www.ecfr.gov/current/title-17/section-210.1-02#p-210.1-02(w)";

const RULE_LINK_CLASS = "underline hover:text-foreground";

/**
 * The info body. Everything after the first sentence says why a list can be
 * short or incomplete, covering both omissions Item 601(b)(21)(ii) allows.
 *
 * First, a company may omit subsidiaries that, considered in the aggregate as a
 * single subsidiary, would not be significant under Reg S-X Rule 1-02(w), and
 * many large filers keep only a handful. The test is on the omitted group as a
 * whole, not each subsidiary alone: with 100 equal subsidiaries none is
 * significant, yet at least 90 must be named. So the copy states the limit on
 * the group ("taken together ... no more than 10%") rather than defining
 * significance per subsidiary, which read as "only subsidiaries over 10% are
 * listed". Not significant means at or under 10% on every test; assets and
 * income are named, and 1-02(w)'s investment test is left to the link.
 *
 * Second, wholly owned subsidiaries in one line of business (chain stores,
 * small loan companies) may be given as a count under their immediate parent,
 * with no size limit, e.g. Icahn's '(287 "Pep Boys" stores omitted)'. The 10-K
 * rule bars this for banks, insurers and other federally regulated
 * subsidiaries; that carve-out is too fine for a tooltip.
 *
 * Form 20-F's Exhibit 8 allows both omissions, so one passage covers both forms.
 */
const INFO_COPY = (
  <>
    Subsidiaries listed in this company&apos;s most recent Exhibit 21 (10-K) or
    Exhibit 8 (20-F) in our data.{" "}
    <a
      href={EXHIBIT_21_RULE_URL}
      target="_blank"
      rel="noreferrer"
      className={cn(RULE_LINK_CLASS)}
    >
      The SEC requires
    </a>{" "}
    a company to list all of its subsidiaries, but it may leave out smaller ones
    as long as, taken together, they would not count as a{" "}
    <a
      href={SIGNIFICANT_SUBSIDIARY_URL}
      target="_blank"
      rel="noreferrer"
      className={cn(RULE_LINK_CLASS)}
    >
      significant subsidiary
    </a>
    : no more than 10% of the company&apos;s assets, and no more than 10% of its
    income. It may also list many wholly owned subsidiaries in the same line of
    business, such as individual stores, as a count instead of by name.
  </>
);

/**
 * A row in the rendered subsidiaries list. The registrant is depth 0 and every disclosed
 * subsidiary is depth 1: Exhibit 21 as the corporate-structure processor emits
 * it is a flat list, with no nesting to recover. `depth` stays because GLEIF and
 * 10-K body extraction are named future sources that would introduce real
 * hierarchy.
 */
type SubsidiaryRow = {
  name: string;
  jurisdiction: string | null;
  depth: number;
};

/** A row tokenized once for filtering: see `filterRows`. */
type SearchableRow = {
  row: SubsidiaryRow;
  name: NameReadings;
  jurisdiction: string;
};

function searchableRows(rows: SubsidiaryRow[]): SearchableRow[] {
  return rows.map((row) => ({
    row,
    name: nameReadings(row.name),
    jurisdiction: normalizeName(row.jurisdiction ?? ""),
  }));
}

/**
 * Subsidiary rows matching `query`. Names match under site search's own rules
 * (`nameMatcher`): every query word starts a word of the name, punctuation
 * can't hide a match, "&" and "and" are interchangeable, plurals match their
 * singular, accents are ignored. So when search says a company matched through
 * one of its subsidiaries, typing the same query here finds that subsidiary
 * (#100). Jurisdictions still match anywhere in the text, accents folded.
 *
 * Runs on every keystroke over up to a few thousand rows, so the rows come
 * tokenized (`searchableRows`) and the query is read once.
 */
function filterRows(rows: SearchableRow[], query: string): SubsidiaryRow[] {
  const needle = normalizeName(query).trim();
  const matches = nameMatcher(query);
  return rows
    .filter((r) => r.jurisdiction.includes(needle) || matches(r.name))
    .map((r) => r.row);
}

function SubsidiaryLines({ rows }: { rows: SubsidiaryRow[] }) {
  return (
    <div className="text-value text-foreground">
      <ul className="list-none m-0 p-0">
        {rows.map((row, i) => (
          <li
            key={`${row.name}-${i}`}
            className={cn(
              // Below `sm` the jurisdiction wraps in a fixed share of the row:
              // kept on one line, "United Arab Emirates" left the name about
              // 70px on a phone.
              "grid grid-cols-[minmax(0,3fr)_minmax(0,2fr)] sm:grid-cols-[minmax(0,1fr)_auto]",
              "gap-4 px-2 py-0.5 hover:bg-overlay",
            )}
          >
            {/* The branch does not shrink, so a long name wraps under itself. */}
            <span className="flex min-w-0 items-start">
              {row.depth > 0 ? (
                <TreeBranchIcon
                  className="mr-2 h-4 w-6 shrink-0 text-muted"
                  style={{ marginLeft: `${(row.depth - 1) * 1.5}rem` }}
                />
              ) : null}
              <span className={cn("min-w-0 break-words type-display")}>
                {row.name}
            </span>
            </span>
            <span className={cn("type-caption sm:whitespace-nowrap")}>
              {row.jurisdiction ?? ""}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** "1 subsidiary", "297 subsidiaries". */
function plural(count: number, one: string, many: string): string {
  return `${count.toLocaleString("en-US")} ${count === 1 ? one : many}`;
}

/**
 * The distinct documents the section draws on, in the order their rows appear.
 *
 * Rows from one registrant share one filing, so a single-registrant company has
 * exactly one document here. A company with several registrants unions each
 * registrant's most recent filing, so the section can be built from two exhibits
 * — and citing only the first left one of them, and its filing date, uncited.
 */
function distinctDocuments(relationships: CurrentCorporateRelationship[]) {
  const byUrl = new Map<
    string,
    { source: Source; asOf: string; disclosedByCik: string }
  >();
  for (const relationship of relationships) {
    const [source] = relationship.sources;
    if (!source || byUrl.has(source.url)) continue;
    byUrl.set(source.url, {
      source,
      asOf: relationship.asOf,
      disclosedByCik: relationship.disclosedByCik,
    });
  }
  return [...byUrl.values()];
}

/**
 * The citation for the section — one entry per document the section draws on.
 *
 * Two registrants filing separately produce two citations with the same source
 * name ("SEC 10-K Exhibit 21"), so each is attributed to the registrant that
 * disclosed it. A single-document section carries no attribution: the whole section
 * is that one filing, and naming the registrant would only repeat the company.
 */
function SubsidiarySources({
  company,
  relationships,
}: {
  company: PageCompany;
  relationships: CurrentCorporateRelationship[];
}) {
  const documents = distinctDocuments(relationships);
  if (documents.length === 0) return null;

  const registrantNames = new Map(
    company.registrants.map((registrant) => [
      registrant.cik,
      registrant.registrantName,
    ]),
  );

  return (
    <>
      {documents.map((document, i) => {
        const registrant = registrantNames.get(document.disclosedByCik);
        const attribution =
          documents.length > 1 && registrant ? `${registrant}, ` : "";
        return (
          <span key={document.source.url}>
            {i > 0 ? " " : null}
            <SourceCitation
              source={document.source}
              detail={`${attribution}filed on ${document.asOf}, retrieved ${document.source.lastAccessed}`}
            />
          </span>
        );
      })}
    </>
  );
}

/**
 * The "Subsidiaries" section — indented, monospaced list of the subsidiaries
 * a company disclosed in its most recent Exhibit 21 (10-K) or Exhibit 8 (20-F).
 *
 * The jurisdiction column is the jurisdiction of incorporation exactly as
 * filed. It is deliberately not normalized and deliberately not a country:
 * "Delaware", "DE", and "United Kingdom" all occur in the source.
 */
export function CompanySubsidiariesSection({ company }: CompanySubsidiariesSectionProps) {
  const [page, setPage] = useState(1);
  const [query, setQuery] = useState("");
  const relationships = company.currentCorporateRelationships;

  const rows = useMemo<SubsidiaryRow[]>(
    () => [
      { name: company.name, jurisdiction: null, depth: 0 },
      ...relationships.map((r) => ({
        name: r.child.name,
        jurisdiction: r.childJurisdiction,
        depth: 1,
      })),
    ],
    [company.name, relationships],
  );

  // The registrant heads the list but is not a subsidiary: it stays at the top
  // whatever the filter says, and only the rows beneath it are searched.
  const registrant = rows[0];
  const filtering = query.trim() !== "";
  // Tokenized on the first keystroke rather than on load, since most readers
  // never filter.
  const searchable = useMemo(
    () => (filtering ? searchableRows(rows.slice(1)) : null),
    [rows, filtering],
  );
  const filtered = useMemo(
    () => (searchable ? filterRows(searchable, query) : rows.slice(1)),
    [searchable, rows, query],
  );

  if (relationships.length === 0) {
    return (
      <SectionCard
        id="subsidiaries"
        title="Subsidiaries"
        // No subtitle: the body already says no disclosure is available, and
        // a "No disclosed subsidiaries" line above it said the same thing.
        info={INFO_COPY}
      >
        <p className="type-body m-0">
          No subsidiary disclosure is available for this company. Subsidiaries
          come from an Exhibit 21 or Exhibit 8 subsidiary list attached to a 10-K
          or 20-F, and none is in scope for this registrant.
        </p>
      </SectionCard>
    );
  }


  const totalPages = Math.max(
    1,
    Math.ceil(filtered.length / SUBSIDIARIES_PER_PAGE),
  );
  // A filter can leave fewer pages than the one the reader was on.
  const currentPage = Math.min(page, totalPages);
  // The registrant heads page 1 only; subsidiaries paginate beneath it.
  const start = (currentPage - 1) * SUBSIDIARIES_PER_PAGE;
  const visible: SubsidiaryRow[] = [
    ...(currentPage === 1 ? [registrant] : []),
    ...filtered.slice(start, start + SUBSIDIARIES_PER_PAGE),
  ];

  const subsidiaryCount = relationships.length;
  // A filter above a list that fits on one page is noise; it appears once
  // there is something to page through, as the pager itself does.
  const filterable = subsidiaryCount > SUBSIDIARIES_PER_PAGE;
  const filter = filterable ? (
    <SearchInput
      value={query}
      onValueChange={(next) => {
        setQuery(next);
        setPage(1);
      }}
      placeholder="Filter subsidiaries by name or jurisdiction…"
      className={cn("mb-3")}
    />
  ) : null;
  const noMatches =
    filtering && filtered.length === 0 ? (
      <p className={cn("type-caption m-0 mt-2")}>
        No subsidiaries match your search.
      </p>
    ) : null;

  return (
    <SectionCard
      id="subsidiaries"
      title="Subsidiaries"
      // The count only. The filing date is in the source line at the foot of
      // the card, one per document, and saying it twice put the same metadata
      // at both ends of the section. Subsidiaries, not entities, so it matches
      // the Overview's count: the registrant heads the list but is not one.
      subtitle={plural(subsidiaryCount, "subsidiary", "subsidiaries")}
      info={INFO_COPY}
      source={<SubsidiarySources company={company} relationships={relationships} />}
      expanded={
        <div className="max-w-3xl mx-auto">
          {/* Pinned: the expanded list runs to hundreds of rows, and the filter
              is the way back up. Sticky offsets measure from the scroll body's
              content edge, inside its 24px top padding, so `-top-6` pins the
              bar flush with the visible top; the matching negative margin and
              padding extend its background over that gap, so rows scrolling
              under it do not show through. */}
          {filter ? (
            <div className="sticky -top-6 z-10 -mt-6 flex flex-col pt-6 bg-background">
              {/* A flex column, so the filter's bottom margin stays inside
                  this box and the background covers it too. */}
              {filter}
            </div>
          ) : null}
          <SubsidiaryLines rows={[registrant, ...filtered]} />
          {noMatches}
          <p className="mt-4 type-caption">
            <span className="type-label mr-2">
              Source.
            </span>
            <SubsidiarySources company={company} relationships={relationships} />
          </p>
        </div>
      }
    >
      {filter}
      <SubsidiaryLines rows={visible} />
      {noMatches}
      {totalPages > 1 || filtering ? (
        // Wraps so the pager drops to its own line on a phone: the count and a
        // six-page list side by side are wider than the card there. The count
        // shows only while filtering; otherwise the subtitle already says it.
        <div className="mt-3 flex flex-wrap items-center justify-between gap-4">
          <p className="type-caption m-0">
            {filtering
              ? `${filtered.length} of ${subsidiaryCount} subsidiaries`
              : null}
          </p>
          {totalPages > 1 ? (
            <Pagination
              variant="subtle"
              currentPage={currentPage}
              totalPages={totalPages}
              onPageChange={setPage}
            />
          ) : null}
        </div>
      ) : null}
    </SectionCard>
  );
}
