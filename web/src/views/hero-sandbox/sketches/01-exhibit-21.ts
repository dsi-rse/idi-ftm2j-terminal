import { alpha, clamp, type Entity, makeTree, type Sketch } from "../kit";

type Row = { e: Entity; depth: number; parent: number };

const CYCLE = 10; // seconds per tree
const ROW_IN = 0.08; // seconds between rows appearing
const STEP_UP = 0.4; // seconds per layer of the trace

function flatten(root: Entity): Row[] {
  const rows: Row[] = [];
  const walk = (e: Entity, depth: number, parent: number) => {
    const i = rows.push({ e, depth, parent }) - 1;
    e.children.forEach((ch) => walk(ch, depth + 1, i));
  };
  walk(root, 0, -1);
  return rows;
}

function fit(ctx: CanvasRenderingContext2D, s: string, max: number): string {
  if (ctx.measureText(s).width <= max) return s;
  while (s.length > 1 && ctx.measureText(`${s}…`).width > max) s = s.slice(0, -1);
  return `${s}…`;
}

export const sketch: Sketch = {
  name: "Exhibit 21",
  note: "A 10-K subsidiary list drawn as a tree, then one operating company traced up, layer by layer, to its parent.",
  setup: () => {
    let cycle = -1;
    let rows: Row[] = [];
    let path: number[] = [];
    let maxRows = 0;

    return ({ ctx, w, h, t, c, mono, sans }) => {
      const fs = clamp(w / 36, 9, 14);
      const lh = fs * 1.9;
      const indent = fs * 1.6;
      const pad = fs * 1.5;
      const top = pad + lh * 1.6;
      const n = Math.floor(t / CYCLE);
      const fitRows = Math.max(4, Math.floor((h - top - pad - lh) / lh));

      if (n !== cycle || fitRows !== maxRows) {
        cycle = n;
        maxRows = fitRows;
        rows = flatten(makeTree(11 + n * 17, 3, 3)).slice(0, maxRows);
        let leaf = 0;
        rows.forEach((r, i) => {
          if (r.depth >= rows[leaf].depth) leaf = i;
        });
        path = [];
        for (let i = leaf; i >= 0; i = rows[i].parent) path.push(i);
      }

      const lt = t - n * CYCLE;
      const shown = lt / ROW_IN;
      const traceStart = rows.length * ROW_IN + 0.5;
      const litCount = Math.max(0, Math.floor((lt - traceStart) / STEP_UP) + 1);
      const lit = new Set(path.slice(0, litCount));
      const fade = clamp((CYCLE - lt) / 0.6);
      ctx.globalAlpha = fade;

      // Header, in the label voice.
      ctx.font = `${fs * 0.85}px ${sans}`;
      ctx.letterSpacing = "0.08em";
      ctx.fillStyle = c.muted;
      ctx.textBaseline = "middle";
      ctx.fillText("EXHIBIT 21 · SUBSIDIARIES OF THE REGISTRANT", pad, pad + fs * 0.5);
      ctx.letterSpacing = "0px";
      ctx.strokeStyle = alpha(c.muted, 0.25);
      ctx.beginPath();
      ctx.moveTo(pad, pad + lh);
      ctx.lineTo(w - pad, pad + lh);
      ctx.stroke();

      const ys = rows.map((_, i) => top + i * lh + lh / 2);
      const prevY: number[] = [];
      const colStake = w - pad;
      const colJur = colStake - fs * 3.6;

      rows.forEach((r, i) => {
        const a = clamp(shown - i);
        if (a <= 0) return;
        const y = ys[i];
        const x = pad + r.depth * indent;
        const on = lit.has(i);

        if (on) {
          ctx.fillStyle = alpha(c.primary, 0.1);
          ctx.fillRect(pad * 0.5, y - lh * 0.45, w - pad, lh * 0.9);
        }

        // Tree guides, drawn rather than typed (the site draws its tree branch as SVG).
        if (r.parent >= 0) {
          const gx = pad + rows[r.parent].depth * indent + fs * 0.45;
          const fromY = prevY[r.parent] ?? ys[r.parent] + fs * 0.6;
          prevY[r.parent] = y;
          const edgeLit = on && lit.has(r.parent);
          ctx.strokeStyle = edgeLit ? c.primary : alpha(c.muted, 0.45 * a);
          ctx.lineWidth = edgeLit ? 1.5 : 1;
          ctx.beginPath();
          ctx.moveTo(gx, fromY);
          ctx.lineTo(gx, y);
          ctx.lineTo(x - fs * 0.35, y);
          ctx.stroke();
        }

        ctx.globalAlpha = fade * a;
        ctx.font = `${fs * 0.9}px ${sans}`;
        const jurW = r.depth === 0 ? 0 : ctx.measureText(r.e.jurisdiction).width + fs;
        ctx.font = `${r.depth === 0 ? 600 : 400} ${fs}px ${sans}`;
        ctx.fillStyle = on ? c.primary : r.depth === 0 ? c.fg : alpha(c.fg, 0.85);
        const nameMax = (r.depth === 0 ? colStake : colJur - jurW) - x;
        ctx.fillText(fit(ctx, r.e.name, nameMax), x, y);

        if (r.depth > 0) {
          ctx.textAlign = "right";
          ctx.font = `${fs * 0.9}px ${sans}`;
          ctx.fillStyle = on ? alpha(c.primary, 0.8) : c.muted;
          ctx.fillText(r.e.jurisdiction, colJur, y);
          ctx.font = `${fs}px ${mono}`;
          ctx.fillStyle = on ? c.primary : c.fg;
          ctx.fillText(`${r.e.stake}%`, colStake, y);
          ctx.textAlign = "left";
        }
        ctx.globalAlpha = fade;
      });

      // Block cursor while the list is still "printing".
      if (shown < rows.length + 2 && Math.floor(t * 3) % 2 === 0) {
        const i = Math.min(rows.length - 1, Math.floor(shown));
        ctx.fillStyle = c.primary;
        ctx.fillRect(pad * 0.5 - fs * 0.2, ys[i] - fs * 0.6, fs * 0.25, fs * 1.2);
      }

      // Punchline once the trace reaches the parent.
      if (litCount >= path.length) {
        const layers = path.length - 1;
        const places = new Set(path.slice(0, -1).map((i) => rows[i].e.jurisdiction)).size;
        ctx.font = `${fs}px ${sans}`;
        ctx.fillStyle = c.muted;
        ctx.fillText(
          `${layers} layers and ${places} jurisdictions between the operator and its parent.`,
          pad,
          Math.min(h - pad, ys[rows.length - 1] + lh * 1.6),
        );
      }
    };
  },
};
