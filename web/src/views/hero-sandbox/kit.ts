// Shared toolkit for the hero sketches: the frame contract, color/number
// helpers, and a small fictional corpus so every sketch tells the same story.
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
export const smooth = (t: number) => t * t * (3 - 2 * t);
export const easeInOut = (t: number) =>
  t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
export const pick = <T>(r: () => number, xs: readonly T[]): T =>
  xs[Math.floor(r() * xs.length)];

/** 2D value noise in [0, 1]. Cheap and smooth enough for fields and terrain. */
export function noise2(x: number, y: number): number {
  const hash = (i: number, j: number) => {
    const s = Math.sin(i * 127.1 + j * 311.7) * 43758.5453;
    return s - Math.floor(s);
  };
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const u = smooth(x - xi);
  const v = smooth(y - yi);
  return lerp(
    lerp(hash(xi, yi), hash(xi + 1, yi), u),
    lerp(hash(xi, yi + 1), hash(xi + 1, yi + 1), u),
    v,
  );
}

// ---- Fictional corpus -------------------------------------------------------

export const PARENTS = [
  "Northgate Resources plc",
  "Meridian Agri Holdings",
  "Cordillera Copper S.A.",
  "Tasman Basin Energy",
  "Halvard Plantations Bhd",
  "Serrano Mining Corp.",
  "Kestrel Petroleum",
  "Ouro Verde Agro",
  "Basalt Minerals Ltd",
  "Pacifica Timber Group",
] as const;

export const FINANCIERS = [
  "Ardent Bank",
  "Calder Asset Management",
  "Halcyon Pension Fund",
  "Westmark Capital",
  "Ironbridge Investors",
  "Selwyn & Co.",
  "Lakemont Trust",
  "Orrery Global Funds",
] as const;

export const JURISDICTIONS = [
  { name: "Cayman Islands", suffix: "Ltd" },
  { name: "Delaware", suffix: "LLC" },
  { name: "Netherlands", suffix: "B.V." },
  { name: "Luxembourg", suffix: "S.à r.l." },
  { name: "Mauritius", suffix: "Holdings" },
  { name: "Singapore", suffix: "Pte. Ltd." },
  { name: "Jersey", suffix: "Ltd" },
  { name: "British Virgin Islands", suffix: "Inc." },
  { name: "Bermuda", suffix: "Ltd" },
  { name: "Switzerland", suffix: "AG" },
  { name: "Hong Kong", suffix: "Ltd" },
  { name: "Cyprus", suffix: "Ltd" },
] as const;

const STEMS = [
  "Andes", "Basin", "Crest", "Delta", "Ember", "Ferro", "Granite", "Harbor",
  "Isle", "Juniper", "Keel", "Lumen", "Mesa", "Nadir", "Onyx", "Pampas",
  "Quarry", "Ridge", "Sable", "Terra", "Umber", "Vale", "Wren", "Zenith",
] as const;

/** Projects with a location, for sketches that land the money somewhere. */
export const PROJECTS = [
  { kind: "Copper mine", country: "Peru", lat: -14.1, lng: -72.3 },
  { kind: "Palm oil concession", country: "Indonesia", lat: 0.5, lng: 113.9 },
  { kind: "Coal power plant", country: "Vietnam", lat: 20.9, lng: 106.6 },
  { kind: "Gas pipeline", country: "Mozambique", lat: -12.9, lng: 40.4 },
  { kind: "Soy plantation", country: "Brazil", lat: -12.6, lng: -55.7 },
  { kind: "Lithium brine", country: "Argentina", lat: -24.2, lng: -66.6 },
  { kind: "Gold mine", country: "Ghana", lat: 6.2, lng: -1.9 },
  { kind: "Hydro dam", country: "Laos", lat: 18.1, lng: 102.3 },
  { kind: "Cattle ranching", country: "Paraguay", lat: -21.4, lng: -60.0 },
  { kind: "Nickel smelter", country: "Philippines", lat: 9.6, lng: 125.6 },
  { kind: "Oil field", country: "Ecuador", lat: -0.9, lng: -76.1 },
  { kind: "Cobalt mine", country: "DR Congo", lat: -10.7, lng: 25.5 },
] as const;

/** Where the capital sits. */
export const CENTERS = [
  { name: "London", lat: 51.5, lng: -0.1 },
  { name: "New York", lat: 40.7, lng: -74.0 },
  { name: "Zurich", lat: 47.4, lng: 8.5 },
  { name: "Singapore", lat: 1.3, lng: 103.8 },
  { name: "Tokyo", lat: 35.7, lng: 139.7 },
  { name: "Toronto", lat: 43.7, lng: -79.4 },
  { name: "Hong Kong", lat: 22.3, lng: 114.2 },
  { name: "Amsterdam", lat: 52.4, lng: 4.9 },
] as const;

export const SECTORS = [
  "Banks", "Asset managers", "Pension funds", "Insurers",
  "Mining", "Oil & gas", "Agribusiness", "Utilities",
] as const;

export function entityName(r: () => number): string {
  const j = pick(r, JURISDICTIONS);
  return `${pick(r, STEMS)} ${pick(r, ["Holdings", "Resources", "Capital", "Ventures", "Investments", "Operations"])} ${j.suffix}`;
}

export const permId = (r: () => number) =>
  `4295${Math.floor(r() * 1e6).toString().padStart(6, "0")}`;
export const ticker = (r: () => number) =>
  Array.from({ length: 3 + Math.floor(r() * 2) }, () =>
    String.fromCharCode(65 + Math.floor(r() * 26)),
  ).join("");

export type Entity = {
  name: string;
  jurisdiction: string;
  /** Percent held by the parent. */
  stake: number;
  children: Entity[];
};

/** A plausible corporate tree: a parent, holding layers, operating companies. */
export function makeTree(seed: number, depth = 3, breadth = 3): Entity {
  const r = rng(seed);
  const grow = (d: number): Entity[] =>
    d === 0
      ? []
      : Array.from({ length: 1 + Math.floor(r() * breadth) }, () => {
        const j = pick(r, JURISDICTIONS);
        return {
          name: entityName(r),
          jurisdiction: j.name,
          stake: r() < 0.6 ? 100 : Math.round(51 + r() * 49),
          children: grow(d - 1),
        };
      });
  return {
    name: pick(r, PARENTS),
    jurisdiction: "Parent",
    stake: 100,
    children: grow(depth),
  };
}

/** Equirectangular projection of (lat, lng) into a w×h box. */
export const project = (lat: number, lng: number, w: number, h: number) => ({
  x: ((lng + 180) / 360) * w,
  y: ((90 - lat) / 180) * h,
});
