import { toCsv } from "@/lib/csv";
import { buildXlsx } from "@/lib/xlsx";
import { zip } from "@/lib/zip";
import type { Company } from "@/types/domain";

import { renderDictionary } from "./dictionary";
import { companyDownloadName } from "./download-name";
import { EXPORT_TABLES, type ExportContext } from "./tables";

export type CompanyZipOptions = ExportContext & {
  /** When the site's data was built, as the dictionary should print it. */
  buildDate: string;
};

/**
 * One company's download: `company_info.csv`, `subsidiaries.csv`,
 * `shareholders.csv`, `debt_instruments.csv`, `dictionary.md` and
 * `<companyDownloadName>.xlsx`, the four tables again as one workbook for
 * Excel users. The CSV names are fixed (issue #82); only the workbook is named
 * after the company.
 *
 * The CSVs are written exactly as the bulk snapshot writes them (same columns,
 * same rows in the same order, no BOM), so each is byte-identical to the bulk
 * table filtered to this company. Called by the company page's download button
 * and by the bulk export's self-check.
 */
export function buildCompanyZip(
  company: Company,
  options: CompanyZipOptions,
): Uint8Array {
  const context: ExportContext = { siteUrl: options.siteUrl };
  const tables = EXPORT_TABLES.map((table) => ({
    table,
    rows: [...table.rows(company, context)],
  }));

  const csvs = tables.map(({ table, rows }) => ({
    name: `${table.name}.csv`,
    data: toCsv(
      table.columns.map((c) => c.name),
      rows,
    ),
  }));

  const dictionary = renderDictionary({
    kind: "company",
    companyName: company.name,
    pageUrl: `${options.siteUrl}/companies/${company.permId}`,
    buildDate: options.buildDate,
  });

  const workbook = buildXlsx(
    tables.map(({ table, rows }) => ({
      name: table.name,
      columns: table.columns,
      rows,
    })),
  );

  return zip([
    ...csvs,
    { name: "dictionary.md", data: dictionary },
    {
      name: `${companyDownloadName(company, options.buildDate)}.xlsx`,
      data: workbook,
    },
  ]);
}
