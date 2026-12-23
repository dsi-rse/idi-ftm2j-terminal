"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect } from "react";

import { SEARCH_FOCUS_PARAM, SEARCH_FOCUS_VALUE } from "@/lib/search-focus";

import { useCompaniesStore } from "../stores/companies";

/**
 * Puts the cursor in the search panel when the URL asks for it (the navbar's
 * search link sends `/companies?focus=search`), then drops the parameter so a
 * reload or a Back press doesn't refocus. Reacts to the parameter rather than
 * to mount, so the link still works when followed from this page itself.
 *
 * Its own component so the `useSearchParams` read sits inside a Suspense
 * boundary and the rest of the page stays static.
 */
function FocusRailOnRequest() {
  const router = useRouter();
  const requested =
    useSearchParams().get(SEARCH_FOCUS_PARAM) === SEARCH_FOCUS_VALUE;
  useEffect(() => {
    if (!requested) return;
    useCompaniesStore.getState().setRailFocusRequested(true);
    router.replace("/companies", { scroll: false });
  }, [requested, router]);
  return null;
}

/**
 * The main area of `/companies`, beside the search panel, while no company is
 * open: it points to the panel and says little else. Opening the page opens
 * the panel on desktop, since search is what the reader came for.
 */
export function CompaniesIndex() {
  useEffect(() => {
    useCompaniesStore.getState().setInspectorOpen(true);
  }, []);
  return (
    // Fills the visible pane, as the panel beside it does, so the footer stays
    // below the fold instead of riding up under a few lines of text.
    <div className="flex flex-1 flex-col items-center justify-center gap-3 py-16 text-center md:min-h-[calc(100dvh-6rem)]">
      <Suspense fallback={null}>
        <FocusRailOnRequest />
      </Suspense>
      <h1 className="type-display text-2xl">
        Find a company using the search panel
      </h1>
      <p className="type-caption max-w-sm">
        You can search by name, subsidiary, ticker, or PermID.
      </p>
    </div>
  );
}
