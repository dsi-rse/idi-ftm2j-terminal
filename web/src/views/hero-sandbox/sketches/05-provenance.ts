import { alpha, branch, caps, clamp, type Exhibit, fit, type Frame, makeExhibit, REGISTRANTS, rng, type Sketch } from "../kit";

const SEG = 2.4; // seconds per source
const DRAW = 0.6; // thread draw-in
const HOLD = 3;

/** TRBC labels, parallel to REGISTRANTS. */
const INDUSTRIES = [
  "Oil & Gas Exploration and Production",
  "Copper Mining",
  "Agricultural Products",
  "Integrated Oil & Gas",
  "Diversified Mining",
  "Forest & Wood Products",
] as const;
const HOLDERS = [
  "Calder Asset Management",
  "Halcyon Pension Fund",
  "Westmark Capital",
  "Orrery Global Funds",
  "Ironbridge Investors",
  "Lakemont Trust",
] as const;
const INSTRUMENTS = [
  ["revolving credit facility", "Active"],
  ["5.875% senior notes due 2031", "Active"],
  ["term loan agreement", "Announced"],
  ["delayed-draw term loan", "Active - likely"],
] as const;

/** The five kinds of document a company page is built from, in the order the page reads. */
const SOURCES = [
  { label: "LSEG PermID", about: "Identity, industry, listing" },
  { label: "SEC 10-K", about: "Cover page and financials" },
  { label: "SEC 10-K Exhibit 21", about: "Subsidiaries of the registrant" },
  { label: "SEC Form 13-F", about: "Institutional holdings" },
  { label: "SEC 8-K Item 1.01", about: "Debt, via the Commercial Debt Tracker" },
] as const;
const CYCLE = SOURCES.length * SEG + HOLD;

type Box = { x: number; y: number; w: number; h: number };
type Field = Box & { src: number; draw: (on: boolean) => void };

const inside = (b: Box, x: number, y: number) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h;

