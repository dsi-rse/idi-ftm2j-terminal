import { isLand } from "../land-mask";
import { alpha, CENTERS, clamp, FINANCIERS, PROJECTS, rng, type Sketch } from "../kit";

const NORTH = 75;
const SOUTH = -58;
const EPISODE = 5.5; // seconds per project
const ARC = 0.85; // seconds to draw one arc
const LEAD = 0.6; // pulse before the first arc leaves

type Link = { center: number; lender: string; amount: number };

export const sketch: Sketch = {
  name: "Where it lands",
  note: "A flat dot map instead of a spinning globe: each project pulses where it sits, then draws its lines back to the cities its money came from.",
  setup: () => {
    const r = rng(71);
    // Each project borrows from one to three financial centers.
    const links: Link[][] = PROJECTS.map(() => {
      const n = 1 + Math.floor(r() * 3);
      const picked: Link[] = [];
      while (picked.length < n) {
        const center = Math.floor(r() * CENTERS.length);
        if (picked.some((l) => l.center === center)) continue;
        picked.push({
          center,
          lender: FINANCIERS[Math.floor(r() * FINANCIERS.length)],
          amount: 0.2 + r() * 2.8,
        });
      }
      return picked;
    });
    let key = "";
    let dots = new Float32Array(0);
    let geo = { mx: 0, my: 0, mw: 0, mh: 0, dot: 1 };

    const build = (w: number, h: number) => {
      const s = Math.min(w, h);
      const mw = w - s * 0.08;
      const mh = (mw * (NORTH - SOUTH)) / 360;
      const pitch = Math.max(3, s / 115);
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
      geo = { mx: (w - mw) / 2, my: h * 0.47 - mh / 2, mw, mh, dot: pitch * 0.28 };
    };
    const xy = (lat: number, lng: number) => ({
      x: geo.mx + ((lng + 180) / 360) * geo.mw,
      y: geo.my + ((NORTH - lat) / (NORTH - SOUTH)) * geo.mh,
    });

    return ({ ctx, w, h, t, c, sans, mono }) => {
      const s = Math.min(w, h);
      const fs = clamp(s / 40, 8, 13);
      if (key !== `${w}x${h}`) {
        key = `${w}x${h}`;
        build(w, h);
      }

      // Land, as one path of dots.
      ctx.fillStyle = alpha(c.muted, c.dark ? 0.32 : 0.28);
      ctx.beginPath();
      for (let i = 0; i < dots.length; i += 2) {
        const x = geo.mx + dots[i];
        const y = geo.my + dots[i + 1];
        ctx.moveTo(x + geo.dot, y);
        ctx.arc(x, y, geo.dot, 0, Math.PI * 2);
      }
      ctx.fill();

      const ep = Math.floor(t / EPISODE);
      const k = ep % PROJECTS.length;
      const lt = t - ep * EPISODE;
      const fade = clamp((EPISODE - lt) / 0.6);
      const here = PROJECTS[k];
      const p = xy(here.lat, here.lng);

      // Every project sits quietly; the current one pulses.
      PROJECTS.forEach((pr, i) => {
        const q = xy(pr.lat, pr.lng);
        ctx.fillStyle = i === k ? c.primary : alpha(c.primary, 0.45);
        ctx.fillRect(q.x - s * 0.005, q.y - s * 0.005, s * 0.01, s * 0.01);
      });
      for (let ring = 0; ring < 2; ring++) {
        const u = ((lt + ring * 0.7) % 1.4) / 1.4;
        ctx.strokeStyle = alpha(c.primary, (1 - u) * 0.8 * fade);
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(p.x, p.y, s * 0.01 + u * s * 0.045, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Centers: small squares, lit when their arc arrives.
      const ls = links[k];
      CENTERS.forEach((ce, i) => {
        const q = xy(ce.lat, ce.lng);
        const idx = ls.findIndex((l) => l.center === i);
        const lit = idx >= 0 && lt > LEAD + (idx + 1) * ARC;
        ctx.fillStyle = lit ? c.fg : alpha(c.muted, 0.7);
        ctx.fillRect(q.x - s * 0.004, q.y - s * 0.004, s * 0.008, s * 0.008);
      });

      // Arcs from the project to each lender's city, one after another.
      ctx.globalAlpha = fade;
      ctx.lineWidth = Math.max(1.2, s * 0.0028);
      ctx.lineCap = "round";
      ls.forEach((l, i) => {
        const u = clamp((lt - LEAD - i * ARC) / ARC);
        if (u <= 0) return;
        const ce = CENTERS[l.center];
        const q = xy(ce.lat, ce.lng);
        const dist = Math.hypot(q.x - p.x, q.y - p.y);
        const cx = (p.x + q.x) / 2;
        const cy = Math.min(p.y, q.y) - dist * 0.35;
        ctx.strokeStyle = c.primary;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        let x = p.x;
        let y = p.y;
        for (let j = 1; j <= 32; j++) {
          const v = (j / 32) * u;
          x = (1 - v) * (1 - v) * p.x + 2 * (1 - v) * v * cx + v * v * q.x;
          y = (1 - v) * (1 - v) * p.y + 2 * (1 - v) * v * cy + v * v * q.y;
          ctx.lineTo(x, y);
        }
        ctx.stroke();
        if (u < 1) {
          ctx.fillStyle = c.primary;
          ctx.beginPath();
          ctx.arc(x, y, s * 0.006, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.font = `${fs * 0.85}px ${sans}`;
          ctx.fillStyle = c.fg;
          ctx.textBaseline = "bottom";
          ctx.fillText(ce.name, q.x + s * 0.008, q.y - s * 0.006);
        }
      });

      // Header above the map, and a short log of the current links below it.
      const pad = s * 0.04;
      ctx.textBaseline = "middle";
      ctx.textAlign = "left";
      ctx.letterSpacing = "0.08em";
      ctx.font = `${fs * 0.75}px ${sans}`;
      ctx.fillStyle = c.muted;
      ctx.globalAlpha = 1;
      ctx.fillText("PROJECT FINANCE · WHERE THE MONEY LANDS", pad, Math.max(pad, geo.my - fs * 2.4));
      ctx.letterSpacing = "0px";

      ctx.globalAlpha = fade;
      let y = geo.my + geo.mh + fs * 2.2;
      const lh = fs * 1.7;
      ctx.font = `600 ${fs}px ${sans}`;
      ctx.fillStyle = c.primary;
      ctx.fillText(`${here.kind} · ${here.country}`, pad, y);
      ls.forEach((l, i) => {
        const u = lt - LEAD - (i + 1) * ARC;
        if (u < 0) return;
        y += lh;
        ctx.globalAlpha = fade * clamp(u / 0.3);
        ctx.font = `${fs}px ${sans}`;
        ctx.fillStyle = c.fg;
        ctx.fillText(`← ${l.lender}`, pad, y);
        const lw = ctx.measureText(`← ${l.lender}`).width;
        ctx.fillStyle = c.muted;
        ctx.fillText(`  ${CENTERS[l.center].name}`, pad + lw, y);
        ctx.font = `${fs}px ${mono}`;
        ctx.fillStyle = c.fg;
        ctx.textAlign = "right";
        ctx.fillText(`$${l.amount.toFixed(1)}bn`, w - pad, y);
        ctx.textAlign = "left";
      });
      ctx.globalAlpha = 1;
    };
  },
};
