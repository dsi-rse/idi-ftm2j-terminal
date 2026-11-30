import { alpha, clamp, FINANCIERS, noise2, PARENTS, rng, type Sketch } from "../kit";

const COUNT = 1200;
const TRAIL = 8; // history samples kept per particle
const SAMPLE = 0.05; // seconds between history samples
const ARRIVE = 0.018; // unit-square distance that counts as arriving

const SINKS = [
  { name: FINANCIERS[0], x: 0.3, y: 0.36, share: 0.42 },
  { name: PARENTS[0], x: 0.7, y: 0.48, share: 0.33 },
  { name: FINANCIERS[2], x: 0.42, y: 0.74, share: 0.25 },
];

export const sketch: Sketch = {
  name: "Where it settles",
  note: "Money leaves scattered projects at the edges, drifts inward, and pools on three balance sheets: concentration shown as weather.",
  setup: () => {
    const r = rng(12);
    const x = new Float32Array(COUNT);
    const y = new Float32Array(COUNT);
    const age = new Float32Array(COUNT);
    const goal = new Uint8Array(COUNT);
    // ponytail: trails are a short position history per particle, not a faded
    // offscreen buffer — repeated destination-out fades leave an 8-bit alpha
    // haze that never clears.
    const hx = new Float32Array(COUNT * TRAIL);
    const hy = new Float32Array(COUNT * TRAIL);
    const arrivals = SINKS.map(() => 0);
    let head = 0;
    let sampleAt = 0;

    const spawn = (i: number, anywhere: boolean) => {
      if (anywhere) {
        x[i] = r();
        y[i] = r();
      } else {
        const side = Math.floor(r() * 4);
        const u = r();
        x[i] = side === 0 ? 0.01 : side === 1 ? 0.99 : u;
        y[i] = side === 2 ? 0.01 : side === 3 ? 0.99 : u;
      }
      age[i] = anywhere ? r() * 6 : 0;
      const g = r();
      goal[i] = g < SINKS[0].share ? 0 : g < SINKS[0].share + SINKS[1].share ? 1 : 2;
      for (let k = 0; k < TRAIL; k++) {
        hx[i * TRAIL + k] = x[i];
        hy[i * TRAIL + k] = y[i];
      }
    };
    for (let i = 0; i < COUNT; i++) spawn(i, true);

    return ({ ctx, w, h, t, dt, c, mono, sans }) => {
      const s = Math.min(w, h);
      const ox = (w - s) / 2;
      const oy = (h - s) / 2;
      const fs = clamp(s / 42, 7, 13);

      const sample = t >= sampleAt;
      if (sample) {
        head = (head + 1) % TRAIL;
        sampleAt = t + SAMPLE;
      }

      // Bucketed by distance to the sink: far (muted), nearing, arriving (primary).
      const paths = [new Path2D(), new Path2D(), new Path2D()];
      for (let i = 0; i < COUNT; i++) {
        const g = SINKS[goal[i]];
        const a = noise2(x[i] * 3 + 7, y[i] * 3 + t * 0.03) * Math.PI * 4;
        const dx = g.x - x[i];
        const dy = g.y - y[i];
        const d = Math.hypot(dx, dy) || 1e-6;
        const pull = 0.025 + 0.07 * clamp(age[i] / 7);
        const swirl = 0.05 * clamp(1 - d / 0.15); // spiral in rather than dart
        x[i] += (Math.cos(a) * 0.045 + (dx / d) * pull - (dy / d) * swirl) * dt;
        y[i] += (Math.sin(a) * 0.045 + (dy / d) * pull + (dx / d) * swirl) * dt;
        age[i] += dt;
        if (d < ARRIVE) {
          arrivals[goal[i]]++;
          spawn(i, false);
          continue;
        }
        if (age[i] > 16 || x[i] < -0.05 || x[i] > 1.05 || y[i] < -0.05 || y[i] > 1.05) {
          spawn(i, false);
          continue;
        }
        if (sample) {
          hx[i * TRAIL + head] = x[i];
          hy[i * TRAIL + head] = y[i];
        }
        const p = paths[d < 0.1 ? 2 : d < 0.25 ? 1 : 0];
        let k = (head + 1) % TRAIL; // oldest sample
        p.moveTo(ox + hx[i * TRAIL + k] * s, oy + hy[i * TRAIL + k] * s);
        for (let m = 1; m < TRAIL; m++) {
          k = (k + 1) % TRAIL;
          p.lineTo(ox + hx[i * TRAIL + k] * s, oy + hy[i * TRAIL + k] * s);
        }
        p.lineTo(ox + x[i] * s, oy + y[i] * s);
      }

      ctx.lineWidth = Math.max(0.6, s / 650);
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.strokeStyle = alpha(c.muted, c.dark ? 0.35 : 0.45);
      ctx.stroke(paths[0]);
      ctx.strokeStyle = alpha(c.primary, 0.4);
      ctx.stroke(paths[1]);
      ctx.strokeStyle = alpha(c.primary, 0.85);
      ctx.stroke(paths[2]);

      // Sinks: a dot, a slow breathing ring, the name, and the running count.
      ctx.textBaseline = "middle";
      SINKS.forEach((g, j) => {
        const gx = ox + g.x * s;
        const gy = oy + g.y * s;
        ctx.fillStyle = c.primary;
        ctx.beginPath();
        ctx.arc(gx, gy, s * 0.008, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = alpha(c.primary, 0.35);
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(gx, gy, s * (0.03 + 0.004 * Math.sin(t * 1.5 + j * 2)), 0, Math.PI * 2);
        ctx.stroke();

        const right = g.x < 0.6;
        const dir = right ? 1 : -1;
        const lx = gx + dir * s * 0.045;
        ctx.textAlign = right ? "left" : "right";
        ctx.font = `600 ${fs}px ${sans}`;
        const nw = ctx.measureText(g.name).width;
        const count = arrivals[j].toLocaleString("en-US");
        ctx.fillStyle = alpha(c.bg, 0.8);
        ctx.fillRect(right ? lx - fs * 0.3 : lx - nw - fs * 0.3, gy - fs * 1.4, nw + fs * 0.6, fs * 2.9);
        ctx.fillStyle = c.fg;
        ctx.fillText(g.name, lx, gy - fs * 0.65);
        // "1,204 flows": the figure in the mono, the unit in the sans.
        ctx.font = `${fs}px ${mono}`;
        const cw = ctx.measureText(count).width;
        ctx.font = `${fs * 0.9}px ${sans}`;
        const uw = ctx.measureText(" flows").width;
        const cx = right ? lx : lx - cw - uw;
        ctx.textAlign = "left";
        ctx.fillStyle = c.muted;
        ctx.fillText(" flows", cx + cw, gy + fs * 0.75);
        ctx.font = `${fs}px ${mono}`;
        ctx.fillStyle = c.primary;
        ctx.fillText(count, cx, gy + fs * 0.75);
      });

      ctx.font = `${fs * 0.85}px ${sans}`;
      ctx.letterSpacing = "0.08em";
      ctx.fillStyle = c.muted;
      ctx.textAlign = "left";
      ctx.fillText("WHERE THE MONEY SETTLES", ox + fs * 1.5, oy + fs * 2);
      ctx.letterSpacing = "0px";
    };
  },
};
