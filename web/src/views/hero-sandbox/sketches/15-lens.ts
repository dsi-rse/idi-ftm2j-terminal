import {
  alpha,
  clamp,
  entityName,
  FINANCIERS,
  PARENTS,
  permId,
  rng,
  type Sketch,
  ticker,
} from "../kit";

const TOTAL = 250;
const CLUSTERS = 9;
const ZOOM = 2.4;
const LENS = 0.17; // lens radius, as a fraction of the short side

type Node = { x: number; y: number; name: string; tick: string; id: string; hub: boolean };

function fit(ctx: CanvasRenderingContext2D, s: string, max: number): string {
  if (ctx.measureText(s).width <= max) return s;
  while (s.length > 1 && ctx.measureText(`${s}…`).width > max) s = s.slice(0, -1);
  return `${s}…`;
}

function build(): { nodes: Node[]; edges: number[] } {
  const r = rng(15);
  const nodes: Node[] = [];
  const edges: number[] = []; // flat pairs
  const node = (x: number, y: number, name: string, hub: boolean) =>
    nodes.push({
      x: clamp(x, 0.03, 0.97),
      y: clamp(y, 0.03, 0.97),
      name,
      tick: ticker(r),
      id: permId(r),
      hub,
    }) - 1;
  const nearest = (i: number, among: (j: number) => boolean) => {
    let best = -1;
    let bd = Infinity;
    nodes.forEach((n, j) => {
      if (j === i || !among(j)) return;
      const d = (n.x - nodes[i].x) ** 2 + (n.y - nodes[i].y) ** 2;
      if (d < bd) [bd, best] = [d, j];
    });
    return best;
  };

  const hubs: number[] = [];
  for (let k = 0; k < CLUSTERS; k++) {
    const cx = 0.12 + r() * 0.76;
    const cy = 0.12 + r() * 0.76;
    const label = k % 2 ? PARENTS[k % PARENTS.length] : FINANCIERS[k % FINANCIERS.length];
    const hub = node(cx, cy, label, true);
    hubs.push(hub);
    const members = 14 + Math.floor(r() * 14);
    for (let j = 0; j < members; j++) {
      const ang = r() * Math.PI * 2;
      const rad = Math.sqrt(r()) * 0.11;
      const i = node(cx + Math.cos(ang) * rad, cy + Math.sin(ang) * rad, entityName(r), false);
      if (r() < 0.6) edges.push(hub, i);
    }
  }
  while (nodes.length < TOTAL) node(r(), r(), entityName(r), false);

  // Web texture: every non-hub links to its nearest neighbour; hubs tie to two other hubs.
  nodes.forEach((n, i) => {
    if (!n.hub) edges.push(i, nearest(i, () => true));
  });
  hubs.forEach((hb) => {
    const a = nearest(hb, (j) => nodes[j].hub);
    const b = nearest(hb, (j) => nodes[j].hub && j !== a);
    edges.push(hb, a, hb, b);
  });
  return { nodes, edges };
}

