/**
 * The FTM2J domain model. `Company` is the central concept — everything else
 * here either identifies a company, cites a fact about one, or describes a
 * relationship between two.
 *
 * **Serialization.** These types describe records as they exist *after*
 * `JSON.parse`. The site is statically generated and reads its data from
 * `INPUT_DATA_FILE_PATH` at build time, so there are no `Date` or `URL`
 * instances anywhere in this file — every date is an ISO-8601 string and every
 * URL is a plain string. Declaring them otherwise would type-check while being
 * false at runtime.
 *
 * **Provenance.** Every substantive fact carries `sources`. FTM2J is a
 * research tool for advocacy; an uncited claim is not usable, so the type
 * system requires the citation rather than trusting callers to remember it.
 *
 * **Current state vs. history.** Some sources (LSEG PermID) report only what
 * is true *now*, with no start date. Those facts use {@link SnapshotEntity}
 * (`asOf`) — see the `current*` fields on {@link Company}. The `historic*`
 * arrays use {@link LonglivedEntity} and are for facts where a real date range
 * is known. Do not populate a `historic*` array by inventing a `from` date.
 */

// ---------------------------------------------------------------------------
// Provenance
// ---------------------------------------------------------------------------

export type Source = {
  name: string;
  /** Absolute URL. */
  url: string;
  /** ISO-8601 date, `YYYY-MM-DD`. */
  lastAccessed: string;
};

/** Every substantive entity must cite one or more sources. */
export type CitedEntity = {
  sources: Source[];
};

// ---------------------------------------------------------------------------
// Temporal patterns
// ---------------------------------------------------------------------------

/**
 * An entity that persists over a known date range. `to` is null if still
 * current. Use this only when `from` is genuinely known — if the source
 * reports current state without a start date, use {@link SnapshotEntity}.
 */
export type LonglivedEntity = {
  /** ISO-8601 date. */
  from: string;
  /** ISO-8601 date, or null if still current. */
  to: string | null;
};

/** An entity that represents a point-in-time observation. */
export type SnapshotEntity = {
  /** ISO-8601 timestamp or date for when this was observed. */
  asOf: string;
};

// ---------------------------------------------------------------------------
// Primitives
// ---------------------------------------------------------------------------

export type SnapshotAmount = CitedEntity &
  SnapshotEntity & {
    value: number;
  };

// ---------------------------------------------------------------------------
// Identifiers
// ---------------------------------------------------------------------------

/**
 * A lightweight reference to a company by name and permId.
 * permId is null when the company cannot yet be resolved to a known entity.
 */
export type CompanyReference = {
  name: string;
  permId: string | null;
};

// ---------------------------------------------------------------------------
// Name
// ---------------------------------------------------------------------------

export type NameChangeReason =
  "Rebrand" | "Merger" | "Acquisition" | "Spinoff" | "LegalSettlement";

export type Name = CitedEntity & {
  value: string;
  changeReason: NameChangeReason | null;
};

export type HistoricName = Name & LonglivedEntity;

// ---------------------------------------------------------------------------
// Leadership
// ---------------------------------------------------------------------------

export type Leader = CitedEntity & {
  fullName: string;
  title: string;
};

export type HistoricLeader = Leader & LonglivedEntity;

// ---------------------------------------------------------------------------
// Sectors
// ---------------------------------------------------------------------------

/**
 * A sector classification. `system` identifies the taxonomy: SIC and NAICS are
 * code-first, TRBC (LSEG's classification) is label-first and supplies no
 * code, so `code` is empty for TRBC sectors.
 */
export type Sector = CitedEntity & {
  name: string;
  /** Empty string when the taxonomy provides no code — always so for TRBC. */
  code: string;
  system: "SIC" | "NAICS" | "TRBC";
};

export type HistoricSector = Sector & LonglivedEntity;

/** A classification reported as current state, with no known start date. */
export type CurrentSector = Sector & SnapshotEntity;

// ---------------------------------------------------------------------------
// Listings
// ---------------------------------------------------------------------------

