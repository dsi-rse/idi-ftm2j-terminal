import assert from "node:assert/strict";
import { test } from "node:test";

import { csvLine, toCsv } from "@/lib/csv";

test("quotes fields holding commas, quotes and line breaks", () => {
  assert.equal(
    csvLine(["Acme, Inc.", 'The "A" Co', "two\nlines", "a\rb", "plain"]),
    '"Acme, Inc.","The ""A"" Co","two\nlines","a\rb",plain\r\n',
  );
});

test("writes empty fields for null and undefined, and nothing else", () => {
  assert.equal(csvLine([null, undefined, 0, false, ""]), ",,0,false,\r\n");
});

test("writes numbers without locale formatting", () => {
  assert.equal(csvLine([1234567.5, -2]), "1234567.5,-2\r\n");
});

test("ends every line, the header included, in CRLF", () => {
  assert.equal(toCsv(["a", "b"], [[1, 2]]), "a,b\r\n1,2\r\n");
});
