import type { TableName } from "./tables";

/**
 * The shapes the bulk export publishes to R2 and the Downloads page reads at
 * build time:
 *
 * ```text
 * <bucket>/
 *   snapshots.json                         # SnapshotIndex, written last
 *   snapshots/<id>/manifest.json           # Manifest
 *   snapshots/<id>/dictionary.md
 *   snapshots/<id>/<table>.csv.gz          # ×4
 *   snapshots/<id>/<table>.parquet         # ×4
 *   snapshots/<id>/ftm2j-snapshot-<id>.zip # 4 CSVs + dictionary.md
 * ```
 *
 * Every path here is relative to the bucket root; the page prefixes
 * `DOWNLOADS_BASE_URL`. Field names are a public contract (people script
 * against `snapshots.json`), so a breaking change bumps `schema_version`.
 */

/** One published file. */
export type SnapshotFile = {
  /** Relative to the bucket root, e.g. `snapshots/2026-12-10-1a2b3c4d/shareholders.parquet`. */
  path: string;
  bytes: number;
  /** Lowercase hex SHA-256 of the file's bytes. */
  sha256: string;
};

/** Parquet compression. ZSTD when Node's zlib has it, else the writer's built-in SNAPPY. */
export type ParquetCodec = "ZSTD" | "SNAPPY";

export type SnapshotTable = {
  rows: number;
  /** Earliest and latest `as_of` in the table; null when it has no rows. */
  asOfMin: string | null;
  asOfMax: string | null;
  files: {
    csvGz: SnapshotFile;
    parquet: SnapshotFile;
  };
};

/** How a snapshot differs from the one before it. Empty lists and zero deltas for the first. */
export type SnapshotChanges = {
  /** The id compared against, or null for the first snapshot. */
  previousId: string | null;
  /** PermIDs in this snapshot and not the previous one. */
  added: string[];
  /** PermIDs in the previous snapshot and not this one. */
  removed: string[];
  /** This snapshot's row count minus the previous one's, per table. */
  rowDelta: Record<TableName, number>;
};

/** `snapshots/<id>/manifest.json`. */
export type Manifest = {
  schema_version: number;
  /** `YYYY-MM-DD-<first 8 hex of contentHash>`, the UTC build date. Same id, same files, byte for byte; only this manifest's own `builtAt` can differ. */
  id: string;
  /** ISO 8601 timestamp of the export run. */
  builtAt: string;
  companyCount: number;
  /** Every PermID in the snapshot, in `selectedIndex()` order. */
  permIds: string[];
  /** SHA-256 over the uncompressed CSVs in table order, the files' wording (`snapshotWording`: column descriptions, license and source terms, no dates) and `schema_version`. */
  contentHash: string;
  codec: ParquetCodec;
  /**
   * Set when this export's `contentHash` matched the latest published
   * snapshot: the id of that snapshot. Nothing new is uploaded, and the rest of
   * this manifest is that snapshot's, so the page links its files.
   */
  reused?: string;
  changes: SnapshotChanges;
  tables: Record<TableName, SnapshotTable>;
  zip: SnapshotFile;
  dictionary: SnapshotFile;
};

/** One entry in `snapshots.json`: enough for the archive list without fetching each manifest. */
export type SnapshotIndexEntry = {
  id: string;
  builtAt: string;
  companyCount: number;
  contentHash: string;
  /** `snapshots/<id>/manifest.json`. */
  manifestPath: string;
  zip: SnapshotFile;
  changes: SnapshotChanges;
};

/** `snapshots.json`, the index of every published snapshot. */
export type SnapshotIndex = {
  schema_version: number;
  /** Newest first. */
  snapshots: SnapshotIndexEntry[];
};
