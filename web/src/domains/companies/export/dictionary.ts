import {
  DATA_ATTRIBUTION,
  DATA_LICENSE,
  DATA_LICENSE_URL,
  DATA_SOURCES,
  EXPORT_TABLES,
  type ExportTable,
} from "./tables";

/** What `dictionary.md` is introducing: one company's zip, or a bulk snapshot. */
export type DictionaryHeader =
  | {
      kind: "company";
      companyName: string;
      pageUrl: string;
      /** When the site's data was built, as it should read, e.g. `2026-12-10`. */
      buildDate: string;
    }
  | {
      kind: "snapshot";
      /** The snapshot's date, as its id starts, e.g. `2026-12-10`. */
      snapshotDate: string;
      downloadsUrl: string;
    };

/** The license line every dictionary and Parquet file carries. */
const LICENSE_LINE = `${DATA_LICENSE} (${DATA_LICENSE_URL}), non-commercial use only. Credit "${DATA_ATTRIBUTION}".`;

/** Markdown table cells cannot hold a raw pipe or newline. */
function cell(text: string): string {
  return text.replaceAll("|", "\\|").replaceAll(/\r?\n/g, " ");
}

function tableSection(table: ExportTable): string {
  const rows = table.columns.map(
    (c) => `| \`${c.name}\` | ${c.type} | ${cell(c.description)} |`,
  );
  return [
    `## ${table.name}`,
    "",
    table.description,
    "",
    "| Column | Type | Description |",
    "| --- | --- | --- |",
    ...rows,
  ].join("\n");
}

/**
 * One table's license and credit lines, for a file that cannot carry the
 * dictionary, such as a standalone Parquet download (its key-value metadata).
 */
export function licenseSummary(table: ExportTable): {
  license: string;
  attribution: string;
} {
  const sources = new Set(table.columns.map((c) => c.attribution));
  return {
    license: LICENSE_LINE,
    attribution: `${DATA_ATTRIBUTION}. Sources: ${[...sources].join("; ")}.`,
  };
}

/** The column tables: everything in `dictionary.md` but its header. */
function renderDictionaryTables(): string {
  return EXPORT_TABLES.map(tableSection).join("\n\n") + "\n";
}

/**
 * Every word the bulk files carry besides their data: the column tables, the
 * license and source terms in the dictionary's header, and each Parquet
 * file's license metadata. The bulk export hashes this, so a corrected
 * license reaches the published files even when the data hasn't changed. The
 * header's dates are left out, so unchanged data and wording keep their
 * snapshot id from one day's build to the next.
 */
export function snapshotWording(): string {
  return [
    LICENSE_LINE,
    DATA_SOURCES,
    ...EXPORT_TABLES.map((table) => JSON.stringify(licenseSummary(table))),
    renderDictionaryTables(),
  ].join("\n");
}

/**
 * Renders `dictionary.md`, which ships in every zip so the column meanings and
 * the license travel with the data: a short header with the license and
 * sources, then one table per file listing each column's type and meaning. Rendered from
 * `EXPORT_TABLES` alone, so it cannot describe a column the CSVs do not have.
 */
export function renderDictionary(header: DictionaryHeader): string {
  const intro =
    header.kind === "company"
      ? [
          `# ${header.companyName}`,
          "",
          `- Company page: ${header.pageUrl}`,
          `- Data as of: ${header.buildDate}`,
          `- License: ${LICENSE_LINE}`,
          `- Sources: ${DATA_SOURCES}.`,
        ]
      : [
          "# FTM2J Terminal data",
          "",
          `- Data as of: ${header.snapshotDate}`,
          `- Downloads page: ${header.downloadsUrl}`,
          `- License: ${LICENSE_LINE}`,
          `- Sources: ${DATA_SOURCES}.`,
        ];
  return [...intro, "", renderDictionaryTables()].join("\n");
}
