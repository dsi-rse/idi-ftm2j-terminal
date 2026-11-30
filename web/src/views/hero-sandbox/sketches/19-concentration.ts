import { alpha, clamp, lerp, rng, type Sketch } from "../kit";

/** Bottom to top: who sits behind whom. */
const LAYERS = [
  { label: "Projects", n: 40 },
  { label: "Operators", n: 20 },
  { label: "Parents", n: 10 },
  { label: "Shareholders", n: 7 },
  { label: "Lenders", n: 5 },
];
const TOP = LAYERS.length - 1;
const PARTICLES = 140;

export const sketch: Sketch = {
  name: "Concentration",
  note: "Forty projects funnel through operators and parents to a handful of financiers: the shape of the data, where a few names stand behind most of the harm.",
  setup: () => {
    const r = rng(1919);

    // out[k][i]: the nodes in layer k + 1 that node i of layer k feeds.
    const out = LAYERS.slice(0, TOP).map((layer, k) => {
      const next = LAYERS[k + 1].n;
      return Array.from({ length: layer.n }, (_, i) => {
        const main = Math.round(((i + 0.5) / layer.n) * next - 0.5 + (r() - 0.5) * 1.5);
        const to = [clamp(main, 0, next - 1)];
        if (r() < 0.35) to.push(Math.floor(r() * next));
        return to;
      });
    });
    const heat = LAYERS.map((l) => new Float32Array(l.n));

    const pk = new Int8Array(PARTICLES);
    const pi = new Int16Array(PARTICLES);
    const pj = new Int16Array(PARTICLES);
    const pu = new Float32Array(PARTICLES);
    const ps = new Float32Array(PARTICLES);
    const onto = (p: number, k: number, i: number) => {
      const to = out[k][i];
      pk[p] = k;
      pi[p] = i;
      pj[p] = to[Math.floor(r() * to.length)];
      ps[p] = 0.45 + r() * 0.35;
    };
    for (let p = 0; p < PARTICLES; p++) {
      // Start spread across the funnel so it is flowing from the first frame.
      const k = Math.floor(r() * TOP);
      onto(p, k, Math.floor(r() * LAYERS[k].n));
      pu[p] = r();
    }

    return ({ ctx, w, h, dt, c, mono, sans }) => {
      const s = Math.min(w, h);
      const ox = (w - s) / 2;
      const oy = (h - s) / 2;
      const left = ox + s * 0.25;
      const right = ox + s * 0.88;
      const top = oy + s * 0.1;
      const bottom = oy + s * 0.9;
      const mid = (left + right) / 2;
      const ly = (k: number) => bottom - (k * (bottom - top)) / TOP;
      const lx = (k: number, i: number) => {
        const n = LAYERS[k].n;
        const half = ((right - left) / 2) * lerp(1, 0.28, k / TOP);
        return n === 1 ? mid : mid - half + (i / (n - 1)) * half * 2;
      };

      // Advance the flow; arrivals warm the node they reach.
      for (let p = 0; p < PARTICLES; p++) {
        pu[p] += ps[p] * dt;
        if (pu[p] < 1) continue;
        const k = pk[p] + 1;
        heat[k][pj[p]] += k === TOP ? 0.08 : 0.5;
        if (k === TOP) {
          const i = Math.floor(r() * LAYERS[0].n);
          heat[0][i] += 0.6;
          onto(p, 0, i);
          pu[p] = 0;
        } else {
          onto(p, k, pj[p]);
          pu[p] -= 1;
        }
      }
      heat.forEach((row, k) => {
        const keep = Math.exp(-dt * (k === TOP ? 0.4 : 2.5));
        for (let i = 0; i < row.length; i++) row[i] *= keep;
      });

      // Edges as soft S-curves between layers.
      ctx.strokeStyle = alpha(c.muted, c.dark ? 0.2 : 0.25);
      ctx.lineWidth = Math.max(0.5, s * 0.0012);
      ctx.beginPath();
      out.forEach((row, k) => {
        const y1 = ly(k);
        const y2 = ly(k + 1);
        const ym = (y1 + y2) / 2;
        row.forEach((to, i) => {
          const x1 = lx(k, i);
          for (const j of to) {
            const x2 = lx(k + 1, j);
            ctx.moveTo(x1, y1);
            ctx.bezierCurveTo(x1, ym, x2, ym, x2, y2);
          }
        });
      });
      ctx.stroke();

      // Particles, on the same curves.
      const pr = Math.max(0.8, s * 0.0028);
      ctx.fillStyle = alpha(c.primary, 0.9);
      ctx.beginPath();
      for (let p = 0; p < PARTICLES; p++) {
        const k = pk[p];
        const u = pu[p];
        const m = 1 - u;
        const x1 = lx(k, pi[p]);
        const x2 = lx(k + 1, pj[p]);
        const y1 = ly(k);
        const y2 = ly(k + 1);
        const ym = (y1 + y2) / 2;
        const x = m * m * m * x1 + 3 * m * m * u * x1 + 3 * m * u * u * x2 + u * u * u * x2;
        const y = m * m * m * y1 + 3 * m * u * ym + u * u * u * y2;
        ctx.moveTo(x + pr, y);
        ctx.arc(x, y, pr, 0, Math.PI * 2);
      }
      ctx.fill();

      // Nodes grow up the funnel; the top ones hold their glow.
      LAYERS.forEach((layer, k) => {
        const base = s * (0.004 + 0.0028 * k);
        for (let i = 0; i < layer.n; i++) {
          const x = lx(k, i);
          const y = ly(k);
          const g = clamp(heat[k][i]);
          const rad = base * (k === TOP ? 1 + 0.6 * g : 1);
          ctx.fillStyle = c.bg;
          ctx.beginPath();
          ctx.arc(x, y, rad, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = alpha(c.muted, 0.7);
          ctx.fill();
          if (g > 0.02) {
            ctx.fillStyle = alpha(c.primary, g);
            ctx.fill();
          }
        }
      });

      // Labels at left, counts at right.
      const fs = Math.max(5, s * 0.02);
      ctx.textBaseline = "middle";
      LAYERS.forEach((layer, k) => {
        const y = ly(k);
        ctx.textAlign = "left";
        ctx.font = `${fs}px ${sans}`;
        ctx.letterSpacing = "0.08em";
        ctx.fillStyle = k === TOP ? c.primary : c.muted;
        ctx.fillText(layer.label.toUpperCase(), ox + s * 0.03, y);
        ctx.letterSpacing = "0px";
        ctx.textAlign = "right";
        ctx.font = `${fs * 1.15}px ${mono}`;
        ctx.fillStyle = k === TOP ? c.primary : c.fg;
        ctx.fillText(String(layer.n), ox + s * 0.97, y);
      });
    };
  },
};
