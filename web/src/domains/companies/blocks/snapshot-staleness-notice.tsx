"use client";

import { useEffect, useState } from "react";

import { Article } from "@/blocks";

/** Older than this, the latest snapshot is called out as possibly stale. */
const STALE_AFTER_MS = 14 * 24 * 60 * 60 * 1000;

type SnapshotStalenessNoticeProps = {
  /** ISO timestamp the latest snapshot was built. */
  builtAt: string;
  /** The same moment as it should read, e.g. `Dec 10, 2026`. */
  builtOn: string;
};

/**
 * Warns when the latest snapshot is more than 14 days old. This has to run in
 * the reader's browser, against the reader's clock: a check at build time can
 * never fire once builds have stopped, which is exactly when it is needed
 * (GitHub disables scheduled workflows in public repos after 60 days without
 * activity, and the failure alert can't catch a run that never starts).
 * Decided after mount, so the static HTML and the first render agree.
 */
export function SnapshotStalenessNotice({
  builtAt,
  builtOn,
}: SnapshotStalenessNoticeProps) {
  const [stale, setStale] = useState(false);

  useEffect(() => {
    const built = Date.parse(builtAt);
    // Reading the clock is the point of this effect; it cannot happen during
    // render without the static HTML and the first render disagreeing.
    setStale(Number.isFinite(built) && Date.now() - built > STALE_AFTER_MS);
  }, [builtAt]);

  if (!stale) return null;
  return (
    <Article.Body.Callout>
      This data may be out of date; the last refresh was {builtOn}.
    </Article.Body.Callout>
  );
}
