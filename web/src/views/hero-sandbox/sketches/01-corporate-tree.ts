import {
  alpha,
  branch,
  caps,
  clamp,
  type Exhibit,
  filterQuery,
  fit,
  type Frame,
  makeExhibit,
  matches,
  type Sketch,
  type Subsidiary,
} from "../kit";

const CYCLE = 15;
const PER_PAGE = 10; // the real card's SUBSIDIARIES_PER_PAGE
const ROW_IN = 0.05;
const PAGE_AT = [0, 2.4, 3.6] as const; // pages 1, 2, 3
const TYPE_AT = 5.2;
const TYPE_STEP = 0.17;
const ERASE_AT = 12;
const ERASE_STEP = 0.06;

/** "1 2 3 … 19", the way a subtle pager shortens a long run. */
function pagerItems(current: number, pages: number): (number | "…")[] {
  if (pages <= 5) return Array.from({ length: pages }, (_, i) => i + 1);
  const keep = [...new Set([1, current - 1, current, current + 1, pages])]
    .filter((p) => p >= 1 && p <= pages)
    .sort((a, b) => a - b);
  return keep.flatMap((p, i) => (i > 0 && p - keep[i - 1] > 1 ? ["…" as const, p] : [p]));
}

/** Text with the part matching `q` set on an inline highlight, as a filter result reads. */
function marked(f: Frame, s: string, x: number, y: number, q: string, fs: number) {
  const { ctx, c } = f;
  const at = q ? s.toLowerCase().indexOf(q.toLowerCase()) : -1;
  if (at >= 0) {
    const x0 = x + ctx.measureText(s.slice(0, at)).width;
    ctx.save();
    ctx.fillStyle = alpha(c.primary, 0.28);
    ctx.beginPath();
    ctx.roundRect(x0 - 1, y - fs * 0.62, ctx.measureText(s.slice(at, at + q.length)).width + 2, fs * 1.24, 2);
    ctx.fill();
    ctx.restore();
  }
  ctx.fillText(s, x, y);
}

