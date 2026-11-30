import { alpha, clamp, FINANCIERS, PARENTS, PROJECTS, rng, type Sketch } from "../kit";

const NF = 5; // financiers
const NP = 5; // parent companies
const NJ = 6; // projects
const HOLD = 3.6; // seconds each financier stays highlighted

type Link = { from: number; to: number; v: number; /** highlighted share, per financier */ share: number[] };

/** Seeded flows: financiers lend to parents, parents spend on projects. */
function buildFlows() {
  const r = rng(53);
  const fp: Link[] = [];
  for (let p = 0; p < NP; p++) {
    for (let f = 0; f < NF; f++) {
      if (f === p % NF || r() < 0.35) {
        const share = new Array(NF).fill(0);
        share[f] = 1;
        fp.push({ from: f, to: p, v: 0.6 + r() * 3.4, share });
      }
    }
  }
  const inP = new Array(NP).fill(0);
  fp.forEach((l) => (inP[l.to] += l.v));
  const pj: Link[] = [];
  for (let p = 0; p < NP; p++) {
    const targets = [p, p + 1];
    const extra = Math.floor(r() * NJ);
    if (!targets.includes(extra)) targets.push(extra);
    const ws = targets.map(() => 0.4 + r());
    const sum = ws.reduce((a, b) => a + b, 0);
    // Each parent passes its lenders' money on in proportion.
    const share = new Array(NF).fill(0);
    fp.filter((l) => l.to === p).forEach((l) => (share[l.from] = l.v / inP[p]));
    targets
      .sort((a, b) => a - b)
      .forEach((j, k) => pj.push({ from: p, to: j, v: (inP[p] * ws[k]) / sum, share }));
  }
  return { fp, pj };
}

type Geo = { x0: number; y0: number; x1: number; y1: number; th: number };

