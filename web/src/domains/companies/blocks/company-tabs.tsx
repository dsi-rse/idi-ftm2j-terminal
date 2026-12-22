"use client";

import { useEffect, useRef, useState } from "react";

import { SCROLL_PANE_ATTR } from "@/layouts";
import { formatCitation } from "@/lib/format-citation";
import { scrollToSection } from "@/lib/scroll-to-section";
import { cn } from "@/lib/utils";

type SectionTab = {
  id: string;
  label: string;
};

// Labels only. The labels already say everything, and the icons beside them
// were decoration that could mislead: Debt's was a calendar-clock.
const TABS: SectionTab[] = [
  { id: "overview", label: "Overview" },
  { id: "subsidiaries", label: "Subsidiaries" },
  { id: "holders", label: "Holders" },
  { id: "debt", label: "Debt" },
];

/**
 * The company detail page's section-nav strip. Each tab is an in-page
 * anchor link that smooth-scrolls to its matching section id (`#overview`,
 * `#subsidiaries`, `#holders`, `#debt`).
 *
 * The active tab is the last section whose top has scrolled past the pinned
 * bar. On the right, where the bar has room, "Cite" copies a citation for this page;
 * "Export CSV" is a stub for now.
 */
type CompanyTabsProps = {
  /** Shown alongside the tabs once the bar sticks and the page header is gone. */
  companyName: string;
};

