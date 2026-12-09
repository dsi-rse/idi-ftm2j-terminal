"use client";

import { useEffect, useMemo, useState } from "react";

import { cn } from "@/lib/utils";

/** One entry in a {@link ContentsSidebar}: a heading's id and its label. */
export type ContentsEntry = {
  id: string;
  label: string;
  /** Entries for the headings one level down, listed beneath this one. */
  children?: ContentsEntry[];
};

type ContentsSidebarProps = {
  entries: ContentsEntry[];
  title?: string;
};

/**
 * How far below the top of the viewport a heading must have scrolled for its
 * entry to count as the current one. A little past the heading's own
 * `scroll-mt-6`, so jumping to an entry marks that entry, not the one before.
 */
const ACTIVE_OFFSET_PX = 48;

/** Every id in `entries`, parents before their children, in page order. */
function flattenIds(entries: ContentsEntry[]): string[] {
  return entries.flatMap((entry) => [
    entry.id,
    ...flattenIds(entry.children ?? []),
  ]);
}

/**
 * Tracks which heading the reader is in: the last one whose top has scrolled
 * past {@link ACTIVE_OFFSET_PX}, or the first before any has, or the last of
 * all at the bottom of the page. Recomputed once per frame at most while
 * scrolling.
 */
function useActiveId(ids: string[]): string | undefined {
  const [activeId, setActiveId] = useState<string | undefined>(ids[0]);

  useEffect(() => {
    let frame = 0;
    const update = () => {
      frame = 0;
      let current = ids[0];
      for (const id of ids) {
        const element = document.getElementById(id);
        if (element && element.getBoundingClientRect().top <= ACTIVE_OFFSET_PX) {
          current = id;
        }
      }
      // A short last section can never reach the top: once the page is
      // scrolled to the bottom, it is the one being read.
      const atBottom =
        window.innerHeight + window.scrollY >=
        document.documentElement.scrollHeight - 2;
      setActiveId(atBottom ? ids[ids.length - 1] : current);
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      if (frame) cancelAnimationFrame(frame);
    };
  }, [ids]);

  return activeId;
}

/**
 * An "On this page" list of in-page links for a long article, meant for a
 * page's side rail. It stays pinned while the page scrolls and marks the
 * section the reader is in with the gold rule, as documentation sites do.
 *
 * The links are plain `#id` anchors, so they work before hydration; the
 * current-section mark is the only part that needs JavaScript.
 */
export function ContentsSidebar({
  entries,
  title = "On this page",
}: ContentsSidebarProps) {
  const ids = useMemo(() => flattenIds(entries), [entries]);
  const activeId = useActiveId(ids);

  const link = (entry: ContentsEntry, nested: boolean) => {
    const active = entry.id === activeId;
    return (
      <a
        href={`#${entry.id}`}
        aria-current={active ? "location" : undefined}
        className={cn(
          // The rule sits on the list's own left border (-ml-px), so the
          // active entry's gold segment overlays the gray track.
          "-ml-px block border-l-2 py-1 type-caption transition-colors",
          nested ? "pl-6" : "pl-3",
          active
            ? "border-primary text-foreground"
            : "border-transparent hover:text-foreground",
        )}
      >
        {entry.label}
      </a>
    );
  };

  return (
    <nav
      aria-label={title}
      className={cn(
        "sticky top-6 max-h-[calc(100dvh-3rem)] overflow-y-auto space-y-3",
      )}
    >
      <p className={cn("type-label")}>{title}</p>
      <ol className={cn("m-0 list-none p-0 border-l border-muted/25")}>
        {entries.map((entry) => (
          <li key={entry.id}>
            {link(entry, false)}
            {entry.children?.length ? (
              <ol className={cn("m-0 list-none p-0")}>
                {entry.children.map((child) => (
                  <li key={child.id}>{link(child, true)}</li>
                ))}
              </ol>
            ) : null}
          </li>
        ))}
      </ol>
    </nav>
  );
}
