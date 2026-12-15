const BUILD_DATE_FORMAT = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
  // UTC, not the reader's zone: the label names the day the build ran, which
  // must read the same for everyone.
  timeZone: "UTC",
});

/**
 * Formats a build timestamp (ISO 8601) as "Mar 6, 2026". Returns `null` for a
 * missing or unparseable value so callers can omit the label rather than show
 * "Invalid Date".
 *
 * The timestamp itself comes from `public/build.json` via `useBuildDate`, not
 * from an inlined env var, so that it never lands in a prerendered page or a
 * JS bundle (see `next.config.ts`).
 */
export function formatBuildDate(iso: string | undefined): string | null {
  if (!iso) return null;
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? null : BUILD_DATE_FORMAT.format(date);
}