export function CompanyTabs({ companyName }: CompanyTabsProps) {
  const [active, setActive] = useState<string>(TABS[0].id);
  const [isStuck, setIsStuck] = useState(false);
  const sentinelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;

    /**
     * The sections scroll inside TerminalShell's pane on desktop and inside the
     * document below `md`. An observer rooted at the viewport never fires
     * correctly in the first case, so resolve the root from what is actually
     * scrolling — checked via computed `overflow-y`, because the breakpoint is
     * expressed in CSS and this must not duplicate it in JS.
     */
    const resolveRoot = (): Element | null => {
      const pane = document.querySelector(`[${SCROLL_PANE_ATTR}]`);
      if (!pane) return null;
      const overflowY = getComputedStyle(pane).overflowY;
      return overflowY === "auto" || overflowY === "scroll" ? pane : null;
    };

    /**
     * Height of the pinned tab bar, which overlaps content. The threshold for
     * "this section is current" sits just below it, matching `scroll-mt-16` on
     * the section cards and where tab clicks actually land a section.
     */
    const STICKY_OFFSET = 72;

    /**
     * The active section is the last one whose top has passed the threshold —
     * the same rule the design uses. Deliberately not an IntersectionObserver
     * ratio contest: a narrow observation band lets a lower section win while
     * the visually current one still fills the top of the screen, and leaves
     * the highlight stale whenever nothing intersects the band at all.
     */
    const computeActive = () => {
      const root = resolveRoot();
      const referenceTop = root
        ? root.getBoundingClientRect().top
        : 0;
      const threshold = referenceTop + STICKY_OFFSET;

      let current = TABS[0].id;
      for (const tab of TABS) {
        const el = document.getElementById(tab.id);
        if (!el) continue;
        if (el.getBoundingClientRect().top <= threshold) current = tab.id;
      }
      setActive(current);
    };

    let frame = 0;
    const onScroll = () => {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        computeActive();
      });
    };

    let scroller: Element | Window = window;
    const connect = () => {
      scroller.removeEventListener("scroll", onScroll);
      scroller = resolveRoot() ?? window;
      scroller.addEventListener("scroll", onScroll, { passive: true });
      computeActive();
    };

    // A zero-height sentinel sits in normal flow directly above the sticky bar.
    // Once it scrolls out of view the bar is pinned, which is when the company
    // name should appear beside the tabs. Deriving it this way keeps the tab bar
    // independent of the page header's markup.
    let stuckObserver: IntersectionObserver | undefined;
    const watchSentinel = () => {
      stuckObserver?.disconnect();
      const sentinel = sentinelRef.current;
      if (!sentinel) return;
      stuckObserver = new IntersectionObserver(
        ([entry]) => setIsStuck(!entry.isIntersecting),
        { root: resolveRoot(), threshold: 0 },
      );
      stuckObserver.observe(sentinel);
    };

    const connectAll = () => {
      connect();
      watchSentinel();
    };

    connectAll();

    // Crossing the breakpoint changes which element scrolls, so the scroll
    // listener and the sentinel observer both have to be rebound to the new one.
    const query = window.matchMedia("(min-width: 768px)");
    query.addEventListener("change", connectAll);
    window.addEventListener("resize", onScroll, { passive: true });
    return () => {
      query.removeEventListener("change", connectAll);
      window.removeEventListener("resize", onScroll);
      scroller.removeEventListener("scroll", onScroll);
      if (frame) cancelAnimationFrame(frame);
      stuckObserver?.disconnect();
    };
  }, []);

  const handleClick = (id: string) => (event: React.MouseEvent) => {
    event.preventDefault();
    if (scrollToSection(id)) setActive(id);
  };

  return (
    <>
      {/* The negative margin cancels the parent's gap. Without it the
          sentinel counts as a flex item and doubles the space above the bar. */}
      <div ref={sentinelRef} aria-hidden className="h-0 -mb-4" />
      <nav
        aria-label="Company sections"
        className="@container sticky top-0 z-10 flex items-end justify-between gap-4 border-b border-muted/25 bg-background/95 backdrop-blur"
      >
        <div className="flex min-w-0 items-end gap-4">
          {/* Shown only while pinned, since the page header shows it otherwise.
              Sized like the section headers because they are peers. */}
          <span
            aria-hidden={!isStuck}
            className={cn(
              "type-display truncate pb-1.5 text-lg md:text-xl transition-opacity",
              isStuck ? "opacity-100" : "sr-only opacity-0",
            )}
          >
            {companyName}
          </span>
          {/* Tighter below `sm`, so all four tabs fit a 320px screen. */}
          <ul className="flex sm:gap-1 list-none m-0 p-0">
            {TABS.map((tab) => {
              const isActive = active === tab.id;
              return (
                <li key={tab.id}>
                  <a
                    href={`#${tab.id}`}
                    onClick={handleClick(tab.id)}
                    className={cn(
                      "inline-flex items-center px-1.5 sm:px-3 py-2 text-value cursor-pointer",
                      "border-b-2 -mb-px transition-colors",
                      "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary",
                      isActive
                        ? "text-primary border-primary"
                        : "text-muted border-transparent hover:text-foreground",
                    )}
                    aria-current={isActive ? "true" : undefined}
                  >
                    {tab.label}
                  </a>
                </li>
              );
            })}
          </ul>
        </div>
        {/* By the bar's own width, not the window's: the search rail beside it
            can be dragged from 240px to 560px, and with too little room left
            the buttons sat on top of Debt. */}
        <div className="hidden @2xl:flex shrink-0 items-center gap-2 pb-1">
          {/* Unwired on purpose. `disabled` rather than styled-to-look-active,
              so it does not promise a behaviour that does not exist yet. */}
          <button
            type="button"
            disabled
            title="Not available yet"
            className={cn(
              "rounded-control border border-muted/40 px-3 py-1 type-caption whitespace-nowrap disabled:cursor-not-allowed",
            )}
          >
            Export CSV
          </button>
          <CiteButton companyName={companyName} />
        </div>
      </nav>
    </>
  );
}

/** How long "Copied" shows after a copy, in milliseconds. */
const COPIED_MS = 2000;

/**
 * Copies a citation for this company page: the company name, the build date,
 * and the page's address. The address is read at click time, without the
 * section hash, so the citation names the page whatever the deploy's domain.
 * The label reads "Copied" for two seconds so the reader knows it worked.
 */
function CiteButton({ companyName }: { companyName: string }) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), COPIED_MS);
    return () => clearTimeout(timer);
  }, [copied]);

  async function handleClick() {
    const url = `${window.location.origin}${window.location.pathname}`;
    try {
      await navigator.clipboard.writeText(
        formatCitation({ title: companyName, url }),
      );
      setCopied(true);
    } catch {
      // Clipboard access can be refused (insecure context, permissions); the
      // About page shows the same citation format to copy by hand.
    }
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      title="Copy a citation for this page"
      aria-live="polite"
      className={cn(
        "rounded-control border border-muted/40 px-3 py-1 type-caption whitespace-nowrap cursor-pointer",
        "hover:border-foreground/60 hover:text-foreground transition-colors",
        "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary",
        copied && "border-primary text-primary hover:border-primary hover:text-primary",
      )}
    >
      {copied ? "Copied" : "Cite"}
    </button>
  );
}
