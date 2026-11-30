import {
  alpha,
  clamp,
  entityName,
  FINANCIERS,
  noise2,
  PARENTS,
  PROJECTS,
  rng,
  type Sketch,
} from "../kit";

const NF = 8; // financiers
const NC = 28; // companies
const NJ = 32; // projects
const SETTLE = 400; // layout iterations run up front
const FOCUS_HOLD = 3.2; // seconds per auto-cycled focus
const HOVER_RADIUS = 0.07; // × min(w, h)

type Kind = "financier" | "company" | "project";
type Node = { kind: Kind; label: string; size: number };

function buildGraph() {
  const r = rng(97);
  const nodes: Node[] = [];
  const edges: [number, number][] = [];
  for (let i = 0; i < NF; i++) nodes.push({ kind: "financier", label: FINANCIERS[i], size: 0 });
  for (let i = 0; i < NC; i++) {
    nodes.push({ kind: "company", label: i < PARENTS.length ? PARENTS[i] : entityName(r), size: 0 });
  }
  for (let i = 0; i < NJ; i++) {
    const p = PROJECTS[i % PROJECTS.length];
    nodes.push({ kind: "project", label: `${p.kind} · ${p.country}`, size: 0 });
  }
  const C0 = NF;
  const J0 = NF + NC;
  for (let i = 0; i < NC; i++) {
    // One to three lenders per company; some companies own others.
    const nl = 1 + Math.floor(r() * 3);
    for (let k = 0; k < nl; k++) edges.push([Math.floor(r() * NF), C0 + i]);
    if (i >= PARENTS.length && r() < 0.8) edges.push([C0 + Math.floor(r() * PARENTS.length), C0 + i]);
  }
  for (let i = 0; i < NJ; i++) {
    edges.push([C0 + Math.floor(r() * NC), J0 + i]);
    if (r() < 0.3) edges.push([C0 + Math.floor(r() * NC), J0 + i]);
  }
  const adj: number[][] = nodes.map(() => []);
  edges.forEach(([a, b]) => {
    adj[a].push(b);
    adj[b].push(a);
  });
  nodes.forEach((n, i) => (n.size = adj[i].length));
  return { nodes, edges, adj };
}

