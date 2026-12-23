/**
 * A CSV cell value. `null` and `undefined` both write an empty field: CSV has
 * no null, and the data dictionary documents an empty field as "not reported".
 */
export type CsvValue = string | number | boolean | null | undefined;

/** A field holding one of these must be quoted (RFC 4180 §2.6). */
const NEEDS_QUOTING = /[",\r\n]/;

/**
 * One field, RFC 4180. Numbers are `String(n)` with no locale formatting, so a
 * value reads back exactly as the record holds it; booleans are `true` /
 * `false`. A quoted field doubles its embedded quotes.
 */
function csvField(value: CsvValue): string {
  if (value === null || value === undefined) return "";
  const text = String(value);
  return NEEDS_QUOTING.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

/**
 * One CSV record, terminated by `\r\n`. Exposed so a caller can stream a large
 * table line by line without building the whole file as one string.
 */
export function csvLine(values: readonly CsvValue[]): string {
  return `${values.map(csvField).join(",")}\r\n`;
}

/**
 * A whole CSV file: the header line, then one line per row, every line ending
 * in `\r\n`. The result is a JS string; encode it as UTF-8 with no byte-order
 * mark, so files written in the browser and in Node are byte-identical.
 */
export function toCsv(
  header: readonly string[],
  rows: Iterable<readonly CsvValue[]>,
): string {
  const lines = [csvLine(header)];
  for (const row of rows) lines.push(csvLine(row));
  return lines.join("");
}
