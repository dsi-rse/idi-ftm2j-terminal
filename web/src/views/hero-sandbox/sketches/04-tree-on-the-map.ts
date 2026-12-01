import { isLand } from "../land-mask";
import { alpha, branch, caps, clamp, type Exhibit, fit, makeExhibit, type Sketch } from "../kit";

const NORTH = 72;
const SOUTH = -48;
const N = 44;
const LEAD = 0.8;
const STEP = 0.24; // seconds between rows
const ARC = 0.6;
const CYCLE = LEAD + N * STEP + 3.6;

type Pt = { x: number; y: number };

export const sketch: Sketch = {
  name: "Tree on the map",
  note: "The Corporate Tree with a flat dot map above it: each row sends a line from the registrant's headquarters to where that subsidiary is incorporated, and the dots grow with the count.",
  setup: () => {
    let key = "";
    let dots = new Float32Array(0);
    let geo = { mx: 0, my: 0, mw: 0, mh: 0, dot: 1 };
    let cycle = -1;
    let ex: Exhibit;

    const build = (x: number, y: number, mw: number, pitch: number) => {
      const mh = (mw * (NORTH - SOUTH)) / 360;
      const cols = Math.round(mw / pitch);
      const rows = Math.round(mh / pitch);
      const out: number[] = [];
      for (let j = 0; j < rows; j++) {
        const lat = NORTH - ((j + 0.5) / rows) * (NORTH - SOUTH);
        for (let i = 0; i < cols; i++) {
          if (isLand(lat, -180 + ((i + 0.5) / cols) * 360)) {
            out.push((i + 0.5) * (mw / cols), (j + 0.5) * (mh / rows));
          }
        }
      }
      dots = Float32Array.from(out);
      geo = { mx: x, my: y, mw, mh, dot: pitch * 0.3 };
    };
    const xy = (lat: number, lng: number): Pt => ({
      x: geo.mx + ((lng + 180) / 360) * geo.mw,
      y: geo.my + ((NORTH - lat) / (NORTH - SOUTH)) * geo.mh,
    });

    return (f) => {
      const { ctx, w, h, t, c, sans, mono } = f;
      const n = Math.floor(t / CYCLE);
      if (n !== cycle) {
        cycle = n;
        ex = makeExhibit(60 + n, N);
      }
      const lt = t - n * CYCLE;
      const fade = Math.min(clamp(lt / 0.4), clamp((CYCLE - lt) / 0.6));
      const s = (lt - LEAD) / STEP;
      const started = clamp(Math.floor(s) + 1, 0, N);

      const fs = clamp(w / 38, 9, 14);
      const lh = fs * 1.85;
      const pad = fs * 1.2;
      const left = pad;
      const right = w - pad;
      if (key !== `${w}x${h}`) {
        key = `${w}x${h}`;
        build(pad, pad + fs * 2.2, w - 2 * pad, Math.max(3, w / 110));
      }

      ctx.textBaseline = "middle";
      ctx.textAlign = "left";

      // Header.
      const places = new Map<string, { p: Pt; label: string; count: number; last: number }>();
      for (let i = 0; i < started; i++) {
        const j = ex.subsidiaries[i].jurisdiction;
        const k = `${j.lat},${j.lng}`;
        const e = places.get(k) ?? { p: xy(j.lat, j.lng), label: j.label, count: 0, last: 0 };
        e.count++;
        e.last = i;
        places.set(k, e);
      }
      ctx.globalAlpha = fade;
      caps(f, "Corporate Tree · where it is incorporated", left, pad + fs * 0.5, fs * 0.75);
      ctx.globalAlpha = 1;

      // Land.
      ctx.fillStyle = alpha(c.muted, c.dark ? 0.3 : 0.26);
      ctx.beginPath();
      for (let i = 0; i < dots.length; i += 2) {
        const x = geo.mx + dots[i];
        const y = geo.my + dots[i + 1];
        ctx.moveTo(x + geo.dot, y);
        ctx.arc(x, y, geo.dot, 0, Math.PI * 2);
      }
      ctx.fill();

      // Arcs: settled ones stay faint and stack up, the newest draws in.
      const hq = xy(ex.registrant.lat, ex.registrant.lng);
      ctx.globalAlpha = fade;
      ctx.lineCap = "round";
      for (let i = 0; i < started; i++) {
        const j = ex.subsidiaries[i].jurisdiction;
        const q = xy(j.lat, j.lng);
        const u = clamp((lt - LEAD - i * STEP) / ARC);
        const d = Math.hypot(q.x - hq.x, q.y - hq.y);
        const cp = { x: (hq.x + q.x) / 2, y: Math.min(hq.y, q.y) - d * 0.3 };
        // de Casteljau: the first u of the curve is itself a quadratic.
        const c1 = { x: hq.x + (cp.x - hq.x) * u, y: hq.y + (cp.y - hq.y) * u };
        const end = {
          x: (1 - u) ** 2 * hq.x + 2 * (1 - u) * u * cp.x + u * u * q.x,
          y: (1 - u) ** 2 * hq.y + 2 * (1 - u) * u * cp.y + u * u * q.y,
        };
        ctx.strokeStyle = u < 1 ? c.primary : alpha(c.primary, 0.22);
        ctx.lineWidth = u < 1 ? Math.max(1.2, w / 400) : 1;
        ctx.beginPath();
        ctx.moveTo(hq.x, hq.y);
        ctx.quadraticCurveTo(c1.x, c1.y, end.x, end.y);
        ctx.stroke();
        if (u < 1) {
          ctx.fillStyle = c.primary;
          ctx.beginPath();
          ctx.arc(end.x, end.y, fs * 0.22, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Places, sized by count; the top few labeled with their filed spelling.
      // A label that would collide with one already placed (or with the HQ's) is skipped.
      ctx.font = `${fs * 0.82}px ${sans}`;
      const cityW = ctx.measureText(ex.registrant.city).width;
      const placed = [{ x: hq.x - fs * 0.6 - cityW, y: hq.y - fs * 0.6, w: cityW + fs * 0.9, h: fs * 1.2 }];
      const ranked = [...places.values()].sort((a, b) => b.count - a.count);
      ranked.forEach((e, rank) => {
        const landed = lt - LEAD - e.last * STEP - ARC;
        const pulse = landed >= 0 && landed < 0.5 ? 1 - landed / 0.5 : 0;
        const rad = fs * (0.22 + 0.13 * Math.sqrt(e.count));
        ctx.fillStyle = alpha(c.primary, 0.55 + 0.45 * pulse);
        ctx.beginPath();
        ctx.arc(e.p.x, e.p.y, rad + pulse * fs * 0.3, 0, Math.PI * 2);
        ctx.fill();
        if (rank < 4 && e.count > 1) {
          ctx.font = `${fs * 0.82}px ${sans}`;
          const lx = e.p.x + rad + fs * 0.35;
          const lw = ctx.measureText(e.label).width;
          const box = { x: lx, y: e.p.y - fs * 0.6, w: lw + fs * 1.6, h: fs * 1.2 };
          const hit = (o: typeof box) =>
            o.x < box.x + box.w && box.x < o.x + o.w && o.y < box.y + box.h && box.y < o.y + o.h;
          if (placed.some(hit)) return;
          placed.push(box);
          ctx.fillStyle = c.fg;
          ctx.fillText(e.label, lx, e.p.y);
          ctx.font = `${fs * 0.82}px ${mono}`;
          ctx.fillStyle = c.primary;
          ctx.fillText(` ${e.count}`, lx + lw, e.p.y);
        }
      });
      ctx.fillStyle = c.fg;
      ctx.fillRect(hq.x - fs * 0.3, hq.y - fs * 0.3, fs * 0.6, fs * 0.6);
      ctx.font = `${fs * 0.82}px ${sans}`;
      ctx.textAlign = "right";
      ctx.fillText(ex.registrant.city, hq.x - fs * 0.6, hq.y + fs * 0.1);
      ctx.textAlign = "left";

      // Counts under the map.
      const y = geo.my + geo.mh + fs * 1.3;
      ctx.font = `${fs * 0.92}px ${sans}`;
      ctx.fillStyle = c.muted;
      ctx.fillText(`${started} of ${N} subsidiaries · ${places.size} places`, left, y);

      // The tree, scrolling as rows print.
      const listTop = y + fs * 1.1;
      const srcY = h - pad - fs * 0.4;
      const M = Math.max(3, Math.floor((srcY - fs * 1.6 - listTop) / lh));
      const scrolled = Math.max(0, Math.min(s, N - 1) + 2 - M);
      const jurW = Math.min(fs * 11, (right - left) * 0.36);
      const nx = left + fs * 2.1;
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, listTop, w, M * lh);
      ctx.clip();
      for (let i = -1; i < started; i++) {
        const ry = listTop + (i + 1 - scrolled) * lh + lh / 2;
        if (ry < listTop - lh || ry > listTop + M * lh + lh) continue;
        ctx.globalAlpha = fade * clamp((ry - listTop) / lh);
        ctx.font = `600 ${fs}px ${sans}`;
        if (i < 0) {
          ctx.fillStyle = c.fg;
          ctx.fillText(fit(ctx, ex.registrant.name, right - left), left, ry);
          continue;
        }
        const sub = ex.subsidiaries[i];
        const on = lt - LEAD - i * STEP < ARC;
        ctx.strokeStyle = c.muted;
        branch(ctx, left + fs * 1.5, ry, fs);
        ctx.fillStyle = on ? c.primary : c.fg;
        ctx.fillText(fit(ctx, sub.name, right - jurW - nx - fs), nx, ry);
        ctx.font = `${fs * 0.92}px ${sans}`;
        ctx.fillStyle = on ? c.primary : c.muted;
        ctx.textAlign = "right";
        ctx.fillText(fit(ctx, sub.jurisdiction.label, jurW), right, ry);
        ctx.textAlign = "left";
      }
      ctx.restore();

      // Source line.
      ctx.globalAlpha = fade;
      ctx.strokeStyle = alpha(c.muted, 0.25);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(left, srcY - fs * 1.4);
      ctx.lineTo(right, srcY - fs * 1.4);
      ctx.stroke();
      caps(f, "Source.", left, srcY, fs * 0.78);
      const sx = left + ctx.measureText("SOURCE.").width + fs * 0.9;
      ctx.font = `${fs * 0.92}px ${sans}`;
      ctx.fillStyle = c.muted;
      ctx.fillText(fit(ctx, `SEC 10-K Exhibit 21, filed on ${ex.filed}, retrieved ${ex.retrieved}`, right - sx), sx, srcY);
      ctx.globalAlpha = 1;
    };
  },
};