export const sketch: Sketch = {
  name: "Where every value comes from",
  note: "A medley of the company page in miniature (header, facts, tree, shareholders, debt), with each value threaded back to the filing or record it was read from, one source at a time; point at a value or a source to hold it.",
  setup: () => {
    let cycle = -1;
    let ex: Exhibit;
    let money: [string, string] = ["", ""];
    let holders: [string, string][] = [];
    let debt: (typeof INSTRUMENTS)[number][] = [];

    return (f: Frame) => {
      const { ctx, w, h, t, c, pointer, sans, mono } = f;
      const n = Math.floor(t / CYCLE);
      if (n !== cycle) {
        cycle = n;
        ex = makeExhibit(80 + n, 60 + ((n * 53) % 200));
        const r = rng(500 + n);
        const amt = (lo: number, hi: number, unit: string) => `$${(lo + r() * (hi - lo)).toFixed(1)}${unit}`;
        money = [amt(3, 30, "B"), amt(1, 9, "B")];
        holders = [...HOLDERS]
          .sort(() => r() - 0.5)
          .slice(0, 3)
          .map((name, i) => [name, amt(500 - i * 140, 620 - i * 140, "M")]);
        debt = [...INSTRUMENTS].sort(() => r() - 0.5).slice(0, 2);
      }
      const lt = t - n * CYCLE;
      const fade = Math.min(clamp(lt / 0.4), clamp((CYCLE - lt) / 0.6));
      const seg = Math.floor(lt / SEG); // ≥ SOURCES.length during the hold
      const st = lt - seg * SEG;

      const fs = clamp(w / 40, 8.5, 13);
      const pad = fs * 1.1;
      const p = fs * 0.8;
      const gap = fs * 0.8;
      const rx = w * 0.42;
      const rr = w - pad;
      const rw = rr - rx;
      const row = fs * 1.6;
      const panelH = [fs * 4.6, fs * 3.8, p * 2 + fs * 1.6 + row * 3, p * 2 + fs * 1.6 + row * 3, p * 2 + fs * 1.6 + row * 2];
      const totalH = panelH.reduce((a, b) => a + b, 0) + gap * (panelH.length - 1) + fs * 3;
      let y = Math.max(pad, (h - totalH) / 2);

      ctx.textBaseline = "middle";
      ctx.textAlign = "left";
      const fields: Field[] = [];
      const panels: Box[] = [];
      // `max` defaults to the room left of the panel edge, so right-aligned text must pass its own.
      const text = (s: string, x: number, ty: number, font: string, color: string, max = rr - p - x) => {
        ctx.font = font;
        ctx.fillStyle = color;
        ctx.fillText(fit(ctx, s, max), x, ty);
      };
      const field = (src: number, b: Box, draw: (on: boolean) => void) => fields.push({ ...b, src, draw });
      const disp = (k = 1) => `600 ${fs * k}px ${sans}`;
      const cap = (k = 0.9) => `${fs * k}px ${sans}`;
      const fig = (k = 1) => `${fs * k}px ${mono}`;
      const x0 = rx + p;
      const inner = rw - 2 * p;

      // Header: name, ticker chip, PermID, industry — the LSEG record.
      panels.push({ x: rx, y, w: rw, h: panelH[0] });
      const fy = y + p + fs * 0.6;
      field(0, { x: x0, y: fy - fs * 0.7, w: inner, h: fs * 1.4 }, (on) =>
        text(ex.registrant.name, x0, fy, disp(1.15), on ? c.primary : c.fg),
      );
      const hy = fy + fs * 1.6;
      ctx.font = fig(0.85);
      const chipW = ctx.measureText(ex.registrant.ticker).width + fs * 0.8;
      field(0, { x: x0, y: hy - fs * 0.6, w: inner, h: fs * 1.2 }, (on) => {
        ctx.strokeStyle = on ? c.primary : alpha(c.muted, 0.6);
        ctx.beginPath();
        ctx.roundRect(x0 + 0.5, hy - fs * 0.6, chipW, fs * 1.2, 2);
        ctx.stroke();
        text(ex.registrant.ticker, x0 + fs * 0.4, hy, fig(0.85), on ? c.primary : c.fg);
        const ix = x0 + chipW + fs * 0.8;
        text("PermID", ix, hy, cap(), c.muted);
        text(ex.permId, ix + ctx.measureText("PermID ").width, hy, fig(0.9), on ? c.primary : c.fg);
      });
      const iy = hy + fs * 1.4;
      field(0, { x: x0, y: iy - fs * 0.6, w: inner, h: fs * 1.2 }, (on) =>
        text(INDUSTRIES[REGISTRANTS.indexOf(ex.registrant)], x0, iy, cap(), on ? c.primary : c.muted),
      );
      y += panelH[0] + gap;

      // Facts, as the header's row labels them: two from the 10-K, one from LSEG.
      panels.push({ x: rx, y, w: rw, h: panelH[1] });
      const facts = [
        [1, "Revenue", money[0]],
        [1, "Public Float", money[1]],
        [0, "Headquarters", ex.registrant.city],
      ] as const;
      const cell = inner / 3;
      facts.forEach(([src, label, value], i) => {
        const cx = x0 + i * cell;
        const ly = y + p + fs * 0.5;
        field(src, { x: cx, y: ly - fs * 0.6, w: cell - fs * 0.4, h: fs * 2.8 }, (on) => {
          caps(f, label, cx, ly, fs * 0.66, on ? c.primary : c.muted);
          text(value, cx, ly + fs * 1.5, src ? fig(1.15) : disp(0.95), on ? c.primary : c.fg, cell - fs * 0.6);
        });
      });
      y += panelH[1] + gap;

      // Three cards, each a section of the page with a few of its rows.
      const card = (src: number, title: string, count: string, rows: ((ry: number, on: boolean) => void)[]) => {
        const ph = p * 2 + fs * 1.6 + row * rows.length;
        panels.push({ x: rx, y, w: rw, h: ph });
        const ty = y + p + fs * 0.5;
        text(title, x0, ty, disp(0.95), c.fg);
        ctx.font = disp(0.95);
        text(count, x0 + ctx.measureText(title).width + fs * 0.6, ty, cap(0.82), c.muted);
        rows.forEach((draw, i) => {
          const ry = ty + fs * 1.4 + i * row;
          field(src, { x: x0 - fs * 0.3, y: ry - row / 2, w: inner + fs * 0.6, h: row }, (on) => draw(ry, on));
        });
        y += ph + gap;
      };
      const jurW = inner * 0.34;
      card(
        2,
        "Corporate Tree",
        `${ex.subsidiaries.length} subsidiaries`,
        ex.subsidiaries.slice(0, 3).map((s) => (ry: number, on: boolean) => {
          ctx.strokeStyle = c.muted;
          branch(ctx, x0 + fs * 1.3, ry, fs * 0.9);
          text(s.name, x0 + fs * 1.8, ry, disp(0.88), on ? c.primary : c.fg, inner - jurW - fs * 2.4);
          ctx.textAlign = "right";
          text(s.jurisdiction.label, x0 + inner, ry, cap(0.82), on ? c.primary : c.muted, jurW);
          ctx.textAlign = "left";
        }),
      );
      card(
        3,
        "Shareholders",
        "13-F holdings",
        holders.map(([name, value]) => (ry: number, on: boolean) => {
          text(name, x0, ry, cap(0.88), on ? c.primary : c.fg, inner * 0.68);
          ctx.textAlign = "right";
          text(value, x0 + inner, ry, fig(0.88), on ? c.primary : c.fg, inner * 0.3);
          ctx.textAlign = "left";
        }),
      );
      card(
        4,
        "Commercial Debt",
        "2 instruments",
        debt.map(([name, status]) => (ry: number, on: boolean) => {
          text(name, x0, ry, cap(0.88), on ? c.primary : c.fg, inner * 0.62);
          ctx.textAlign = "right";
          text(status, x0 + inner, ry, cap(0.82), on ? c.primary : c.muted, inner * 0.36);
          ctx.textAlign = "left";
        }),
      );

      // Source tiles, each level with the values it fed.
      const tw = rx - pad - fs * 3.4;
      const th = fs * 3.1;
      const tiles: Box[] = [];
      SOURCES.forEach((_, i) => {
        const mine = fields.filter((fl) => fl.src === i);
        const mid = mine.reduce((a, fl) => a + fl.y + fl.h / 2, 0) / mine.length;
        const prev = tiles[i - 1];
        tiles.push({ x: pad, y: Math.max(mid - th / 2, prev ? prev.y + prev.h + fs * 0.5 : pad), w: tw, h: th });
      });

      // Which source is lit: the pointer's, else the cycle's; none during the hold.
      let hover = -1;
      if (pointer.inside) {
        hover = tiles.findIndex((b) => inside(b, pointer.x, pointer.y));
        if (hover < 0) hover = fields.find((fl) => inside(fl, pointer.x, pointer.y))?.src ?? -1;
      }
      const active = hover >= 0 ? hover : seg < SOURCES.length ? seg : -1;
      const drawIn = hover >= 0 ? 1 : clamp(st / DRAW);

      ctx.globalAlpha = fade;
      for (const b of panels) {
        ctx.fillStyle = alpha(c.fg, c.dark ? 0.03 : 0.02);
        ctx.strokeStyle = alpha(c.muted, 0.28);
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.roundRect(b.x + 0.5, b.y + 0.5, b.w - 1, b.h - 1, 6);
        ctx.fill();
        ctx.stroke();
      }

      // Threads first, so values sit on top of them.
      fields.forEach((fl) => {
        const seen = hover < 0 && (fl.src < seg || seg >= SOURCES.length);
        const on = fl.src === active;
        if (!on && !seen) return;
        const tb = tiles[fl.src];
        const x1 = tb.x + tb.w;
        const y1 = tb.y + tb.h / 2;
        const x2 = rx; // the card's edge, so a thread never crosses a value; the highlight says which
        const y2 = fl.y + fl.h / 2;
        const dx = (x2 - x1) * 0.5;
        const u = on ? drawIn : 1;
        ctx.strokeStyle = on ? c.primary : alpha(c.primary, seg >= SOURCES.length ? 0.4 : 0.16);
        ctx.lineWidth = on ? 1.4 : 1;
        // Sample the cubic so it can draw in from the source end.
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        let ex2 = x1;
        let ey2 = y1;
        for (let k = 1; k <= 24; k++) {
          const v = (k / 24) * u;
          const a = (1 - v) ** 3;
          const b = 3 * (1 - v) ** 2 * v;
          const cc = 3 * (1 - v) * v * v;
          const d = v ** 3;
          ex2 = a * x1 + b * (x1 + dx) + cc * (x2 - dx) + d * x2;
          ey2 = a * y1 + b * y1 + cc * y2 + d * y2;
          ctx.lineTo(ex2, ey2);
        }
        ctx.stroke();
        if (on) {
          ctx.fillStyle = c.primary;
          ctx.beginPath();
          ctx.arc(ex2, ey2, fs * 0.18, 0, Math.PI * 2);
          ctx.fill();
        }
      });

      fields.forEach((fl) => {
        const on = fl.src === active && drawIn >= 1;
        if (on) {
          ctx.fillStyle = alpha(c.primary, 0.12);
          ctx.beginPath();
          ctx.roundRect(fl.x - fs * 0.25, fl.y, fl.w + fs * 0.25, fl.h, 2);
          ctx.fill();
        }
        fl.draw(on);
      });

      tiles.forEach((b, i) => {
        const on = i === active;
        ctx.fillStyle = on ? alpha(c.primary, 0.1) : alpha(c.fg, c.dark ? 0.03 : 0.02);
        ctx.strokeStyle = on ? c.primary : alpha(c.muted, 0.35);
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.roundRect(b.x + 0.5, b.y + 0.5, b.w - 1, b.h - 1, 6);
        ctx.fill();
        ctx.stroke();
        ctx.save();
        ctx.beginPath();
        ctx.rect(b.x, b.y, b.w - fs * 0.4, b.h);
        ctx.clip();
        caps(f, SOURCES[i].label, b.x + p, b.y + b.h * 0.36, fs * 0.68, on ? c.primary : c.fg);
        text(SOURCES[i].about, b.x + p, b.y + b.h * 0.68, cap(0.8), c.muted, b.w - 2 * p);
        ctx.restore();
      });

      // The citation for whatever is lit, worded as the page's source lines word it.
      const cite = [
        `LSEG PermID, retrieved ${ex.retrieved}`,
        `SEC 10-K, filed on ${ex.filed}, retrieved ${ex.retrieved}`,
        `SEC 10-K Exhibit 21, filed on ${ex.filed}, retrieved ${ex.retrieved}`,
        "SEC Form 13-F, three filings for the quarter ended 2026-06-30",
        "SEC 8-K Item 1.01, via the Commercial Debt Tracker",
      ];
      const sy = y + fs * 0.6;
      caps(f, "Source.", pad, sy, fs * 0.72);
      const sx = pad + ctx.measureText("SOURCE.").width + fs * 0.8;
      text(active >= 0 ? cite[active] : "Every value on the page keeps a citation to its document.", sx, sy, cap(0.86), active >= 0 ? c.fg : c.muted, rr - sx);
      ctx.globalAlpha = 1;
    };
  },
};
