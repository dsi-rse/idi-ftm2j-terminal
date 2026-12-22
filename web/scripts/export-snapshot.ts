/**
 * Builds one site snapshot: every company that has a page, flattened into the
 * four download tables, as gzipped CSV and Parquet per table, plus
 * `dictionary.md`, a zip of the CSVs and the dictionary, `manifest.json`, and
 * a merged `snapshots.json`. Run from `web/` as `pnpm run export`.
 *
 * Environment:
 *
 * - `INPUT_DATA_DIR` (required): the build output, `index.ndjson` + `detail/`.
 * - `PREVIOUS_SNAPSHOTS_JSON`: path to the published `snapshots.json`. Missing
 *   or unset means there is no history yet.
 * - `DOWNLOADS_BASE_URL`: public base URL of the downloads bucket,
 *   `https://<host>` with no path or trailing slash (anything else fails the
 *   export). Used to fetch the previous snapshot's manifest when it is not on
 *   disk (manifests are immutable, so the CDN copy is safe to read); a first
 *   local run with no history can leave it unset.
 * - `NEXT_PUBLIC_SITE_URL`: the site's origin; must match the site build.
 * - `DOWNLOADS_OUT_DIR`: where to write; defaults to `.downloads`.
 *
 * Output, mirroring the bucket layout so the deploy job can upload it as is:
 *
 * ```text
 * .downloads/
 *   manifest.json                 # the snapshot the site links (new or reused)
 *   snapshots.json                # previous index plus the new entry
 *   snapshots/<id>/...            # only when a new snapshot was made
 * ```
 *
 * Every column comes from `src/domains/companies/export/tables.ts`; nothing
 * here decides what a column holds. The script fails (non-zero exit) when row
 * counts disagree with the index, when a company's zip from the browser code
 * would differ from its bulk rows, or when a table shrinks by more than half.
 */

import crypto from "node:crypto";
import { once } from "node:events";
import fs from "node:fs";
import path from "node:path";
import { pipeline } from "node:stream/promises";
import zlib from "node:zlib";

import { unzipSync, Zip, ZipDeflate } from "fflate";
import {
  fileWriter,
  ParquetWriter,
  schemaFromColumnData,
  type BasicType,
} from "hyparquet-writer";

import { readCompanyDetail, selectedIndex } from "@/domains/companies/dataset";
import { buildCompanyZip } from "@/domains/companies/export/company-zip";
import {
  licenseSummary,
  renderDictionary,
  snapshotWording,
} from "@/domains/companies/export/dictionary";
import type {
  Manifest,
  ParquetCodec,
  SnapshotChanges,
  SnapshotFile,
  SnapshotIndex,
  SnapshotIndexEntry,
  SnapshotTable,
} from "@/domains/companies/export/manifest";
import {
  EXPORT_TABLES,
  SCHEMA_VERSION,
  type ExportContext,
  type ExportTable,
  type ExportValue,
  type TableName,
} from "@/domains/companies/export/tables";
import { downloadsBaseUrlProblem } from "@/domains/companies/export/downloads-base-url";
import { csvLine } from "@/lib/csv";
import { SITE_URL } from "@/lib/site-url";

const OUT_DIR = path.resolve(process.env.DOWNLOADS_OUT_DIR || ".downloads");
const STAGING = path.join(OUT_DIR, ".staging");
const PREVIOUS_SNAPSHOTS_JSON = process.env.PREVIOUS_SNAPSHOTS_JSON;
const DOWNLOADS_BASE_URL = process.env.DOWNLOADS_BASE_URL || undefined;

const ROW_GROUP_SIZE = 100_000;
/** A table losing more than this share of its rows prints a CI warning. */
const DROP_WARN = 0.1;
/** ...and losing this share or more fails it: a table half the size of the last snapshot. */
const DROP_FAIL = 0.5;

class ExportError extends Error {}

function fail(message: string): never {
  throw new ExportError(message);
}

// ---------------------------------------------------------------------------
// Parquet
// ---------------------------------------------------------------------------

