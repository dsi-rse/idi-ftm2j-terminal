import {
  alpha,
  clamp,
  easeInOut,
  FINANCIERS,
  lerp,
  PARENTS,
  rng,
  type Sketch,
  ticker,
} from "../kit";

const CYCLE = 5.5; // seconds per portfolio
const MORPH = 1.1; // seconds to re-tile
const INVESTORS = 6;

type Co = { name: string; tick: string; sector: string; extractive: boolean };
type Box = { x: number; y: number; w: number; h: number };
type Portfolio = { investor: string; ids: number[]; pct: number[]; extractive: number };

// Sectors for PARENTS, in order.
const PARENT_SECTORS = [
  "Mining", "Agribusiness", "Mining", "Oil & gas", "Agribusiness",
  "Mining", "Oil & gas", "Agribusiness", "Mining", "Timber",
];
const OTHERS: [string, string][] = [
  ["Lumen Software", "Technology"],
  ["Harbor Retail Group", "Retail"],
  ["Crest Pharmaceuticals", "Health"],
  ["Vale Telecom", "Telecom"],
  ["Juniper Consumer Brands", "Consumer"],
  ["Granite Utilities", "Utilities"],
  ["Wren Logistics", "Transport"],
  ["Zenith Semiconductors", "Technology"],
  ["Ember Insurance", "Financials"],
  ["Mesa Real Estate", "Real estate"],
  ["Onyx Media", "Media"],
  ["Isle Shipping", "Transport"],
];

function build(): { cos: Co[]; folios: Portfolio[] } {
  const r = rng(16);
  const cos: Co[] = [
    ...PARENTS.map((name, i) => ({
      name,
      tick: ticker(r),
      sector: PARENT_SECTORS[i],
      extractive: true,
    })),
    ...OTHERS.map(([name, sector]) => ({ name, tick: ticker(r), sector, extractive: false })),
  ];
  const folios = FINANCIERS.slice(0, INVESTORS).map((investor, k) => {
    const rr = rng(160 + k);
    const order = cos.map((_, i) => i);
    for (let i = order.length - 1; i > 0; i--) {
      const j = Math.floor(rr() * (i + 1));
      [order[i], order[j]] = [order[j], order[i]];
    }
    const ids = order.slice(0, 10 + Math.floor(rr() * 4));
    const raw = ids.map(() => rr() ** 2 * 18 + 1.5);
    const sum = raw.reduce((a, b) => a + b, 0);
    const held = ids
      .map((id, i) => ({ id, p: (raw[i] / sum) * 100 }))
      .sort((a, b) => b.p - a.p);
    return {
      investor,
      ids: held.map((x) => x.id),
      pct: held.map((x) => x.p),
      extractive: held.reduce((a, x) => a + (cos[x.id].extractive ? x.p : 0), 0),
    };
  });
  return { cos, folios };
}

/** Squarified treemap; `vals` sorted descending. Returns one box per value, in order. */
function squarify(vals: number[], box: Box): Box[] {
  let { x, y, w, h } = box;
  const sum = vals.reduce((a, b) => a + b, 0);
  const areas = vals.map((v) => (v / sum) * w * h);
  const out: Box[] = [];
  let i = 0;
  while (i < areas.length) {
    const side = Math.min(w, h);
    const worst = (s: number, mx: number, mn: number) =>
      Math.max((side * side * mx) / (s * s), (s * s) / (side * side * mn));
    let s = areas[i];
    let best = worst(s, s, s);
    let j = i + 1;
    while (j < areas.length) {
      const next = worst(s + areas[j], areas[i], areas[j]);
      if (next > best) break;
      best = next;
      s += areas[j];
      j++;
    }
    const thick = s / side;
    let off = 0;
    for (let k = i; k < j; k++) {
      const len = areas[k] / thick;
      out.push(w >= h ? { x, y: y + off, w: thick, h: len } : { x: x + off, y, w: len, h: thick });
      off += len;
    }
    if (w >= h) {
      x += thick;
      w -= thick;
    } else {
      y += thick;
      h -= thick;
    }
    i = j;
  }
  return out;
}

const shrink = (b: Box, k: number): Box => ({
  x: b.x + (b.w * (1 - k)) / 2,
  y: b.y + (b.h * (1 - k)) / 2,
  w: b.w * k,
  h: b.h * k,
});

