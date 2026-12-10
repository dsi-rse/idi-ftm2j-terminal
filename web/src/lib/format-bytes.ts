const UNITS = ["KB", "MB", "GB", "TB"] as const;

/**
 * A file size for a download link, in decimal units as browsers and operating
 * systems report downloads: `512 B`, `40.7 KB`, `48 MB`, `1.2 GB`. One decimal
 * below 100 of a unit, none above, and a trailing `.0` dropped.
 */
export function formatBytes(bytes: number): string {
  if (bytes < 1000) return `${bytes} B`;
  let value = bytes;
  let unit: (typeof UNITS)[number] = UNITS[0];
  for (unit of UNITS) {
    value /= 1000;
    if (value < 999.95) break;
  }
  const digits = value < 99.95 ? 1 : 0;
  return `${value.toFixed(digits).replace(/\.0$/, "")} ${unit}`;
}
