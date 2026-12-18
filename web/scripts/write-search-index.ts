/**
 * Writes the static files company search runs on (#100).
 * Run by the `build` script before `next build`, and by `dev` when the folder
 * is missing.
 *
 * The files, their paths and row shapes are defined in
 * `lib/search-index-files.ts`, which the browser reads them through too.
 * Companies are sorted by name (code point order, the rail's browse order),
 * with country and sector labels stored once and referenced by position.
 * Subsidiary names are split by the sorted list of words they are filed under
 * (`indexedWords` in `lib/name-tokens.ts`): a chunk holds every name filed
 * under any word in its range, so a browser that loads the chunks a query's
 * word falls in has every subsidiary that word can match.
 *
 * `<version>` is a hash of the content, so unchanged data gives byte-identical
 * files and a deploy skips uploading them.
 *
 * Environment and flags work as in `write-holdings.ts`: `INPUT_DATA_DIR` is
 * the dataset (without it there is nothing to write, except in CI, where that
 * fails), and `--if-missing` does nothing if `public/search` already exists.
 */
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { gzipSync } from "node:zlib";

import { readCompanyDetail, selectedIndex } from "@/domains/companies/dataset";
import {
  type SearchRecord,
  searchRecord,
} from "@/domains/companies/search-record";
import { indexedWords } from "@/lib/name-tokens";
import {
  CHUNK_TARGET,
  type ChunkRow,
  type CompaniesFile,
  type CurrentFile,
  type ManifestEntry,
  SEARCH_DIR,
  searchFiles,
} from "@/lib/search-index-files";

// Relative to the working directory, which is `web/` under every pnpm script.
const OUT_DIR = path.resolve("public", SEARCH_DIR);

const byCodePoint = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

function readRecords(): SearchRecord[] {
  const records: SearchRecord[] = [];
  for (const entry of selectedIndex()) {
    const company = readCompanyDetail(entry.permId);
    if (company) records.push(searchRecord(company));
  }
  // Ties keep the dataset's order, as `browsePage` in `dataset.ts` does when it
  // works out which rail page holds a company.
  return records.sort((a, b) => byCodePoint(a.name, b.name));
}

/** Company file body: labels stored once, each company as a compact tuple. */
function companiesFile(records: SearchRecord[]): CompaniesFile {
  const countries = [
    ...new Set(records.flatMap((r) => (r.country ? [r.country] : []))),
  ].sort(byCodePoint);
  const sectors = [...new Set(records.flatMap((r) => r.sectors))].sort(
    byCodePoint,
  );
  const country = new Map(countries.map((c, i) => [c, i]));
  const sector = new Map(sectors.map((s, i) => [s, i]));
  return {
    countries,
    sectors,
    companies: records.map((r) => [
      r.permId,
      r.name,
      r.tickers,
      r.country ? country.get(r.country)! : -1,
      r.sectors.map((s) => sector.get(s)!),
    ]),
  };
}

type Chunk = { first: string; last: string; body: string };

/** Subsidiary names split into chunks by the sorted words they're filed under. */
function subsidiaryChunks(records: SearchRecord[]): Chunk[] {
  const owners = new Map<string, number[]>();
  records.forEach((r, c) => {
    for (const name of new Set(r.subsidiaries)) {
      const list = owners.get(name);
      if (list) list.push(c);
      else owners.set(name, [c]);
    }
  });
  const names = [...owners.keys()].sort(byCodePoint);
  const byWord = new Map<string, number[]>();
  names.forEach((name, i) => {
    for (const w of indexedWords(name)) {
      const list = byWord.get(w);
      if (list) list.push(i);
      else byWord.set(w, [i]);
    }
  });
  // A name's share of a chunk: its text, its owners, and JSON punctuation.
  const cost = names.map(
    (name) => JSON.stringify([name, owners.get(name)]).length + 1,
  );

  const chunks: Chunk[] = [];
  let words: string[] = [];
  let members = new Set<number>();
  let size = 0;
  const flush = () => {
    if (words.length === 0) return;
    const rows = [...members]
      .sort((a, b) => a - b)
      .map((i): ChunkRow => [names[i], owners.get(names[i])!]);
    chunks.push({
      first: words[0],
      last: words[words.length - 1],
      body: JSON.stringify(rows),
    });
    words = [];
    members = new Set();
    size = 0;
  };
  for (const w of [...byWord.keys()].sort(byCodePoint)) {
    const ids = byWord.get(w)!;
    let added = 0;
    for (const i of ids) if (!members.has(i)) added += cost[i];
    if (size > 0 && size + added > CHUNK_TARGET) flush();
    words.push(w);
    for (const i of ids) {
      if (!members.has(i)) {
        members.add(i);
        size += cost[i];
      }
    }
  }
  flush();
  return chunks;
}

function quantile(values: number[], q: number): number {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(q * (sorted.length - 1))];
}

const kb = (n: number) => `${(n / 1000).toFixed(0)} KB`;

function main(): void {
  if (process.argv.includes("--if-missing") && fs.existsSync(OUT_DIR)) return;
  if (!process.env.INPUT_DATA_DIR) {
    if (process.env.CI) {
      console.error(
        "write-search-index: INPUT_DATA_DIR is not set. A CI build needs the " +
          "dataset, or the site would deploy with nothing to search.",
      );
      process.exit(1);
    }
    console.log(
      "write-search-index: INPUT_DATA_DIR is not set, so there are no " +
        "companies to index.",
    );
    return;
  }

  const records = readRecords();
  const companies = JSON.stringify(companiesFile(records));
  const chunks = subsidiaryChunks(records);
  const manifest = JSON.stringify(
    chunks.map((c): ManifestEntry => [c.first, c.last, c.body.length]),
  );

  const hash = createHash("sha256").update(companies).update(manifest);
  for (const c of chunks) hash.update(c.body);
  const version = hash.digest("hex").slice(0, 12);

  // Cleared first, so old versions don't pile up in the deploy.
  fs.rmSync(OUT_DIR, { recursive: true, force: true });
  const write = (file: string, body: string) => {
    const target = path.join(OUT_DIR, file);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, body);
  };
  write(searchFiles.companies(version), companies);
  write(searchFiles.manifest(version), manifest);
  chunks.forEach((c, i) => write(searchFiles.chunk(version, i), c.body));
  const current: CurrentFile = { version };
  write(searchFiles.current, JSON.stringify(current));

  const gz = (s: string) => gzipSync(s).length;
  const chunkGz = chunks.map((c) => gz(c.body));
  const totalGz =
    gz(companies) + gz(manifest) + chunkGz.reduce((a, b) => a + b, 0);
  const subsidiaryNames = new Set(records.flatMap((r) => r.subsidiaries)).size;
  console.log(
    `write-search-index: ${records.length.toLocaleString("en-US")} companies, ` +
      `${subsidiaryNames.toLocaleString("en-US")} distinct subsidiary names, ` +
      `version ${version}.\n` +
      `  files: ${chunks.length + 3} (${chunks.length} chunks), ` +
      `${(totalGz / 1e6).toFixed(1)} MB gzipped in total\n` +
      `  companies.json: ${kb(companies.length)} raw, ${kb(gz(companies))} gzipped\n` +
      `  manifest.json: ${kb(gz(manifest))} gzipped\n` +
      `  chunks gzipped: p50 ${kb(quantile(chunkGz, 0.5))}, ` +
      `p95 ${kb(quantile(chunkGz, 0.95))}, max ${kb(Math.max(...chunkGz))}`,
  );
}

main();