export const sketch: Sketch = {
  name: "Capital, in bands",
  note: "Lenders on the left, companies in the middle, projects on the right; one lender's money lights up all the way to the ground, the way a debt record reads end to end.",
  setup: () => {
    const { fp, pj } = buildFlows();
    const sum = (ls: Link[], key: "from" | "to", i: number) =>
      ls.filter((l) => l[key] === i).reduce((a, l) => a + l.v, 0);
    const totF = Array.from({ length: NF }, (_, f) => sum(fp, "from", f));
    const totP = Array.from({ length: NP }, (_, p) => sum(fp, "to", p));
    const totJ = Array.from({ length: NJ }, (_, j) => sum(pj, "to", j));
    const weight = new Float32Array(NF);
    const reach = new Float32Array(NJ);
    // Order links so bands leave and arrive without crossing inside a node.
    fp.sort((p, q) => p.to - q.to || p.from - q.from);
    let geoKey = "";
    let dims = { pad: 0, bw: 0 };
    let gFP: Geo[] = [];
    let gPJ: Geo[] = [];
    let nodes: { x: number; y: number; hgt: number }[][] = [];

    const layout = (w: number, h: number, s: number) => {
      const pad = s * 0.06;
      const bw = Math.max(3, s * 0.012);
      const top = pad + s * 0.09;
      const H = h - top - pad;
      const gap = s * 0.03;
      const cols = [totF, totP, totJ];
      const total = totF.reduce((a, b) => a + b, 0);
      const k = Math.min(...cols.map((col) => (H - gap * (col.length - 1)) / total));
      const xs = [pad, w / 2 - bw / 2, w - pad - bw];
      nodes = cols.map((col, ci) => {
        const used = total * k + gap * (col.length - 1);
        let y = top + (H - used) / 2;
        return col.map((v) => {
          const n = { x: xs[ci], y, hgt: v * k };
          y += v * k + gap;
          return n;
        });
      });
      const place = (ls: Link[], a: number, b: number) => {
        const outOff = new Array(nodes[a].length).fill(0);
        const inOff = new Array(nodes[b].length).fill(0);
        return ls.map((l) => {
          const th = l.v * k;
          const g = {
            x0: nodes[a][l.from].x + bw,
            y0: nodes[a][l.from].y + outOff[l.from],
            x1: nodes[b][l.to].x,
            y1: nodes[b][l.to].y + inOff[l.to],
            th,
          };
          outOff[l.from] += th;
          inOff[l.to] += th;
          return g;
        });
      };
      gFP = place(fp, 0, 1);
      gPJ = place(pj, 1, 2);
      return { pad, bw };
    };

    return ({ ctx, w, h, t, dt, c, sans, mono }) => {
      const s = Math.min(w, h);
      const fs = clamp(s / 42, 8, 13);
      const key = `${w}x${h}`;
      if (key !== geoKey) {
        geoKey = key;
        dims = layout(w, h, s);
      }
      const { pad, bw } = dims;

      const hi = Math.floor(t / HOLD) % NF;
      for (let f = 0; f < NF; f++) {
        weight[f] += ((f === hi ? 1 : 0) - weight[f]) * Math.min(1, dt * 4);
      }

      // A band as a filled ribbon, or just its center line for the flow dashes.
      const ribbon = (g: Geo, top: number, th: number) => {
        const mx = (g.x0 + g.x1) / 2;
        ctx.beginPath();
        ctx.moveTo(g.x0, g.y0 + top);
        ctx.bezierCurveTo(mx, g.y0 + top, mx, g.y1 + top, g.x1, g.y1 + top);
        ctx.lineTo(g.x1, g.y1 + top + th);
        ctx.bezierCurveTo(mx, g.y1 + top + th, mx, g.y0 + top + th, g.x0, g.y0 + top + th);
        ctx.closePath();
        ctx.fill();
      };
      const center = (g: Geo, top: number, th: number) => {
        const mx = (g.x0 + g.x1) / 2;
        const y0 = g.y0 + top + th / 2;
        const y1 = g.y1 + top + th / 2;
        ctx.beginPath();
        ctx.moveTo(g.x0, y0);
        ctx.bezierCurveTo(mx, y0, mx, y1, g.x1, y1);
        ctx.stroke();
      };

      const draw = (ls: Link[], gs: Geo[]) => {
        ls.forEach((l, i) => {
          const g = gs[i];
          ctx.fillStyle = alpha(c.muted, 0.13);
          ribbon(g, 0, g.th);
          // The highlighted lender's slice rides the top of each band.
          let off = 0;
          for (let f = 0; f < NF; f++) {
            const th = g.th * l.share[f];
            if (th > 0 && weight[f] > 0.01) {
              ctx.fillStyle = alpha(c.primary, 0.32 * weight[f]);
              ribbon(g, off, th);
              ctx.strokeStyle = alpha(c.primary, 0.9 * weight[f]);
              ctx.lineWidth = Math.max(1, s * 0.0025);
              ctx.setLineDash([s * 0.006, s * 0.022]);
              ctx.lineDashOffset = -t * s * 0.06;
              center(g, off, th);
              ctx.setLineDash([]);
            }
            off += th;
          }
        });
      };
      draw(fp, gFP);
      draw(pj, gPJ);

      // Column headers.
      ctx.textBaseline = "middle";
      ctx.font = `${fs * 0.75}px ${sans}`;
      ctx.letterSpacing = "0.08em";
      ctx.fillStyle = c.muted;
      const hy = pad + fs * 0.4;
      ctx.textAlign = "left";
      ctx.fillText("LENDERS", pad, hy);
      ctx.textAlign = "center";
      ctx.fillText("COMPANIES", w / 2, hy);
      ctx.textAlign = "right";
      ctx.fillText("PROJECTS", w - pad, hy);
      ctx.letterSpacing = "0px";

      // Node bars and labels.
      reach.fill(0);
      pj.forEach((l) => (reach[l.to] += l.v * l.share[hi]));
      const label = (text: string, x: number, y: number, align: CanvasTextAlign, on: number) => {
        ctx.font = `${on > 0.5 ? 600 : 400} ${fs}px ${sans}`;
        ctx.textAlign = align;
        const tw = ctx.measureText(text).width;
        const lx = align === "right" ? x - tw : align === "center" ? x - tw / 2 : x;
        ctx.fillStyle = alpha(c.bg, 0.8);
        ctx.fillRect(lx - fs * 0.25, y - fs * 0.7, tw + fs * 0.5, fs * 1.4);
        ctx.fillStyle = on > 0.5 ? c.fg : c.muted;
        ctx.fillText(text, x, y);
      };
      const amount = (v: number, x: number, y: number, align: CanvasTextAlign) => {
        ctx.font = `${fs * 0.95}px ${mono}`;
        ctx.textAlign = align;
        ctx.fillStyle = c.primary;
        ctx.fillText(`$${v.toFixed(1)}bn`, x, y);
      };

      nodes.forEach((col, ci) =>
        col.forEach((n, i) => {
          const on = ci === 0 ? weight[i] : ci === 1 ? (fp.some((l) => l.to === i && l.from === hi) ? 1 : 0) : reach[i] > 0 ? 1 : 0;
          ctx.fillStyle = on > 0.5 ? c.primary : alpha(c.muted, 0.6);
          ctx.fillRect(n.x, n.y, bw, Math.max(1, n.hgt));
          const cy = n.y + n.hgt / 2;
          if (ci === 0) {
            label(FINANCIERS[i], n.x + bw + fs * 0.6, cy, "left", on);
            if (on > 0.5) amount(totF[i], n.x + bw + fs * 0.6, cy + fs * 1.4, "left");
          } else if (ci === 1) {
            label(PARENTS[i], w / 2, cy, "center", on);
          } else {
            const p = PROJECTS[i];
            label(`${p.kind} · ${p.country}`, n.x - fs * 0.6, cy, "right", on);
            if (on > 0.5) amount(reach[i], n.x - fs * 0.6, cy + fs * 1.4, "right");
          }
        }),
      );
      ctx.textAlign = "left";
    };
  },
};
