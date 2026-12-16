"use client";

import { useEffect, useState } from "react";
import { preload } from "react-dom";

import { holdingsUrl } from "@/domains/companies/shareholder-preview";
import type { CurrentShareholder } from "@/types/domain";

/**
 * Where a company's full holdings list stands in the browser.
 *
 * - `loading`: the file is on its way; `holdings` is the page's preview.
 * - `ready`: `holdings` is every holding, in the table's default order.
 * - `error`: the file could not be loaded; `holdings` is the preview, and
 *   `retry` asks again, for every component showing the same company.
 */
export type CompanyHoldings = {
  status: "loading" | "ready" | "error";
  holdings: CurrentShareholder[];
  retry: () => void;
};

/**
 * How many companies' lists stay in memory. Alphabet's list is 3.5 MB of JSON
 * and several times that once parsed, so keeping every company a reader opens
 * would grow without bound over a long session. Three covers going back and
 * forth between a couple of companies.
 */
const CACHE_SIZE = 3;

type Entry = {
  promise: Promise<CurrentShareholder[]>;
  /** Set once the promise resolves, so a remount can read it synchronously. */
  holdings?: CurrentShareholder[];
};

/**
 * One entry per company, in least-recently-used order (a `Map` iterates in
 * insertion order, and a read re-inserts). Shared by every component that
 * asks for the same company, so the section, its expanded view and the
 * download button make one request between them.
 */
const cache = new Map<string, Entry>();

function touch(permId: string, entry: Entry): void {
  cache.delete(permId);
  cache.set(permId, entry);
  while (cache.size > CACHE_SIZE) {
    const oldest = cache.keys().next().value;
    if (oldest === undefined) break;
    cache.delete(oldest);
  }
}

function load(permId: string): Entry {
  const cached = cache.get(permId);
  if (cached) {
    touch(permId, cached);
    return cached;
  }
  // Same-origin with default mode and credentials, which is what a
  // `<link rel="preload" as="fetch" crossorigin="anonymous">` requests, so the
  // browser hands this fetch the preloaded response instead of asking again.
  const entry: Entry = {
    promise: fetch(holdingsUrl(permId)).then(async (response) => {
      if (!response.ok) {
        throw new Error(`Holdings for ${permId}: HTTP ${response.status}`);
      }
      return (await response.json()) as CurrentShareholder[];
    }),
  };
  entry.promise.then(
    (holdings) => {
      entry.holdings = holdings;
    },
    () => {
      // Forget a failure, so Retry (or the next visit) asks again.
      if (cache.get(permId) === entry) cache.delete(permId);
    },
  );
  touch(permId, entry);
  return entry;
}

/**
 * Each mounted caller's way to start over, by company. Callers share a request
 * but each holds its own status, so a retry from one (the section's Retry) has
 * to reach the others (the download button), or they would stay on the old
 * error while the list sits loaded on screen.
 */
const restarts = new Map<string, Set<() => void>>();

function retryAll(permId: string): void {
  restarts.get(permId)?.forEach((restart) => restart());
}

type LoadState =
  | { permId: string; status: "loading" }
  | { permId: string; status: "ready"; holdings: CurrentShareholder[] }
  | { permId: string; status: "error" };

/**
 * A company's full holdings list, loaded in the browser when its page carries
 * only a preview.
 *
 * When `preview` already holds every holding (`preview.length === count`,
 * which includes a company with none), it is returned as `ready` and nothing
 * is requested. Otherwise:
 *
 * - During render it asks React to preload the file. Rendered on the server,
 *   that puts a `<link rel="preload">` in the page's `<head>`, so the browser
 *   starts the download while it is still loading the page's JavaScript. On a
 *   client navigation React adds the same hint as the page renders.
 * - After mount it fetches the file, which picks up the preloaded response.
 *
 * The first render is always `loading` for a large company, on the server and
 * in the browser alike, so hydration matches; a list already in the cache is
 * picked up right after.
 */
export function useCompanyHoldings(
  permId: string,
  count: number,
  preview: CurrentShareholder[],
): CompanyHoldings {
  const complete = preview.length === count;
  const [state, setState] = useState<LoadState>({
    permId,
    status: "loading",
  });
  const [attempt, setAttempt] = useState(0);

  if (!complete) {
    preload(holdingsUrl(permId), { as: "fetch", crossOrigin: "anonymous" });
  }

  useEffect(() => {
    if (complete) return;
    let cancelled = false;
    const entry = load(permId);
    if (entry.holdings) {
      setState({ permId, status: "ready", holdings: entry.holdings });
      return;
    }
    setState({ permId, status: "loading" });
    entry.promise.then(
      (holdings) => {
        if (!cancelled) setState({ permId, status: "ready", holdings });
      },
      () => {
        if (!cancelled) setState({ permId, status: "error" });
      },
    );
    return () => {
      cancelled = true;
    };
  }, [permId, complete, attempt]);

  useEffect(() => {
    if (complete) return;
    const restart = () => setAttempt((n) => n + 1);
    const callers = restarts.get(permId) ?? new Set();
    restarts.set(permId, callers);
    callers.add(restart);
    return () => {
      callers.delete(restart);
      if (callers.size === 0) restarts.delete(permId);
    };
  }, [permId, complete]);

  // Every caller restarts in the same update, so the first to run its effect
  // starts the new request and the rest share it.
  const retry = () => retryAll(permId);

  if (complete) return { status: "ready", holdings: preview, retry };
  // A state left over from the previous company (the component can be kept
  // across a navigation) reads as loading until the effect catches up.
  if (state.permId !== permId || state.status === "loading") {
    return { status: "loading", holdings: preview, retry };
  }
  if (state.status === "error") {
    return { status: "error", holdings: preview, retry };
  }
  return { status: "ready", holdings: state.holdings, retry };
}
