import { zip } from "@/lib/zip";

/**
 * How a column's cells are typed in the workbook. `double` writes a number
 * cell, `boolean` a boolean cell, and `string` an inline text cell, which
 * Excel never reinterprets. That last rule is the point of this module: opened
 * from a CSV, Excel reads the CUSIP `35104E100` as `3.51E+104`, drops a
 * CUSIP's leading zero and strips a CIK's zero padding. A text cell keeps them
 * exactly as written.
 */
export type XlsxCellType = "string" | "double" | "boolean";

export type XlsxCellValue = string | number | boolean | null | undefined;

export type XlsxSheet = {
  /** At most 31 characters, none of `[ ] : * ? / \`. */
  name: string;
  columns: readonly { name: string; type: XlsxCellType }[];
  rows: Iterable<readonly XlsxCellValue[]>;
};

/** Excel's row limit, header row included. */
export const XLSX_MAX_ROWS = 1_048_576;

/** Excel's limit on the characters in one cell. */
const XLSX_MAX_CELL_CHARS = 32_767;

const MAIN_NS = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
const REL_NS =
  "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const PKG_REL_NS =
  "http://schemas.openxmlformats.org/package/2006/relationships";
const XML_DECL = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';

/**
 * Characters XML 1.0 cannot carry at all, even escaped. A cell holding one
 * makes Excel reject the whole file, so they are dropped. Real data has none
 * today; this keeps a stray control character from breaking a download.
 */
const XML_INVALID =
  /[\u0000-\u0008\u000B\u000C\u000E-\u001F￾￿]|[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g;

function escapeXml(text: string): string {
  return text
    .replace(XML_INVALID, "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

/** Zero-based column index to its letters: 0 → A, 25 → Z, 26 → AA. */
function columnLetters(index: number): string {
  let letters = "";
  for (let n = index + 1; n > 0; n = Math.floor((n - 1) / 26)) {
    letters = String.fromCharCode(65 + ((n - 1) % 26)) + letters;
  }
  return letters;
}

/** Style index 1 in `styles.xml`: bold, for the header row. */
const HEADER_STYLE = 1;

function textCell(ref: string, text: string, style?: number): string {
  if (text.length > XLSX_MAX_CELL_CHARS) {
    throw new Error(
      `Cell ${ref} holds ${text.length} characters; Excel allows ${XLSX_MAX_CELL_CHARS}.`,
    );
  }
  const s = style === undefined ? "" : ` s="${style}"`;
  return `<c r="${ref}"${s} t="inlineStr"><is><t xml:space="preserve">${escapeXml(text)}</t></is></c>`;
}

function cell(ref: string, type: XlsxCellType, value: XlsxCellValue): string {
  if (value === null || value === undefined || value === "") return "";
  if (type === "double" && typeof value === "number") {
    return Number.isFinite(value) ? `<c r="${ref}"><v>${value}</v></c>` : "";
  }
  if (type === "boolean" && typeof value === "boolean") {
    return `<c r="${ref}" t="b"><v>${value ? 1 : 0}</v></c>`;
  }
  return textCell(ref, String(value));
}

function sheetXml(sheet: XlsxSheet): string {
  const letters = sheet.columns.map((_, i) => columnLetters(i));
  const header = sheet.columns
    .map((column, i) => textCell(`${letters[i]}1`, column.name, HEADER_STYLE))
    .join("");
  const rows = [`<row r="1">${header}</row>`];
  let r = 1;
  for (const values of sheet.rows) {
    r += 1;
    if (r > XLSX_MAX_ROWS) {
      throw new Error(
        `Sheet ${sheet.name} has more rows than Excel's limit of ${XLSX_MAX_ROWS}.`,
      );
    }
    const cells = sheet.columns
      .map((column, i) => cell(`${letters[i]}${r}`, column.type, values[i]))
      .join("");
    rows.push(`<row r="${r}">${cells}</row>`);
  }
  return (
    `${XML_DECL}<worksheet xmlns="${MAIN_NS}">` +
    // Freeze the header row, so column names stay visible while scrolling.
    `<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>` +
    `<sheetData>${rows.join("")}</sheetData></worksheet>`
  );
}

const STYLES_XML =
  `${XML_DECL}<styleSheet xmlns="${MAIN_NS}">` +
  `<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts>` +
  `<fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>` +
  `<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>` +
  `<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>` +
  `<cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs>` +
  `<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>` +
  `</styleSheet>`;

const INVALID_SHEET_NAME = /[[\]:*?/\\]/;

/**
 * Writes a minimal Office Open XML workbook, one sheet per table, with a bold,
 * frozen header row. Built on the same `fflate` zip as the rest of the export,
 * so it needs no spreadsheet dependency. Text is written inline rather than
 * through a shared-strings table: larger, but simpler, and the per-company
 * tables it serves are small.
 */
export function buildXlsx(
  sheets: readonly XlsxSheet[],
  options: { mtime?: Date } = {},
): Uint8Array {
  const names = new Set<string>();
  for (const { name } of sheets) {
    if (!name || name.length > 31 || INVALID_SHEET_NAME.test(name)) {
      throw new Error(`Invalid sheet name: ${JSON.stringify(name)}`);
    }
    if (names.has(name.toLowerCase()))
      throw new Error(`Duplicate sheet name: ${name}`);
    names.add(name.toLowerCase());
  }

  const sheetOverrides = sheets
    .map(
      (_, i) =>
        `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`,
    )
    .join("");
  const contentTypes =
    `${XML_DECL}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">` +
    `<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>` +
    `<Default Extension="xml" ContentType="application/xml"/>` +
    `<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>` +
    `<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>` +
    `${sheetOverrides}</Types>`;

  const rootRels =
    `${XML_DECL}<Relationships xmlns="${PKG_REL_NS}">` +
    `<Relationship Id="rId1" Type="${REL_NS}/officeDocument" Target="xl/workbook.xml"/>` +
    `</Relationships>`;

  const workbook =
    `${XML_DECL}<workbook xmlns="${MAIN_NS}" xmlns:r="${REL_NS}"><sheets>` +
    sheets
      .map(
        (s, i) =>
          `<sheet name="${escapeXml(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`,
      )
      .join("") +
    `</sheets></workbook>`;

  const workbookRels =
    `${XML_DECL}<Relationships xmlns="${PKG_REL_NS}">` +
    sheets
      .map(
        (_, i) =>
          `<Relationship Id="rId${i + 1}" Type="${REL_NS}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`,
      )
      .join("") +
    `<Relationship Id="rId${sheets.length + 1}" Type="${REL_NS}/styles" Target="styles.xml"/>` +
    `</Relationships>`;

  return zip(
    [
      { name: "[Content_Types].xml", data: contentTypes },
      { name: "_rels/.rels", data: rootRels },
      { name: "xl/workbook.xml", data: workbook },
      { name: "xl/_rels/workbook.xml.rels", data: workbookRels },
      { name: "xl/styles.xml", data: STYLES_XML },
      ...sheets.map((sheet, i) => ({
        name: `xl/worksheets/sheet${i + 1}.xml`,
        data: sheetXml(sheet),
      })),
    ],
    options,
  );
}
