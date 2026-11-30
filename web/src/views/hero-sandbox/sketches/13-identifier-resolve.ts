import { alpha, clamp, entityName, PARENTS, permId, pick, rng, type Sketch, ticker } from "../kit";

const POOL = 48; // records cycled through the rows
const CHAR = 0.018; // seconds per character as a row resolves
const FOCUS_EVERY = 3.2; // seconds between "search hits"
const DIGITS = "0123456789";
const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
const ALNUM = LETTERS + DIGITS;

const FIELDS = [
  { label: "PERMID", set: DIGITS, len: 10 },
  { label: "TICKER", set: LETTERS, len: 4 },
  { label: "ISIN", set: ALNUM, len: 12 },
  { label: "LEI", set: ALNUM, len: 20 },
] as const;

type Rec = { name: string; fields: string[] };
type Row = { rec: number; start: number };

function makeRecords(): Rec[] {
  const r = rng(13);
  const chars = (set: string, n: number) =>
    Array.from({ length: n }, () => set[Math.floor(r() * set.length)]).join("");
  return Array.from({ length: POOL }, (_, i) => ({
    name: i % 4 === 0 ? PARENTS[(i / 4) % PARENTS.length] : entityName(r),
    fields: [
      permId(r),
      ticker(r).padEnd(4, " "),
      pick(r, ["US", "GB", "CA", "AU", "BR", "NL", "CH", "SG", "ZA", "JP"]) +
        chars(ALNUM, 9) +
        chars(DIGITS, 1),
      chars(ALNUM, 4) + "00" + chars(ALNUM, 12) + chars(DIGITS, 2),
    ],
  }));
}

/** Stable pseudo-random in [0, 1) per (row, column, tick), so scramble flickers at a set rate. */
function hash(a: number, b: number, c: number): number {
  const v = Math.sin(a * 12.9898 + b * 78.233 + c * 37.719) * 43758.5453;
  return v - Math.floor(v);
}

function fit(ctx: CanvasRenderingContext2D, s: string, max: number): string {
  if (max <= 0) return "";
  if (ctx.measureText(s).width <= max) return s;
  while (s.length > 1 && ctx.measureText(`${s}…`).width > max) s = s.slice(0, -1);
  return `${s}…`;
}

