"use client";

import { ChevronLeftIcon, ChevronRightIcon, LayoutGridIcon } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

import { HeroGlobe } from "@/components/hero-globe";
import type { CorpusStats } from "@/domains/companies/dataset";
import { StandardPageLayout } from "@/layouts";
import { cn } from "@/lib/utils";
import { Landing } from "@/views/landing";

import { SketchCanvas } from "./sketch-canvas";
import { SKETCHES } from "./sketches";

const COUNT = SKETCHES.length + 1; // 0 is the current globe

const label = (i: number) => (i === 0 ? "Current globe" : SKETCHES[i - 1].name);
const note = (i: number) =>
  i === 0 ? "The three-globe hero as it ships today, for comparison." : SKETCHES[i - 1].note;
const hero = (i: number) =>
  i === 0 ? <HeroGlobe /> : <SketchCanvas key={i} sketch={SKETCHES[i - 1]} />;

/**
 * Sandbox for the landing hero: the real landing page with the globe swapped
 * for one of twenty sketches. ←/→ step through, G toggles a contact sheet,
 * and the URL hash keeps the current pick (`/sandbox#7`).
 */
export function HeroSandbox({ stats }: { stats: CorpusStats | null }) {
  const [i, setI] = useState(1);
  const [grid, setGrid] = useState(false);

  useEffect(() => {
    const read = () => {
      const n = Number.parseInt(window.location.hash.slice(1), 10);
      if (n >= 0 && n < COUNT) setI(n);
    };
    read();
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, []);
  useEffect(() => {
    window.history.replaceState(null, "", `#${i}`);
  }, [i]);

  const step = useCallback((d: number) => setI((n) => (n + d + COUNT) % COUNT), []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (el.closest("input, textarea, [contenteditable]")) return;
      if (e.key === "ArrowRight") step(1);
      else if (e.key === "ArrowLeft") step(-1);
      else if (e.key === "g") setGrid((g) => !g);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [step]);

  return (
    <>
      {grid ? (
        <StandardPageLayout>
          <div className="grid w-full grid-cols-2 gap-4 pb-24 md:grid-cols-4 xl:grid-cols-5">
            {Array.from({ length: COUNT }, (_, n) => (
              <button
                key={n}
                type="button"
                onClick={() => {
                  setI(n);
                  setGrid(false);
                }}
                className={cn(
                  "flex flex-col gap-2 rounded-card border border-muted/25 p-2 text-left",
                  "hover:border-primary hover:cursor-pointer",
                  n === i && "border-primary",
                )}
              >
                <div className="relative aspect-square w-full [contain:layout_size]">
                  <div className="absolute inset-0">{hero(n)}</div>
                </div>
                <span className="flex gap-2 type-caption">
                  <span className="type-figure text-primary">{String(n).padStart(2, "0")}</span>
                  <span className="text-foreground">{label(n)}</span>
                </span>
              </button>
            ))}
          </div>
        </StandardPageLayout>
      ) : (
        <Landing stats={stats} hero={hero(i)} />
      )}

      <div
        className={cn(
          "fixed bottom-4 left-1/2 z-50 flex w-[min(40rem,calc(100%-2rem))] -translate-x-1/2",
          "flex-col gap-1 rounded-card border border-muted/25 bg-background/90 p-3 backdrop-blur",
        )}
      >
        <div className="flex items-center gap-2">
          <button
            type="button"
            aria-label="Previous sketch"
            onClick={() => step(-1)}
            className="rounded-control p-1 hover:text-primary hover:cursor-pointer"
          >
            <ChevronLeftIcon className="size-4" />
          </button>
          <span className="type-value type-figure text-primary">
            {String(i).padStart(2, "0")}/{COUNT - 1}
          </span>
          <span className="type-display text-sm">{label(i)}</span>
          <span className="flex-1" />
          <button
            type="button"
            aria-label="Toggle contact sheet"
            aria-pressed={grid}
            onClick={() => setGrid((g) => !g)}
            className={cn(
              "rounded-control p-1 hover:text-primary hover:cursor-pointer",
              grid && "text-primary",
            )}
          >
            <LayoutGridIcon className="size-4" />
          </button>
          <button
            type="button"
            aria-label="Next sketch"
            onClick={() => step(1)}
            className="rounded-control p-1 hover:text-primary hover:cursor-pointer"
          >
            <ChevronRightIcon className="size-4" />
          </button>
        </div>
        <p className="type-caption">{note(i)}</p>
      </div>
    </>
  );
}
