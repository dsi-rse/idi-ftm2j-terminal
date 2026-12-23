"use client";

import { useParams, useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";

import { Drawer } from "@/components/drawer";
import { Pagination } from "@/components/pagination";
import { SearchInput } from "@/components/search-input";
import { Tabs } from "@/components/tabs";
import { Popover } from "@/components/popover";

import type { CompanySearchHookReturn } from "../hooks/use-all-companies-search";
import { useAllCompaniesSearch } from "../hooks/use-all-companies-search";
import { useRecentCompaniesSearch } from "../hooks/use-recent-companies-search";
import { useSavedCompaniesSearch } from "../hooks/use-saved-companies-search";
import {
  clampInspectorWidth,
  INSPECTOR_WIDTH_DEFAULT,
  INSPECTOR_WIDTH_MAX,
  INSPECTOR_WIDTH_MIN,
  useCompaniesStore,
} from "../stores/companies";
import { SearchResult } from "./search-result";
import { CircleQuestionMark, Search, X } from "lucide-react";
import type { ButtonHTMLAttributes } from "react";

import { cn } from "@/lib/utils";

type InspectorHandleProps = Omit<
  ButtonHTMLAttributes<HTMLButtonElement>,
  "children" | "type"
> & { "aria-label": string };

/**
 * The tab that opens and closes the company search rail. One component for
 * both states so the two are visually identical apart from where they sit:
 * a gold tab carrying the search glyph, which reads as "company search" in
 * either direction rather than as an arrow that points the wrong way once the
 * rail has moved. Desktop-only: below `md` the rail is a full-screen sheet.
 *
 * Callers position it via `className` (`absolute` on the rail's edge while
 * open, `fixed` to the viewport edge while closed).
 */
function InspectorHandle({ className, ...props }: InspectorHandleProps) {
  return (
    <button
      type="button"
      {...props}
      className={cn(
        "hidden md:flex items-center justify-center w-6 h-20 rounded-r-card",
        "bg-primary text-primary-foreground shadow-md cursor-pointer",
        "hover:brightness-110 hover:shadow-lg transition-all duration-200",
        "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground",
        className,
      )}
    >
      <Search className={cn("size-4")} />
    </button>
  );
}

type PanelBodyProps = {
  emptyMessage: string;
  loadingMessage?: string;
  data: CompanySearchHookReturn;
  activeCompanyId?: string;
  /** The company whose page is loading, if any. */
  pendingCompanyId?: string | null;
  onSelect: (permId: string, name: string) => void;
};

function PanelBody({
  emptyMessage,
  loadingMessage,
  data,
  activeCompanyId,
  pendingCompanyId,
  onSelect,
}: PanelBodyProps) {
  const {
    results,
    totalPages,
    currentPage,
    resultsOffset,
    isLoading,
    onPageChange,
  } = data;

  if (isLoading && results.length === 0) {
    return (
      <p className="px-4 py-3 type-caption">
        {loadingMessage ?? "Loading…"}
      </p>
    );
  }

  if (results.length === 0) {
    return <p className="px-4 py-3 type-caption">{emptyMessage}</p>;
  }

  // Numbered from the rows actually on screen, not the page just requested:
  // the All tab keeps the previous page's rows until the next page loads.
  const startIndex = resultsOffset;
  const start = startIndex + 1;
  const end = startIndex + results.length;
  const rangeText = start === end ? `${start}` : `${start}-${end}`;
  const noun = data.totalCount === 1 ? "result" : "results";

  return (
    <div className="flex flex-col">
      <div className="flex items-baseline justify-between gap-2 px-3 py-2 border-b border-muted/25">
        <span className="type-label text-foreground">
          Results
        </span>
        <span
          className="type-caption type-figure"
          title={`Viewing ${rangeText} of ${data.totalCount} ${noun}`}
        >
          {data.totalCount}
        </span>
      </div>
      {results.map((company, i) => (
        <SearchResult
          key={company.permId}
          index={startIndex + i + 1}
          rankWidth={end.toString().length}
          company={company}
          viewedAt={company.viewedAt}
          matches={company.matches}
          nameSegments={company.nameSegments}
          tickerSegments={company.tickerSegments}
          permIdSegments={company.permIdSegments}
          matchHint={company.matchHint}
          active={company.permId === activeCompanyId}
          pending={company.permId === pendingCompanyId}
          onSelect={onSelect}
        />
      ))}
      {totalPages > 1 && (
        <div className="p-3">
          <Pagination
            compact
            currentPage={currentPage}
            totalPages={totalPages}
            onPageChange={onPageChange}
          />
        </div>
      )}
    </div>
  );
}

const RESIZE_KEY_STEP = 16;

/**
 * Whether the persisted store has been read back from IndexedDB. The storage
 * is asynchronous, so the first paint uses the default width; until the real
 * one arrives the width transition is held off so the rail snaps to the
 * persisted width once rather than animating there on every load.
 */
function useStoreHydrated() {
  const [hydrated, setHydrated] = useState(() =>
    useCompaniesStore.persist.hasHydrated(),
  );
  useEffect(() => {
    if (useCompaniesStore.persist.hasHydrated()) {
      setHydrated(true);
      return;
    }
    return useCompaniesStore.persist.onFinishHydration(() =>
      setHydrated(true),
    );
  }, []);
  return hydrated;
}

type ResizeHandleProps = {
  width: number;
  onResize: (width: number) => void;
  onResizeStart: () => void;
  /** Called with the final width, so the caller commits what was last
   *  applied rather than whatever its state held at the previous render. */
  onResizeEnd: (width: number) => void;
};

/**
 * The strip on the rail's right edge that drags its width. Base UI has no
 * splitter primitive, so the pointer handling is written out: capture the
 * pointer on press, apply the delta to the width the drag started from, and
 * release on lift or cancel. Exposed as a vertical separator whose value is
 * the width, with arrow keys for keyboard users. Desktop-only, like the rail
 * width itself.
 */
function ResizeHandle({
  width,
  onResize,
  onResizeStart,
  onResizeEnd,
}: ResizeHandleProps) {
  const drag = useRef<{ startX: number; startWidth: number } | null>(null);
  // The last width handed to onResize. A move and the release that follows
  // it can land in one tick, before React has re-rendered with the new
  // width, so the release reads it from here rather than from props.
  const last = useRef(width);
  const apply = (next: number) => {
    last.current = next;
    onResize(next);
  };
  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label="Resize company search"
      aria-valuenow={width}
      aria-valuemin={INSPECTOR_WIDTH_MIN}
      aria-valuemax={INSPECTOR_WIDTH_MAX}
      tabIndex={0}
      onPointerDown={(event) => {
        if (event.button !== 0) return;
        event.preventDefault();
        event.currentTarget.setPointerCapture(event.pointerId);
        drag.current = { startX: event.clientX, startWidth: width };
        last.current = width;
        onResizeStart();
      }}
      onPointerMove={(event) => {
        if (!drag.current) return;
        // The primary button can lift outside the window without a pointerup
        // reaching us; a move with no button held then ends the drag rather
        // than keeping the rail glued to the pointer.
        if ((event.buttons & 1) === 0) {
          drag.current = null;
          onResizeEnd(last.current);
          return;
        }
        apply(
          clampInspectorWidth(
            drag.current.startWidth + event.clientX - drag.current.startX,
          ),
        );
      }}
      onPointerUp={(event) => {
        if (!drag.current) return;
        drag.current = null;
        event.currentTarget.releasePointerCapture(event.pointerId);
        onResizeEnd(last.current);
      }}
      onPointerCancel={() => {
        if (!drag.current) return;
        drag.current = null;
        onResizeEnd(last.current);
      }}
      onKeyDown={(event) => {
        const delta =
          event.key === "ArrowRight"
            ? RESIZE_KEY_STEP
            : event.key === "ArrowLeft"
              ? -RESIZE_KEY_STEP
              : event.key === "Home"
                ? INSPECTOR_WIDTH_MIN - width
                : event.key === "End"
                  ? INSPECTOR_WIDTH_MAX - width
                  : 0;
        if (delta === 0) return;
        event.preventDefault();
        onResizeEnd(clampInspectorWidth(width + delta));
      }}
      className={cn(
        // `touch-none`: without it a finger drag reads as a pan, and the
        // browser cancels the pointer a few pixels in. `z-20` keeps the strip
        // above the pinned search block (`z-10`), which reaches the rail's
        // edge wherever the scrollbar takes no room (overlay scrollbars).
        "absolute inset-y-0 right-0 z-20 hidden w-1.5 -mr-0.5 cursor-col-resize touch-none md:block",
        "hover:bg-primary/40 focus-visible:bg-primary/60 focus-visible:outline-none transition-colors",
      )}
    />
  );
}

