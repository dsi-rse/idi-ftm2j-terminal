import { DownloadIcon } from "lucide-react";
import type { ReactNode } from "react";

import { Article, type ContentsEntry } from "@/blocks";
import { ActionButton } from "@/components/action-button";
import type {
  SnapshotChanges,
  SnapshotIndexEntry,
} from "@/domains/companies/export/manifest";
import type { Snapshot } from "@/domains/companies/export/read-snapshot";
import {
  DATA_LICENSE,
  DATA_LICENSE_URL,
  EXPORT_TABLES,
} from "@/domains/companies/export/tables";
import { formatBuildDate } from "@/lib/format-build-date";
import { formatBytes } from "@/lib/format-bytes";
import { cn } from "@/lib/utils";

import { SnapshotStalenessNotice } from "./snapshot-staleness-notice";

const CC_BY_URL = "https://creativecommons.org/licenses/by/4.0/";
const PERMID_TERMS_URL = "https://permid.org/terms";

/** Past snapshots listed before the rest fold into "Show all". */
const RECENT_VERSIONS = 10;

/**
 * The Downloads page's table of contents. Each id matches a section below, so
 * a renamed heading needs its entry here renamed too.
 */
export const SNAPSHOT_CONTENTS: ContentsEntry[] = [
  { id: "full-dataset", label: "Full dataset" },
  { id: "individual-datasets", label: "Individual datasets" },
  { id: "license", label: "License" },
  { id: "past-snapshots", label: "Past snapshots" },
];

function day(iso: string): string {
  return formatBuildDate(iso) ?? iso;
}

function plural(n: number, one: string, many: string): string {
  return `${n.toLocaleString("en-US")} ${n === 1 ? one : many}`;
}

function signed(n: number): string {
  return n > 0 ? `+${n.toLocaleString("en-US")}` : n.toLocaleString("en-US");
}

/** A version's changes from the one before, in one line. */
function describeChanges(changes: SnapshotChanges): string {
  if (!changes.previousId) return "First version.";
  const companies = `${plural(changes.added.length, "company", "companies")} added, ${changes.removed.length} removed`;
  const rows = EXPORT_TABLES.filter((t) => changes.rowDelta[t.name] !== 0)
    .map((t) => `${t.name} ${signed(changes.rowDelta[t.name])}`)
    .join(", ");
  return `${companies}; rows: ${rows || "no change"}.`;
}

/** A line of secondary text under a table or heading. */
function Note({ children }: { children: ReactNode }) {
  return <p className={cn("type-caption")}>{children}</p>;
}

/**
 * Where the data comes from and each source's own terms, which the download's
 * CC BY-NC license sits on top of.
 */
const SOURCES: { data: string; terms: ReactNode }[] = [
  {
    data: "SEC filings",
    terms:
      "Public domain. Subsidiaries, 13-F holdings, debt, and cover-page figures.",
  },
  {
    data: "Pension-fund reports",
    terms: "Publicly available, as published by each fund.",
  },
  {
    data: "LSEG PermID",
    terms: (
      <>
        <Article.Body.Link href={CC_BY_URL}>CC BY 4.0</Article.Body.Link>; the
        three sector columns are CC BY-NC 4.0 (see the{" "}
        <Article.Body.Link href={PERMID_TERMS_URL}>
          PermID terms
        </Article.Body.Link>
        ). Company identity, location and industry.
      </>
    ),
  },
  { data: "GLEIF", terms: "CC0. Legal Entity Identifiers." },
];

/**
 * A download button labelled with the file's size ("⤓ 42.6 MB"). The format
 * is said once, by the column header or the sentence beside it. In a table the
 * table shrinks the column to its widest button and every other button fills
 * it with its label centred, so a column's buttons are one width with no
 * spare space. The
 * link's accessible name carries format and size.
 */
