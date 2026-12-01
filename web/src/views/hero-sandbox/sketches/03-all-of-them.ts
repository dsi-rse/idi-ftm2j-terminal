import {
  alpha,
  branch,
  caps,
  clamp,
  easeInOut,
  type Exhibit,
  filterQuery,
  fit,
  lerp,
  makeExhibit,
  matches,
  type Sketch,
} from "../kit";

const C = 6; // columns in the zoomed-out wall
const CYCLE = 16;
const OUT = [2.2, 5.2] as const; // zoom out
const TYPE_AT = 6.2;
const TYPE_STEP = 0.16;
const IN = [9, 12] as const; // zoom in to one match

type Cam = { z: number; cx: number; cy: number };

export const sketch: Sketch = {
  name: "All of them",
  note: "The card's ten rows pull back until a whole Exhibit 21 fills the frame, hundreds of rows deep; a filter lights the few that matter and the view drops back in on one.",
  setup: () => {
    let key = "";
    let ex: Exhibit;
    let query = "";
    let R = 1;
    let target = 1;
    let widths: { name: number; jur: number }[] = [];

    return (f) => {
      const { ctx, w, h, t, c, sans } = f;
      const n = Math.floor(t / CYCLE);
      const lt = t - n * CYCLE;
      const fade = Math.min(clamp(lt / 0.4), clamp((CYCLE - lt) / 0.6));

      const fs = clamp(w / 38, 9, 14);
      const lh = fs * 1.85;
      const pad = fs * 1.2;
      const L = pad;
      const T = pad + fs * 5;
      const vw = w - 2 * pad;
      const vh = h - T - pad;
      const g = fs * 2;
      const colX = (j: number) => j * (vw + g);
      const wallW = colX(C) - g;
      const zMin = vw / wallW;

      if (key !== `${n}:${w}x${h}`) {
        key = `${n}:${w}x${h}`;
        R = Math.min(120, Math.floor(vh / (lh * zMin)));
        ex = makeExhibit(40 + n, C * R - 1);
        query = filterQuery(ex);
        // ponytail: widths measured once per cycle; bars stand in for text when zoomed out.
        widths = ex.subsidiaries.map((s) => {
          ctx.font = `600 ${fs}px ${sans}`;
          const name = ctx.measureText(s.name).width;
          ctx.font = `${fs * 0.92}px ${sans}`;
          return { name, jur: ctx.measureText(s.jurisdiction.label).width };
        });
        // The view lands on the match nearest the wall's center, so the zoom keeps it in frame.
        let best = Infinity;
        ex.subsidiaries.forEach((s, i) => {
          const d = Math.hypot(
            colX(Math.floor((i + 1) / R)) + vw / 2 - wallW / 2,
            (((i + 1) % R) - R / 2) * lh,
          );
          if (matches(s, query) && d < best) {
            best = d;
            target = i + 1;
          }
        });
      }

      const typed = clamp(Math.floor((lt - TYPE_AT) / TYPE_STEP) + 1, 0, query.length);
      const q = query.slice(0, typed);
      const lit = typed === query.length ? clamp((lt - TYPE_AT - query.length * TYPE_STEP) / 0.5) : 0;

      // Camera: the world point at the view's center, and a zoom.
      const A: Cam = { z: 1, cx: vw / 2, cy: vh / 2 };
      const B: Cam = { z: zMin, cx: wallW / 2, cy: (R * lh) / 2 };
      const Z: Cam = {
        z: 1,
        cx: colX(Math.floor(target / R)) + vw / 2,
        cy: (target % R) * lh + lh / 2,
      };
      const tween = (a: Cam, b: Cam, u: number): Cam => {
        const v = easeInOut(clamp(u));
        return {
          z: Math.exp(lerp(Math.log(a.z), Math.log(b.z), v)),
          cx: lerp(a.cx, b.cx, v),
          cy: lerp(a.cy, b.cy, v),
        };
      };
      const cam =
        lt < IN[0]
          ? tween(A, B, (lt - OUT[0]) / (OUT[1] - OUT[0]))
          : tween(B, Z, (lt - IN[0]) / (IN[1] - IN[0]));
      const { z } = cam;
      const sx = (wx: number) => L + vw / 2 + (wx - cam.cx) * z;
      const sy = (wy: number) => T + vh / 2 + (wy - cam.cy) * z;
      const text = clamp((z - 0.32) / 0.25);

      ctx.textBaseline = "middle";
      ctx.globalAlpha = fade;

      // Header and filter, in screen space.
      const filtered = q ? ex.subsidiaries.filter((s) => matches(s, q)).length : 0;
      caps(f, "Corporate Tree", L, pad + fs * 0.5, fs * 0.78);
      ctx.font = `${fs * 0.92}px ${sans}`;
      ctx.fillStyle = c.muted;
      ctx.textAlign = "right";
      const total = ex.subsidiaries.length.toLocaleString("en-US");
      ctx.fillText(q ? `${filtered} of ${total} subsidiaries` : `${total} subsidiaries`, w - pad, pad + fs * 0.5);
      ctx.textAlign = "left";
      const by = pad + fs * 1.6;
      const bh = fs * 2.2;
      ctx.strokeStyle = q ? alpha(c.primary, 0.7) : alpha(c.muted, 0.4);
      ctx.beginPath();
      ctx.roundRect(L + 0.5, by + 0.5, vw - 1, bh - 1, 4);
      ctx.stroke();
      ctx.fillStyle = q ? c.fg : alpha(c.muted, 0.8);
      ctx.fillText(q || fit(ctx, "Filter subsidiaries by name or jurisdiction…", vw - fs * 2), L + fs * 0.8, by + bh / 2);
      if (lt > TYPE_AT - 0.6 && Math.floor(t * 2.5) % 2 === 0) {
        ctx.fillStyle = c.primary;
        ctx.fillRect(L + fs * 0.8 + ctx.measureText(q).width + 1, by + bh / 2 - fs * 0.55, 1.5, fs * 1.1);
      }

      // The wall.
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, T, w, vh);
      ctx.clip();
      // The first screen prints in; the rest were always there, revealed by the zoom.
      const printed = lt < OUT[0] ? lt / 0.05 : Infinity;
      for (let i = 0; i < C * R; i++) {
        if (i >= printed) break;
        const wx = colX(Math.floor(i / R));
        const wy = (i % R) * lh + lh / 2;
        const x = sx(wx);
        const y = sy(wy);
        if (y < T - lh || y > T + vh + lh || x > w || x + vw * z < 0) continue;
        const sub = i === 0 ? null : ex.subsidiaries[i - 1];
        const hit = sub !== null && matches(sub, query);
        const on = hit && lit > 0;
        const dim = sub && !hit ? 1 - 0.7 * lit : 1;
        const color = on ? c.primary : c.fg;
        const right = x + vw * z;
        const nx = x + (sub ? fs * 2.1 : 0) * z;

        if (text < 1) {
          // Zoomed out: each row is a bar of its name's length, and its jurisdiction's.
          ctx.globalAlpha = fade * (1 - text) * dim;
          const bh2 = Math.max(1, fs * 0.62 * z);
          const wd = sub ? widths[i - 1] : { name: vw * 0.5, jur: 0 };
          ctx.fillStyle = on ? c.primary : alpha(c.fg, 0.55);
          ctx.fillRect(nx, y - bh2 / 2, Math.min(wd.name, vw * 0.6) * z, bh2);
          ctx.fillStyle = on ? c.primary : alpha(c.muted, 0.7);
          ctx.fillRect(right - wd.jur * z, y - bh2 / 2, wd.jur * z, bh2);
        }
        if (text > 0) {
          ctx.globalAlpha = fade * text * dim;
          if (i === target && lt > IN[0]) {
            ctx.fillStyle = alpha(c.primary, 0.12);
            ctx.fillRect(x - fs * 0.5 * z, y - (lh / 2) * z, (vw + fs) * z, lh * z);
          }
          ctx.font = `600 ${fs * z}px ${sans}`;
          ctx.fillStyle = sub ? color : c.fg;
          const jw = Math.min(fs * 11, vw * 0.36) * z;
          ctx.fillText(fit(ctx, sub ? sub.name : ex.registrant.name, right - jw - nx - fs * z), nx, y);
          if (sub) {
            ctx.strokeStyle = c.muted;
            branch(ctx, x + fs * 1.5 * z, y, fs * z);
            ctx.font = `${fs * 0.92 * z}px ${sans}`;
            ctx.fillStyle = on ? c.primary : c.muted;
            ctx.textAlign = "right";
            ctx.fillText(fit(ctx, sub.jurisdiction.label, jw), right, y);
            ctx.textAlign = "left";
          }
        }
      }
      ctx.restore();
      ctx.globalAlpha = 1;
    };
  },
};