export const sketch: Sketch = {
  name: "Under the glass",
  note: "An unlabeled web of entities that only gives up names under a moving lens (or your pointer): the site as an instrument for looking closer.",
  setup: () => {
    const { nodes, edges } = build();
    const placed: number[] = []; // label boxes, flat [x0, y0, x1, y1]
    let lx = 0.5;
    let ly = 0.5;
    let started = false;

    return ({ ctx, w, h, t, dt, pointer, c, mono, sans }) => {
      const s = Math.min(w, h);
      const ox = (w - s) / 2;
      const oy = (h - s) / 2;
      const fs = clamp(s / 48, 6, 12);
      const R = s * LENS;
      const X = (n: Node) => ox + n.x * s;
      const Y = (n: Node) => oy + n.y * s;

      // Lens: wanders a Lissajous path, or eases to the pointer while it is inside.
      const wx = 0.5 + 0.3 * Math.sin(t * 0.21);
      const wy = 0.5 + 0.27 * Math.sin(t * 0.29 + 1.3);
      const tx = clamp(pointer.inside ? (pointer.x - ox) / s : wx, 0.12, 0.88);
      const ty = clamp(pointer.inside ? (pointer.y - oy) / s : wy, 0.12, 0.88);
      if (!started) [lx, ly, started] = [tx, ty, true];
      const k = 1 - Math.exp(-dt * (pointer.inside ? 8 : 1.5));
      lx += (tx - lx) * k;
      ly += (ty - ly) * k;
      const cx = ox + lx * s;
      const cy = oy + ly * s;

      // Base layer: hairlines and specks, no names.
      ctx.lineWidth = 0.7;
      ctx.strokeStyle = alpha(c.muted, c.dark ? 0.18 : 0.22);
      ctx.beginPath();
      for (let e = 0; e < edges.length; e += 2) {
        ctx.moveTo(X(nodes[edges[e]]), Y(nodes[edges[e]]));
        ctx.lineTo(X(nodes[edges[e + 1]]), Y(nodes[edges[e + 1]]));
      }
      ctx.stroke();
      ctx.fillStyle = alpha(c.muted, 0.6);
      ctx.beginPath();
      nodes.forEach((n) => {
        const d = s * (n.hub ? 0.009 : 0.005);
        ctx.rect(X(n) - d / 2, Y(n) - d / 2, d, d);
      });
      ctx.fill();

      // Inside the lens: the same graph at ZOOM×, with names.
      const M = (v: number, o: number) => o + (v - o) * ZOOM;
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, R, 0, Math.PI * 2);
      ctx.clip();
      ctx.fillStyle = c.bg;
      ctx.fill();
      ctx.lineWidth = 1.1;
      ctx.strokeStyle = alpha(c.primary, 0.55);
      ctx.beginPath();
      for (let e = 0; e < edges.length; e += 2) {
        const a = nodes[edges[e]];
        const b = nodes[edges[e + 1]];
        ctx.moveTo(M(X(a), cx), M(Y(a), cy));
        ctx.lineTo(M(X(b), cx), M(Y(b), cy));
      }
      ctx.stroke();

      let focus = -1;
      let fd = Infinity;
      let inView = 0;
      placed.length = 0;
      ctx.textBaseline = "middle";
      // Hubs first so their names win any collision.
      for (const hubPass of [true, false]) {
        nodes.forEach((n, i) => {
          if (n.hub !== hubPass) return;
          const mx = M(X(n), cx);
          const my = M(Y(n), cy);
          const d = Math.hypot(mx - cx, my - cy);
          if (d > R + 6) return;
          inView++;
          if (d < fd) [fd, focus] = [d, i];
          const rad = s * (n.hub ? 0.011 : 0.006);
          ctx.fillStyle = n.hub ? c.primary : c.fg;
          ctx.beginPath();
          ctx.arc(mx, my, rad, 0, Math.PI * 2);
          ctx.fill();

          ctx.font = n.hub ? `600 ${fs}px ${sans}` : `${fs * 0.9}px ${mono}`;
          const label = n.hub ? fit(ctx, n.name, R * 1.2) : n.tick;
          const x0 = mx + rad + fs * 0.35;
          const tw = ctx.measureText(label).width;
          for (let p = 0; p < placed.length; p += 4) {
            if (x0 < placed[p + 2] && x0 + tw > placed[p] && my - fs * 0.6 < placed[p + 3] && my + fs * 0.6 > placed[p + 1]) return;
          }
          placed.push(x0, my - fs * 0.6, x0 + tw, my + fs * 0.6);
          ctx.fillStyle = n.hub ? c.fg : alpha(c.fg, 0.75);
          ctx.textAlign = "left";
          ctx.fillText(label, x0, my);
        });
      }
      if (focus >= 0) {
        const n = nodes[focus];
        ctx.strokeStyle = c.primary;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(M(X(n), cx), M(Y(n), cy), s * 0.02, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();

      // Rim with instrument ticks.
      ctx.strokeStyle = alpha(c.fg, 0.55);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(cx, cy, R, 0, Math.PI * 2);
      for (let q = 0; q < 4; q++) {
        const a = (q * Math.PI) / 2;
        ctx.moveTo(cx + Math.cos(a) * R, cy + Math.sin(a) * R);
        ctx.lineTo(cx + Math.cos(a) * (R + s * 0.014), cy + Math.sin(a) * (R + s * 0.014));
      }
      ctx.stroke();

      // Readout: what the lens is on.
      if (focus >= 0) {
        const n = nodes[focus];
        const pad = fs * 1.5;
        const y = h - pad - fs * 2.6;
        ctx.textAlign = "left";
        ctx.fillStyle = alpha(c.bg, 0.85);
        ctx.fillRect(pad - fs * 0.4, y - fs * 1.1, Math.min(w - pad * 2, fs * 22), fs * 4.4);
        ctx.font = `${fs * 0.85}px ${sans}`;
        ctx.letterSpacing = "0.08em";
        ctx.fillStyle = c.muted;
        ctx.fillText("IN VIEW", pad, y);
        const lw = ctx.measureText("IN VIEW  ").width;
        ctx.letterSpacing = "0px";
        ctx.font = `${fs * 0.9}px ${mono}`;
        ctx.fillStyle = c.primary;
        ctx.fillText(String(inView), pad + lw, y);
        ctx.font = `600 ${fs}px ${sans}`;
        ctx.fillStyle = c.fg;
        ctx.fillText(fit(ctx, n.name, fs * 21), pad, y + fs * 1.4);
        ctx.font = `${fs * 0.9}px ${mono}`;
        ctx.fillStyle = c.muted;
        ctx.fillText(`${n.id}  ${n.tick}`, pad, y + fs * 2.8);
      }
    };
  },
};
