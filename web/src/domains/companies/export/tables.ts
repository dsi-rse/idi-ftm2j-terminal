import { stripControlChars } from "@/lib/strip-control-chars";
import type {
  Company,
  CurrentCommercialDebt,
  CurrentCorporateRelationship,
  CurrentShareholder,
  Source,
} from "@/types/domain";

/**
 * The downloadable tables: their columns, in order, and how each company's
 * record becomes rows. The per-company zip (built in the browser) and the bulk
 * snapshot (built by `scripts/export-snapshot.ts`) both write from these
 * definitions and nowhere else, so a company's rows in its own zip are
 * byte-identical to its rows in the bulk files. Column names, order, types,
 * descriptions and credit lines live here; `dictionary.ts` renders them for
 * readers.
 *
 * Column names are a public contract once people script against them. A
 * rename, removal or reorder is a breaking change: bump `SCHEMA_VERSION`.
 *
 * **The per-company zip is assembled in the browser.** The page ships the
 * record without its holdings (`PageCompany`) plus a preview, and a large
 * company's full holdings list loads separately (`useCompanyHoldings`); the
 * download button waits for it and zips the two together. If that list ever
 * came up short, downloads would silently be incomplete, so the server
 * computes each table's `rowCount` from the full record and passes it to the
 * button as `expectedRows`, and the button refuses to download when the counts
 * differ. `expectedRows` must keep coming from the untrimmed record, or that
 * guard means nothing.
 */

/** Bumped on any breaking change to a table's columns. */
export const SCHEMA_VERSION = 1;

/** A column's type. `double` and `boolean` are typed cells in XLSX and Parquet; everything else is text. */
export type ColumnType = "string" | "double" | "boolean";

export type ExportValue = string | number | boolean | null;

/** What a row's values may depend on beyond the record itself. */
export type ExportContext = {
  /** The site's origin, no trailing slash, e.g. `https://ftm2j.uchicago-dsi.org`. */
  siteUrl: string;
};

// ---------------------------------------------------------------------------
// License and attribution
// ---------------------------------------------------------------------------

/**
 * Every download, per-company zip and bulk snapshot alike, is released as a
 * whole under CC BY-NC 4.0, the license the Shareholder Tracker uses for the
 * same 13-F and pension-fund holdings. `DATA_SOURCES` names the upstream
 * sources and their own terms once, in the dictionary header; each column
 * carries only the credit line for its source, which feeds the Parquet
 * metadata. The pension-fund reports' own terms are still unchecked (beads
 * `idi-ftm2j-terminal-qeu.7`); relicensing does not lift any limit they set.
 */
export const DATA_LICENSE = "CC BY-NC 4.0";
export const DATA_LICENSE_URL =
  "https://creativecommons.org/licenses/by-nc/4.0/";
/** The credit line the license asks for. */
export const DATA_ATTRIBUTION = "FTM2J Terminal";

/** The upstream sources and their own terms, for the dictionary header. */
export const DATA_SOURCES =
  "SEC filings (public domain); pension-fund reports (as published by each fund); LSEG PermID (CC BY 4.0, sector columns CC BY-NC 4.0); GLEIF (CC0)";

type Attribution = { attribution: string };

/** Columns from LSEG PermID, the three sector columns included. */
const PERMID: Attribution = { attribution: "LSEG PermID (permid.org)" };
const LEI: Attribution = { attribution: "GLEIF (gleif.org)" };
/**
 * Columns from SEC EDGAR filings, including those this project derives from
 * them (parsed Exhibit 21 subsidiaries, extracted debt instruments, the
 * CIK/CUSIP joins, cover-page facts).
 */
const SEC: Attribution = { attribution: "SEC EDGAR filings" };
/** Shareholder columns, which mix SEC Form 13-F holdings with pension-fund reports. */
const SHAREHOLDINGS: Attribution = {
  attribution: "SEC Form 13-F filings and pension-fund reports",
};

// ---------------------------------------------------------------------------
// Definitions
// ---------------------------------------------------------------------------

type Column<Row> = Attribution & {
  name: string;
  type: ColumnType;
  description: string;
  value: (row: Row, company: Company, context: ExportContext) => ExportValue;
};

/** A column as readers and writers see it: everything but how it is computed. */
export type ExportColumn = Omit<Column<unknown>, "value">;

export type TableName =
  "company_info" | "subsidiaries" | "shareholders" | "debt_instruments";

