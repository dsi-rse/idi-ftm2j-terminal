"use client";

import { useTheme } from "next-themes";
import { useEffect, useRef } from "react";

import { cn } from "@/lib/utils";

import type { Frame, Palette, Sketch } from "./kit";

/** Frames simulated up front, then held, when the user asks for reduced motion. */
const REDUCED_MOTION_FRAMES = 360;

function readPalette(): { c: Palette; mono: string; sans: string } {
  const css = getComputedStyle(document.documentElement);
  const v = (name: string) => css.getPropertyValue(name).trim();
  const dark = document.documentElement.classList.contains("dark");
  return {
    c: {
      bg: v("--background"),
      fg: v("--foreground"),
      muted: v("--muted"),
      primary: v("--primary"),
      secondary: v(dark ? "--ftm2j-teal-400" : "--ftm2j-gold-600"),
      dark,
    },
    mono: v("--font-datatype") || "monospace",
    sans: v("--font-dm-sans") || "sans-serif",
  };
}

/**
 * Runs one sketch on a DPR-aware canvas that fills its parent. Handles resize,
 * theme, pointer, offscreen pausing and reduced motion so sketches only draw.
 */
export function SketchCanvas({
  sketch,
  className,
}: {
  sketch: Sketch;
  className?: string;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const themeRef = useRef<ReturnType<typeof readPalette> | null>(null);
  const { resolvedTheme } = useTheme();

  useEffect(() => {
    // Re-read tokens after next-themes has flipped the class.
    themeRef.current = readPalette();
  }, [resolvedTheme]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    themeRef.current ??= readPalette();

    const draw = sketch.setup();
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const pointer = { x: -1e4, y: -1e4, inside: false };
    let w = 1;
    let h = 1;
    let visible = true;
    let raf = 0;
    let t = 0;
    let last = performance.now();

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio, 2);
      w = canvas.clientWidth || 1;
      h = canvas.clientHeight || 1;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    const frame = (dt: number) => {
      const theme = themeRef.current!;
      ctx.clearRect(0, 0, w, h);
      ctx.save();
      const f: Frame = { ctx, w, h, t, dt, pointer, ...theme };
      draw(f);
      ctx.restore();
    };
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      // The first rAF timestamp can predate `last`, so floor at 0 or t goes negative.
      const dt = Math.min(Math.max(0, (now - last) / 1000), 1 / 20);
      last = now;
      if (!visible) return;
      t += dt;
      frame(dt);
    };

    const ro = new ResizeObserver(resize);
    ro.observe(canvas);
    resize();
    const io = new IntersectionObserver(([e]) => (visible = e.isIntersecting));
    io.observe(canvas);

    const onMove = (e: PointerEvent) => {
      const r = canvas.getBoundingClientRect();
      pointer.x = e.clientX - r.left;
      pointer.y = e.clientY - r.top;
      pointer.inside = true;
    };
    const onLeave = () => (pointer.inside = false);
    canvas.addEventListener("pointermove", onMove);
    canvas.addEventListener("pointerleave", onLeave);

    if (reduce) {
      // ponytail: settle the simulation off-screen, then hold one still frame.
      // Redraws on theme change only via remount; fine for a sandbox.
      for (let i = 0; i < REDUCED_MOTION_FRAMES; i++) {
        t += 1 / 60;
        frame(1 / 60);
      }
    } else {
      raf = requestAnimationFrame(tick);
    }

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      canvas.removeEventListener("pointermove", onMove);
      canvas.removeEventListener("pointerleave", onLeave);
    };
  }, [sketch]);

  return <canvas ref={canvasRef} className={cn("block size-full", className)} />;
}
