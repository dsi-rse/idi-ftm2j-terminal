import { alpha, clamp, entityName, FINANCIERS, PARENTS, pick, rng, type Sketch } from "../kit";

const INSTRUMENTS = ["Bond", "Term loan", "Revolving credit", "Equity"] as const;
const SPEED = 0.55; // rows per second
const PREFILL = 30; // rows already on the tape at mount, so it never starts empty
const FOLLOWED = PARENTS[0];
const DAY = 86400000;

type Row = {
  date: string;
  who: string;
  inst: string;
  amount: number;
  maturity: string;
  followed: boolean;
  /** Truncated counterparty, cached per column width. */
  cut: string;
  cutW: number;
};

function makeRow(i: number): Row {
  const r = rng(i * 7919 + 17);
  const followed = r() < 0.22;
  const d = new Date(Date.UTC(2016, 0, 1) + Math.floor(i * 3.2) * DAY);
  const inst = pick(r, INSTRUMENTS);
  const equity = inst === "Equity";
  const amount = Math.round((equity ? 20 + r() * 180 : 100 + r() * 900) / 5) * 5;
  const others = r() < 0.5 ? pick(r, PARENTS.slice(1)) : r() < 0.5 ? pick(r, FINANCIERS) : entityName(r);
  return {
    date: d.toISOString().slice(0, 10),
    who: followed ? FOLLOWED : others,
    inst,
    amount,
    maturity: equity ? "—" : String(d.getUTCFullYear() + 3 + Math.floor(r() * 8)),
    followed,
    cut: "",
    cutW: -1,
  };
}

function fit(ctx: CanvasRenderingContext2D, s: string, max: number): string {
  if (ctx.measureText(s).width <= max) return s;
  while (s.length > 1 && ctx.measureText(`${s}…`).width > max) s = s.slice(0, -1);
  return `${s}…`;
}

export const sketch: Sketch = {
  name: "Ledger tape",
  note: "A slow tape of bonds, loans and equity deals in which one company keeps reappearing, its total climbing: following the money as a running sum.",
  setup: () => {
    const rows: Row[] = [];
    const row = (i: number) => (rows[i] ??= makeRow(i));
    let counted = -1;
    let target = 0;
    let shown = 0;

    return ({ ctx, w, h, t, dt, c, mono, sans }) => {
      const m = Math.min(w, h);
      const fs = clamp(m / 40, 7, 12.5);
      const lh = fs * 2;
      const pad = m * 0.06;
      const offset = PREFILL + t * SPEED;

      // Columns, dropping the least essential first as the canvas narrows.
      const showMat = w > fs * 36;
      const showInst = w > fs * 46;
      const matR = w - pad;
      const amtR = showMat ? matR - fs * 4.6 : w - pad;
      const instX = amtR - fs * 5.6 - fs * 7.6;
      const cpX = pad + fs * 7;
      const cpMax = (showInst ? instX : amtR - fs * 5.6) - cpX - fs;

      const headY = pad + fs * 0.6;
      const top = pad + fs * 2.2;
      const fTop = h - pad - fs * 3.8;
      const bottom = fTop - fs * 0.6;

      ctx.textBaseline = "middle";

      // Header, in the label voice.
      ctx.font = `${fs * 0.72}px ${sans}`;
      ctx.letterSpacing = "0.08em";
      ctx.fillStyle = c.muted;
      ctx.fillText("DATE", pad, headY);
      ctx.fillText("COUNTERPARTY", cpX, headY);
      if (showInst) ctx.fillText("INSTRUMENT", instX, headY);
      ctx.textAlign = "right";
      ctx.fillText("US$ M", amtR, headY);
      if (showMat) ctx.fillText("MATURITY", matR, headY);
      ctx.textAlign = "left";
      ctx.letterSpacing = "0px";
      ctx.fillStyle = alpha(c.muted, 0.3);
      ctx.fillRect(pad, top - fs * 0.6, w - pad * 2, 1);
      ctx.fillRect(pad, fTop, w - pad * 2, 1);

      // Rows, newest sliding in at the bottom and fading out at the top.
      const first = Math.max(0, Math.floor(offset - (bottom - top) / lh) - 1);
      for (let i = first; i <= Math.floor(offset); i++) {
        const rw = row(i);
        const y = bottom + lh * 0.5 - (offset - i) * lh;
        const a = clamp((y - top) / (lh * 2.5)) * clamp((bottom - y) / (lh * 0.6));
        if (a <= 0) continue;
        ctx.globalAlpha = a;
        if (rw.followed) {
          const flash = clamp(1 - (offset - i) / 1.5);
          ctx.fillStyle = alpha(c.primary, 0.1 + 0.15 * flash);
          ctx.fillRect(pad * 0.5, y - lh * 0.42, w - pad, lh * 0.84);
          ctx.fillStyle = c.primary;
          ctx.fillRect(pad * 0.5, y - lh * 0.42, 2, lh * 0.84);
        }
        const ink = rw.followed ? c.primary : c.fg;
        ctx.font = `${fs}px ${mono}`;
        ctx.fillStyle = rw.followed ? c.primary : c.muted;
        ctx.fillText(rw.date, pad, y);
        ctx.font = `${rw.followed ? 600 : 400} ${fs}px ${sans}`;
        if (rw.cutW !== cpMax) {
          rw.cut = fit(ctx, rw.who, cpMax);
          rw.cutW = cpMax;
        }
        ctx.fillStyle = ink;
        ctx.fillText(rw.cut, cpX, y);
        if (showInst) {
          ctx.font = `${fs}px ${sans}`;
          ctx.fillStyle = rw.followed ? c.primary : c.muted;
          ctx.fillText(rw.inst, instX, y);
        }
        ctx.font = `${fs}px ${mono}`;
        ctx.textAlign = "right";
        ctx.fillStyle = ink;
        ctx.fillText(rw.amount.toLocaleString("en-US"), amtR, y);
        if (showMat) {
          ctx.fillStyle = rw.followed ? c.primary : c.muted;
          ctx.fillText(rw.maturity, matR, y);
        }
        ctx.textAlign = "left";
      }
      ctx.globalAlpha = 1;

      // Running total for the followed company, ticking toward the tape.
      while (counted < Math.floor(offset)) {
        counted++;
        if (row(counted).followed) target += row(counted).amount;
      }
      shown += (target - shown) * Math.min(1, dt * 3);

      ctx.font = `${fs * 0.72}px ${sans}`;
      ctx.letterSpacing = "0.08em";
      ctx.fillStyle = c.muted;
      ctx.fillText("FOLLOWING", pad, fTop + fs * 1.2);
      ctx.textAlign = "right";
      ctx.fillText("US$ M TRACKED", w - pad, fTop + fs * 1.2);
      ctx.letterSpacing = "0px";
      ctx.font = `${fs * 1.6}px ${mono}`;
      ctx.fillStyle = c.primary;
      ctx.fillText(Math.round(shown).toLocaleString("en-US"), w - pad, fTop + fs * 2.9);
      ctx.textAlign = "left";
      ctx.font = `600 ${fs}px ${sans}`;
      ctx.fillStyle = c.fg;
      ctx.fillText(FOLLOWED, pad, fTop + fs * 2.9);
    };
  },
};