/**
 * A company's current public listing. Both exchange fields are kept because
 * coverage differs: the MIC is the standard identifier but is absent more
 * often than the source's proprietary code, which serves as a display
 * fallback.
 */
export type CurrentListing = CitedEntity &
  SnapshotEntity & {
    ticker: string | null;
    /** ISO 10383 MIC, e.g. `"XNYS"`. */
    exchangeMic: string | null;
    /** Source-proprietary exchange code, e.g. `"NYS"`. Display fallback. */
    exchangeCode: string | null;
  };

// ---------------------------------------------------------------------------
// Addresses
// ---------------------------------------------------------------------------

export type Address = CitedEntity & {
  street1: string;
  street2: string | null;
  city: string;
  stateOrCountry: string;
  zipCode: string | null;
  isForeignLocation: boolean;
  foreignStateTerritory: string | null;
  country: string;
  countryCode: string;
};

export type HistoricAddress = Address & LonglivedEntity;

// ---------------------------------------------------------------------------
// Corporate relationships (subsidiaries)
// ---------------------------------------------------------------------------

/**
 * A directed parent→child relationship between two companies.
 * Replaces the siblings/subsidiaries arrays on CorporateStructure, making
 * it possible to query all relationships for a company across time without
 * loading every company record.
 */
export type CorporateRelationship = CitedEntity &
  LonglivedEntity & {
    parent: CompanyReference;
    child: CompanyReference;
    relationshipType: "Subsidiary" | "Division" | "JointVenture";
    ownershipPercent: number | null;
  };

/**
 * A parent→child relationship as disclosed in a single filing. Exhibit 21 gives
 * the date the relationship was *disclosed*, not the date it began — a
 * subsidiary listed in a 2017 10-K may have been acquired decades earlier — so
 * this is a {@link SnapshotEntity}. See {@link CorporateRelationship} for the
 * date-ranged form, which needs a source that reports real start dates.
 *
 * `relationshipType` is always `"Subsidiary"` for Exhibit 21 data, whose
 * heading is "Subsidiaries of the Registrant", and `ownershipPercent` is always
 * null because the exhibit reports no percentages. Both fields are kept for
 * GLEIF, which supplies them.
 */
export type CurrentCorporateRelationship = CitedEntity &
  SnapshotEntity & {
    parent: CompanyReference;
    child: CompanyReference;
    relationshipType: "Subsidiary" | "Division" | "JointVenture";
    ownershipPercent: number | null;
    /**
     * Jurisdiction of incorporation as disclosed, verbatim. Mixed granularity
     * and formatting — "Delaware", "DE", and "United Kingdom" all occur. This
     * is deliberately not a country and deliberately not normalized: the value
     * is what the filing says.
     */
    childJurisdiction: string | null;
    /**
     * The registrant CIK whose filing disclosed this. Joins to
     * {@link Company.registrants}. A company with several registrants renders
     * one flat subsidiary list, so this is what says which of them is speaking.
     */
    disclosedByCik: string;
  };

// ---------------------------------------------------------------------------
// Equity securities
// ---------------------------------------------------------------------------

export type HistoricShareholder = CitedEntity &
  SnapshotEntity &
  CompanyReference & {
    sharesOwned: number;
    sharesMarketValue: number;
  };

export type HistoricPublicEquityValue = CitedEntity &
  SnapshotEntity & {
    outstandingShares: number;
    shareholders: HistoricShareholder[];
  };

export type HistoricPublicEquitySecurity = CitedEntity &
  LonglivedEntity & {
    symbol: string;
    class: string;
    history: HistoricPublicEquityValue[];
  };

/**
 * A single shareholding as disclosed in one filing (a 13-F, or a pension-fund
 * report). The filing states the holding *as of* a report date, not a range
 * over which it stays authoritative, so this is a {@link SnapshotEntity}. See
 * {@link HistoricShareholder} for the date-ranged, share-class-nested form,
 * which needs the outstanding-share counts and a security start date this
 * source does not carry.
 *
 * `sharesOwned` and `marketValueUsd` are nullable because the source reports
 * them per holding and some rows report neither. Percent-of-outstanding stake
 * is deliberately absent: the numerator (`sharesOwned`) is here, but the
 * denominator (shares outstanding) lives in company-facts, which is not wired
 * in — so a `% stake` column would be a derivation presented as sourced fact.
 */
