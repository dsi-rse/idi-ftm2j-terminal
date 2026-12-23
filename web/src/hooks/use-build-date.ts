import { useEffect, useState } from "react";

import { formatBuildDate } from "@/lib/format-build-date";

/**
 * One request per page load, shared by every caller (the footer, the Cite and
 * Download buttons, the About and Methodology pages).
 */
let request: Promise<string | null> | undefined;

function loadBuiltAt(): Promise<string | null> {
  request ??= fetch("/build.json")
    .then((response) =>
      response.ok ? (response.json() as Promise<{ builtAt?: string }>) : null,
    )
    .then((body) => body?.builtAt ?? null)
    .catch(() => null);
  return request;
}

/**
 * The moment this site was built (ISO 8601), or `null` until it has loaded or
 * when it is unavailable. For callers that need the raw value, such as a file
 * name; `useBuildDate` is the formatted day for display. Reads the same
 * `public/build.json` (see `useBuildDate` for why it is not inlined).
 */
export function useBuildTimestamp(): string | null {
  const [builtAt, setBuiltAt] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    loadBuiltAt().then((loaded) => {
      if (active) setBuiltAt(loaded);
    });
    return () => {
      active = false;
    };
  }, []);

  return builtAt;
}

/**
 * The day this site was built, formatted ("Mar 6, 2026"), or `null` until it
 * has loaded or when it is unavailable.
 *
 * The `build` script writes the timestamp to `public/build.json` instead of
 * inlining it into the bundle. A date baked into a prerendered page or a JS
 * chunk would make every company page differ on every build, so each deploy
 * would re-upload all of them even when no data changed. Reading it in the
 * browser keeps the pages identical between builds; the cost is that the date
 * appears a moment after the page, and not at all under `next dev`, which
 * writes no `build.json`.
 *
 * Callers render nothing in the date's place while it is `null` rather than a
 * placeholder.
 */
export function useBuildDate(): string | null {
  return formatBuildDate(useBuildTimestamp() ?? undefined);
}
