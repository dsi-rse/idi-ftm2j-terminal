/**
 * One hand-written company, and the rows each table should hold for it. The
 * export's own checks compare two outputs of the same definitions, so a column
 * wired to the wrong field passes them; the values here are written out by
 * hand instead. Every value differs, so no two columns can be swapped unseen.
 */
import assert from "node:assert/strict";
import { test } from "node:test";

import { strFromU8, unzipSync } from "fflate";

import type { Company } from "@/types/domain";

import { buildCompanyZip } from "./company-zip";
import { EXPORT_TABLES, type TableName } from "./tables";

const source = (name: string) => ({
  name,
  url: `https://example.org/${name}`,
  lastAccessed: "2026-01-09",
});

const company = {
  permId: "4290000001",
  name: "Acme, Inc.",
  cik: "0000000011",
  cusips: ["00000A100", "00000B200"],
  lei: "LEI1",
  hqCountry: "Canada",
  incorporatedCountry: "Bermuda",
  domiciledCountry: "Ireland",
  currentIndustry: { name: "Mining" },
  currentSectors: [{ name: "Basic Materials" }, { name: "Mineral Resources" }],
  currentListing: { ticker: "ACME", exchangeMic: "XNYS", exchangeCode: "NYS" },
  foundedOn: "1999-02-03",
  website: "https://acme.example",
  registrants: [
    {
      cik: "0000000011",
      isPrimary: true,
      facts: {
        publicFloat: { value: 100, currency: "USD", asOf: "2025-06-30" },
        revenue: { value: 200, currency: "CAD", asOf: "2025-12-31" },
        sharesOutstanding: { value: 300, asOf: "2026-01-31" },
        sources: [source("10-K"), source("10-K/A")],
      },
    },
    { cik: "0000000022", isPrimary: false, facts: null },
  ],
  sources: [source("PermID")],
  currentCorporateRelationships: [
    {
      child: { name: "Acme S.\u0000.r.l.", permId: null },
      childJurisdiction: "Luxembourg",
      disclosedByCik: "0000000022",
      asOf: "2026-02-01",
      sources: [source("Exhibit-21")],
    },
  ],
  currentShareholders: [
    {
      investor: { name: "Fund One", permId: null },
      investorType: "PENSION FUND",
      investorCountry: "Norway",
      securityType: "CL A",
      sharesOwned: 400,
      marketValueUsd: 500,
      asOf: "2026-03-01",
      sources: [source("13-F")],
    },
    {
      investor: { name: "Fund Two", permId: null },
      investorType: "INSTITUTIONAL INVESTOR",
      investorCountry: null,
      securityType: "COM",
      sharesOwned: null,
      marketValueUsd: null,
      asOf: "2026-03-02",
      sources: [source("13-F-b")],
    },
  ],
  currentCommercialDebt: [
    {
      instrumentName: "term loan",
      status: "Active",
      closed: false,
      amount: 600,
      currency: "EUR",
      startDate: "2024-01-01",
      endDate: "2029-01-01",
      commitmentEndDate: "2028-01-01",
      parties: [
        { name: "Bank A", role: "lender" },
        { name: "Bank B", role: "agent" },
        { name: "Bank C", role: "lender" },
      ],
      unnamedLenders: true,
      asOf: "2026-04-01",
      sources: [source("8-K")],
      cdtUrl: "https://cdt.example/1",
    },
    {
      instrumentName: "old notes",
      status: "Closed - repaid",
      closed: true,
      amount: null,
      currency: null,
      startDate: null,
      endDate: null,
      commitmentEndDate: null,
      parties: [],
      unnamedLenders: false,
      asOf: "2026-04-02",
      sources: [source("8-K-b")],
      cdtUrl: "https://cdt.example/2",
    },
  ],
} as unknown as Company;