export type CurrentShareholder = CitedEntity &
  SnapshotEntity & {
    /**
     * The investor. `permId` is currently always null — holders are not linked
     * to their own pages yet, though the CIK resolves for most of them.
     */
    investor: CompanyReference;
    /** "INSTITUTIONAL INVESTOR" | "PENSION FUND", verbatim from the source. */
    investorType: string;
    /** Investor HQ country name, or null when the filing does not state one. */
    investorCountry: string | null;
    /**
     * Security type verbatim, never a classification — "COM", "CL A", … The
     * source has dozens of spellings and no type field; normalizing them is a
     * separate piece of work.
     */
    securityType: string;
    /** Shares held. Null when the filing does not report a count. */
    sharesOwned: number | null;
    /**
     * Market value in USD as produced by the processor. Always USD on today's
     * data. Null when the filing reports no value.
     */
    marketValueUsd: number | null;
  };

// ---------------------------------------------------------------------------
// Debt securities
// ---------------------------------------------------------------------------

export type HistoricDebtHolder = CitedEntity &
  SnapshotEntity &
  CompanyReference & {
    debtMarketValue: number;
  };

export type HistoricDebtSecurityValue = CitedEntity &
  SnapshotEntity & {
    principalAmount: number;
    debtHolders: HistoricDebtHolder[];
  };

export type HistoricDebtSecurity = CitedEntity &
  LonglivedEntity & {
    symbol: string;
    class: string;
    jurisdiction: string | null;
    history: HistoricDebtSecurityValue[];
  };

// ---------------------------------------------------------------------------
// Commercial debt instruments
// ---------------------------------------------------------------------------

export type HistoricCommercialDebt = CitedEntity &
  LonglivedEntity & {
    instrumentName: string;
    debtHolder: CompanyReference;
    amount: number;
    interestRate: number;
    /** ISO-8601 date. */
    maturityDate: string;
    jurisdiction: string | null;
    type: "Bond" | "Convertible" | "Credit Facility";
  };

/**
 * A commercial debt instrument as disclosed in a single 8-K or 6-K. The filing states
 * when the instrument was *disclosed*, not a range over which the record stays
 * authoritative, so this is a {@link SnapshotEntity}. See
 * {@link HistoricCommercialDebt} for the date-ranged form, which needs a source
 * that reports one.
 *
 * Almost every field is nullable, and that is a property of the source rather
 * than caution: the CDT processor extracts these from 8-K prose with an NLP
 * model, and a filing that does not state a maturity or an amount yields a row
 * that does not have one. `HistoricCommercialDebt` requires a `from` date, an
 * interest rate, a maturity, a classification, and one named holder; this data
 * supplies none of those reliably and no rate at all, so forcing it into that
 * type would mean inventing a `from` — which this file forbids outright.
 */
/** One named party to a debt instrument, and the role CDT gives it. */
export type DebtParty = {
  name: string;
  /**
   * CDT's role label, verbatim: `lender`, `agent`, `trustee`, `underwriter`,
   * `guarantor`, or `other`. Never `borrower`, which is left out. A string
   * rather than a union so a role CDT adds later renders as written instead of
   * breaking the type.
   */
  role: string;
};

