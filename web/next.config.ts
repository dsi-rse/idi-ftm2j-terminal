import { execFileSync } from "node:child_process";

import type { NextConfig } from "next";

/**
 * The git tree hash of `web/` at HEAD, used as the build ID.
 *
 * Next's default build ID is random, and it is written into every prerendered
 * page and into OpenNext's cache paths. A random ID makes every page differ on
 * every build, so a deploy re-uploads every company page even when no data
 * changed. Wrangler skips files whose content is unchanged, so a build ID that
 * only moves when the web code moves lets a data refresh upload just the pages
 * whose data changed.
 *
 * The tree hash changes whenever a tracked file under `web/` changes, which is
 * also when the JS chunks (and so every page's references) change anyway.
 * Uncommitted edits are not part of it, which only matters for local builds;
 * deploys build from a clean CI checkout. Next runs this config from `web/`,
 * so `HEAD:./` names that directory's tree. Outside a git checkout this
 * returns `null` and Next falls back to its random default.
 */
function webTreeHash(): string | null {
  try {
    return execFileSync("git", ["rev-parse", "HEAD:./"], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
  } catch {
    return null;
  }
}

const nextConfig: NextConfig = {
  generateBuildId: webTreeHash,
  // The build date is not inlined here on purpose: a value baked into the JS
  // bundles would change every page's chunk references on every build. The
  // `build` script writes it to `public/build.json` instead, and
  // `useBuildDate` reads it in the browser.
  outputFileTracingExcludes: {
    "*": [
      "/pagefind/pagefind.js",
      "/pagefind/pagefind-highlight.js",
      // The downloads page reads files from a computed path, so the tracer
      // takes in all of public/ for it. The holdings files (scripts/
      // write-holdings.ts) are hundreds of MB that only the browser fetches;
      // traced, they'd be copied into the server bundle too.
      "public/holdings/**",
    ],
  },
};

export default nextConfig;

// Enable calling `getCloudflareContext()` in `next dev`.
// See https://opennext.js.org/cloudflare/bindings#local-access-to-bindings.
import { initOpenNextCloudflareForDev } from "@opennextjs/cloudflare";
initOpenNextCloudflareForDev();
