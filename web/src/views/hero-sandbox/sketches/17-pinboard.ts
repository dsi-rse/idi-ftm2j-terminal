import {
  alpha,
  clamp,
  entityName,
  FINANCIERS,
  PARENTS,
  PROJECTS,
  permId,
  rng,
  type Sketch,
  ticker,
} from "../kit";

type Card = {
  /** Center in a unit square, before fitting to the canvas. */
  x: number;
  y: number;
  rot: number;
  kind: string;
  main: string;
  /** Set in the mono when the main line is a figure, not words. */
  figure: boolean;
  sub: string;
  lines: number[];
  lift: number;
};

type Thread = { a: number; b: number; off: number; v: number; phase: number };

const DRAW_EVERY = 5; // seconds between new threads
const DRAW_IN = 1.4;

function fit(ctx: CanvasRenderingContext2D, s: string, max: number): string {
  if (ctx.measureText(s).width <= max) return s;
  while (s.length > 1 && ctx.measureText(`${s}…`).width > max) s = s.slice(0, -1);
  return `${s}…`;
}

export const sketch: Sketch = {
  name: "Case board",
  note: "A reporter's pinboard of filings, a concession, a register and a bond, tied together by thread: the investigation the database exists to shorten.",
  setup: () => {
    const r = rng(1717);
    const project = PROJECTS[0];
    const card = (
      x: number,
      y: number,
      kind: string,
      main: string,
      sub: string,
      figure = false,
    ): Card => ({
      x,
      y,
      rot: (r() - 0.5) * 0.09,
      kind,
      main,
      figure,
      sub,
      lines: Array.from({ length: 3 }, () => 0.45 + r() * 0.5),
      lift: 0,
    });
    const cards: Card[] = [
      card(0.2, 0.17, "10-K · Note 4", "Subsidiaries of the registrant", "Exhibit 21, p. 212"),
      card(0.54, 0.14, "Bond prospectus", "USD 750m · 6.25% · 2031", "Senior unsecured notes", true),
      card(0.84, 0.27, "Concession map", project.kind, `${project.country} · 41,200 ha`),
      card(0.17, 0.5, "Shareholder register", FINANCIERS[1], "8.4% · 13F filing"),
      card(0.5, 0.47, "Entity", entityName(r), `PermID ${permId(r)}`),
      card(0.83, 0.6, "Project", `${project.kind}, ${project.country}`, "Operator since 2014"),
      card(0.3, 0.82, "Parent company", PARENTS[0], `${ticker(r)} · LSE`),
      card(0.67, 0.84, "Loan agreement", FINANCIERS[0], "Syndicated · USD 1.2bn"),
    ];
    const tie = (a: number, b: number): Thread => ({ a, b, off: 0, v: 0, phase: r() * 6.28 });
    const threads = [tie(5, 2), tie(2, 4), tie(4, 0), tie(0, 6), tie(6, 3), tie(6, 1), tie(7, 4)];
    const extras = [tie(3, 1), tie(7, 6), tie(5, 4), tie(3, 0)];
    const order = cards.map((_, i) => i);

    return ({ ctx, w, h, t, dt, pointer, c, mono, sans }) => {
      const s = Math.min(w, h);
      const ox = (w - s) / 2;
      const oy = (h - s) / 2;
      const cw = s * 0.27;
      const ch = s * 0.165;
      const fs = Math.max(4, s * 0.019);
      const pad = cw * 0.08;

      // Ease each card toward lifted while the pointer is over it.
      for (const k of cards) {
        const near =
          pointer.inside &&
          Math.abs(pointer.x - (ox + k.x * s)) < cw / 2 &&
          Math.abs(pointer.y - (oy + k.y * s)) < ch / 2;
        k.lift += ((near ? 1 : 0) - k.lift) * clamp(dt * 10);
      }
      const at = (k: Card) => ({
        x: ox + k.x * s - k.lift * s * 0.006,
        y: oy + k.y * s - k.lift * s * 0.012,
      });
      const pin = (k: Card) => {
        const p = at(k);
        const dy = -ch / 2 + ch * 0.1;
        return { x: p.x - Math.sin(k.rot) * dy, y: p.y + Math.cos(k.rot) * dy };
      };

      // Lifted cards draw last so they sit on top.
      order.sort((i, j) => cards[i].lift - cards[j].lift);
      for (const i of order) {
        const k = cards[i];
        const p = at(k);
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(k.rot * (1 - k.lift * 0.5));
        ctx.fillStyle = c.bg;
        ctx.fillRect(-cw / 2, -ch / 2, cw, ch);
        ctx.fillStyle = alpha(c.fg, c.dark ? 0.045 : 0.02);
        ctx.fillRect(-cw / 2, -ch / 2, cw, ch);
        ctx.strokeStyle =
          k.lift > 0.05 ? alpha(c.fg, 0.35 + 0.4 * k.lift) : alpha(c.muted, 0.35);
        ctx.lineWidth = 1;
        ctx.strokeRect(-cw / 2 + 0.5, -ch / 2 + 0.5, cw - 1, ch - 1);

        const x0 = -cw / 2 + pad;
        const inner = cw - pad * 2;
        let y = -ch / 2 + ch * 0.3;
        ctx.textBaseline = "middle";
        ctx.font = `${fs * 0.82}px ${sans}`;
        ctx.letterSpacing = "0.08em";
        ctx.fillStyle = c.muted;
        ctx.fillText(fit(ctx, k.kind.toUpperCase(), inner), x0, y);
        ctx.letterSpacing = "0px";
        y += fs * 1.5;
        ctx.font = k.figure ? `${fs}px ${mono}` : `600 ${fs}px ${sans}`;
        ctx.fillStyle = c.fg;
        ctx.fillText(fit(ctx, k.main, inner), x0, y);
        y += fs * 1.35;
        ctx.font = `${fs * 0.88}px ${sans}`;
        ctx.fillStyle = c.muted;
        ctx.fillText(fit(ctx, k.sub, inner), x0, y);
        y += fs * 1.2;
        // Unreadable body copy, as texture.
        ctx.fillStyle = alpha(c.muted, 0.22);
        for (const lw of k.lines) {
          if (y > ch / 2 - pad) break;
          ctx.fillRect(x0, y, inner * lw, fs * 0.32);
          y += fs * 0.75;
        }
        ctx.restore();
      }

      // Threads sag between pins and sway on a damped spring.
      const lineW = Math.max(1, s * 0.0024);
      const n = Math.floor(t / DRAW_EVERY);
      const fresh = extras[n % extras.length];
      const local = t - n * DRAW_EVERY;
      const drawThread = (th: Thread, progress: number, a: number) => {
        const target = Math.sin(t * 0.7 + th.phase) * 0.08;
        th.v += (24 * (target - th.off) - 3 * th.v) * dt;
        th.off += th.v * dt;
        const A = pin(cards[th.a]);
        const B = pin(cards[th.b]);
        const d = Math.hypot(B.x - A.x, B.y - A.y);
        const taut = Math.max(cards[th.a].lift, cards[th.b].lift);
        const cx = (A.x + B.x) / 2 + th.off * d * 0.1;
        const cy = (A.y + B.y) / 2 + d * 0.16 * (1 + th.off - taut * 0.35);
        ctx.strokeStyle = alpha(c.primary, 0.85 * a);
        ctx.lineWidth = lineW;
        ctx.beginPath();
        ctx.moveTo(A.x, A.y);
        if (progress >= 1) {
          ctx.quadraticCurveTo(cx, cy, B.x, B.y);
        } else {
          const steps = 24;
          for (let i = 1; i <= Math.ceil(steps * progress); i++) {
            const u = Math.min(i / steps, progress);
            const m = 1 - u;
            ctx.lineTo(
              m * m * A.x + 2 * m * u * cx + u * u * B.x,
              m * m * A.y + 2 * m * u * cy + u * u * B.y,
            );
          }
        }
        ctx.stroke();
      };
      for (const th of threads) drawThread(th, 1, 1);
      drawThread(fresh, clamp(local / DRAW_IN), clamp((DRAW_EVERY - local) / 0.5));

      // Pins last, over cards and thread ends.
      const pr = Math.max(1.5, s * 0.0075);
      ctx.fillStyle = c.primary;
      ctx.beginPath();
      for (const k of cards) {
        const p = pin(k);
        ctx.moveTo(p.x + pr, p.y);
        ctx.arc(p.x, p.y, pr, 0, Math.PI * 2);
      }
      ctx.fill();
    };
  },
};