type CompanySearchDrawerProps = {
  /**
   * The ALL tab's browse page that holds the current company (see
   * `browsePage`), so the rail opens on it and the row is highlighted rather
   * than the list sitting on page 1 regardless.
   */
  activePage?: number | null;
};

export function CompanySearchDrawer({ activePage }: CompanySearchDrawerProps) {
  const searchQuery = useCompaniesStore((s) => s.searchQuery);
  const setPage = useCompaniesStore((s) => s.setPage);
  const setSearchQuery = useCompaniesStore((s) => s.setSearchQuery);
  const activeTab = useCompaniesStore((s) => s.activeTab);
  const setActiveTab = useCompaniesStore((s) => s.setActiveTab);
  const isInspectorOpen = useCompaniesStore((s) => s.isInspectorOpen);
  const setInspectorOpen = useCompaniesStore((s) => s.setInspectorOpen);
  const isMobileInspectorOpen = useCompaniesStore(
    (s) => s.isMobileInspectorOpen,
  );
  const setMobileInspectorOpen = useCompaniesStore(
    (s) => s.setMobileInspectorOpen,
  );
  const storedWidth = useCompaniesStore((s) => s.inspectorWidth);
  const setInspectorWidth = useCompaniesStore((s) => s.setInspectorWidth);
  const hydrated = useStoreHydrated();

  // Another surface asked for the search box (the landing popup's "See all",
  // the navbar's search link): open the rail -- the sheet on a phone -- and
  // put the cursor in it so the reader can keep typing. The effect runs again
  // once the rail is open, and focuses then.
  const railFocusRequested = useCompaniesStore((s) => s.railFocusRequested);
  const setRailFocusRequested = useCompaniesStore(
    (s) => s.setRailFocusRequested,
  );
  const searchInputRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!railFocusRequested) return;
    const phone = !window.matchMedia("(min-width: 48rem)").matches;
    if (phone && !isMobileInspectorOpen) {
      setMobileInspectorOpen(true);
      return;
    }
    if (!phone && !isInspectorOpen) {
      setInspectorOpen(true);
      return;
    }
    searchInputRef.current?.focus();
    setRailFocusRequested(false);
  }, [
    railFocusRequested,
    isInspectorOpen,
    isMobileInspectorOpen,
    setInspectorOpen,
    setMobileInspectorOpen,
    setRailFocusRequested,
  ]);

  // The width follows the pointer locally during a drag and is written to the
  // store -- and through it to IndexedDB -- once on release, not per move.
  const [draftWidth, setDraftWidth] = useState<number | null>(null);
  const width = draftWidth ?? storedWidth;
  const resizing = draftWidth !== null;

  const params = useParams<{ id?: string }>();
  const activeCompanyId = params?.id;

  // A company page's payload can run to megabytes (#64), so picking a row can
  // take seconds. The navigation runs in a transition, so `isPending` holds
  // until the new page is on screen; the row shows a spinner meanwhile. One
  // pending id for the whole rail: picking a second row while the first loads
  // moves the cue to it, rather than leaving two rows spinning.
  const router = useRouter();
  const [isNavigating, startNavigation] = useTransition();
  const [target, setTarget] = useState<{ id: string; name: string } | null>(
    null,
  );
  const pendingCompanyId = isNavigating ? (target?.id ?? null) : null;
  const pendingCompanyName = isNavigating ? (target?.name ?? null) : null;
  const selectCompany = (permId: string, name: string) => {
    if (permId === activeCompanyId) {
      // The phone sheet closes either way, since picking the company on
      // screen changes no route and would leave the sheet up with no visible
      // way past it.
      setMobileInspectorOpen(false);
      // Already open and nothing loading: no request.
      if (!isNavigating) return;
      // Back to the open company while another loads: the reader has changed
      // their mind, so the other load must not land a few seconds later.
      // Navigating to this page supersedes it (Next discards a navigation a
      // newer one replaces), and a same-URL push adds no history entry.
      setTarget(null);
      startNavigation(() => router.push(`/companies/${permId}`));
      return;
    }
    // Already loading: a repeat click would only start the same fetch again.
    if (permId === pendingCompanyId) return;
    setTarget({ id: permId, name });
    // The sheet is left open until the route changes (the effect below), so a
    // phone reader sees the spinner too rather than a page that has not moved.
    startNavigation(() => router.push(`/companies/${permId}`));
  };

  // Follow the selected company: when the reader lands on a page with no
  // query typed, show the browse page that holds it. A typed query is the
  // reader's own view of the list and is left alone.
  useEffect(() => {
    if (activePage == null || searchQuery.trim() !== "") return;
    setPage("all", activePage);
    // Re-run only when the company changes, not when the query is edited.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeCompanyId, activePage, setPage]);

  // Choosing a company is the end of a phone search: the sheet covers the
  // page, so it closes to show the profile it just opened. On /companies no
  // company is open, and the sheet is what the reader came for.
  useEffect(() => {
    if (activeCompanyId) setMobileInspectorOpen(false);
  }, [activeCompanyId, setMobileInspectorOpen]);

  const allData = useAllCompaniesSearch();
  const recentData = useRecentCompaniesSearch();
  const savedData = useSavedCompaniesSearch();
  // Whether each stored list has anything in it, so an empty filtered tab can
  // tell "nothing matched" apart from "nothing here yet".
  const hasRecent = useCompaniesStore((s) => s.recentlyViewed.length > 0);
  const hasSaved = useCompaniesStore((s) => s.bookmarked.length > 0);
  const hasQuery = searchQuery.trim() !== "";

  return (
    <Drawer
      open={isInspectorOpen}
      onOpenChange={setInspectorOpen}
      openWidth={hydrated ? width : INSPECTOR_WIDTH_DEFAULT}
      resizing={resizing || !hydrated}
      mobileOpen={isMobileInspectorOpen}
      // `md:` scoped deliberately: an unprefixed `relative` is merged over the
      // Drawer's own `fixed` positioning by tailwind-merge, which silently breaks
      // the mobile overlay. The chevron that needs this context is desktop-only.
      className="md:relative md:h-full"
    >
      {isInspectorOpen ? (
        <>
          <ResizeHandle
            width={width}
            onResizeStart={() => setDraftWidth(storedWidth)}
            onResize={setDraftWidth}
            onResizeEnd={(finalWidth) => {
              setInspectorWidth(finalWidth);
              setDraftWidth(null);
            }}
          />
          <InspectorHandle
            aria-label="Collapse company search"
            onClick={() => setInspectorOpen(false)}
            // One pixel past its own width, so the tab clears the rail's 1px
            // border rather than sitting on it.
            className={cn(
              "absolute -right-[calc(--spacing(6)+1px)] top-1/2 z-10 -translate-y-1/2",
            )}
          />
        </>
      ) : null}
      <Drawer.Header className={cn("px-3")}>
        <div className="flex items-center gap-2">
          <h2 className="inline-flex items-center gap-1.5 type-label text-foreground">
            <Search className="size-3.5" /> Company Search
          </h2>
          {/* A question-mark glyph beside the title, as the design has it. A
              Popover, not a Tooltip: the tooltip opens on hover only, after a
              delay, and closes on click -- so clicking it did nothing. */}
          <Popover>
            <Popover.Trigger
              render={
                <button
                  type="button"
                  aria-label="How do I use FTM2J?"
                  title="How do I use FTM2J?"
                  className={cn(
                    "inline-flex text-muted hover:text-foreground cursor-pointer",
                    "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary",
                  )}
                >
                  <CircleQuestionMark className="size-3.5" aria-hidden />
                </button>
              }
            />
            <Popover.Content title="Using company search">
              <p>
                Search by company name, subsidiary name, PermID, or ticker.
                Select a result to open its profile.
              </p>
            </Popover.Content>
          </Popover>
          {/* Phone-only: the sheet covers the page, and the desktop collapse
              tab on the rail's edge is hidden below `md`, so the sheet needs
              its own way out. */}
          <button
            type="button"
            aria-label="Close company search"
            onClick={() => setMobileInspectorOpen(false)}
            className={cn(
              // Longhand negative margins: a shorthand `-m-2` would override
              // `ml-auto` under tailwind-merge and pin the button to the title.
              "ml-auto -my-2 -mr-2 inline-flex p-2 text-muted hover:text-foreground cursor-pointer md:hidden",
              "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary",
            )}
          >
            <X className="size-4" aria-hidden />
          </button>
        </div>
      </Drawer.Header>
      {/* No top padding: the sticky search block below pins to the body's
          content edge, so padding here would leave a strip above it that
          results scroll through. */}
      <Drawer.Body className={cn("pt-0")}>
        {/* One live region for the whole rail, always mounted so a screen
            reader is already watching it when the text changes: the spinner
            on a row is visual only, and a 2-3 second load (#64) would
            otherwise pass in silence (WCAG 4.1.3). */}
        <p role="status" className={cn("sr-only")}>
          {pendingCompanyName ? `Loading ${pendingCompanyName}…` : ""}
        </p>
        <Tabs
          value={activeTab}
          onValueChange={(v) => setActiveTab(v as "all" | "recent" | "saved")}
        >
          {/* The search box and the tabs stay pinned while results scroll.
              One query filters whichever tab is showing, and it stays put
              across tabs. All searches the full index, subsidiaries included;
              Recent and Saved filter the entries kept on this device, which
              hold no subsidiaries -- hence the narrower placeholder there. */}
          <div className={cn("sticky top-0 z-10 -mx-4 bg-muted-foreground")}>
            <div className={cn("p-3")}>
              <SearchInput
                inputRef={searchInputRef}
                value={searchQuery}
                onValueChange={setSearchQuery}
                placeholder={
                  activeTab === "all"
                    ? "Search by name, subsidiary, PermID, or ticker…"
                    : "Search by name, PermID, or ticker…"
                }
              />
            </div>
            <Tabs.Header>
              {/* Bare labels, as the design has them: the RESULTS count below
                  already says how many, and icons only crowd a 312px rail. */}
              <Tabs.Trigger value="all">All</Tabs.Trigger>
              <Tabs.Trigger value="recent">Recent</Tabs.Trigger>
              <Tabs.Trigger value="saved">Saved</Tabs.Trigger>
            </Tabs.Header>
          </div>
          <Tabs.Body className="-mx-4 py-0">
            <Tabs.Panel value="all">
              <PanelBody
                data={allData}
                activeCompanyId={activeCompanyId}
                pendingCompanyId={pendingCompanyId}
                onSelect={selectCompany}
                emptyMessage={
                  searchQuery ? "No matches." : "No companies indexed."
                }
                loadingMessage="Searching…"
              />
            </Tabs.Panel>
            <Tabs.Panel value="recent">
              <PanelBody
                data={recentData}
                activeCompanyId={activeCompanyId}
                pendingCompanyId={pendingCompanyId}
                onSelect={selectCompany}
                emptyMessage={
                  hasQuery && hasRecent
                    ? "No matches in Recent."
                    : "No recently viewed companies."
                }
              />
            </Tabs.Panel>
            <Tabs.Panel value="saved">
              <PanelBody
                data={savedData}
                activeCompanyId={activeCompanyId}
                pendingCompanyId={pendingCompanyId}
                onSelect={selectCompany}
                emptyMessage={
                  hasQuery && hasSaved
                    ? "No matches in Saved."
                    : "No saved companies. Click the star to save one."
                }
              />
            </Tabs.Panel>
          </Tabs.Body>
        </Tabs>
      </Drawer.Body>
    </Drawer>
  );
}

export function CompanyInspectorOpener() {
  const isInspectorOpen = useCompaniesStore((s) => s.isInspectorOpen);
  const setInspectorOpen = useCompaniesStore((s) => s.setInspectorOpen);
  const isMobileInspectorOpen = useCompaniesStore(
    (s) => s.isMobileInspectorOpen,
  );
  const setMobileInspectorOpen = useCompaniesStore(
    (s) => s.setMobileInspectorOpen,
  );
  return (
    <>
      {isInspectorOpen ? null : (
        <InspectorHandle
          aria-label="Open company search"
          onClick={() => setInspectorOpen(true)}
          className={cn("fixed left-0 top-1/2 z-20 -translate-y-1/2")}
        />
      )}
      {/* Phone-only: a floating button in the thumb's reach, since the rail's
          edge tab has no edge to sit on when the rail is a full-screen sheet. */}
      {isMobileInspectorOpen ? null : (
        <button
          type="button"
          aria-label="Open company search"
          onClick={() => setMobileInspectorOpen(true)}
          className={cn(
            "fixed right-4 bottom-4 z-20 inline-flex items-center gap-2 px-4 h-11 rounded-control md:hidden",
            "bg-primary type-caption text-primary-foreground shadow-lg cursor-pointer",
            "hover:brightness-110 transition-all duration-200",
            "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground",
          )}
        >
          <Search className={cn("size-4")} aria-hidden />
          Search
        </button>
      )}
    </>
  );
}
