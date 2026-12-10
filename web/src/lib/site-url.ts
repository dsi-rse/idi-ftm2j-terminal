/**
 * The site's public origin, no trailing slash. Downloads print it (each
 * company's `terminal_url`, the dictionary's page link), so the browser's
 * per-company zip and the bulk snapshot must read the same value to stay
 * byte-identical. Both read `NEXT_PUBLIC_SITE_URL`: inlined into the client
 * bundle at build time, and read from the environment by the export script.
 * Defaults to the prod domain; the dev deploy sets its own.
 */
export const SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL || "https://ftm2j.uchicago-dsi.org"
).replace(/\/+$/, "");