/**
 * One downloadable table, with its row type erased so the four can sit in one
 * list. `rows` yields each row's values in `columns` order; `rowCount` is the
 * number of rows `rows` yields, without computing them.
 */
export type ExportTable = {
  name: TableName;
  /** What the table holds, starting with what one row is. The Downloads page and `dictionary.md` both show it. */
  description: string;
  columns: readonly ExportColumn[];
  rows: (company: Company, context: ExportContext) => Generator<ExportValue[]>;
  rowCount: (company: Company) => number;
};

function defineTable<Row>(table: {
  name: TableName;
  description: string;
  columns: readonly Column<Row>[];
  /** A company's rows, in record order, so unchanged data writes identical bytes. */
  rowsFor: (company: Company) => readonly Row[];
}): ExportTable {
  return {
    name: table.name,
    description: table.description,
    columns: table.columns.map((column) => ({
      name: column.name,
      type: column.type,
      description: column.description,
      attribution: column.attribution,
    })),
    *rows(company, context) {
      for (const row of table.rowsFor(company)) {
        yield table.columns.map((column) => {
          const value = column.value(row, company, context);
          // Here rather than in a writer, so every format holds the same text.
          return typeof value === "string" ? stripControlChars(value) : value;
        });
      }
    },
    rowCount: (company) => table.rowsFor(company).length,
  };
}

// ---------------------------------------------------------------------------
// Value helpers
// ---------------------------------------------------------------------------

/** List values and multiple sources are joined with this, in CSV and Parquet alike. */
export const LIST_SEPARATOR = "; ";

function joinList(values: readonly string[]): string | null {
  return values.length > 0 ? values.join(LIST_SEPARATOR) : null;
}

function sourceNames(sources: readonly Source[]): string | null {
  return joinList(sources.map((s) => s.name));
}

function sourceUrls(sources: readonly Source[]): string | null {
  return joinList(sources.map((s) => s.url));
}

/** The latest `lastAccessed` among the sources, for a record with no `asOf` of its own. */
function latestAccess(sources: readonly Source[]): string | null {
  return sources.reduce<string | null>(
    (latest, s) =>
      latest === null || s.lastAccessed > latest ? s.lastAccessed : latest,
    null,
  );
}

/** The citation columns every row carries, for rows with their own `asOf`. */
function citationColumns<Row extends { asOf: string; sources: Source[] }>(
  sourceDescription: string,
  attribution: Attribution,
): Column<Row>[] {
  return [
    {
      name: "as_of",
      type: "string",
      description:
        "Date the source reports this row as of (ISO 8601, YYYY-MM-DD).",
      ...attribution,
      value: (row) => row.asOf,
    },
    {
      name: "source_name",
      type: "string",
      description: `${sourceDescription} Several sources are joined with "; ", in the same order as source_url.`,
      ...attribution,
      value: (row) => sourceNames(row.sources),
    },
    {
      name: "source_url",
      type: "string",
      description: 'Link to each source document, joined with "; ".',
      ...attribution,
      value: (row) => sourceUrls(row.sources),
    },
  ];
}

const primaryFacts = (company: Company) =>
  company.registrants.find((r) => r.isPrimary)?.facts ?? null;

/**
 * TRBC sectors arrive as `[economic, business]`; the pipeline drops a missing
 * one, so a single entry cannot be told apart and is left blank rather than
 * guessed. Real data has two or none.
 */
const sector = (company: Company, index: 0 | 1): string | null =>
  company.currentSectors.length === 2
    ? company.currentSectors[index].name
    : null;

const companyUrl = (company: Company, context: ExportContext) =>
  `${context.siteUrl}/companies/${company.permId}`;

// ---------------------------------------------------------------------------
// Tables
// ---------------------------------------------------------------------------