export type CurrentCommercialDebt = CitedEntity &
  SnapshotEntity & {
    /**
     * Instrument name verbatim from the filing, e.g. "revolving line of
     * credit". Free text, never a classification: the source has 978 distinct
     * values and no type field, and a regex guess at Bond vs Credit Facility
     * would present a derivation as sourced fact.
     */
    instrumentName: string;
    /**
     * The instrument's page on the Commercial Debt Tracker dashboard, where
     * every mention, filing, and extracted field behind this row can be read.
     */
    cdtUrl: string;
    /**
     * Every party the filings name except the borrower (the company itself or
     * a subsidiary), each with its CDT role, as the CDT dashboard lists an
     * instrument's interested parties. Lenders come first, then the other
     * roles in document order. Role phrases standing in for a name, such as
     * "the lenders party thereto" or "the Trustee", are dropped in the
     * pipeline. A name with two roles appears once per role. Empty when the
     * filings name no party.
     */
    parties: DebtParty[];
    /**
     * True when the filings also describe lenders without naming them. The CDT
     * dashboard ends such an instrument's lender list with "other lenders not
     * named", and the Parties cell does the same, saying "lenders not named"
     * when no lender is named.
     */
    unnamedLenders: boolean;
    /** As reported, in `currency`. Null when the extraction found no amount. */
    amount: number | null;
    /**
     * ISO 4217. Null when the extraction reported none. Never converted — no
     * source supplies an FX rate, so amounts in different currencies are not
     * comparable and must not be summed.
     */
    currency: string | null;
    /** ISO-8601 date. Null when the filing does not state one. */
    startDate: string | null;
    /** The maturity, as an ISO-8601 date. Null when the filings state none. */
    endDate: string | null;
    /**
     * When the commitment ends, as an ISO-8601 date — the end date a
     * revolver's filing often states in place of a maturity. Null when the
     * filings state none.
     */
    commitmentEndDate: string | null;
    /**
     * The instrument's lifecycle status, worded exactly as the CDT dashboard
     * words it, because both sites derive it with the same `lifecycle.py`:
     *
     * - `Announced` — announced, but the filings do not show it has started.
     * - `Active` — started, and not past its maturity or other end date.
     * - `Active - likely` — announced over 30 days ago with nothing since and
     *   its expected end still ahead, so it most likely started.
     * - `Active - expected` — a planned start date has passed, unconfirmed.
     * - `Unknown` — nothing dated and no decisive event in the filings.
     * - `Closed - terminated`, `Closed - repaid`, `Closed - exchanged`,
     *   `Closed - defaulted` — a later filing records that end.
     * - `Closed - superseded` — a later amendment replaced this version. Kept
     *   as a safety net only: like the CDT dashboard, the pipeline lists just
     *   the head of each amendment lineage, so earlier versions never ship.
     * - `Closed - expected` — every end date has passed with nothing recorded,
     *   so it has most likely matured.
     *
     * Stored rather than derived in the view because it is decided at build
     * time against the build date, together with `closed`. Recomputing it in
     * the browser would evaluate "today" at a different moment than the
     * pipeline did.
     */
    status:
      | "Announced"
      | "Active"
      | "Active - likely"
      | "Active - expected"
      | "Unknown"
      | "Closed - terminated"
      | "Closed - repaid"
      | "Closed - exchanged"
      | "Closed - defaulted"
      | "Closed - superseded"
      | "Closed - expected";
    /**
     * True when `status` is one of the `Closed - …` labels: the instrument is no
     * longer a live obligation. Closed instruments ship so a reader can turn
     * them on, but the Debt section hides them by default, as the CDT
     * dashboard does, and every debt count (`debtCount`, the Overview stat, the
     * landing total) leaves them out. Filter on this rather than on the label.
     */
    closed: boolean;
  };

// ---------------------------------------------------------------------------
// Flagged projects
// ---------------------------------------------------------------------------

/**
 * A reference to a harmful development project this company is affiliated
 * with. The full project record lives in its own data structure.
 */
export type ProjectReference = {
  projectId: string;
  name: string;
  /** The nature of the company's involvement, e.g. "Lead Contractor" */
  role: string;
};

export type HistoricProjectAffiliation = CitedEntity &
  LonglivedEntity & {
    project: ProjectReference;
  };

// ---------------------------------------------------------------------------
// SEC registrants
// ---------------------------------------------------------------------------

/**
 * One figure from a registrant's annual filing, with the filing it came from.
 *
 * A figure is cited individually because a merged {@link RegistrantFacts}
 * record can draw its figures from two filings — see that type. `currency` is
 * null for a non-monetary count such as a share count.
 */
