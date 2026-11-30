import {
  alpha,
  clamp,
  entityName,
  FINANCIERS,
  lerp,
  PARENTS,
  PROJECTS,
  rng,
  type Sketch,
} from "../kit";

// Bottom → top: where the money lands, up to where it comes from.
const BANDS = ["Projects", "Operators", "Holding companies", "Parents", "Financiers"];
const COUNTS = [12, 16, 14, 9, 8];
const CYCLE = 9; // seconds per traced path
const LEAD = 0.5; // pause before the thread leaves the project
const SEG = 0.9; // seconds per hop
const CPS = 48; // label typing speed, characters per second
const SAMPLES = 28; // points per drawn hop

type Node = { band: number; nx: number; ny: number; label: string; up: number[] };

function buildNodes(): Node[] {
  const r = rng(29);
  const nodes: Node[] = [];
  COUNTS.forEach((n, band) => {
    for (let i = 0; i < n; i++) {
      const p = PROJECTS[i % PROJECTS.length];
      const label =
        band === 0
          ? `${p.kind} · ${p.country}`
          : band === 3
            ? PARENTS[i % PARENTS.length]
            : band === 4
              ? FINANCIERS[i % FINANCIERS.length]
              : entityName(r);
      nodes.push({ band, nx: (i + 0.15 + r() * 0.7) / n, ny: r() * 2 - 1, label, up: [] });
    }
  });
  // Each node links to one or two nearby nodes in the band above.
  nodes.forEach((nd) => {
    if (nd.band === BANDS.length - 1) return;
    const above = nodes
      .map((m, i) => ({ i, b: m.band, d: Math.abs(m.nx - nd.nx) + r() * 0.35 }))
      .filter((m) => m.b === nd.band + 1)
      .sort((a, b) => a.d - b.d);
    nd.up = above.slice(0, r() < 0.5 ? 1 : 2).map((m) => m.i);
  });
  return nodes;
}

export const sketch: Sketch = {
  name: "Follow the thread",
  note: "One thread climbs from a project on the ground, through operators and holding companies, to the bank behind it: the site's core move, as a gesture.",
  setup: () => {
    const nodes = buildNodes();
    const xs = new Float32Array(nodes.length);
    const ys = new Float32Array(nodes.length);
    let cycle = -1;
    let path: number[] = [];

    return ({ ctx, w, h, t, c, sans }) => {
      const s = Math.min(w, h);
      const fs = clamp(s / 38, 8, 13);
      const pad = fs * 1.4;
      const bandY = (b: number) => lerp(h * 0.87, h * 0.13, b / (BANDS.length - 1));
      const gap = (h * 0.74) / (BANDS.length - 1);
      nodes.forEach((nd, i) => {
        xs[i] = pad + nd.nx * (w - 2 * pad);
        ys[i] = bandY(nd.band) + nd.ny * gap * 0.2;
      });

      const n = Math.floor(t / CYCLE);
      if (n !== cycle) {
        cycle = n;
        const r = rng(101 + n * 7);
        let at = Math.floor(r() * COUNTS[0]); // projects come first
        path = [at];
        while (nodes[at].up.length) {
          at = nodes[at].up[Math.floor(r() * nodes[at].up.length)];
          path.push(at);
        }
      }
      const lt = t - n * CYCLE;

      // Bands: a label and a hairline each.
      ctx.textBaseline = "middle";
      ctx.letterSpacing = "0.08em";
      ctx.font = `${fs * 0.75}px ${sans}`;
      BANDS.forEach((name, b) => {
        const y = bandY(b) - gap * 0.36;
        const text = name.toUpperCase();
        ctx.fillStyle = c.muted;
        ctx.fillText(text, pad, y);
        ctx.strokeStyle = alpha(c.muted, 0.12);
        ctx.beginPath();
        ctx.moveTo(pad + ctx.measureText(text).width + fs * 0.6, y);
        ctx.lineTo(w - pad, y);
        ctx.stroke();
      });
      ctx.letterSpacing = "0px";

      // The faint constellation.
      ctx.strokeStyle = alpha(c.muted, 0.16);
      ctx.lineWidth = 1;
      ctx.beginPath();
      nodes.forEach((nd, i) => {
        nd.up.forEach((j) => {
          ctx.moveTo(xs[i], ys[i]);
          ctx.lineTo(xs[j], ys[j]);
        });
      });
      ctx.stroke();
      const dot = Math.max(1.2, s * 0.005);
      ctx.fillStyle = alpha(c.muted, 0.55);
      ctx.beginPath();
      nodes.forEach((_, i) => {
        ctx.moveTo(xs[i] + dot, ys[i]);
        ctx.arc(xs[i], ys[i], dot, 0, Math.PI * 2);
      });
      ctx.fill();

      // The thread.
      ctx.globalAlpha = clamp((CYCLE - lt) / 0.8) * clamp(lt / 0.3);
      const progress = (lt - LEAD) / SEG; // hops completed, fractional
      const lastReached = progress < 0 ? 0 : Math.min(path.length - 1, Math.floor(progress));
      ctx.strokeStyle = c.primary;
      ctx.lineWidth = Math.max(1.25, s * 0.003);
      ctx.lineCap = "round";
      let tipX = xs[path[0]];
      let tipY = ys[path[0]];
      ctx.beginPath();
      ctx.moveTo(tipX, tipY);
      for (let k = 0; k < path.length - 1; k++) {
        const p = clamp(progress - k);
        if (p <= 0) break;
        const x0 = xs[path[k]];
        const y0 = ys[path[k]];
        const x1 = xs[path[k + 1]];
        const y1 = ys[path[k + 1]];
        const ym = (y0 + y1) / 2;
        for (let i = 1; i <= SAMPLES; i++) {
          const u = (i / SAMPLES) * p;
          const v = 1 - u;
          tipX = v * v * v * x0 + 3 * v * v * u * x0 + 3 * v * u * u * x1 + u * u * u * x1;
          tipY = v * v * v * y0 + 3 * v * v * u * ym + 3 * v * u * u * ym + u * u * u * y1;
          ctx.lineTo(tipX, tipY);
        }
      }
      ctx.stroke();
      ctx.fillStyle = c.primary;
      ctx.beginPath();
      ctx.arc(tipX, tipY, dot * 1.6, 0, Math.PI * 2);
      ctx.fill();

      // Reached nodes, each with its label typed in.
      for (let k = 0; k <= lastReached; k++) {
        if (k > 0 && progress < k) break;
        const idx = path[k];
        const x = xs[idx];
        const y = ys[idx];
        const reachedAt = k === 0 ? 0 : LEAD + k * SEG;
        ctx.fillStyle = c.primary;
        ctx.beginPath();
        ctx.arc(x, y, dot * 1.8, 0, Math.PI * 2);
        ctx.fill();

        const typed = nodes[idx].label.slice(0, Math.floor((lt - reachedAt) * CPS));
        if (!typed) continue;
        ctx.font = `${k === path.length - 1 ? 600 : 400} ${fs}px ${sans}`;
        const tw = ctx.measureText(typed).width;
        const lx = x > w * 0.6 ? x - fs * 0.9 - tw : x + fs * 0.9;
        ctx.fillStyle = alpha(c.bg, 0.85);
        ctx.fillRect(lx - fs * 0.3, y - fs * 0.75, tw + fs * 0.6, fs * 1.5);
        ctx.fillStyle = k === lastReached ? c.primary : c.fg;
        ctx.fillText(typed, lx, y);
      }
      ctx.globalAlpha = 1;
    };
  },
};
