// Shared toolkit for the hero sketches: the frame contract, color/number
// helpers, and a small fictional Exhibit 21 corpus so every sketch tells the same story.
// Names are invented on purpose — a decorative animation should never imply
// a real company is tied to a real project.

export type Palette = {
  bg: string;
  fg: string;
  muted: string;
  primary: string;
  /** The other brand hue: teal in dark mode, gold in light mode. Use sparingly. */
  secondary: string;
  dark: boolean;
};

export type Frame = {
  ctx: CanvasRenderingContext2D;
  /** Canvas size in CSS pixels. */
  w: number;
  h: number;
  /** Seconds since mount; `dt` is the step since the last frame (capped). */
  t: number;
  dt: number;
  /** Pointer in CSS pixels; `inside` is false when it has left the canvas. */
  pointer: { x: number; y: number; inside: boolean };
  c: Palette;
  /** CSS font-family strings for Datatype (figures) and DM Sans (words). */
  mono: string;
  sans: string;
};

export type Sketch = {
  name: string;
  /** One line: the idea, and why it fits the page. */
  note: string;
  /** Runs once per mount; returns the per-frame draw. State lives in the closure. */
  setup: () => (f: Frame) => void;
};

/** `#rrggbb` (or `#rgb`) token value → `rgba()` at the given opacity. */
export function alpha(hex: string, a: number): string {
  let h = hex.trim().replace("#", "");
  if (h.length === 3) h = [...h].map((ch) => ch + ch).join("");
  const n = parseInt(h, 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

/** Seeded PRNG (mulberry32) so a sketch looks the same on every load. */
export function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let x = Math.imul(s ^ (s >>> 15), 1 | s);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const clamp = (x: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, x));
export const easeInOut = (t: number) =>
  t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
export const pick = <T>(r: () => number, xs: readonly T[]): T =>
  xs[Math.floor(r() * xs.length)];


/** Shortens `s` with an ellipsis until it fits `max` pixels in the current font. */
export function fit(ctx: CanvasRenderingContext2D, s: string, max: number): string {
  if (ctx.measureText(s).width <= max) return s;
  while (s.length > 1 && ctx.measureText(`${s}…`).width > max) s = s.slice(0, -1);
  return `${s}…`;
}

/** The `type-label` voice: small, uppercase, letter-spaced, muted unless told otherwise. */
export function caps(f: Frame, text: string, x: number, y: number, size: number, color = f.c.muted) {
  const { ctx } = f;
  ctx.font = `${size}px ${f.sans}`;
  ctx.letterSpacing = "0.08em";
  ctx.fillStyle = color;
  ctx.fillText(text.toUpperCase(), x, y);
  ctx.letterSpacing = "0px";
}

/** The site's TreeBranchIcon (`M4.5 0v8.5H24` in a 24×16 box), drawn `fs * 1.5` wide ending at x. */
export function branch(ctx: CanvasRenderingContext2D, x: number, y: number, fs: number) {
  const k = (fs * 1.5) / 24;
  const left = x - 24 * k;
  ctx.beginPath();
  ctx.moveTo(left + 4.5 * k, y - 8.5 * k);
  ctx.lineTo(left + 4.5 * k, y);
  ctx.lineTo(x, y);
  ctx.stroke();
}

// ---- Fictional Exhibit 21 corpus -------------------------------------------
// Shaped like the real data: a flat list of subsidiaries, each with its
// jurisdiction of incorporation exactly as filed ("Delaware" and "DE" both
// occur), no ownership percentages, and Delaware far ahead of everything else.

export type Jurisdiction = {
  /** As filed, verbatim. */
  label: string;
  lat: number;
  lng: number;
  /** Relative frequency in an exhibit. */
  w: number;
  suffixes: readonly string[];
};

const US = ["LLC", "Inc.", "L.P.", "LLC", "Corporation"] as const;

const JURISDICTIONS: readonly Jurisdiction[] = [
  { label: "Delaware", lat: 39.0, lng: -75.5, w: 34, suffixes: US },
  { label: "DE", lat: 39.0, lng: -75.5, w: 3, suffixes: US },
  { label: "Texas", lat: 31.0, lng: -99.0, w: 6, suffixes: US },
  { label: "Oklahoma", lat: 35.5, lng: -97.5, w: 2, suffixes: US },
  { label: "Nevada", lat: 39.5, lng: -116.9, w: 2, suffixes: US },
  { label: "Colorado", lat: 39.0, lng: -105.5, w: 2, suffixes: US },
  { label: "Alberta", lat: 53.9, lng: -116.6, w: 2, suffixes: ["ULC", "Ltd."] },
  { label: "Canada", lat: 45.4, lng: -75.7, w: 2, suffixes: ["Ltd.", "Inc."] },
  { label: "Mexico", lat: 19.4, lng: -99.1, w: 2, suffixes: ["S. de R.L. de C.V.", "S.A. de C.V."] },
  { label: "Brazil", lat: -15.8, lng: -47.9, w: 2, suffixes: ["Ltda.", "S.A."] },
  { label: "Chile", lat: -33.4, lng: -70.6, w: 1, suffixes: ["SpA", "S.A."] },
  { label: "Peru", lat: -12.0, lng: -77.0, w: 1, suffixes: ["S.A.C.", "S.A."] },
  { label: "England and Wales", lat: 52.5, lng: -1.5, w: 3, suffixes: ["Limited"] },
  { label: "United Kingdom", lat: 54.0, lng: -2.5, w: 2, suffixes: ["Limited", "Ltd"] },
  { label: "Ireland", lat: 53.3, lng: -6.3, w: 2, suffixes: ["Limited", "DAC"] },
  { label: "Netherlands", lat: 52.4, lng: 4.9, w: 3, suffixes: ["B.V."] },
  { label: "The Netherlands", lat: 52.4, lng: 4.9, w: 1, suffixes: ["B.V.", "C.V."] },
  { label: "Luxembourg", lat: 49.6, lng: 6.1, w: 3, suffixes: ["S.à r.l."] },
  { label: "Switzerland", lat: 47.4, lng: 8.5, w: 1, suffixes: ["AG", "GmbH"] },
  { label: "Cayman Islands", lat: 19.3, lng: -81.4, w: 3, suffixes: ["Ltd.", "Holdings Ltd."] },
  { label: "Bermuda", lat: 32.3, lng: -64.8, w: 2, suffixes: ["Ltd."] },
  { label: "British Virgin Islands", lat: 18.4, lng: -64.6, w: 1, suffixes: ["Ltd.", "Inc."] },
  { label: "Mauritius", lat: -20.2, lng: 57.5, w: 1, suffixes: ["Ltd"] },
  { label: "Singapore", lat: 1.3, lng: 103.8, w: 2, suffixes: ["Pte. Ltd."] },
  { label: "Hong Kong", lat: 22.3, lng: 114.2, w: 1, suffixes: ["Limited"] },
  { label: "China", lat: 31.2, lng: 121.5, w: 1, suffixes: ["Co., Ltd."] },
  { label: "India", lat: 19.0, lng: 72.8, w: 1, suffixes: ["Private Limited"] },
  { label: "Australia", lat: -31.9, lng: 115.9, w: 2, suffixes: ["Pty Ltd"] },
];

export type Registrant = {
  name: string;
  /** The stem its subsidiaries tend to reuse. */
  stem: string;
  ticker: string;
  city: string;
  lat: number;
  lng: number;
};

export const REGISTRANTS: readonly Registrant[] = [
  { name: "Northgate Resources, Inc.", stem: "Northgate", ticker: "NGR", city: "Houston", lat: 29.8, lng: -95.4 },
  { name: "Cordillera Copper Corporation", stem: "Cordillera", ticker: "CDLR", city: "Denver", lat: 39.7, lng: -105.0 },
  { name: "Meridian Agri Holdings, Inc.", stem: "Meridian", ticker: "MAGH", city: "Chicago", lat: 41.9, lng: -87.6 },
  { name: "Kestrel Petroleum Company", stem: "Kestrel", ticker: "KPC", city: "Oklahoma City", lat: 35.5, lng: -97.5 },
  { name: "Basalt Minerals Corp.", stem: "Basalt", ticker: "BSLT", city: "Phoenix", lat: 33.4, lng: -112.1 },
  { name: "Pacifica Timber Group, Inc.", stem: "Pacifica", ticker: "PTG", city: "Seattle", lat: 47.6, lng: -122.3 },
];

const STEMS = [
  "Andes", "Basin", "Crest", "Delta", "Ember", "Ferro", "Granite", "Harbor",
  "Isle", "Juniper", "Keel", "Lumen", "Mesa", "Nadir", "Onyx", "Pampas",
  "Quarry", "Ridge", "Sable", "Terra", "Umber", "Vale", "Wren", "Zenith",
] as const;

const KINDS = [
  "Holdings", "Resources", "Operating", "Midstream", "Finance", "Exploration",
  "Marketing", "Services", "Land", "International", "Investments", "Royalty",
] as const;

export type Subsidiary = { name: string; jurisdiction: Jurisdiction };

export type Exhibit = {
  registrant: Registrant;
  permId: string;
  cik: string;
  subsidiaries: Subsidiary[];
  /** ISO dates, as the site's source line gives them. */
  filed: string;
  retrieved: string;
};

const TOTAL_W = JURISDICTIONS.reduce((s, j) => s + j.w, 0);

function jurisdiction(r: () => number): Jurisdiction {
  let x = r() * TOTAL_W;
  for (const j of JURISDICTIONS) if ((x -= j.w) < 0) return j;
  return JURISDICTIONS[0];
}

/** One registrant's Exhibit 21: `n` subsidiaries in filed (not sorted) order. */
export function makeExhibit(seed: number, n: number): Exhibit {
  const r = rng(seed);
  const registrant = REGISTRANTS[seed % REGISTRANTS.length];
  const seen = new Set<string>();
  const subsidiaries: Subsidiary[] = [];
  while (subsidiaries.length < n) {
    const j = jurisdiction(r);
    const stem = r() < 0.55 ? registrant.stem : pick(r, STEMS);
    const name = `${stem} ${pick(r, KINDS)} ${pick(r, j.suffixes)}`;
    // ponytail: ~1,200 distinct names exist, so this terminates for any n the sketches use.
    if (seen.has(name)) continue;
    seen.add(name);
    subsidiaries.push({ name, jurisdiction: j });
  }
  const day = (lo: number, span: number) => String(lo + Math.floor(r() * span)).padStart(2, "0");
  return {
    registrant,
    permId: `4295${Math.floor(r() * 1e6).toString().padStart(6, "0")}`,
    cik: String(1000000 + Math.floor(r() * 900000)).padStart(10, "0"),
    subsidiaries,
    filed: `2026-02-${day(10, 18)}`,
    retrieved: `2026-08-${day(1, 9)}`,
  };
}

/** Subsidiaries whose name or jurisdiction contains `q`, case-insensitively, as the site's filter does. */
export function matches(s: Subsidiary, q: string): boolean {
  const needle = q.trim().toLowerCase();
  return !needle || s.name.toLowerCase().includes(needle) || s.jurisdiction.label.toLowerCase().includes(needle);
}

/**
 * A query worth typing into the filter: the start of a non-US jurisdiction
 * that a handful of rows share, so the list visibly narrows without emptying.
 */
export function filterQuery(e: Exhibit): string {
  const counts = new Map<Jurisdiction, number>();
  for (const s of e.subsidiaries) counts.set(s.jurisdiction, (counts.get(s.jurisdiction) ?? 0) + 1);
  const foreign = [...counts].filter(([j]) => j.suffixes !== US);
  foreign.sort((a, b) => b[1] - a[1]);
  const label = (foreign[0]?.[0] ?? JURISDICTIONS.find((j) => j.suffixes !== US)!).label;
  return label.split(" ")[0].slice(0, 7);
}