const companyInfo = defineTable<Company>({
  name: "company_info",
  description:
    "One row per company: identity from LSEG PermID, plus its most recent 10-K or 20-F cover page.",
  rowsFor: (company) => [company],
  columns: [
    {
      name: "perm_id",
      type: "string",
      description: "LSEG PermID of the company. Joins to every other table.",
      ...PERMID,
      value: (c) => c.permId,
    },
    {
      name: "name",
      type: "string",
      description: "Company name as LSEG PermID reports it.",
      ...PERMID,
      value: (c) => c.name,
    },
    {
      name: "primary_cik",
      type: "string",
      description:
        "SEC CIK of the primary registrant, zero-padded to 10 digits. Empty when the company has no CIK.",
      ...SEC,
      value: (c) => c.cik,
    },
    {
      name: "ciks",
      type: "string",
      description:
        'Every SEC CIK resolved to this company, primary first, joined with "; ".',
      ...SEC,
      value: (c) => joinList(c.registrants.map((r) => r.cik)),
    },
    {
      name: "cusips",
      type: "string",
      description:
        'Every CUSIP resolved to this company, sorted, joined with "; ". Shareholdings are matched on these.',
      ...SEC,
      value: (c) => joinList(c.cusips),
    },
    {
      name: "lei",
      type: "string",
      description: "Legal Entity Identifier.",
      ...LEI,
      value: (c) => c.lei,
    },
    {
      name: "hq_country",
      type: "string",
      description: "Country of headquarters.",
      ...PERMID,
      value: (c) => c.hqCountry,
    },
    {
      name: "incorporated_country",
      type: "string",
      description: "Country of incorporation.",
      ...PERMID,
      value: (c) => c.incorporatedCountry,
    },
    {
      name: "domiciled_country",
      type: "string",
      description: "Country of domicile.",
      ...PERMID,
      value: (c) => c.domiciledCountry,
    },
    {
      name: "industry",
      type: "string",
      description:
        "TRBC industry group, the most specific classification available.",
      ...PERMID,
      value: (c) => c.currentIndustry?.name ?? null,
    },
    {
      name: "economic_sector",
      type: "string",
      description: "TRBC economic sector.",
      ...PERMID,
      value: (c) => sector(c, 0),
    },
    {
      name: "business_sector",
      type: "string",
      description: "TRBC business sector.",
      ...PERMID,
      value: (c) => sector(c, 1),
    },
    // `ticker` and `exchange_mic` would go here. They are deliberately left
    // out for licensing: PermID's per-field terms appendix
    // (https://permid.org/terms) lists no open license for Exchange Ticker or
    // MIC, and a blank license is not a grant. The site may display them; the
    // downloads do not republish them. They may come back sourced from
    // OpenFIGI instead: beads idi-ftm2j-terminal-cy1. `exchange_code` is
    // CC BY 4.0 and stays.
    {
      name: "exchange_code",
      type: "string",
      description:
        "LSEG PermID's code for the exchange of the primary listing, e.g. NYS.",
      ...PERMID,
      value: (c) => c.currentListing?.exchangeCode ?? null,
    },
    {
      name: "founded_on",
      type: "string",
      description: "Latest date of incorporation (ISO 8601).",
      ...PERMID,
      value: (c) => c.foundedOn,
    },
    {
      name: "website",
      type: "string",
      description: "Company website.",
      ...PERMID,
      value: (c) => c.website,
    },
    {
      name: "public_float",
      type: "double",
      description:
        "Primary registrant's public float (dei:EntityPublicFloat): market value of common equity held by " +
        "non-affiliates. Not market capitalization. In public_float_currency.",
      ...SEC,
      value: (c) => primaryFacts(c)?.publicFloat?.value ?? null,
    },
    {
      name: "public_float_currency",
      type: "string",
      description: "ISO 4217 currency of public_float. Never converted.",
      ...SEC,
      value: (c) => primaryFacts(c)?.publicFloat?.currency ?? null,
    },
    {
      name: "public_float_as_of",
      type: "string",
      description: "Date public_float is measured as of (ISO 8601).",
      ...SEC,
      value: (c) => primaryFacts(c)?.publicFloat?.asOf ?? null,
    },
    {
      name: "revenue",
      type: "double",
      description:
        "Primary registrant's total revenue as reported, in revenue_currency.",
      ...SEC,
      value: (c) => primaryFacts(c)?.revenue?.value ?? null,
    },
    {
      name: "revenue_currency",
      type: "string",
      description: "ISO 4217 currency of revenue. Never converted.",
      ...SEC,
      value: (c) => primaryFacts(c)?.revenue?.currency ?? null,
    },
    {
      name: "revenue_as_of",
      type: "string",
      description: "Date revenue is measured as of (ISO 8601).",
      ...SEC,
      value: (c) => primaryFacts(c)?.revenue?.asOf ?? null,
    },
    {
      name: "shares_outstanding",
      type: "double",
      description:
        "Primary registrant's common shares outstanding (dei:EntityCommonStockSharesOutstanding).",
      ...SEC,
      value: (c) => primaryFacts(c)?.sharesOutstanding?.value ?? null,
    },
    {
      name: "shares_outstanding_as_of",
      type: "string",
      description: "Date shares_outstanding is measured as of (ISO 8601).",
      ...SEC,
      value: (c) => primaryFacts(c)?.sharesOutstanding?.asOf ?? null,
    },
    {
      name: "facts_source_url",
      type: "string",
      description:
        'The 10-K / 20-F filing(s) the facts come from, joined with "; ". A record can draw on an amendment and the original.',
      ...SEC,
      value: (c) => sourceUrls(primaryFacts(c)?.sources ?? []),
    },
    {
      name: "permid_url",
      type: "string",
      description: "The company's LSEG PermID page.",
      ...PERMID,
      value: (c) => c.sources[0]?.url ?? `https://permid.org/1-${c.permId}`,
    },
    {
      name: "terminal_url",
      type: "string",
      description: "The company's page on the FTM2J Terminal.",
      ...SEC,
      value: (c, _, context) => companyUrl(c, context),
    },
    {
      name: "as_of",
      type: "string",
      description: "Date the company's LSEG PermID record was read (ISO 8601).",
      ...PERMID,
      value: (c) => latestAccess(c.sources),
    },
    {
      name: "source_name",
      type: "string",
      description:
        'Source of the identity and classification columns, joined with "; ".',
      ...PERMID,
      value: (c) => sourceNames(c.sources),
    },
    {
      name: "source_url",
      type: "string",
      description: 'Link to each source, joined with "; ".',
      ...PERMID,
      value: (c) => sourceUrls(c.sources),
    },
  ],
});