export const sketch: Sketch = {
  name: "Corporate Tree",
  note: "The company page's Corporate Tree card, played as a demo: an Exhibit 21 prints in, pages turn, and a jurisdiction typed into the filter narrows hundreds of rows to a few.",
  setup: () => {
    let cycle = -1;
    let ex: Exhibit;
    let query = "";

    return (f) => {
      const { ctx, w, h, t, c, pointer, sans, mono } = f;
      const n = Math.floor(t / CYCLE);
      if (n !== cycle) {
        cycle = n;
        ex = makeExhibit(3 + n, 90 + ((n * 47) % 130));
        query = filterQuery(ex);
      }
      const lt = t - n * CYCLE;
      const fade = Math.min(clamp(lt / 0.4), clamp((CYCLE - lt) / 0.5));

      const typed = clamp(Math.floor((lt - TYPE_AT) / TYPE_STEP) + 1, 0, query.length);
      const erased = Math.max(0, Math.floor((lt - ERASE_AT) / ERASE_STEP));
      const q = query.slice(0, Math.max(0, typed - erased));
      const page = lt < PAGE_AT[1] ? 1 : lt < PAGE_AT[2] ? 2 : lt < TYPE_AT ? 3 : 1;
      const changedAt = lt < PAGE_AT[1] ? 0 : lt < PAGE_AT[2] ? PAGE_AT[1] : lt < TYPE_AT ? PAGE_AT[2] : TYPE_AT;

      const fs = clamp(w / 38, 9, 14);
      const lh = fs * 1.85;
      const p = fs * 1.15;
      const rowsShown = Math.min(PER_PAGE + 1, Math.floor((h - fs * 16) / lh));
      const cardH = p * 2 + fs * 3.6 + fs * 3.2 + rowsShown * lh + fs * 5;
      const x0 = 1;
      const y0 = Math.max(1, (h - cardH) / 2);
      const cw = w - 2;
      const left = x0 + p;
      const right = x0 + cw - p;

      // The card.
      ctx.fillStyle = alpha(c.fg, c.dark ? 0.03 : 0.02);
      ctx.strokeStyle = alpha(c.muted, 0.3);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect(x0 + 0.5, y0 + 0.5, cw - 1, cardH - 1, 6);
      ctx.fill();
      ctx.stroke();

      // Title, (i), subtitle, and the expand corner.
      let y = y0 + p + fs * 0.6;
      ctx.textBaseline = "middle";
      ctx.textAlign = "left";
      ctx.font = `600 ${fs * 1.15}px ${sans}`;
      ctx.fillStyle = c.fg;
      ctx.fillText("Corporate Tree", left, y);
      const ix = left + ctx.measureText("Corporate Tree").width + fs * 0.9;
      ctx.strokeStyle = c.muted;
      ctx.beginPath();
      ctx.arc(ix, y, fs * 0.45, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = c.muted;
      ctx.font = `600 ${fs * 0.6}px ${sans}`;
      ctx.textAlign = "center";
      ctx.fillText("i", ix, y + fs * 0.03);
      ctx.textAlign = "left";
      const e = fs * 0.4;
      ctx.beginPath();
      ctx.moveTo(right - e * 1.6, y - e);
      ctx.lineTo(right, y - e);
      ctx.lineTo(right, y + e * 0.6);
      ctx.moveTo(right - e * 2.2, y + e);
      ctx.lineTo(right - e * 2.2, y - e * 0.6);
      ctx.moveTo(right - e * 2.2, y + e);
      ctx.lineTo(right - e * 0.6, y + e);
      ctx.stroke();

      const all = ex.subsidiaries;
      const filtered = all.filter((s) => matches(s, q));
      ctx.globalAlpha = fade;
      ctx.font = `${fs * 0.92}px ${sans}`;
      ctx.fillStyle = c.muted;
      ctx.fillText(`${all.length.toLocaleString("en-US")} subsidiaries`, left, y + fs * 1.5);
      ctx.globalAlpha = 1;

      // Filter box.
      y = y0 + p + fs * 3.6;
      const bh = fs * 2.3;
      ctx.strokeStyle = q ? alpha(c.primary, 0.7) : alpha(c.muted, 0.4);
      ctx.beginPath();
      ctx.roundRect(left + 0.5, y + 0.5, right - left - 1, bh - 1, 4);
      ctx.stroke();
      const cy = y + bh / 2;
      ctx.strokeStyle = c.muted;
      ctx.beginPath();
      ctx.arc(left + fs * 0.95, cy - fs * 0.08, fs * 0.32, 0, Math.PI * 2);
      ctx.moveTo(left + fs * 1.18, cy + fs * 0.16);
      ctx.lineTo(left + fs * 1.42, cy + fs * 0.4);
      ctx.stroke();
      const tx = left + fs * 2;
      ctx.font = `${fs * 0.92}px ${sans}`;
      if (q) {
        ctx.fillStyle = c.fg;
        ctx.fillText(q, tx, cy);
      } else {
        ctx.fillStyle = alpha(c.muted, 0.8);
        ctx.fillText(fit(ctx, "Filter subsidiaries by name or jurisdiction…", right - tx - fs), tx, cy);
      }
      if (lt > TYPE_AT - 0.6 && lt < ERASE_AT + 1 && Math.floor(t * 2.5) % 2 === 0) {
        ctx.fillStyle = c.primary;
        ctx.fillRect(tx + (q ? ctx.measureText(q).width + 1 : 0), cy - fs * 0.55, 1.5, fs * 1.1);
      }

      // Rows: the registrant heads page 1 only, as on the site.
      y += bh + fs * 0.9;
      const pages = Math.max(1, Math.ceil(filtered.length / PER_PAGE));
      const current = Math.min(page, pages);
      const start = (current - 1) * PER_PAGE;
      const slice: (Subsidiary | null)[] = [
        ...(current === 1 ? [null] : []),
        ...filtered.slice(start, start + PER_PAGE),
      ].slice(0, rowsShown);
      const shown = (lt - changedAt) / ROW_IN;
      const jurW = Math.min(fs * 11, (right - left) * 0.36);

      slice.forEach((s, i) => {
        const a = clamp(shown - i) * fade;
        if (a <= 0) return;
        const ry = y + i * lh + lh / 2;
        if (pointer.inside && Math.abs(pointer.y - ry) < lh / 2 && pointer.x > x0 && pointer.x < x0 + cw) {
          ctx.fillStyle = alpha(c.fg, 0.06);
          ctx.fillRect(left - fs * 0.5, ry - lh / 2, right - left + fs, lh);
        }
        ctx.globalAlpha = a;
        if (!s) {
          ctx.font = `600 ${fs}px ${sans}`;
          ctx.fillStyle = c.fg;
          ctx.fillText(fit(ctx, ex.registrant.name, right - left), left, ry);
        } else {
          ctx.strokeStyle = c.muted;
          branch(ctx, left + fs * 1.5, ry, fs);
          const nx = left + fs * 2.1;
          ctx.font = `600 ${fs}px ${sans}`;
          ctx.fillStyle = c.fg;
          marked(f, fit(ctx, s.name, right - jurW - nx - fs), nx, ry, q, fs);
          ctx.font = `${fs * 0.92}px ${sans}`;
          ctx.fillStyle = c.muted;
          const jur = fit(ctx, s.jurisdiction.label, jurW);
          marked(f, jur, right - ctx.measureText(jur).width, ry, q, fs);
        }
        ctx.globalAlpha = 1;
      });

      // Count while filtering, pager on the right.
      y += rowsShown * lh + fs * 1.3;
      ctx.globalAlpha = fade;
      if (q) {
        ctx.font = `${fs * 0.92}px ${sans}`;
        ctx.fillStyle = c.muted;
        ctx.fillText(`${filtered.length} of ${all.length} subsidiaries`, left, y);
      }
      if (pages > 1) {
        ctx.font = `${fs * 0.92}px ${mono}`;
        ctx.textAlign = "center";
        const cell = fs * 1.9;
        const items = ["‹", ...pagerItems(current, pages), "›"];
        items.forEach((it, i) => {
          const px = right - (items.length - 1 - i) * cell - cell / 2;
          if (it === current) {
            ctx.strokeStyle = c.primary;
            ctx.beginPath();
            ctx.roundRect(px - cell * 0.42, y - fs * 0.75, cell * 0.84, fs * 1.5, 4);
            ctx.stroke();
          }
          ctx.fillStyle = it === current ? c.primary : c.muted;
          ctx.fillText(String(it), px, y);
        });
        ctx.textAlign = "left";
      }

      // Source line, as SectionCard's footer prints it.
      y += fs * 1.6;
      ctx.strokeStyle = alpha(c.muted, 0.25);
      ctx.beginPath();
      ctx.moveTo(left, y);
      ctx.lineTo(right, y);
      ctx.stroke();
      y += fs * 1.4;
      caps(f, "Source.", left, y, fs * 0.78);
      let sx = left + ctx.measureText("SOURCE.").width + fs * 0.9;
      ctx.font = `${fs * 0.92}px ${sans}`;
      ctx.fillStyle = c.fg;
      ctx.fillText("SEC 10-K Exhibit 21", sx, y);
      const lw = ctx.measureText("SEC 10-K Exhibit 21").width;
      ctx.fillRect(sx, y + fs * 0.6, lw, 1);
      sx += lw;
      ctx.fillStyle = c.muted;
      ctx.fillText(fit(ctx, `, filed on ${ex.filed}, retrieved ${ex.retrieved}`, right - sx), sx, y);
      ctx.globalAlpha = 1;
    };
  },
};
