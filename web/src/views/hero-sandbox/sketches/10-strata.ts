import {
  alpha,
  clamp,
  easeInOut,
  entityName,
  FINANCIERS,
  JURISDICTIONS,
  noise2,
  PARENTS,
  pick,
  PROJECTS,
  rng,
  type Sketch,
} from "../kit";

const CYCLE = 24; // seconds per site
const DRILL = 2.5; // drill descent
const RISE = 1.6; // ore to surface
const EDGE = 1.1; // per ownership edge
const ROUTE = RISE + EDGE * 4;
const PARTICLES = 46;
const STRATA = 8;

// Node indices: 0 ore, 1 site, 2 operator, 3–4 holdings, 5 parent, 6–8 financiers.
const EDGES: [number, number][] = [
  [1, 2], [2, 3], [2, 4], [3, 5], [4, 5], [5, 6], [5, 7], [5, 8],
];

type Node = { nx: number; f: number; name: string; sub: string; x: number; y: number };
type Particle = { hold: number; fin: number; start: number };

function shell(r: () => number) {
  const j = pick(r, JURISDICTIONS);
  return { name: `${entityName(r).split(" ").slice(0, 2).join(" ")} ${j.suffix}`, jur: j.name };
}

export const sketch: Sketch = {
  name: "Strata",
  note: "A geological cross-section: ore drilled at one site rises through operator, holdings and parent to the financiers at the top.",
  setup: () => {
    let cycle = -1;
    let nodes: Node[] = [];
    let site = "";
    const parts: Particle[] = [];
    const hits = [0, 0, 0];
    const pt = { x: 0, y: 0 };

    const build = (n: number) => {
      const r = rng(n * 104729 + 3);
      const pr = PROJECTS[(n * 5 + 6) % PROJECTS.length];
      site = `${pr.kind} · ${pr.country}`;
      const sx = 0.42 + r() * 0.16;
      const op = shell(r);
      const ha = shell(r);
      const hb = shell(r);
      const fi = Math.floor(r() * FINANCIERS.length);
      const node = (nx: number, f: number, name = "", sub = ""): Node =>
        ({ nx, f, name, sub, x: 0, y: 0 });
      nodes = [
        node(sx, -1),
        node(sx, 0),
        node(sx + (r() - 0.5) * 0.06, 0.2, op.name, "OPERATOR"),
        node(0.33 + (r() - 0.5) * 0.04, 0.45, ha.name, ha.jur),
        node(0.67 + (r() - 0.5) * 0.04, 0.45, hb.name, hb.jur),
        node(0.5 + (r() - 0.5) * 0.08, 0.7, pick(r, PARENTS), "PARENT"),
        ...[0, 1, 2].map((i) =>
          node(0.2 + i * 0.3, 1, FINANCIERS[(fi + i * 3) % FINANCIERS.length])),
      ];
      parts.length = 0;
      for (let i = 0; i < PARTICLES; i++) {
        parts.push({
          hold: 3 + (i % 2),
          fin: 6 + Math.floor(r() * 3),
          start: n * CYCLE + DRILL + (i * ROUTE) / PARTICLES,
        });
      }
      hits.fill(-10);
    };

    /** Point `u` along the edge a→b: a vertical-tangent cubic. */
    const along = (a: Node, b: Node, u: number) => {
      const my = (a.y + b.y) / 2;
      const v = 1 - u;
      pt.x = v * v * v * a.x + 3 * v * v * u * a.x + 3 * v * u * u * b.x + u * u * u * b.x;
      pt.y = v * v * v * a.y + 3 * v * v * u * my + 3 * v * u * u * my + u * u * u * b.y;
    };

    /** The i-th node on a particle's route: site, operator, holding, parent, financier. */
    const stop = (p: Particle, i: number) =>
      i === 0 ? 1 : i === 1 ? 2 : i === 2 ? p.hold : i === 3 ? 5 : p.fin;

    /** Where a particle is `age` seconds into its route; false once it has arrived. */
    const locate = (p: Particle, age: number) => {
      if (age < 0) return false;
      if (age < RISE) {
        const u = easeInOut(age / RISE);
        pt.x = nodes[1].x;
        pt.y = nodes[0].y + (nodes[1].y - nodes[0].y) * u;
        return true;
      }
      const s = (age - RISE) / EDGE;
      if (s >= 4) return false;
      const i = Math.floor(s);
      along(nodes[stop(p, i)], nodes[stop(p, i + 1)], s - i);
      return true;
    };

    return ({ ctx, w, h, t, c, mono, sans }) => {
      const m = Math.min(w, h);
      const fs = clamp(m / 46, 6.5, 12);
      const pad = m * 0.05;
      const detail = m > 320;
      const n = Math.floor(t / CYCLE);
      const lt = t - n * CYCLE;
      if (n !== cycle) {
        cycle = n;
        build(n);
      }

      const surfaceY = h * 0.56;
      const topY = pad + fs * 2.4;
      const ground = (x: number) => surfaceY + (noise2((x / w) * 3, 9.1) - 0.5) * m * 0.02;
      for (const nd of nodes) {
        nd.x = nd.nx * w;
        nd.y = nd.f < 0 ? surfaceY + (h - surfaceY) * 0.66 : surfaceY - nd.f * (surfaceY - topY);
      }
      nodes[1].y = ground(nodes[1].x);

      ctx.globalAlpha = clamp(lt / 0.6) * clamp((CYCLE - lt) / 0.8);
      ctx.textBaseline = "middle";

      // Strata: deeper lines bend more, each with a little drift of its own.
      const gap = (h - surfaceY) / (STRATA + 0.5);
      for (let i = 0; i < STRATA; i++) {
        ctx.strokeStyle = alpha(c.muted, i % 2 ? 0.2 : 0.35);
        ctx.lineWidth = 1;
        ctx.beginPath();
        for (let s = 0; s <= 40; s++) {
          const x = (s / 40) * w;
          const y =
            surfaceY + (i + 1) * gap +
            (noise2((x / w) * 2.2, 3.3) - 0.5) * gap * 2.2 * ((i + 1) / STRATA) +
            (noise2((x / w) * 5 + i * 1.3, i * 7.7 + t * 0.03) - 0.5) * gap * 0.5;
          if (s === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
      ctx.strokeStyle = alpha(c.fg, 0.55);
      ctx.beginPath();
      for (let s = 0; s <= 40; s++) {
        const x = (s / 40) * w;
        if (s === 0) ctx.moveTo(x, ground(x));
        else ctx.lineTo(x, ground(x));
      }
      ctx.stroke();

      // Drill and ore body.
      const [ore, st] = nodes;
      const dy = st.y + (ore.y - st.y) * easeInOut(clamp(lt / DRILL));
      ctx.strokeStyle = alpha(c.fg, 0.7);
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(st.x, st.y);
      ctx.lineTo(st.x, dy);
      ctx.stroke();
      ctx.fillStyle = c.fg;
      ctx.beginPath();
      ctx.moveTo(st.x - fs * 0.35, dy - fs * 0.5);
      ctx.lineTo(st.x + fs * 0.35, dy - fs * 0.5);
      ctx.lineTo(st.x, dy + fs * 0.2);
      ctx.fill();
      const oreA = clamp((lt - DRILL + 0.3) / 0.6);
      ctx.fillStyle = alpha(c.primary, 0.18 * oreA);
      ctx.strokeStyle = alpha(c.primary, 0.6 * oreA);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.ellipse(ore.x, ore.y + fs * 0.3, m * 0.07, m * 0.022, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Ownership edges, grown in after the strike.
      const grow = clamp((lt - DRILL) / 1.2);
      ctx.strokeStyle = alpha(c.primary, 0.3 * grow);
      ctx.lineWidth = 1;
      for (const [a, b] of EDGES) {
        const na = nodes[a];
        const nb = nodes[b];
        const my = (na.y + nb.y) / 2;
        ctx.beginPath();
        ctx.moveTo(na.x, na.y);
        ctx.bezierCurveTo(na.x, my, nb.x, my, nb.x, nb.y);
        ctx.stroke();
      }

      // Particles, each with a short tail.
      for (const p of parts) {
        const age = t - p.start;
        if (age >= ROUTE) {
          hits[p.fin - 6] = t;
          p.start += ROUTE;
          p.fin = 6 + Math.floor(((p.start * 7.31) % 1) * 3);
          continue;
        }
        for (let k = 2; k >= 0; k--) {
          if (!locate(p, age - k * 0.07)) continue;
          ctx.fillStyle = alpha(c.primary, k === 0 ? 1 : k === 1 ? 0.5 : 0.25);
          ctx.fillRect(pt.x - 1.2, pt.y - 1.2, 2.4, 2.4);
        }
      }

      // Nodes and labels.
      for (let i = 2; i < nodes.length; i++) {
        const nd = nodes[i];
        ctx.globalAlpha = clamp(lt / 0.6) * clamp((CYCLE - lt) / 0.8) * grow;
        ctx.fillStyle = c.bg;
        ctx.strokeStyle = i >= 6 ? c.primary : alpha(c.fg, 0.7);
        ctx.fillRect(nd.x - fs * 0.3, nd.y - fs * 0.3, fs * 0.6, fs * 0.6);
        ctx.strokeRect(nd.x - fs * 0.3, nd.y - fs * 0.3, fs * 0.6, fs * 0.6);
        if (i >= 6) {
          const pulse = clamp(1 - (t - hits[i - 6]) / 0.8);
          ctx.textAlign = "center";
          ctx.font = `${fs}px ${sans}`;
          ctx.fillStyle = c.muted;
          ctx.fillText(nd.name, nd.x, nd.y - fs * 1.2);
          if (pulse > 0) {
            ctx.globalAlpha *= pulse;
            ctx.fillStyle = c.primary;
            ctx.fillText(nd.name, nd.x, nd.y - fs * 1.2);
          }
          ctx.textAlign = "left";
          continue;
        }
        if (!detail) continue;
        const left = i === 3;
        const lx = nd.x + (left ? -fs : fs);
        ctx.textAlign = left ? "right" : "left";
        ctx.font = `${i === 5 ? 600 : 400} ${fs * 0.95}px ${sans}`;
        ctx.fillStyle = i === 5 ? c.fg : alpha(c.fg, 0.8);
        ctx.fillText(nd.name, lx, nd.y);
        ctx.font = `${fs * 0.72}px ${sans}`;
        ctx.fillStyle = c.muted;
        if (nd.sub === "PARENT" || nd.sub === "OPERATOR") ctx.letterSpacing = "0.08em";
        ctx.fillText(nd.sub, lx, nd.y + fs * 1.2);
        ctx.letterSpacing = "0px";
        ctx.textAlign = "left";
      }

      // The site, on the surface.
      ctx.globalAlpha = clamp(lt / 0.6) * clamp((CYCLE - lt) / 0.8);
      ctx.font = `600 ${fs}px ${sans}`;
      ctx.fillStyle = c.primary;
      ctx.fillText(site, st.x + fs * 0.8, st.y - fs * 0.9);
      if (detail) {
        ctx.font = `${fs * 0.85}px ${mono}`;
        ctx.fillStyle = c.muted;
        ctx.fillText(
          `−${Math.round(((dy - st.y) / (h - surfaceY)) * 900)} m`,
          st.x + fs * 0.8,
          dy,
        );
      }
    };
  },
};