const subsidiaries = defineTable<CurrentCorporateRelationship>({
  name: "subsidiaries",
  description:
    "One row per disclosed subsidiary, from each registrant's most recent Exhibit 21 (10-K) or Exhibit 8 (20-F).",
  rowsFor: (company) => company.currentCorporateRelationships,
  columns: [
    {
      name: "parent_perm_id",
      type: "string",
      description:
        "LSEG PermID of the parent company. Joins to company_info.perm_id.",
      ...PERMID,
      value: (_, company) => company.permId,
    },
    {
      name: "parent_name",
      type: "string",
      description: "Name of the parent company.",
      ...PERMID,
      value: (_, company) => company.name,
    },
    {
      name: "disclosed_by_cik",
      type: "string",
      description:
        "CIK of the registrant whose filing lists the subsidiary, zero-padded to 10 digits.",
      ...SEC,
      value: (r) => r.disclosedByCik,
    },
    {
      name: "subsidiary_name",
      type: "string",
      description: "Subsidiary name as written in the filing.",
      ...SEC,
      value: (r) => r.child.name,
    },
    {
      name: "subsidiary_jurisdiction",
      type: "string",
      description:
        'Jurisdiction of incorporation as written in the filing, not normalized ("Delaware", "DE" and "United Kingdom" all occur).',
      ...SEC,
      value: (r) => r.childJurisdiction,
    },
    ...citationColumns<CurrentCorporateRelationship>(
      "The filing exhibit the subsidiary is listed in.",
      SEC,
    ),
  ],
});

const shareholders = defineTable<CurrentShareholder>({
  name: "shareholders",
  description:
    "One row per holding, from each investor's latest SEC Form 13-F or pension-fund report.",
  rowsFor: (company) => company.currentShareholders,
  columns: [
    {
      name: "issuer_perm_id",
      type: "string",
      description:
        "LSEG PermID of the company whose securities are held. Joins to company_info.perm_id.",
      ...PERMID,
      value: (_, company) => company.permId,
    },
    {
      name: "issuer_name",
      type: "string",
      description: "Name of the company whose securities are held.",
      ...PERMID,
      value: (_, company) => company.name,
    },
    {
      name: "investor_name",
      type: "string",
      description: "Investor name as the filing reports it.",
      ...SHAREHOLDINGS,
      value: (h) => h.investor.name,
    },
    {
      name: "investor_type",
      type: "string",
      description:
        "INSTITUTIONAL INVESTOR or PENSION FUND, as the source reports it.",
      ...SHAREHOLDINGS,
      value: (h) => h.investorType,
    },
    {
      name: "investor_country",
      type: "string",
      description:
        "Investor's headquarters country. Empty when the filing does not state one.",
      ...SHAREHOLDINGS,
      value: (h) => h.investorCountry,
    },
    {
      name: "security_type",
      type: "string",
      description:
        'Security description as written in the filing ("COM", "CL A", ...), not normalized.',
      ...SHAREHOLDINGS,
      value: (h) => h.securityType,
    },
    {
      name: "shares_owned",
      type: "double",
      description: "Shares held. Empty when the filing reports no count.",
      ...SHAREHOLDINGS,
      value: (h) => h.sharesOwned,
    },
    {
      name: "market_value_usd",
      type: "double",
      description:
        "Market value of the holding in US dollars, as reported. Empty when the filing reports none.",
      ...SHAREHOLDINGS,
      value: (h) => h.marketValueUsd,
    },
    ...citationColumns<CurrentShareholder>(
      "The filing or report the holding is disclosed in.",
      SHAREHOLDINGS,
    ),
  ],
});

