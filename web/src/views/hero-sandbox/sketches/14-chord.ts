import { alpha, clamp, rng, SECTORS, type Sketch } from "../kit";

const FIN = SECTORS.slice(0, 4);
const IND = SECTORS.slice(4);
const STEP = 3; // seconds per highlighted sector
const GAP = 0.035; // radians between groups on one side
const SPLIT = 0.16; // radians left open at north and south between the halves
const INNER = 0.96; // ribbon radius, as a fraction of the ring

type Arc = { a0: number; a1: number };
type Group = Arc & { label: string; total: number; side: 0 | 1; idx: number };

const money = (v: number) => `$${v.toFixed(1)}B`;

export const sketch: Sketch = {
  name: "Who finances whom",
  note: "A chord diagram from finance sectors to extractive and agribusiness sectors, one sector lit at a time: the relationships the database exists to expose.",
  setup: () => {
    const r = rng(14);
    const M = FIN.map(() => IND.map(() => Math.round((4 + r() * r() * 60) * 10) / 10));
    const rowSum = M.map((row) => row.reduce((a, b) => a + b, 0));
    const colSum = IND.map((_, i) => M.reduce((a, row) => a + row[i], 0));
    const total = rowSum.reduce((a, b) => a + b, 0);
    const span = Math.PI - SPLIT - GAP * 3;

    // Finance on the left (south → north, clockwise); industry on the right
    // (north → south). Sub-arcs run in reverse order on both sides so ribbons
    // nest instead of crossing.
    const groups: Group[] = [];
    let a = Math.PI / 2 + SPLIT / 2;
    rowSum.forEach((v, f) => {
      const a1 = a + (v / total) * span;
      groups.push({ a0: a, a1, label: FIN[f], total: v, side: 0, idx: f });
      a = a1 + GAP;
    });
    a = -Math.PI / 2 + SPLIT / 2;
    colSum.forEach((v, i) => {
      const a1 = a + (v / total) * span;
      groups.push({ a0: a, a1, label: IND[i], total: v, side: 1, idx: i });
      a = a1 + GAP;
    });

    const finSub: Arc[][] = FIN.map(() => []);
    const indSub: Arc[][] = IND.map(() => []);
    FIN.forEach((_, f) => {
      let p = groups[f].a0;
      for (let i = IND.length - 1; i >= 0; i--) {
        const d = (M[f][i] / total) * span;
        finSub[f][i] = { a0: p, a1: p + d };
        p += d;
      }
    });
    IND.forEach((_, i) => {
      let p = groups[FIN.length + i].a0;
      for (let f = FIN.length - 1; f >= 0; f--) {
        const d = (M[f][i] / total) * span;
        indSub[i][f] = { a0: p, a1: p + d };
        p += d;
      }
    });

    // Ribbons built once on the unit circle; scaled into place each frame.
    const ribbons = FIN.flatMap((_, f) =>
      IND.map((__, i) => {
        const fa = finSub[f][i];
        const ia = indSub[i][f];
        const path = new Path2D();
        path.arc(0, 0, INNER, fa.a0, fa.a1);
        path.quadraticCurveTo(0, 0, INNER * Math.cos(ia.a0), INNER * Math.sin(ia.a0));
        path.arc(0, 0, INNER, ia.a0, ia.a1);
        path.quadraticCurveTo(0, 0, INNER * Math.cos(fa.a0), INNER * Math.sin(fa.a0));
        path.closePath();
        return { f, i, path, lit: 0 };
      }),
    );

    const lines = (label: string) => {
      const u = label.toUpperCase();
      const sp = u.indexOf(" ");
      return u.length > 9 && sp > 0 ? [u.slice(0, sp), u.slice(sp + 1)] : [u];
    };

    return ({ ctx, w, h, t, dt, pointer, c, mono, sans }) => {
      const s = Math.min(w, h);
      const fs = clamp(s / 50, 5, 12);
      const cx = w / 2;
      const cy = h / 2 + s * 0.01;
      const R = s * 0.26;

      // Selection: the hovered group if the pointer is on the ring, else the cycle.
      let sel = Math.floor(t / STEP) % groups.length;
      if (pointer.inside) {
        const dx = pointer.x - cx;
        const dy = pointer.y - cy;
        const d = Math.hypot(dx, dy);
        let ang = Math.atan2(dy, dx);
        if (ang < -Math.PI / 2) ang += Math.PI * 2;
        if (d > R * 0.6 && d < R * 1.7) {
          const g = groups.findIndex((gr) => ang >= gr.a0 - GAP / 2 && ang <= gr.a1 + GAP / 2);
          if (g >= 0) sel = g;
        }
      }
      const sg = groups[sel];
      const linked = (f: number, i: number) => (sg.side === 0 ? f === sg.idx : i === sg.idx);
      const k = 1 - Math.exp(-dt * 6);

      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(R, R);
      ribbons.forEach((rb) => {
        rb.lit += ((linked(rb.f, rb.i) ? 1 : 0) - rb.lit) * k;
        ctx.fillStyle = alpha(c.muted, (c.dark ? 0.12 : 0.1) * (1 - rb.lit));
        ctx.fill(rb.path);
      });
      ribbons.forEach((rb) => {
        if (rb.lit < 0.01) return;
        ctx.fillStyle = alpha(c.primary, 0.55 * rb.lit);
        ctx.fill(rb.path);
      });
      ctx.restore();

      // Group arcs and labels.
      ctx.lineCap = "butt";
      ctx.lineWidth = Math.max(2, s * 0.016);
      ctx.textBaseline = "middle";
      groups.forEach((g, gi) => {
        const isSel = gi === sel;
        const partner = !isSel && g.side !== sg.side;
        ctx.strokeStyle = isSel
          ? c.primary
          : partner
            ? alpha(c.primary, 0.45)
            : alpha(c.muted, 0.55);
        ctx.beginPath();
        ctx.arc(cx, cy, R * 1.04, g.a0, g.a1);
        ctx.stroke();

        const m = (g.a0 + g.a1) / 2;
        const cos = Math.cos(m);
        const sin = Math.sin(m);
        const ls = lines(g.label);
        const lh = fs * 1.35;
        const blockH = (ls.length + 1) * lh;
        const lx = cx + cos * (R + s * 0.05);
        const ly = cy + sin * (R + s * 0.05) + sin * blockH * 0.4 - blockH / 2 + lh / 2;
        ctx.textAlign = Math.abs(cos) < 0.3 ? "center" : cos > 0 ? "left" : "right";
        ctx.font = `${fs * 0.85}px ${sans}`;
        ctx.letterSpacing = "0.08em";
        ctx.fillStyle = isSel ? c.fg : c.muted;
        ls.forEach((ln, j) => ctx.fillText(ln, lx, ly + j * lh));
        ctx.letterSpacing = "0px";
        ctx.font = `${fs}px ${mono}`;
        ctx.fillStyle = isSel ? c.primary : alpha(c.fg, 0.8);
        ctx.fillText(money(g.total), lx, ly + ls.length * lh);
      });

      // Header, and the selected sector's largest single flow.
      ctx.textAlign = "left";
      ctx.font = `${fs * 0.85}px ${sans}`;
      ctx.letterSpacing = "0.08em";
      ctx.fillStyle = c.muted;
      ctx.fillText("WHO FINANCES WHOM", fs * 1.5, fs * 2);
      ctx.letterSpacing = "0px";

      let best = 0;
      let bf = 0;
      let bi = 0;
      M.forEach((row, f) =>
        row.forEach((v, i) => {
          if (linked(f, i) && v > best) {
            best = v;
            bf = f;
            bi = i;
          }
        }),
      );
      const text = `${FIN[bf]} → ${IND[bi]}  `;
      const fig = money(best);
      const y0 = h - fs * 2;
      ctx.font = `${fs * 1.1}px ${sans}`;
      const tw = ctx.measureText(text).width;
      ctx.font = `${fs * 1.1}px ${mono}`;
      const x0 = cx - (tw + ctx.measureText(fig).width) / 2;
      ctx.fillStyle = c.primary;
      ctx.fillText(fig, x0 + tw, y0);
      ctx.font = `${fs * 1.1}px ${sans}`;
      ctx.fillStyle = c.fg;
      ctx.fillText(text, x0, y0);
    };
  },
};