const PARQUET_TYPES: Record<ExportTable["columns"][number]["type"], BasicType> =
  {
    string: "STRING",
    double: "DOUBLE",
    boolean: "BOOLEAN",
  };

/**
 * ZSTD through Node's zlib when it has it (still marked experimental),
 * otherwise the writer's built-in SNAPPY. The codec is recorded in the
 * manifest either way.
 */
const zstdCompressSync = (
  zlib as unknown as { zstdCompressSync?: (b: Uint8Array) => Buffer }
).zstdCompressSync;
const CODEC: ParquetCodec = zstdCompressSync ? "ZSTD" : "SNAPPY";
const COMPRESSORS = zstdCompressSync
  ? { ZSTD: (b: Uint8Array) => new Uint8Array(zstdCompressSync(b)) }
  : undefined;

/** Parquet wants each value in its column's type; a stray type writes null. */
function parquetValue(
  type: ExportTable["columns"][number]["type"],
  value: ExportValue,
): string | number | boolean | null {
  if (value === null) return null;
  if (type === "double") return typeof value === "number" ? value : null;
  if (type === "boolean") return typeof value === "boolean" ? value : null;
  return String(value);
}

// ---------------------------------------------------------------------------
// Per-table writer
// ---------------------------------------------------------------------------

type TableWriter = {
  table: ExportTable;
  csvPath: string;
  parquetPath: string;
  csv: fs.WriteStream;
  csvBytes: number;
  parquet: ParquetWriter;
  buffer: (string | number | boolean | null)[][];
  rows: number;
  asOfIndex: number;
  asOfMin: string | null;
  asOfMax: string | null;
  /** Each company's rows as a byte range of the uncompressed CSV, for the self-check. */
  ranges: Map<string, [number, number]>;
};

function openTable(table: ExportTable): TableWriter {
  const csvPath = path.join(STAGING, `${table.name}.csv`);
  const parquetPath = path.join(STAGING, `${table.name}.parquet`);
  const header = csvLine(table.columns.map((c) => c.name));
  const csv = fs.createWriteStream(csvPath);
  csv.write(header);
  const { license, attribution } = licenseSummary(table);
  const parquet = new ParquetWriter({
    writer: fileWriter(parquetPath),
    schema: schemaFromColumnData({
      columnData: table.columns.map((c) => ({
        name: c.name,
        type: PARQUET_TYPES[c.type],
        data: [],
      })),
    }),
    codec: CODEC,
    compressors: COMPRESSORS,
    kvMetadata: [
      { key: "license", value: license },
      { key: "attribution", value: attribution },
      { key: "schema_version", value: String(SCHEMA_VERSION) },
    ],
  });
  return {
    table,
    csvPath,
    parquetPath,
    csv,
    csvBytes: Buffer.byteLength(header),
    parquet,
    buffer: table.columns.map(() => []),
    rows: 0,
    asOfIndex: table.columns.findIndex((c) => c.name === "as_of"),
    asOfMin: null,
    asOfMax: null,
    ranges: new Map(),
  };
}

async function flushRowGroup(writer: TableWriter): Promise<void> {
  if (writer.buffer[0].length === 0) return;
  await writer.parquet.write({
    columnData: writer.table.columns.map((c, i) => ({
      name: c.name,
      type: PARQUET_TYPES[c.type],
      data: writer.buffer[i],
    })),
    rowGroupSize: writer.buffer[0].length,
  });
  writer.buffer = writer.table.columns.map(() => []);
}

