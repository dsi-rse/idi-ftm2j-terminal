import type { Manifest, SnapshotIndex } from "./manifest";
import manifestJson from "./manifest.fixture.json";
import snapshotsJson from "./snapshots.fixture.json";

/**
 * Sample `manifest.json` and `snapshots.json` (two snapshots, newest first),
 * so the Downloads page can be built and previewed before the export script
 * has produced real ones. Three real PermIDs, made-up sizes and hashes. Not
 * for production: a prod build reads the export's output.
 *
 * TypeScript widens string literals in imported JSON (`"ZSTD"` becomes
 * `string`), so the JSON cannot be assigned to `Manifest` directly. `Widen`
 * checks everything else, so a missing, misnamed or mistyped field in a
 * fixture still fails `tsc`.
 */
type Widen<T> = T extends string
  ? string
  : T extends number
    ? number
    : T extends boolean
      ? boolean
      : T extends readonly (infer U)[]
        ? Widen<U>[]
        : T extends object
          ? { [K in keyof T]: Widen<T[K]> }
          : T;

const manifestChecked: Widen<Manifest> = manifestJson;
const snapshotsChecked: Widen<SnapshotIndex> = snapshotsJson;

export const MANIFEST_FIXTURE = manifestChecked as Manifest;
export const SNAPSHOT_INDEX_FIXTURE = snapshotsChecked as SnapshotIndex;