const debtInstruments = defineTable<CurrentCommercialDebt>({
  name: "debt_instruments",
  description:
    "One row per debt instrument mentioned in an 8-K or 6-K filing, with closed instruments flagged.",
  rowsFor: (company) => company.currentCommercialDebt,
  columns: [
    {
      name: "borrower_perm_id",
      type: "string",
      description:
        "LSEG PermID of the borrowing company. Joins to company_info.perm_id.",
      ...PERMID,
      value: (_, company) => company.permId,
    },
    {
      name: "borrower_name",
      type: "string",
      description: "Name of the borrowing company.",
      ...PERMID,
      value: (_, company) => company.name,
    },
    {
      name: "instrument_name",
      type: "string",
      description:
        'Instrument name as written in the filing, e.g. "revolving line of credit". Free text, not a classification.',
      ...SEC,
      value: (d) => d.instrumentName,
    },
    {
      name: "status",
      type: "string",
      description:
        "Lifecycle status, worded as the CDT dashboard words it: Announced, Active, Active - likely, " +
        "Active - expected, Unknown, or Closed - terminated / repaid / exchanged / defaulted / superseded / expected.",
      ...SEC,
      value: (d) => d.status,
    },
    {
      name: "closed",
      type: "boolean",
      description:
        "True when status is one of the Closed labels: no longer a live obligation.",
      ...SEC,
      value: (d) => d.closed,
    },
    {
      name: "amount",
      type: "double",
      description:
        "Amount as reported, in currency. Empty when none was extracted.",
      ...SEC,
      value: (d) => d.amount,
    },
    {
      name: "currency",
      type: "string",
      description:
        "ISO 4217 currency of amount. Never converted, so amounts in different currencies must not be summed.",
      ...SEC,
      value: (d) => d.currency,
    },
    {
      name: "start_date",
      type: "string",
      description: "Start date (ISO 8601). Empty when the filings state none.",
      ...SEC,
      value: (d) => d.startDate,
    },
    {
      name: "end_date",
      type: "string",
      description:
        "Maturity date (ISO 8601). Empty when the filings state none.",
      ...SEC,
      value: (d) => d.endDate,
    },
    {
      name: "commitment_end_date",
      type: "string",
      description:
        "When the commitment ends (ISO 8601), often stated for a revolver in place of a maturity.",
      ...SEC,
      value: (d) => d.commitmentEndDate,
    },
    {
      name: "lenders",
      type: "string",
      description: 'Named lenders, joined with "; ".',
      ...SEC,
      value: (d) =>
        joinList(
          d.parties.filter((p) => p.role === "lender").map((p) => p.name),
        ),
    },
    {
      name: "other_parties",
      type: "string",
      description:
        'Every other named party except the borrower, as "Name (role)" joined with "; ". ' +
        "Roles are agent, trustee, underwriter, guarantor or other.",
      ...SEC,
      value: (d) =>
        joinList(
          d.parties
            .filter((p) => p.role !== "lender")
            .map((p) => `${p.name} (${p.role})`),
        ),
    },
    {
      name: "unnamed_lenders",
      type: "boolean",
      description:
        "True when the filings also describe lenders without naming them.",
      ...SEC,
      value: (d) => d.unnamedLenders,
    },
    ...citationColumns<CurrentCommercialDebt>(
      "The filing(s) the instrument is mentioned in.",
      SEC,
    ),
    {
      name: "cdt_url",
      type: "string",
      description:
        "The instrument's page on the Commercial Debt Tracker, with every mention behind this row.",
      ...SEC,
      value: (d) => d.cdtUrl,
    },
  ],
});

/** Every downloadable table, in file order. */
export const EXPORT_TABLES: readonly ExportTable[] = [
  companyInfo,
  subsidiaries,
  shareholders,
  debtInstruments,
];