function FileDownload({
  href,
  format,
  bytes,
  what,
}: {
  href: string;
  format: string;
  bytes: number;
  /** What the file holds, for the accessible name, e.g. "shareholders". */
  what: string;
}) {
  const size = formatBytes(bytes);
  return (
    <ActionButton
      icon={DownloadIcon}
      href={href}
      label={size}
      aria-label={`Download ${what} as ${format}, ${size}`}
      className={cn("w-full justify-center tabular-nums")}
    />
  );
}

/** A sentence about a file, with that file's download at the end of the line. */
function FileLine({
  children,
  ...file
}: Parameters<typeof FileDownload>[0] & { children: ReactNode }) {
  return (
    <div
      className={cn(
        "flex flex-col gap-4",
        "sm:flex-row sm:items-start sm:justify-between",
      )}
    >
      <Article.Body.Section.Paragraph>
        {children}
      </Article.Body.Section.Paragraph>
      <span className={cn("shrink-0")}>
        <FileDownload {...file} />
      </span>
    </div>
  );
}

function VersionsTable({
  entries,
  url,
}: {
  entries: SnapshotIndexEntry[];
  url: Snapshot["url"];
}) {
  return (
    <Article.Body.Section.Table
      layout="auto"
      columns={[
        { label: "Data as of", className: "w-px whitespace-nowrap" },
        { label: "Companies", className: "w-px whitespace-nowrap" },
        { label: "Changes" },
        { label: "ZIP", className: "w-px whitespace-nowrap" },
      ]}
    >
      {entries.map((entry) => (
        <Article.Body.Section.TableRow key={entry.id}>
          <Article.Body.Section.TableCell>
            {day(entry.builtAt)}
          </Article.Body.Section.TableCell>
          <Article.Body.Section.TableCell>
            {entry.companyCount.toLocaleString("en-US")}
          </Article.Body.Section.TableCell>
          <Article.Body.Section.TableCell>
            {describeChanges(entry.changes)}
          </Article.Body.Section.TableCell>
          <Article.Body.Section.TableCell>
            <FileDownload
              href={url(entry.zip)}
              format="ZIP"
              bytes={entry.zip.bytes}
              what={`the data as of ${day(entry.builtAt)}`}
            />
          </Article.Body.Section.TableCell>
        </Article.Body.Section.TableRow>
      ))}
    </Article.Body.Section.Table>
  );
}

/**
 * The Downloads page's body once a snapshot exists: one zip of everything,
 * each table on its own, the licenses, and past snapshots. Every number comes
 * from the manifest and index the build read; nothing here is computed from
 * the dataset itself. Section ids match `SNAPSHOT_CONTENTS`.
 */