export const sketch: Sketch = {
  name: "Who is connected",
  note: "Lenders, companies and projects as one network; point at any node and its two-hop neighborhood lights up, which is what the company pages let you do record by record.",
  setup: () => {
    const { nodes, edges, adj } = buildGraph();
    const N = nodes.length;
    const r = rng(5);
    const px = new Float32Array(N).map(() => r() * 2 - 1);
    const py = new Float32Array(N).map(() => r() * 2 - 1);
    const vx = new Float32Array(N);
    const vy = new Float32Array(N);
    const sx = new Float32Array(N);
    const sy = new Float32Array(N);
    const glow = new Float32Array(N);
    const hop = new Int8Array(N);
    let extent = 0;
    let ox = 0;
    let oy = 0;

    const step = (t: number, drift: number) => {
      for (let i = 0; i < N; i++) {
        // Repulsion.
        for (let j = i + 1; j < N; j++) {
          const dx = px[i] - px[j];
          const dy = py[i] - py[j];
          const d2 = dx * dx + dy * dy + 0.001;
          const f = 0.0016 / d2;
          vx[i] += dx * f;
          vy[i] += dy * f;
          vx[j] -= dx * f;
          vy[j] -= dy * f;
        }
        // Gravity toward the center, and a slow wander once settled.
        vx[i] -= px[i] * 0.004;
        vy[i] -= py[i] * 0.004;
        vx[i] += (noise2(i * 3.1, t * 0.15) - 0.5) * drift;
        vy[i] += (noise2(i * 7.7 + 40, t * 0.15) - 0.5) * drift;
      }
      // Springs.
      edges.forEach(([a, b]) => {
        const dx = px[b] - px[a];
        const dy = py[b] - py[a];
        const d = Math.hypot(dx, dy) || 1e-3;
        const f = (d - 0.16) * 0.03;
        vx[a] += (dx / d) * f;
        vy[a] += (dy / d) * f;
        vx[b] -= (dx / d) * f;
        vy[b] -= (dy / d) * f;
      });
      for (let i = 0; i < N; i++) {
        vx[i] *= 0.82;
        vy[i] *= 0.82;
        px[i] += vx[i];
        py[i] += vy[i];
      }
    };
    for (let k = 0; k < SETTLE; k++) step(0, 0);
    // Frame the settled layout by its bounding box, not the origin.
    const [x0, x1, y0, y1] = [Math.min(...px), Math.max(...px), Math.min(...py), Math.max(...py)];
    ox = (x0 + x1) / 2;
    oy = (y0 + y1) / 2;
    extent = (Math.max(x1 - x0, y1 - y0) / 2) * 1.05;

    return ({ ctx, w, h, t, dt, pointer, c, sans }) => {
      const s = Math.min(w, h);
      const fs = clamp(s / 44, 8, 12);
      step(t, 0.0012);
      const scale = (s * 0.42) / extent;
      for (let i = 0; i < N; i++) {
        sx[i] = w / 2 + (px[i] - ox) * scale;
        sy[i] = h / 2 + (py[i] - oy) * scale;
      }

      // Focus: the node under the pointer, else an auto-cycling company.
      let focus = -1;
      if (pointer.inside) {
        let best = (s * HOVER_RADIUS) ** 2;
        for (let i = 0; i < N; i++) {
          const d = (sx[i] - pointer.x) ** 2 + (sy[i] - pointer.y) ** 2;
          if (d < best) {
            best = d;
            focus = i;
          }
        }
      }
      if (focus < 0) focus = NF + (Math.floor(t / FOCUS_HOLD) * 7) % NC;

      hop.fill(-1);
      hop[focus] = 0;
      adj[focus].forEach((j) => (hop[j] = 1));
      adj[focus].forEach((j) => adj[j].forEach((k) => hop[k] < 0 && (hop[k] = 2)));
      for (let i = 0; i < N; i++) {
        glow[i] += ((hop[i] >= 0 ? 1 : 0) - glow[i]) * Math.min(1, dt * 6);
      }

      // Edges: faint everywhere, primary inside the neighborhood.
      ctx.lineWidth = 1;
      ctx.strokeStyle = alpha(c.muted, 0.18);
      ctx.beginPath();
      edges.forEach(([a, b]) => {
        ctx.moveTo(sx[a], sy[a]);
        ctx.lineTo(sx[b], sy[b]);
      });
      ctx.stroke();
      ctx.lineWidth = Math.max(1.2, s * 0.0025);
      edges.forEach(([a, b]) => {
        const g = Math.min(glow[a], glow[b]);
        if (g < 0.02) return;
        ctx.strokeStyle = alpha(c.primary, 0.75 * g);
        ctx.beginPath();
        ctx.moveTo(sx[a], sy[a]);
        ctx.lineTo(sx[b], sy[b]);
        ctx.stroke();
      });

      // Nodes: lenders as rings, companies as dots by size, projects as squares.
      for (let i = 0; i < N; i++) {
        const n = nodes[i];
        const g = glow[i];
        const col = g > 0.5 ? c.primary : alpha(c.muted, 0.75);
        const rad = s * (n.kind === "project" ? 0.006 : 0.005 + Math.sqrt(n.size) * 0.0028);
        if (n.kind === "financier") {
          ctx.fillStyle = c.bg;
          ctx.strokeStyle = g > 0.5 ? c.primary : c.fg;
          ctx.lineWidth = Math.max(1.2, s * 0.003);
          ctx.beginPath();
          ctx.arc(sx[i], sy[i], rad, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        } else if (n.kind === "company") {
          ctx.fillStyle = i === focus ? c.primary : col;
          ctx.beginPath();
          ctx.arc(sx[i], sy[i], rad, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillStyle = col;
          ctx.fillRect(sx[i] - rad / 2, sy[i] - rad / 2, rad, rad);
        }
      }

      // Labels for the focus and its direct neighbors.
      ctx.textBaseline = "middle";
      for (let i = 0; i < N; i++) {
        if (hop[i] < 0 || hop[i] > 1) continue;
        const right = sx[i] < w * 0.62;
        ctx.globalAlpha = glow[i];
        ctx.textAlign = right ? "left" : "right";
        ctx.font = `${i === focus ? 600 : 400} ${i === focus ? fs * 1.1 : fs}px ${sans}`;
        const x = sx[i] + (right ? 1 : -1) * s * 0.022;
        const tw = ctx.measureText(nodes[i].label).width;
        ctx.fillStyle = alpha(c.bg, 0.85);
        ctx.fillRect(right ? x - fs * 0.25 : x - tw - fs * 0.25, sy[i] - fs * 0.7, tw + fs * 0.5, fs * 1.4);
        ctx.fillStyle = i === focus ? c.fg : c.muted;
        ctx.fillText(nodes[i].label, x, sy[i]);
      }
      ctx.globalAlpha = 1;
      ctx.textAlign = "left";

      // Legend, with the marks drawn rather than typed.
      const pad = s * 0.05;
      const m = fs * 0.35;
      let lx = pad;
      const ly = h - pad;
      ctx.font = `${fs * 0.75}px ${sans}`;
      ctx.letterSpacing = "0.08em";
      (["LENDERS", "COMPANIES", "PROJECTS"] as const).forEach((text, k) => {
        ctx.fillStyle = c.muted;
        ctx.strokeStyle = c.fg;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        if (k === 0) {
          ctx.arc(lx + m, ly, m, 0, Math.PI * 2);
          ctx.stroke();
        } else if (k === 1) {
          ctx.arc(lx + m, ly, m, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillRect(lx + m * 0.3, ly - m * 0.7, m * 1.4, m * 1.4);
        }
        ctx.fillText(text, lx + m * 3, ly);
        lx += m * 3 + ctx.measureText(text).width + fs * 1.5;
      });
      ctx.letterSpacing = "0px";
    };
  },
};
