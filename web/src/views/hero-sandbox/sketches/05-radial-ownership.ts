import { alpha, clamp, type Entity, makeTree, type Sketch } from "../kit";

const BRANCH = 2.4; // seconds per lit branch
const PER_TREE = 7; // branches swept before the tree changes
const GROW = 0.25; // seconds per depth step as a branch lights
const SPIN = 0.025; // radians per second

type Node = { e: Entity; depth: number; parent: number; angle: number; leaf: boolean };

/** Radial layout: each subtree gets an arc in proportion to its leaf count. */
function layout(root: Entity): { nodes: Node[]; leaves: number[]; maxDepth: number } {
  const nodes: Node[] = [];
  const count = (e: Entity): number =>
    e.children.length ? e.children.reduce((a, ch) => a + count(ch), 0) : 1;
  let maxDepth = 0;
  const place = (e: Entity, depth: number, parent: number, a0: number, a1: number) => {
    const i = nodes.push({ e, depth, parent, angle: (a0 + a1) / 2, leaf: !e.children.length }) - 1;
    maxDepth = Math.max(maxDepth, depth);
    const total = count(e);
    let a = a0;
    e.children.forEach((ch) => {
      const span = ((a1 - a0) * count(ch)) / total;
      place(ch, depth + 1, i, a, a + span);
      a += span;
    });
  };
  place(root, 0, -1, 0, Math.PI * 2);
  const leaves = nodes.map((n, i) => (n.leaf ? i : -1)).filter((i) => i >= 0);
  return { nodes, leaves, maxDepth };
}

