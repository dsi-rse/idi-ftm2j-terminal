import { strToU8, zipSync, type Zippable } from "fflate";

/** One file to put in a zip. A string is written as UTF-8 with no BOM. */
export type ZipEntry = {
  name: string;
  data: Uint8Array | string;
};

export type ZipOptions = {
  /**
   * Modification time stamped on every entry. Defaults to now. Pass a fixed
   * date when the archive's bytes must not depend on when it was built.
   */
  mtime?: Date;
};

/**
 * Builds a zip archive in memory, entries in the order given. A thin wrapper
 * over `fflate`, which runs unchanged in the browser and in Node, so the
 * per-company download and the bulk export share one writer.
 */
export function zip(
  entries: readonly ZipEntry[],
  options: ZipOptions = {},
): Uint8Array {
  const files: Zippable = {};
  for (const { name, data } of entries) {
    if (name in files) throw new Error(`Duplicate zip entry: ${name}`);
    files[name] = [
      typeof data === "string" ? strToU8(data) : data,
      { mtime: options.mtime },
    ];
  }
  return zipSync(files, { level: 6 });
}