const EXPECTED: Record<TableName, Record<string, unknown>[]> = {
  company_info: [
    {
      perm_id: "4290000001",
      name: "Acme, Inc.",
      primary_cik: "0000000011",
      ciks: "0000000011; 0000000022",
      cusips: "00000A100; 00000B200",
      lei: "LEI1",
      hq_country: "Canada",
      incorporated_country: "Bermuda",
      domiciled_country: "Ireland",
      industry: "Mining",
      economic_sector: "Basic Materials",
      business_sector: "Mineral Resources",
      exchange_code: "NYS",
      founded_on: "1999-02-03",
      website: "https://acme.example",
      public_float: 100,
      public_float_currency: "USD",
      public_float_as_of: "2025-06-30",
      revenue: 200,
      revenue_currency: "CAD",
      revenue_as_of: "2025-12-31",
      shares_outstanding: 300,
      shares_outstanding_as_of: "2026-01-31",
      facts_source_url: "https://example.org/10-K; https://example.org/10-K/A",
      permid_url: "https://example.org/PermID",
      terminal_url: "https://site.example/companies/4290000001",
      as_of: "2026-01-09",
      source_name: "PermID",
      source_url: "https://example.org/PermID",
    },
  ],
  subsidiaries: [
    {
      parent_perm_id: "4290000001",
      parent_name: "Acme, Inc.",
      disclosed_by_cik: "0000000022",
      // The NUL in the record is gone.
      subsidiary_name: "Acme S..r.l.",
      subsidiary_jurisdiction: "Luxembourg",
      as_of: "2026-02-01",
      source_name: "Exhibit-21",
      source_url: "https://example.org/Exhibit-21",
    },
  ],
  shareholders: [
    {
      issuer_perm_id: "4290000001",
      issuer_name: "Acme, Inc.",
      investor_name: "Fund One",
      investor_type: "PENSION FUND",
      investor_country: "Norway",
      security_type: "CL A",
      shares_owned: 400,
      market_value_usd: 500,
      as_of: "2026-03-01",
      source_name: "13-F",
      source_url: "https://example.org/13-F",
    },
    {
      issuer_perm_id: "4290000001",
      issuer_name: "Acme, Inc.",
      investor_name: "Fund Two",
      investor_type: "INSTITUTIONAL INVESTOR",
      investor_country: null,
      security_type: "COM",
      shares_owned: null,
      market_value_usd: null,
      as_of: "2026-03-02",
      source_name: "13-F-b",
      source_url: "https://example.org/13-F-b",
    },
  ],
  debt_instruments: [
    {
      borrower_perm_id: "4290000001",
      borrower_name: "Acme, Inc.",
      instrument_name: "term loan",
      status: "Active",
      closed: false,
      amount: 600,
      currency: "EUR",
      start_date: "2024-01-01",
      end_date: "2029-01-01",
      commitment_end_date: "2028-01-01",
      lenders: "Bank A; Bank C",
      other_parties: "Bank B (agent)",
      unnamed_lenders: true,
      as_of: "2026-04-01",
      source_name: "8-K",
      source_url: "https://example.org/8-K",
      cdt_url: "https://cdt.example/1",
    },
    {
      borrower_perm_id: "4290000001",
      borrower_name: "Acme, Inc.",
      instrument_name: "old notes",
      status: "Closed - repaid",
      closed: true,
      amount: null,
      currency: null,
      start_date: null,
      end_date: null,
      commitment_end_date: null,
      lenders: null,
      other_parties: null,
      unnamed_lenders: false,
      as_of: "2026-04-02",
      source_name: "8-K-b",
      source_url: "https://example.org/8-K-b",
      cdt_url: "https://cdt.example/2",
    },
  ],
};

const context = { siteUrl: "https://site.example" };
const JS_TYPE = { string: "string", double: "number", boolean: "boolean" };

for (const table of EXPORT_TABLES) {
  test(`${table.name}: every column holds its own field`, () => {
    const rows = [...table.rows(company, context)].map((values) =>
      Object.fromEntries(table.columns.map((c, i) => [c.name, values[i]])),
    );
    assert.deepEqual(rows, EXPECTED[table.name]);
    assert.equal(table.rowCount(company), rows.length);
  });

  test(`${table.name}: values have their column's declared type`, () => {
    for (const values of table.rows(company, context)) {
      table.columns.forEach((column, i) => {
        if (values[i] === null) return;
        assert.equal(typeof values[i], JS_TYPE[column.type], column.name);
      });
    }
  });
}

test("the company zip's workbook has every row, header included", () => {
  const files = unzipSync(
    buildCompanyZip(company, { ...context, buildDate: "2026-05-01" }),
  );
  const workbook = Object.keys(files).find((name) => name.endsWith(".xlsx"));
  assert.ok(workbook);
  const parts = unzipSync(files[workbook]);
  EXPORT_TABLES.forEach((table, i) => {
    const sheet = strFromU8(parts[`xl/worksheets/sheet${i + 1}.xml`]);
    assert.equal(
      sheet.match(/<row[ >]/g)?.length,
      EXPECTED[table.name].length + 1,
      table.name,
    );
  });
});