export const sketch: Sketch = {
  name: "Portfolio",
  note: "One investor's holdings as a treemap, re-tiling to the next investor every few seconds, with extractive positions lit: who owns the companies behind the projects.",
  setup: () => {
    const { cos, folios } = build();
    const byId = (f: Portfolio, area: Box) => {
      const boxes = squarify(f.pct, area);
      const m: (Box | null)[] = cos.map(() => null);
      const pct: number[] = cos.map(() => 0);
      f.ids.forEach((id, i) => {
        m[id] = boxes[i];
        pct[id] = f.pct[i];
      });
      return { m, pct };
    };

    return ({ ctx, w, h, t, c, mono, sans }) => {
      const s = Math.min(w, h);
      const fs = clamp(s / 44, 6, 12.5);
      const pad = fs * 1.5;
      const top = pad + fs * 3.8;
      const area: Box = { x: pad, y: top, w: w - pad * 2, h: h - top - pad };
      const cyc = Math.floor(t / CYCLE);
      const cur = folios[cyc % folios.length];
      const prev = folios[cyc === 0 ? 0 : (cyc - 1) % folios.length];
      const lt = t - cyc * CYCLE;
      const p = cyc === 0 ? 1 : easeInOut(clamp(lt / MORPH));
      const A = byId(prev, area);
      const B = byId(cur, area);
      const labelA = Math.min(
        cyc === 0 ? clamp(lt / 0.4) : clamp((lt - MORPH) / 0.35),
        clamp((CYCLE - lt) / 0.3),
      );
      const gap = Math.max(1, s * 0.004);

      ctx.lineWidth = 1;
      ctx.textBaseline = "top";
      cos.forEach((co, id) => {
        const a = A.m[id];
        const b = B.m[id];
        if (!a && !b) return;
        const box =
          a && b
            ? { x: lerp(a.x, b.x, p), y: lerp(a.y, b.y, p), w: lerp(a.w, b.w, p), h: lerp(a.h, b.h, p) }
            : b
              ? shrink(b, p)
              : shrink(a!, 1 - p);
        const bw = box.w - gap;
        const bh = box.h - gap;
        if (bw < 1 || bh < 1) return;
        const bx = box.x + gap / 2;
        const by = box.y + gap / 2;
        const weight = lerp(A.pct[id], B.pct[id], p);

        ctx.fillStyle = co.extractive
          ? alpha(c.primary, (c.dark ? 0.14 : 0.1) + clamp(weight / 25) * 0.2)
          : alpha(c.muted, 0.06);
        ctx.strokeStyle = co.extractive ? alpha(c.primary, 0.85) : alpha(c.muted, 0.45);
        ctx.beginPath();
        ctx.roundRect(bx, by, bw, bh, 2);
        ctx.fill();
        ctx.stroke();

        if (!b || labelA <= 0) return;
        ctx.font = `${fs}px ${mono}`;
        const tw = ctx.measureText(co.tick).width;
        const ip = fs * 0.5;
        if (bw < tw + ip * 2 || bh < fs * 2.6) return;
        ctx.globalAlpha = labelA;
        ctx.fillStyle = co.extractive ? c.fg : alpha(c.fg, 0.8);
        ctx.fillText(co.tick, bx + ip, by + ip);
        ctx.fillStyle = co.extractive ? c.primary : c.muted;
        ctx.fillText(`${B.pct[id].toFixed(1)}%`, bx + ip, by + ip + fs * 1.3);
        if (bh > fs * 5 && bw > fs * 8) {
          ctx.font = `${fs * 0.8}px ${sans}`;
          ctx.letterSpacing = "0.08em";
          ctx.fillStyle = c.muted;
          ctx.fillText(co.sector.toUpperCase(), bx + ip, by + bh - ip - fs * 0.9);
          ctx.letterSpacing = "0px";
        }
        ctx.globalAlpha = 1;
      });

      // Header: whose portfolio, and how much of it is extractive.
      ctx.textBaseline = "middle";
      ctx.textAlign = "left";
      ctx.font = `${fs * 0.85}px ${sans}`;
      ctx.letterSpacing = "0.08em";
      ctx.fillStyle = c.muted;
      ctx.fillText("PORTFOLIO", pad, pad + fs * 0.5);
      ctx.textAlign = "right";
      ctx.fillText("EXTRACTIVE", w - pad, pad + fs * 0.5);
      ctx.letterSpacing = "0px";

      ctx.globalAlpha = cyc === 0 ? 1 : clamp(lt / 0.5);
      ctx.textAlign = "left";
      ctx.font = `600 ${fs * 1.3}px ${sans}`;
      ctx.fillStyle = c.fg;
      ctx.fillText(cur.investor, pad, pad + fs * 2.3);
      ctx.globalAlpha = 1;
      ctx.textAlign = "right";
      ctx.font = `${fs * 1.3}px ${mono}`;
      ctx.fillStyle = c.primary;
      ctx.fillText(`${lerp(prev.extractive, cur.extractive, p).toFixed(1)}%`, w - pad, pad + fs * 2.3);
      ctx.textAlign = "left";
    };
  },
};