async function writeCompany(
  writer: TableWriter,
  permId: string,
  rows: Iterable<ExportValue[]>,
): Promise<void> {
  const { table } = writer;
  let chunk = "";
  for (const values of rows) {
    chunk += csvLine(values);
    table.columns.forEach((c, i) =>
      writer.buffer[i].push(parquetValue(c.type, values[i])),
    );
    writer.rows += 1;
    const asOf = values[writer.asOfIndex];
    if (typeof asOf === "string" && asOf) {
      if (writer.asOfMin === null || asOf < writer.asOfMin)
        writer.asOfMin = asOf;
      if (writer.asOfMax === null || asOf > writer.asOfMax)
        writer.asOfMax = asOf;
    }
    if (writer.buffer[0].length >= ROW_GROUP_SIZE) await flushRowGroup(writer);
  }
  const start = writer.csvBytes;
  writer.csvBytes += Buffer.byteLength(chunk);
  writer.ranges.set(permId, [start, writer.csvBytes]);
  if (chunk && !writer.csv.write(chunk)) await once(writer.csv, "drain");
}

async function closeTable(writer: TableWriter): Promise<void> {
  await flushRowGroup(writer);
  await writer.parquet.finish();
  writer.csv.end();
  await once(writer.csv, "finish");
}

// ---------------------------------------------------------------------------
// Files and hashes
// ---------------------------------------------------------------------------

async function hashFiles(
  paths: readonly string[],
  extra: readonly string[] = [],
): Promise<string> {
  const hash = crypto.createHash("sha256");
  for (const file of paths) {
    for await (const chunk of fs.createReadStream(file)) hash.update(chunk);
  }
  for (const text of extra) hash.update(text);
  return hash.digest("hex");
}

async function fileInfo(file: string): Promise<SnapshotFile> {
  return {
    path: path.relative(OUT_DIR, file).split(path.sep).join("/"),
    bytes: fs.statSync(file).size,
    sha256: await hashFiles([file]),
  };
}

async function gzipFile(source: string, target: string): Promise<void> {
  await pipeline(
    fs.createReadStream(source),
    zlib.createGzip({ level: 9 }),
    fs.createWriteStream(target),
  );
}

/**
 * Streams the snapshot zip to disk, one entry at a time, so no CSV is held
 * whole in memory. Entries are dated midnight on `date` (`YYYY-MM-DD`), not the
 * time of the run: a second run on the same day has the same snapshot id, so
 * it must write the same bytes, or the index would publish a checksum the
 * uploaded zip doesn't have.
 */
async function writeZip(
  target: string,
  entries: { name: string; file: string }[],
  date: string,
): Promise<void> {
  // No zone, so local midnight: zip times have no zone and fflate writes the
  // local clock, which makes this the same everywhere.
  const mtime = new Date(`${date}T00:00:00`);
  const out = fs.createWriteStream(target);
  const done = new Promise<void>((resolve, reject) => {
    out.on("finish", resolve);
    out.on("error", reject);
  });
  let failure: Error | null = null;
  const archive = new Zip((err, data, final) => {
    if (err) failure = err;
    else out.write(data);
    if (final || err) out.end();
  });
  for (const { name, file } of entries) {
    const entry = new ZipDeflate(name, { level: 6 });
    entry.mtime = mtime;
    archive.add(entry);
    for await (const chunk of fs.createReadStream(file)) {
      entry.push(chunk);
      if (out.writableNeedDrain) await once(out, "drain");
    }
    entry.push(new Uint8Array(0), true);
  }
  archive.end();
  await done;
  if (failure) throw failure;
}

// ---------------------------------------------------------------------------
// History
// ---------------------------------------------------------------------------

function readPreviousIndex(): SnapshotIndex | null {
  if (!PREVIOUS_SNAPSHOTS_JSON || !fs.existsSync(PREVIOUS_SNAPSHOTS_JSON))
    return null;
  const index = JSON.parse(
    fs.readFileSync(PREVIOUS_SNAPSHOTS_JSON, "utf-8"),
  ) as SnapshotIndex;
  if (!Array.isArray(index.snapshots)) {
    fail(`${PREVIOUS_SNAPSHOTS_JSON} has no "snapshots" list.`);
  }
  return index.snapshots.length > 0 ? index : null;
}

/**
 * The previous snapshot's manifest, from disk when a local run left it there,
 * else from the public bucket. Without it the changes block would be wrong, so
 * failing to read it fails the export.
 */
