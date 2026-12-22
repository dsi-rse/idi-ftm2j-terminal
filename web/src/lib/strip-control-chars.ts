/**
 * Control characters other than tab and line breaks, the two noncharacters
 * XML forbids, and halves of a surrogate pair standing alone.
 */
const UNSAFE =
  /[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]|[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g;

/**
 * `text` without the characters data files can't carry safely. Some filing
 * text holds them (a NUL inside "S.à.r.l." where the filing's accent was
 * misread). PostgreSQL rejects a NUL in text, many tools take a file
 * containing one for binary, and XML can't hold them even escaped, so Excel
 * would refuse the workbook.
 */
export function stripControlChars(text: string): string {
  return text.replace(UNSAFE, "");
}