export type CitedFigure = CitedEntity & {
  value: number;
  /** ISO 4217 currency, or null for a non-monetary count. Never converted. */
  currency: string | null;
  /** ISO-8601 date the figure is measured as of. Null when the filing gives none. */
  asOf: string | null;
  /** SEC form this figure was extracted from, e.g. `"10-K"`, `"10-K/A"`, `"20-F"`. */
  formType: string;
};

/** A boolean fact from a registrant's annual filing, with the filing it came from. */
export type CitedFlag = CitedEntity & {
  value: boolean;
  /** SEC form this flag was extracted from. */
  formType: string;
};

/**
 * Company facts extracted from a registrant's most recent annual filing (10-K /
 * 20-F) by the idi-company-facts processor. These are scalars reported per
 * registrant — an operating partnership and its REIT have genuinely different
 * public floats — so they live on {@link Registrant}, not {@link Company}, and
 * are never summed or maxed across a company's registrants. The header shows
 * the primary registrant's facts.
 *
 * **A record can span two filings.** An amendment (10-K/A) re-tags the cover
 * page but usually leaves the financial statements untagged when they were not
 * amended, so it can report public float and shares outstanding while reporting
 * no revenue. Where the newest filing for a fiscal period leaves a figure
 * untagged, the figure is taken from an earlier filing for that *same* period —
 * never from an earlier period. Each figure therefore carries its own source
 * and form type, and `CitedEntity.sources` here is the union of the filings the
 * figures came from. Render a figure's own citation, not `sources[0]`.
 *
 * `SnapshotEntity.asOf` is the report date of the filing the record is based
 * on. Each figure additionally carries its own as-of date, because the
 * cover-page concepts are measured on different dates — public float as of the
 * most recent second-quarter close, shares outstanding as of a date near the
 * filing.
 */
export type RegistrantFacts = CitedEntity &
  SnapshotEntity & {
    /**
     * `dei:EntityPublicFloat` — the market value of common equity held by
     * non-affiliates, from the filing cover page. This is **public float, not
     * market capitalization**: it excludes affiliate holdings and is not
     * shares × price. Null when no filing for the period reports one.
     */
    publicFloat: CitedFigure | null;
    /**
     * Total revenue as reported. Null when no filing for the period carries a
     * revenue concept the processor recognizes — common on a record based on an
     * amendment, where only the cover page was re-tagged.
     */
    revenue: CitedFigure | null;
    /**
     * `dei:EntityCommonStockSharesOutstanding` — common shares outstanding from
     * the cover page. A count, so its `currency` is null. Null when absent.
     */
    sharesOutstanding: CitedFigure | null;
    /**
     * `dei:EntityShellCompany`. True when the registrant marks itself a shell
     * company. Null when no filing for the period reports the flag.
     */
    isShellCompany: CitedFlag | null;
    /**
     * Fiscal year end of the filings the facts came from. ISO-8601 date, or
     * null. Shared by every filing merged into the record — they are only
     * merged when their report dates match.
     */
    reportDate: string | null;
  };

/**
 * One SEC registrant rolling up to a company. A PermID may cover several —
 * holdco/opco pairs, REIT/operating-partnership pairs, and utility groups all
 * file under multiple CIKs that LSEG resolves to one entity.
 */
export type Registrant = CitedEntity &
  SnapshotEntity & {
    /** Zero-padded to 10 digits, the canonical SEC form. */
    cik: string;
    /**
     * Legal name as reported against this CIK, from company-info's
     * `entity_name`. Differs from the PermID entity name — "Brixmor Operating
     * Partnership LP" against a company named "Brixmor Property Group Inc." —
     * so it is what labels rows grouped by registrant.
     */
    registrantName: string | null;
    /** True for exactly one registrant per company. */
    isPrimary: boolean;
    /**
     * Company facts from this registrant's most recent 10-K / 20-F, or null
     * when it has no in-scope filing. Per-registrant scalars — see
     * {@link RegistrantFacts}.
     */
    facts: RegistrantFacts | null;
  };

