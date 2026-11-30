import {
  alpha,
  clamp,
  entityName,
  FINANCIERS,
  JURISDICTIONS,
  PARENTS,
  pick,
  PROJECTS,
  rng,
  type Sketch,
} from "../kit";

type Seg = { text: string; key: boolean };
type Excerpt = { source: string; segs: Seg[] };
type Token = { text: string; span: number; x: number; line: number; w: number };
type Bar = { x: number; line: number; w: number; span: number };

const CYCLE = 13; // seconds per excerpt
const FIRST = 1.2; // first bar lifts
const GAP = 0.75; // between bars
const WIPE = 0.5; // one bar's wipe
const CLOSE = 1.4; // bars return this long before the cycle ends

const k = (text: string): Seg => ({ text, key: true });
const p = (text: string): Seg => ({ text, key: false });
const the = (j: string) =>
  ["Cayman Islands", "Netherlands", "British Virgin Islands"].includes(j) ? "the " : "";

/** A subsidiary whose suffix matches its jurisdiction. */
function shell(r: () => number) {
  const j = pick(r, JURISDICTIONS);
  const base = entityName(r).split(" ").slice(0, 2).join(" ");
  return { name: `${base} ${j.suffix}`, jur: j.name };
}

function usd(r: () => number) {
  const m = Math.round(2 + r() * 22) * 50;
  return m >= 1000 ? `US$ ${(m / 1000).toFixed(2)} billion` : `US$ ${m} million`;
}

function site(r: () => number) {
  const pr = pick(r, PROJECTS);
  return `${pr.kind.toLowerCase().replace("ranching", "ranch")} in ${pr.country}`;
}

function excerpt(seed: number): Excerpt {
  const r = rng(seed * 7919 + 1);
  const sub = shell(r);
  const parent = pick(r, PARENTS);
  const fin = pick(r, FINANCIERS);
  switch (seed % 3) {
    case 0:
      return {
        source: "FORM 20-F · ITEM 4.C · ORGANIZATIONAL STRUCTURE",
        segs: [
          p("As of 31 December, "), k(parent),
          p(" held, through its wholly owned subsidiary "), k(sub.name),
          p(`, incorporated in ${the(sub.jur)}`), k(sub.jur),
          p(", a "), k(`${Math.round(51 + r() * 45)}%`),
          p(" interest in the "), k(site(r)),
          p(". That interest is pledged as security for a "), k(usd(r)),
          p(" term loan arranged by "), k(fin), p("."),
        ],
      };
    case 1: {
      const fin2 = FINANCIERS[(FINANCIERS.indexOf(fin) + 3) % FINANCIERS.length];
      return {
        source: "OFFERING CIRCULAR · USE OF PROCEEDS",
        segs: [
          p("The Notes are issued by "), k(sub.name),
          p(`, a special purpose vehicle registered in ${the(sub.jur)}`), k(sub.jur),
          p(", and are unconditionally guaranteed by "), k(parent),
          p(". Net proceeds of approximately "), k(usd(r)),
          p(" will fund expansion of the "), k(site(r)),
          p(". Joint bookrunners: "), k(fin), p(" and "), k(fin2), p("."),
        ],
      };
    }
    default:
      return {
        source: "SCHEDULE 13G · ITEM 4 · OWNERSHIP",
        segs: [
          p("Amount beneficially owned: "), k(fin),
          p(" reports "), k(`${(3 + r() * 9).toFixed(1)}%`),
          p(" of the ordinary shares of "), k(parent),
          p(", held through "), k(sub.name), p(" ("), k(sub.jur),
          p("). The issuer's principal operating asset is a "), k(site(r)),
          p(" covering "), k(`${Math.round(8 + r() * 80)},000 hectares`), p("."),
        ],
      };
  }
}

/** Splits segments into tokens and wraps them to `maxW`; returns the line count. */
function wrap(ctx: CanvasRenderingContext2D, segs: Seg[], maxW: number, out: Token[]) {
  out.length = 0;
  const space = ctx.measureText(" ").width;
  let span = -1;
  let x = 0;
  let line = 0;
  let pending = false;
  for (const s of segs) {
    if (s.key) span++;
    s.text.split(/\s+/).forEach((text, i) => {
      if (!text) return;
      const spaced = i > 0 || pending || /^\s/.test(s.text);
      const w = ctx.measureText(text).width;
      // Punctuation glued to the previous word never wraps on its own.
      if (spaced && x > 0 && x + space + w > maxW) {
        line++;
        x = 0;
      } else if (spaced && x > 0) x += space;
      out.push({ text, span: s.key ? span : -1, x, line, w });
      x += w;
    });
    pending = /\s$/.test(s.text);
  }
  return line + 1;
}