async function readManifest(entry: SnapshotIndexEntry): Promise<Manifest> {
  const local = path.join(OUT_DIR, entry.manifestPath);
  if (fs.existsSync(local)) {
    return JSON.parse(fs.readFileSync(local, "utf-8")) as Manifest;
  }
  if (!DOWNLOADS_BASE_URL) {
    fail(
      `The previous snapshot's manifest (${entry.manifestPath}) is not on disk ` +
        `and DOWNLOADS_BASE_URL is unset, so it cannot be fetched.`,
    );
  }
  const url = `${DOWNLOADS_BASE_URL}/${entry.manifestPath}`;
  const response = await fetch(url);
  if (!response.ok) fail(`Fetching ${url} failed: HTTP ${response.status}.`);
  return (await response.json()) as Manifest;
}

function compare(
  previous: Manifest | null,
  permIds: string[],
  rows: Record<TableName, number>,
): SnapshotChanges {
  const before = new Set(previous?.permIds ?? []);
  const now = new Set(permIds);
  return {
    previousId: previous?.id ?? null,
    added: previous ? permIds.filter((id) => !before.has(id)) : [],
    removed: previous ? [...before].filter((id) => !now.has(id)) : [],
    rowDelta: Object.fromEntries(
      EXPORT_TABLES.map((t) => [
        t.name,
        previous ? rows[t.name] - (previous.tables[t.name]?.rows ?? 0) : 0,
      ]),
    ) as Record<TableName, number>,
  };
}

/** Upstream gaps and page re-selection make row drops real and frequent, so they are surfaced, not hidden. */
function checkRowDrops(
  previous: Manifest | null,
  rows: Record<TableName, number>,
): void {
  if (!previous) return;
  for (const { name } of EXPORT_TABLES) {
    const before = previous.tables[name]?.rows ?? 0;
    if (before === 0) continue;
    const drop = (before - rows[name]) / before;
    const message =
      `${name} has ${rows[name]} rows, down ${(drop * 100).toFixed(1)}% ` +
      `from ${before} in snapshot ${previous.id}.`;
    if (drop >= DROP_FAIL) {
      fail(
        `${message} A drop of ${DROP_FAIL * 100}% or more is treated as a broken build.`,
      );
    }
    if (drop > DROP_WARN) console.log(`::warning::${message}`);
  }
}

// ---------------------------------------------------------------------------
// Checks
// ---------------------------------------------------------------------------

/**
 * Each table's row count must equal what the index says the pages show.
 * company_info has one row per page; subsidiaries and shareholders are summed
 * from the index. The index counts open debt only (`debtCount`), so the open
 * instruments in the records are checked against it, and the rows written
 * against the records' open and closed instruments together.
 */
function checkRowCounts(
  writers: TableWriter[],
  debt: { open: number; closed: number },
  selected: ReturnType<typeof selectedIndex>,
): void {
  const sum = (key: "subsidiaryCount" | "shareholderCount" | "debtCount") =>
    selected.reduce((n, e) => n + e[key], 0);
  const expected: [string, number, number][] = [
    ["company_info rows", rowsOf(writers, "company_info"), selected.length],
    [
      "subsidiaries rows",
      rowsOf(writers, "subsidiaries"),
      sum("subsidiaryCount"),
    ],
    [
      "shareholders rows",
      rowsOf(writers, "shareholders"),
      sum("shareholderCount"),
    ],
    ["open debt instruments", debt.open, sum("debtCount")],
    [
      "debt_instruments rows",
      rowsOf(writers, "debt_instruments"),
      debt.open + debt.closed,
    ],
  ];
  for (const [label, got, want] of expected) {
    if (got !== want) fail(`${label}: got ${got}, expected ${want}.`);
  }
}

function rowsOf(writers: TableWriter[], name: TableName): number {
  return writers.find((w) => w.table.name === name)!.rows;
}

/**
 * The browser builds each company's zip with `buildCompanyZip`. Its CSVs must
 * be the company's bulk rows exactly, header included, or the two downloads
 * would disagree. Checked on the companies most likely to expose a
 * difference: the most shareholders, the most subsidiaries, and one with
 * closed debt.
 */