export const sketch: Sketch = {
  name: "Rings of ownership",
  note: "A parent at the center and every layer of subsidiary as a ring around it; one branch at a time lights from the parent out to an operating company.",
  setup: () => {
    let treeN = -1;
    let L = layout(makeTree(5, 4, 3));
    const xs: number[] = [];
    const ys: number[] = [];

    return ({ ctx, w, h, t, c, sans, mono }) => {
      const s = Math.min(w, h);
      const fs = clamp(s / 44, 8, 12);
      const n = Math.floor(t / (BRANCH * PER_TREE));
      if (n !== treeN) {
        treeN = n;
        // Re-roll until the tree is big enough to read as rings.
        let seed = 5 + n * 31;
        do L = layout(makeTree(seed++, 4, 3));
        while (L.leaves.length < 9 || L.leaves.length > 40);
      }
      const { nodes, leaves, maxDepth } = L;
      const tt = t - n * BRANCH * PER_TREE;
      const k = Math.floor(tt / BRANCH);
      const lt = tt - k * BRANCH;
      const treeFade = clamp(tt / 0.6) * clamp((BRANCH * PER_TREE - tt) / 0.6);

      const cx = w / 2;
      const R = s * 0.27;
      const cy = s * 0.13 + R + s * 0.05;
      const rot = t * SPIN;
      nodes.forEach((nd, i) => {
        const rr = (nd.depth / maxDepth) * R;
        xs[i] = cx + Math.cos(nd.angle + rot) * rr;
        ys[i] = cy + Math.sin(nd.angle + rot) * rr;
      });

      // The lit branch: root → one leaf, spread around the circle.
      const leaf = leaves[Math.floor((k * leaves.length) / PER_TREE + 0.5) % leaves.length];
      const branch: number[] = [];
      for (let i = leaf; i >= 0; i = nodes[i].parent) branch.unshift(i);
      const litDepth = Math.floor(lt / GROW);
      const branchFade = clamp((BRANCH - lt) / 0.35);
      const lit = (i: number) => {
        const d = branch.indexOf(i);
        return d >= 0 && d <= litDepth;
      };

      ctx.globalAlpha = treeFade;

      // Faint rings, one per depth.
      ctx.strokeStyle = alpha(c.muted, 0.12);
      ctx.lineWidth = 1;
      for (let d = 1; d <= maxDepth; d++) {
        ctx.beginPath();
        ctx.arc(cx, cy, (d / maxDepth) * R, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Edges as radial curves; the lit branch drawn last, on top.
      const edge = (i: number) => {
        const nd = nodes[i];
        const p = nodes[nd.parent];
        const rm = ((nd.depth - 0.5) / maxDepth) * R;
        ctx.beginPath();
        ctx.moveTo(xs[nd.parent], ys[nd.parent]);
        ctx.bezierCurveTo(
          cx + Math.cos(p.angle + rot) * rm,
          cy + Math.sin(p.angle + rot) * rm,
          cx + Math.cos(nd.angle + rot) * rm,
          cy + Math.sin(nd.angle + rot) * rm,
          xs[i],
          ys[i],
        );
        ctx.stroke();
      };
      ctx.strokeStyle = alpha(c.muted, 0.35);
      nodes.forEach((nd, i) => nd.parent >= 0 && !lit(i) && edge(i));
      ctx.strokeStyle = alpha(c.primary, branchFade);
      ctx.lineWidth = Math.max(1.5, s * 0.003);
      branch.forEach((i) => nodes[i].parent >= 0 && lit(i) && edge(i));

      // Nodes.
      nodes.forEach((nd, i) => {
        const on = lit(i);
        const rad = Math.max(1.5, s * (nd.depth === 0 ? 0.012 : nd.leaf ? 0.004 : 0.006));
        ctx.fillStyle = on ? alpha(c.primary, Math.max(branchFade, 0.4)) : nd.depth === 0 ? c.fg : alpha(c.muted, 0.7);
        ctx.beginPath();
        ctx.arc(xs[i], ys[i], on ? rad * 1.5 : rad, 0, Math.PI * 2);
        ctx.fill();
      });

      // The lit chain: a number beside each node, and a legend below the rings.
      ctx.textBaseline = "middle";
      const lh = fs * 1.75;
      const legendTop = cy + R + s * 0.07;
      const colStake = w - s * 0.05;
      branch.forEach((i, d) => {
        if (d === 0 || d > litDepth) return;
        const nd = nodes[i];
        const a = clamp((lt - d * GROW) / 0.25) * branchFade;
        ctx.globalAlpha = treeFade * a;
        const out = fs * 1.1;
        ctx.font = `${fs * 0.9}px ${mono}`;
        ctx.textAlign = "center";
        ctx.fillStyle = c.primary;
        ctx.fillText(String(d), xs[i] + Math.cos(nd.angle + rot) * out, ys[i] + Math.sin(nd.angle + rot) * out);

        const y = legendTop + (d - 1) * lh;
        const x = s * 0.05;
        ctx.textAlign = "left";
        ctx.fillText(String(d), x, y);
        ctx.font = `${fs}px ${sans}`;
        ctx.fillStyle = d === branch.length - 1 ? c.primary : c.fg;
        ctx.fillText(nd.e.name, x + fs * 1.4, y);
        ctx.textAlign = "right";
        ctx.font = `${fs}px ${mono}`;
        ctx.fillStyle = c.fg;
        ctx.fillText(`${nd.e.stake}%`, colStake, y);
        ctx.font = `${fs * 0.9}px ${sans}`;
        ctx.fillStyle = c.muted;
        ctx.fillText(nd.e.jurisdiction, colStake - fs * 3.6, y);
      });

      // The parent, named once, in the corner.
      ctx.globalAlpha = treeFade;
      ctx.textAlign = "left";
      const pad = s * 0.05;
      ctx.font = `${fs * 0.75}px ${sans}`;
      ctx.letterSpacing = "0.08em";
      ctx.fillStyle = c.muted;
      ctx.fillText("ULTIMATE PARENT", pad, pad);
      ctx.letterSpacing = "0px";
      ctx.font = `600 ${fs * 1.25}px ${sans}`;
      ctx.fillStyle = c.fg;
      ctx.fillText(nodes[0].e.name, pad, pad + fs * 1.6);
      ctx.font = `${fs}px ${sans}`;
      ctx.fillStyle = c.muted;
      ctx.fillText(`${nodes.length - 1} entities · ${maxDepth} layers`, pad, pad + fs * 3.1);
      ctx.globalAlpha = 1;
    };
  },
};