export const sketch: Sketch = {
  name: "Redacted record",
  note: "A filing excerpt whose names, stakes and sums sit under redaction bars that lift one by one: public records, read closely.",
  setup: () => {
    let cycle = -1;
    let layoutKey = "";
    let ex: Excerpt = excerpt(0);
    const tokens: Token[] = [];
    let bars: Bar[] = [];
    let lines = 0;
    let fs = 12;
    let spans = 0;

    return ({ ctx, w, h, t, c, mono, sans }) => {
      const m = Math.min(w, h);
      const pad = m * 0.07;
      const n = Math.floor(t / CYCLE);
      const lt = t - n * CYCLE;

      if (n !== cycle) {
        cycle = n;
        ex = excerpt(n);
        spans = ex.segs.filter((s) => s.key).length;
      }
      // Re-wrap only when the excerpt or the size changes.
      const key = `${n}:${w}:${h}`;
      if (key !== layoutKey) {
        layoutKey = key;
        const room = h - pad * 2 - m * 0.16;
        fs = clamp(m / 24, 8, 20);
        for (;;) {
          ctx.font = `${fs}px ${sans}`;
          lines = wrap(ctx, ex.segs, w - pad * 2, tokens);
          if (lines * fs * 1.6 <= room || fs <= 6) break;
          fs -= 0.5;
        }
        bars = [];
        for (const tk of tokens) {
          if (tk.span < 0) continue;
          const last = bars[bars.length - 1];
          if (last && last.span === tk.span && last.line === tk.line) {
            last.w = tk.x + tk.w - last.x;
          } else bars.push({ x: tk.x, line: tk.line, w: tk.w, span: tk.span });
        }
      }

      const lh = fs * 1.6;
      const head = fs * 2.4;
      const y0 = Math.max(pad, (h - head - lines * lh - fs * 2) / 2);
      const top = y0 + head;
      const lineY = (l: number) => top + l * lh + lh / 2;
      const prog = (s: number) => clamp((lt - FIRST - s * GAP) / WIPE);
      const close = clamp((lt - (CYCLE - CLOSE)) / 0.5);

      ctx.globalAlpha = clamp(lt / 0.4) * clamp((CYCLE - lt) / 0.5);
      ctx.textBaseline = "middle";

      // Source line, in the label voice.
      ctx.font = `${fs * 0.72}px ${sans}`;
      ctx.letterSpacing = "0.08em";
      ctx.fillStyle = c.muted;
      ctx.fillText(ex.source, pad, y0 + fs * 0.4);
      ctx.letterSpacing = "0px";
      ctx.fillStyle = alpha(c.muted, 0.3);
      ctx.fillRect(pad, y0 + fs * 1.3, w - pad * 2, 1);

      // Highlighter behind lifted spans.
      for (const b of bars) {
        const pr = prog(b.span) * (1 - close);
        if (pr <= 0) continue;
        ctx.fillStyle = alpha(c.primary, 0.13 * pr);
        ctx.fillRect(pad + b.x - fs * 0.15, lineY(b.line) - fs * 0.7, b.w + fs * 0.3, fs * 1.4);
      }

      ctx.font = `${fs}px ${sans}`;
      for (const tk of tokens) {
        ctx.fillStyle = tk.span < 0 ? alpha(c.fg, 0.8) : c.primary;
        ctx.fillText(tk.text, pad + tk.x, lineY(tk.line));
      }

      // The bars: wipe away left to right, then grow back for the next excerpt.
      for (const b of bars) {
        const pr = prog(b.span);
        const x = pad + b.x - fs * 0.12;
        const bw = b.w + fs * 0.24;
        const y = lineY(b.line) - fs * 0.62;
        ctx.fillStyle = c.fg;
        if (close > 0) ctx.fillRect(x, y, bw * close, fs * 1.24);
        else if (pr < 1) {
          ctx.fillRect(x + bw * pr, y, bw * (1 - pr), fs * 1.24);
          if (pr > 0) {
            ctx.fillStyle = c.primary;
            ctx.fillRect(x + bw * pr - 1, y - fs * 0.15, 2, fs * 1.54);
          }
        }
      }

      // Tally.
      let lifted = 0;
      for (let s = 0; s < spans; s++) if (prog(s) >= 1 && close === 0) lifted++;
      const fy = top + lines * lh + fs * 1.6;
      ctx.font = `${fs * 0.72}px ${sans}`;
      ctx.letterSpacing = "0.08em";
      ctx.fillStyle = c.muted;
      ctx.fillText("REDACTIONS LIFTED", pad, fy);
      const lw = ctx.measureText("REDACTIONS LIFTED").width;
      ctx.letterSpacing = "0px";
      ctx.font = `${fs * 0.9}px ${mono}`;
      ctx.fillStyle = c.primary;
      ctx.fillText(`${lifted}/${spans}`, pad + lw + fs * 0.8, fy);
    };
  },
};