// ---------------------------------------------------------------------------
// Company
// ---------------------------------------------------------------------------

export type Company = CitedEntity & {
  // Stable identifiers
  permId: string;
  /**
   * The primary registrant's CIK, mirroring the {@link Registrant} entry whose
   * `isPrimary` is true. Null only when the company has no CIK at all.
   *
   * This is a denormalized convenience for display code that wants one CIK
   * without scanning `registrants`. It is *not* the join key for per-CIK
   * datasets — those join on every entry in `registrants`.
   */
  cik: string | null;
  /**
   * Every SEC registrant for this company, primary first. Empty if the company
   * has no CIK.
   */
  registrants: Registrant[];
  /**
   * Every CUSIP company-info resolved to this PermID, sorted. Several when the
   * issuer has more than one share class or listed debt security; empty for
   * the majority of companies, whose securities company-info has not resolved.
   * These are also the keys shareholdings are attached on.
   */
  cusips: string[];
  ein: string | null;
  lei: string | null;

  // Core identity
  name: string;
  aliases: string[];
  description: string;
  /** ISO-8601 date. */
  foundedOn: string | null;
  /** Absolute URL. */
  website: string | null;

  // Country of record. Held as scalar names rather than Addresses because the
  // source reports bare country names; a partial Address would weaken that
  // type for the real addresses arriving later. HQ country and country of
  // incorporation genuinely differ — offshore incorporation is exactly what
  // this project exists to surface — so both are kept.
  hqCountry: string | null;
  incorporatedCountry: string | null;
  domiciledCountry: string | null;

  // Current state, as reported by sources that supply no start date.
  /** Primary industry — the most specific classification available. */
  currentIndustry: CurrentSector | null;
  /** Broader classifications, e.g. TRBC economic and business sector. */
  currentSectors: CurrentSector[];
  currentListing: CurrentListing | null;
  /**
   * Subsidiaries as disclosed in this company's most recent Exhibit 21 (10-K)
   * or Exhibit 8 (20-F). A snapshot rather than a date range — see
   * {@link CurrentCorporateRelationship}.
   */
  currentCorporateRelationships: CurrentCorporateRelationship[];
  /**
   * Commercial debt instruments disclosed in this company's 8-K and 6-K filings,
   * closed ones included and flagged by `closed` — the Debt section hides them
   * by default. A snapshot rather than a date range — see
   * {@link CurrentCommercialDebt}.
   */
  currentCommercialDebt: CurrentCommercialDebt[];
  /**
   * Institutional and pension-fund holdings in this company, as disclosed in
   * the holders' most recent filings. A snapshot rather than a date range — see
   * {@link CurrentShareholder}. The holding is attached by resolving the
   * issuer's CUSIP to this company's PermID through company-info.
   */
  currentShareholders: CurrentShareholder[];

  // History. Every entry needs a real `from` date; leave these empty rather
  // than inventing one. To get the current CEO, find the HistoricLeader with
  // to === null.
  historicNames: HistoricName[];
  historicLeadership: HistoricLeader[];
  historicSectors: HistoricSector[];
  historicIncorporationAddresses: HistoricAddress[];
  historicDomicileAddresses: HistoricAddress[];
  historicCorporateRelationships: CorporateRelationship[];
  historicCommercialDebt: HistoricCommercialDebt[];
  historicSecurities: (HistoricPublicEquitySecurity | HistoricDebtSecurity)[];
  historicProjectAffiliations: HistoricProjectAffiliation[];
};

/**
 * The company record as client components receive it: everything but the
 * holdings. A large company's holdings are nearly all of its record, and any
 * client component handed the full record serializes them into the page, so
 * the page passes this instead, with a summary and preview of the holdings
 * alongside (see `domains/companies/shareholder-preview.ts`).
 *
 * `currentShareholders?: never` makes passing a full {@link Company} where a
 * `PageCompany` is expected a type error, which a plain `Omit` would allow.
 */
export type PageCompany = Omit<Company, "currentShareholders"> & {
  currentShareholders?: never;
};