function selfCheck(
  writers: TableWriter[],
  samples: { label: string; permId: string }[],
  context: ExportContext,
  buildDate: string,
): void {
  for (const { label, permId } of samples) {
    const company = readCompanyDetail(permId)!;
    const files = unzipSync(
      buildCompanyZip(company, { ...context, buildDate }),
    );
    for (const writer of writers) {
      const name = `${writer.table.name}.csv`;
      const range = writer.ranges.get(permId);
      if (!range) fail(`Self-check: no ${name} rows recorded for ${permId}.`);
      const header = Buffer.from(
        csvLine(writer.table.columns.map((c) => c.name)),
      );
      const fd = fs.openSync(writer.csvPath, "r");
      const body = Buffer.alloc(range[1] - range[0]);
      fs.readSync(fd, body, 0, body.length, range[0]);
      fs.closeSync(fd);
      const bulk = Buffer.concat([header, body]);
      const zipped = Buffer.from(files[name] ?? []);
      if (!bulk.equals(zipped)) {
        fail(
          `Self-check (${label}, ${permId}): ${name} in the company zip ` +
            `differs from its rows in the bulk ${name}.`,
        );
      }
    }
    console.log(`Self-check passed: ${label} (${company.name}, ${permId}).`);
  }
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

async function main(): Promise<void> {
  if (DOWNLOADS_BASE_URL) {
    const problem = downloadsBaseUrlProblem(DOWNLOADS_BASE_URL);
    if (problem) fail(problem);
  }
  const selected = selectedIndex();
  if (selected.length === 0) {
    fail("No companies selected. Is INPUT_DATA_DIR set to the build output?");
  }
  const builtAt = new Date();
  const buildDate = builtAt.toISOString().slice(0, 10);
  const context: ExportContext = { siteUrl: SITE_URL };
  console.log(
    `Exporting ${selected.length} companies (site ${SITE_URL}, Parquet ${CODEC}).`,
  );

  fs.rmSync(STAGING, { recursive: true, force: true });
  fs.mkdirSync(STAGING, { recursive: true });

  const writers = EXPORT_TABLES.map(openTable);
  const debt = { open: 0, closed: 0 };
  let closedDebtSample: string | null = null;

  for (const [i, entry] of selected.entries()) {
    const company = readCompanyDetail(entry.permId);
    if (!company) fail(`No detail record for ${entry.permId}.`);
    for (const writer of writers) {
      await writeCompany(
        writer,
        company.permId,
        writer.table.rows(company, context),
      );
    }
    const closed = company.currentCommercialDebt.filter((d) => d.closed).length;
    debt.open += company.currentCommercialDebt.length - closed;
    debt.closed += closed;
    if (closed > 0) closedDebtSample ??= company.permId;
    if ((i + 1) % 500 === 0) console.log(`  ${i + 1} / ${selected.length}`);
  }
  for (const writer of writers) await closeTable(writer);

  const rows = Object.fromEntries(
    writers.map((w) => [w.table.name, w.rows]),
  ) as Record<TableName, number>;
  console.log(
    `Rows: ${writers.map((w) => `${w.table.name} ${w.rows}`).join(", ")}.`,
  );
  checkRowCounts(writers, debt, selected);

  const most = (key: "shareholderCount" | "subsidiaryCount" | "debtCount") =>
    selected.reduce((best, e) => (e[key] > best[key] ? e : best)).permId;
  if (!closedDebtSample) {
    console.log(
      "No company has closed debt; self-checking the one with the most debt instead.",
    );
  }
  selfCheck(
    writers,
    [
      { label: "most shareholders", permId: most("shareholderCount") },
      { label: "most subsidiaries", permId: most("subsidiaryCount") },
      {
        label: closedDebtSample ? "closed debt" : "most debt",
        permId: closedDebtSample ?? most("debtCount"),
      },
    ],
    context,
    buildDate,
  );

  // The wording goes in without its dates: unchanged data must keep its id
  // day to day, and a corrected license must not.
  const contentHash = await hashFiles(
    writers.map((w) => w.csvPath),
    [snapshotWording(), String(SCHEMA_VERSION)],
  );

  const previousIndex = readPreviousIndex();
  const latest = previousIndex?.snapshots[0] ?? null;
  const previous = latest ? await readManifest(latest) : null;
  checkRowDrops(previous, rows);

  if (previous && previous.contentHash === contentHash) {
    // Same data, same dictionary: publish nothing, keep linking the last one.
    const manifest: Manifest = { ...previous, reused: previous.id };
    writeJson(path.join(OUT_DIR, "manifest.json"), manifest);
    writeJson(path.join(OUT_DIR, "snapshots.json"), previousIndex!);
    fs.rmSync(STAGING, { recursive: true, force: true });
    console.log(`Unchanged since ${previous.id}; no new snapshot.`);
    return;
  }

  const id = `${buildDate}-${contentHash.slice(0, 8)}`;
  const dir = path.join(OUT_DIR, "snapshots", id);
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });

  const tables = {} as Record<TableName, SnapshotTable>;
  for (const writer of writers) {
    const csvGz = path.join(dir, `${writer.table.name}.csv.gz`);
    const parquet = path.join(dir, `${writer.table.name}.parquet`);
    await gzipFile(writer.csvPath, csvGz);
    fs.renameSync(writer.parquetPath, parquet);
    tables[writer.table.name] = {
      rows: writer.rows,
      asOfMin: writer.asOfMin,
      asOfMax: writer.asOfMax,
      files: { csvGz: await fileInfo(csvGz), parquet: await fileInfo(parquet) },
    };
  }

  const dictionaryPath = path.join(dir, "dictionary.md");
  fs.writeFileSync(
    dictionaryPath,
    renderDictionary({
      kind: "snapshot",
      snapshotDate: buildDate,
      downloadsUrl: `${SITE_URL}/downloads`,
    }),
  );
  const zipPath = path.join(dir, `ftm2j-snapshot-${id}.zip`);
  await writeZip(
    zipPath,
    [
      ...writers.map((w) => ({ name: `${w.table.name}.csv`, file: w.csvPath })),
      { name: "dictionary.md", file: dictionaryPath },
    ],
    buildDate,
  );

  const permIds = selected.map((e) => e.permId);
  const manifest: Manifest = {
    schema_version: SCHEMA_VERSION,
    id,
    builtAt: builtAt.toISOString(),
    companyCount: selected.length,
    permIds,
    contentHash,
    codec: CODEC,
    changes: compare(previous, permIds, rows),
    tables,
    zip: await fileInfo(zipPath),
    dictionary: await fileInfo(dictionaryPath),
  };
  const manifestPath = path.join(dir, "manifest.json");
  writeJson(manifestPath, manifest);
  writeJson(path.join(OUT_DIR, "manifest.json"), manifest);

  const entry: SnapshotIndexEntry = {
    id,
    builtAt: manifest.builtAt,
    companyCount: manifest.companyCount,
    contentHash,
    manifestPath: path
      .relative(OUT_DIR, manifestPath)
      .split(path.sep)
      .join("/"),
    zip: manifest.zip,
    changes: manifest.changes,
  };
  writeJson(path.join(OUT_DIR, "snapshots.json"), {
    schema_version: SCHEMA_VERSION,
    snapshots: [
      entry,
      ...(previousIndex?.snapshots ?? []).filter((s) => s.id !== id),
    ],
  } satisfies SnapshotIndex);

  fs.rmSync(STAGING, { recursive: true, force: true });
  console.log(`New snapshot ${id} in ${dir}.`);
}

function writeJson(file: string, value: unknown): void {
  fs.writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`);
}

main().catch((error: unknown) => {
  if (error instanceof ExportError) {
    console.error(`::error::${error.message}`);
  } else {
    console.error(error);
  }
  process.exit(1);
});
