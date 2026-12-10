import fs from "fs";
import path from "path";

import { selectedIndex } from "@/domains/companies/dataset";

import { downloadsBaseUrlProblem } from "./downloads-base-url";
import type { Manifest, SnapshotFile, SnapshotIndex } from "./manifest";
import { MANIFEST_FIXTURE, SNAPSHOT_INDEX_FIXTURE } from "./manifest-fixtures";

/**
 * Build-time access to the bulk snapshot the Downloads page links. Server-only
 * (`fs`). `pnpm run export` writes `manifest.json` and `snapshots.json` into
 * `web/.downloads/` before the Next build; this reads them there, so the page
 * stays static.
 *
 * - `DOWNLOADS_DIR`: where to look; defaults to `.downloads` in the working
 *   directory (`web/` for `pnpm build`).
 * - `DOWNLOADS_BASE_URL`: the bucket's public origin, `https://<host>` with no
 *   path or trailing slash; anything else fails the build. Required with a
 *   real snapshot: without it there are no links to print.
 * - `DOWNLOADS_FIXTURE=1`: with no snapshot on disk, use the sample fixtures,
 *   to work on the page before the export has run. Never set in CI.
 */

export type Snapshot = {
  manifest: Manifest;
  index: SnapshotIndex;
  /** Absolute URL of a file the manifest or index names. */
  url: (file: SnapshotFile | string) => string;
  /** True when the sample fixtures stand in for a real snapshot. */
  fixture: boolean;
};

function readJson<T>(file: string): T {
  return JSON.parse(fs.readFileSync(file, "utf-8")) as T;
}

function linker(baseUrl: string): Snapshot["url"] {
  const problem = downloadsBaseUrlProblem(baseUrl);
  if (problem) throw new Error(problem);
  return (file) => `${baseUrl}/${typeof file === "string" ? file : file.path}`;
}

/**
 * The snapshot must cover exactly the companies that have pages. Both this
 * build and the export call `selectedIndex()`, but its result depends on
 * `MAX_COMPANY_PAGES` and the priority list, so a variable set on one step
 * and not the other would quietly make them disagree. Fail the build instead.
 */
function checkSelection(manifest: Manifest): void {
  const pages = selectedIndex().map((entry) => entry.permId);
  const same =
    pages.length === manifest.permIds.length &&
    pages.every((permId, i) => permId === manifest.permIds[i]);
  if (same) return;
  const inSnapshot = new Set(manifest.permIds);
  const onSite = new Set(pages);
  const missing = pages.filter((id) => !inSnapshot.has(id));
  const extra = manifest.permIds.filter((id) => !onSite.has(id));
  throw new Error(
    `Snapshot ${manifest.id} covers ${manifest.permIds.length} companies but ` +
      `this build has ${pages.length} pages` +
      (missing.length
        ? `; ${missing.length} of its pages are not in the snapshot (e.g. ${missing.slice(0, 3).join(", ")})`
        : "") +
      (extra.length
        ? `; ${extra.length} of the snapshot's companies have no page (e.g. ${extra.slice(0, 3).join(", ")})`
        : "") +
      (!missing.length && !extra.length
        ? "; same companies, different order"
        : "") +
      ". Run `pnpm run export` with the same INPUT_DATA_DIR and MAX_COMPANY_PAGES as the build.",
  );
}

/**
 * The latest snapshot and the archive index, or `null` when there is none
 * (local development without an export), so the page renders an empty state
 * rather than invented numbers.
 */
export function readSnapshot(): Snapshot | null {
  const dir = path.resolve(process.env.DOWNLOADS_DIR || ".downloads");
  const manifestPath = path.join(dir, "manifest.json");
  if (fs.existsSync(manifestPath)) {
    const indexPath = path.join(dir, "snapshots.json");
    if (!fs.existsSync(indexPath)) {
      throw new Error(`${manifestPath} exists but ${indexPath} does not.`);
    }
    const baseUrl = process.env.DOWNLOADS_BASE_URL;
    if (!baseUrl) {
      throw new Error(
        "A downloads snapshot is present but DOWNLOADS_BASE_URL is unset, so " +
          "the Downloads page cannot link its files.",
      );
    }
    const manifest = readJson<Manifest>(manifestPath);
    checkSelection(manifest);
    return {
      manifest,
      index: readJson<SnapshotIndex>(indexPath),
      url: linker(baseUrl),
      fixture: false,
    };
  }
  if (process.env.DOWNLOADS_FIXTURE === "1") {
    console.warn(
      "Downloads page: no snapshot on disk; rendering the sample fixtures " +
        "(DOWNLOADS_FIXTURE=1). Their numbers and links are not real.",
    );
    return {
      manifest: MANIFEST_FIXTURE,
      index: SNAPSHOT_INDEX_FIXTURE,
      url: linker(
        process.env.DOWNLOADS_BASE_URL || "https://downloads.invalid",
      ),
      fixture: true,
    };
  }
  return null;
}