export const sketch: Sketch = {
  name: "Resolving",
  note: "Rows of PermIDs, tickers, ISINs and LEIs scramble and lock into named records, the way the site's search turns an identifier into a company.",
  setup: () => {
    const recs = makeRecords();
    const fr = rng(131);
    const rows: Row[] = [];
    let next = 0;
    let focusCycle = 0;
    let focusRow = 2;
    let lastHover = -1;

    const rescramble = (i: number, at: number) => {
      rows[i].rec = next++ % POOL;
      rows[i].start = at;
    };

    return ({ ctx, w, h, t, pointer, c, mono, sans }) => {
      const s = Math.min(w, h);
      const fs = clamp(s / 46, 6, 12.5);
      const lh = fs * 2.1;
      const pad = fs * 1.6;
      const top = pad + lh * 1.4;
      const n = Math.max(3, Math.floor((h - top - pad) / lh));
      while (rows.length < n) rows.push({ rec: next++ % POOL, start: 0.3 + rows.length * 0.12 });

      // Columns: PermID and ticker always; ISIN and LEI while a name still fits.
      ctx.font = `${fs}px ${mono}`;
      const cw = ctx.measureText("0").width;
      const gap = cw * 2.2;
      const xs: number[] = [];
      let x = pad;
      for (let j = 0; j < FIELDS.length; j++) {
        // Wide enough for the header too: "TICKER" outruns a 4-letter ticker.
        const fw = Math.max(FIELDS[j].len, FIELDS[j].label.length) * cw + gap;
        if (j >= 2 && x + fw + cw * 14 > w - pad) break;
        xs.push(x);
        x += fw;
      }
      const nameX = x;
      const chars = xs.reduce((sum, _, j) => sum + FIELDS[j].len, 0);

      // A new "hit" every few seconds; it resolves, then holds the highlight.
      const fc = Math.floor(t / FOCUS_EVERY);
      if (fc !== focusCycle) {
        focusCycle = fc;
        focusRow = Math.floor(fr() * n);
        rescramble(focusRow, t + 0.1);
      }
      focusRow = Math.min(focusRow, n - 1);

      // Pointer: crossing into a row re-scrambles it and its neighbours.
      const hover = pointer.inside ? Math.floor((pointer.y - top) / lh) : -1;
      if (hover !== lastHover && hover >= 0 && hover < n) {
        for (let k = -2; k <= 2; k++) {
          const i = hover + k;
          if (i >= 0 && i < n && t > rows[i].start + chars * CHAR) {
            rescramble(i, t + Math.abs(k) * 0.06);
          }
        }
      }
      lastHover = hover;

      // Header, in the label voice.
      ctx.textBaseline = "middle";
      ctx.font = `${fs * 0.85}px ${sans}`;
      ctx.letterSpacing = "0.08em";
      ctx.fillStyle = c.muted;
      xs.forEach((cx, j) => ctx.fillText(FIELDS[j].label, cx, pad + fs * 0.5));
      ctx.fillText("ENTITY", nameX, pad + fs * 0.5);
      ctx.letterSpacing = "0px";
      ctx.strokeStyle = alpha(c.muted, 0.25);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(pad, pad + lh * 0.9);
      ctx.lineTo(w - pad, pad + lh * 0.9);
      ctx.stroke();

      const tick = Math.floor(t * 18);
      for (let i = 0; i < n; i++) {
        const row = rows[i];
        const rec = recs[row.rec];
        const y = top + i * lh + lh / 2;
        const lt = t - row.start;
        const done = lt > chars * CHAR;
        const hit = i === focusRow && done;

        if (hit) {
          ctx.fillStyle = alpha(c.primary, 0.1);
          ctx.fillRect(pad * 0.5, y - lh * 0.45, w - pad, lh * 0.9);
          ctx.fillStyle = c.primary;
          ctx.fillRect(pad * 0.5, y - lh * 0.45, Math.max(2, fs * 0.18), lh * 0.9);
        }

        ctx.font = `${fs}px ${mono}`;
        let offset = 0;
        xs.forEach((fx, j) => {
          const str = rec.fields[j];
          const locked = clamp(Math.floor(lt / CHAR) - offset, 0, str.length);
          ctx.fillStyle = hit ? c.fg : alpha(c.fg, 0.8);
          ctx.fillText(str.slice(0, locked), fx, y);
          if (locked < str.length) {
            const set = FIELDS[j].set;
            let scr = "";
            for (let k = locked; k < str.length; k++) {
              scr += set[Math.floor(hash(i, k + offset, tick) * set.length)];
            }
            ctx.fillStyle = alpha(c.muted, 0.55);
            ctx.fillText(scr, fx + locked * cw, y);
            if (lt > offset * CHAR) {
              ctx.fillStyle = c.primary;
              ctx.fillRect(fx + locked * cw, y - fs * 0.6, Math.max(1.5, cw * 0.18), fs * 1.2);
            }
          }
          offset += str.length;
        });

        const na = clamp((lt - chars * CHAR) / 0.35);
        if (na > 0) {
          ctx.globalAlpha = na;
          ctx.font = `${hit ? 600 : 400} ${fs}px ${sans}`;
          ctx.fillStyle = hit ? c.primary : c.fg;
          ctx.fillText(fit(ctx, rec.name, w - pad - nameX), nameX, y);
          ctx.globalAlpha = 1;
        } else {
          ctx.fillStyle = alpha(c.muted, 0.4);
          ctx.fillRect(nameX, y - 0.5, Math.min(cw * 10, w - pad - nameX), 1);
        }
      }
    };
  },
};