export function SnapshotDownloads({ snapshot }: { snapshot: Snapshot }) {
  const { manifest, index, url } = snapshot;
  const builtOn = day(manifest.builtAt);
  const past = index.snapshots.filter((s) => s.id !== manifest.id);
  const recent = past.slice(0, RECENT_VERSIONS);
  const older = past.slice(RECENT_VERSIONS);

  return (
    <>
      <SnapshotStalenessNotice builtAt={manifest.builtAt} builtOn={builtOn} />

      <Article.Body>
        <Article.Body.Section id="full-dataset">
          <Article.Body.Section.Title>Full dataset</Article.Body.Section.Title>
          <FileLine
            href={url(manifest.zip)}
            format="ZIP"
            bytes={manifest.zip.bytes}
            what="the full dataset"
          >
            A ZIP of all four tables as CSV, with the data dictionary.{" "}
            {plural(manifest.companyCount, "company", "companies")}, data as of{" "}
            {builtOn}.
          </FileLine>
        </Article.Body.Section>

        <Article.Body.Section id="individual-datasets">
          <Article.Body.Section.Title>
            Individual datasets
          </Article.Body.Section.Title>
          <FileLine
            href={url(manifest.dictionary)}
            format="Markdown"
            bytes={manifest.dictionary.bytes}
            what="the data dictionary"
          >
            Column definitions for each individual dataset are available in the
            data dictionary.
          </FileLine>
          <Article.Body.Section.Table
            layout="auto"
            columns={[
              { label: "Table", className: "w-px whitespace-nowrap" },
              { label: "Contents" },
              { label: "Rows", className: "w-px whitespace-nowrap" },
              { label: "CSV", className: "w-px whitespace-nowrap" },
              { label: "Parquet", className: "w-px whitespace-nowrap" },
            ]}
          >
            {EXPORT_TABLES.map(({ name, description }) => {
              const table = manifest.tables[name];
              return (
                <Article.Body.Section.TableRow key={name}>
                  <Article.Body.Section.TableCell>
                    <code className={cn("text-foreground")}>{name}</code>
                  </Article.Body.Section.TableCell>
                  <Article.Body.Section.TableCell>
                    {description}
                  </Article.Body.Section.TableCell>
                  <Article.Body.Section.TableCell>
                    <span className={cn("whitespace-nowrap tabular-nums")}>
                      {table.rows.toLocaleString("en-US")}
                    </span>
                  </Article.Body.Section.TableCell>
                  <Article.Body.Section.TableCell>
                    <FileDownload
                      href={url(table.files.csvGz)}
                      format="gzipped CSV"
                      bytes={table.files.csvGz.bytes}
                      what={name}
                    />
                  </Article.Body.Section.TableCell>
                  <Article.Body.Section.TableCell>
                    <FileDownload
                      href={url(table.files.parquet)}
                      format="Parquet"
                      bytes={table.files.parquet.bytes}
                      what={name}
                    />
                  </Article.Body.Section.TableCell>
                </Article.Body.Section.TableRow>
              );
            })}
          </Article.Body.Section.Table>
          <Note>CSV files are gzipped.</Note>
        </Article.Body.Section>

        <Article.Body.Section id="license">
          <Article.Body.Section.Title>License</Article.Body.Section.Title>
          <Article.Body.Section.Paragraph>
            The data is released under{" "}
            <Article.Body.Link href={DATA_LICENSE_URL}>
              {DATA_LICENSE}
            </Article.Body.Link>
            . Individual sources may have their own terms.
          </Article.Body.Section.Paragraph>
          <Article.Body.Section.Table
            columns={[
              { label: "Source", className: "w-48" },
              { label: "Terms" },
            ]}
          >
            {SOURCES.map(({ data, terms }) => (
              <Article.Body.Section.TableRow key={data}>
                <Article.Body.Section.TableCell>
                  <span className={cn("text-foreground")}>{data}</span>
                </Article.Body.Section.TableCell>
                <Article.Body.Section.TableCell>
                  {terms}
                </Article.Body.Section.TableCell>
              </Article.Body.Section.TableRow>
            ))}
          </Article.Body.Section.Table>
        </Article.Body.Section>

        <Article.Body.Section id="past-snapshots">
          <Article.Body.Section.Title>
            Past snapshots
          </Article.Body.Section.Title>
          <Note>Previous snapshots of site data for historical analysis.</Note>
          {past.length === 0 ? (
            <Note>No past snapshots yet.</Note>
          ) : (
            <>
              <VersionsTable entries={recent} url={url} />
              {older.length > 0 && (
                <details className={cn("group space-y-4")}>
                  <summary
                    className={cn(
                      "cursor-pointer type-caption text-foreground",
                      "hover:text-primary transition-colors",
                    )}
                  >
                    Show all {past.length.toLocaleString("en-US")} past
                    snapshots
                  </summary>
                  <VersionsTable entries={older} url={url} />
                </details>
              )}
            </>
          )}
          <Note>
            <Article.Body.Link href={url("snapshots.json")}>
              Full list (JSON)
            </Article.Body.Link>
          </Note>
        </Article.Body.Section>
      </Article.Body>
    </>
  );
}
