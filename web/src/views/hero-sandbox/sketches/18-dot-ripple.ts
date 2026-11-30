import { alpha, clamp, PROJECTS, type Sketch } from "../kit";

type Ripple = { x: number; y: number; born: number };

const PERIOD = 6.5; // seconds between ripples from one site
const LIFE = 5; // seconds a ripple travels
const COLS = 42; // dots across the short side

/** Sites in a unit square, each standing for one project. */
const SITES = [
  { x: 0.22, y: 0.3, p: PROJECTS[0] },
  { x: 0.74, y: 0.22, p: PROJECTS[1] },
  { x: 0.62, y: 0.72, p: PROJECTS[3] },
  { x: 0.27, y: 0.76, p: PROJECTS[4] },
  { x: 0.86, y: 0.52, p: PROJECTS[6] },
];

export const sketch: Sketch = {
  name: "Ripples",
  note: "The globe's hex dots laid flat and quiet: each project sends out a ripple, and where two ripples meet their sources are drawn together.",
  setup: () => {
    const ripples: Ripple[] = [];
    const touch: Ripple[] = [];
    const lit: number[] = [];
    let lastTouch = -1;
    let lx = 0;
    let ly = 0;

    return ({ ctx, w, h, t, pointer, c, sans }) => {
      const s = Math.min(w, h);
      const ox = (w - s) / 2;
      const oy = (h - s) / 2;
      const sp = s / COLS;
      const rowH = sp * 0.866;
      const speed = s * 0.13;
      const band = sp * 2.6;

      // The pointer drops its own ripple once it has moved a little.
      if (
        pointer.inside &&
        t - lastTouch > 0.45 &&
        Math.hypot(pointer.x - lx, pointer.y - ly) > sp * 3
      ) {
        touch.push({ x: pointer.x, y: pointer.y, born: t });
        lastTouch = t;
        lx = pointer.x;
        ly = pointer.y;
      }
      while (touch.length && t - touch[0].born > LIFE) touch.shift();

      // Each site's current ripple, staggered so they don't pulse together.
      ripples.length = 0;
      SITES.forEach((site, i) => {
        const phase = i * 1.7;
        const born = Math.floor((t + phase) / PERIOD) * PERIOD - phase;
        if (t - born < LIFE) {
          ripples.push({ x: ox + site.x * s, y: oy + site.y * s, born });
        }
      });
      ripples.push(...touch);

      lit.length = 0;
      ctx.fillStyle = alpha(c.muted, c.dark ? 0.35 : 0.3);
      ctx.beginPath();
      const base = Math.max(0.6, sp * 0.13);
      for (let row = 0, y = oy + rowH / 2 - Math.ceil(oy / rowH) * rowH; y < h; row++, y += rowH) {
        for (let x = ox + (row % 2 ? sp : sp / 2) - Math.ceil(ox / sp) * sp; x < w; x += sp) {
          let g = 0;
          let dx = 0;
          let dy = 0;
          for (const rp of ripples) {
            const ex = x - rp.x;
            const ey = y - rp.y;
            const d = Math.hypot(ex, ey) || 1;
            const off = d - speed * (t - rp.born);
            if (off > band * 2 || off < -band * 2) continue;
            const life = 1 - (t - rp.born) / LIFE;
            const k = Math.exp(-((off / band) ** 2)) * life * life;
            g += k;
            dx += (ex / d) * k;
            dy += (ey / d) * k;
          }
          const px = x + dx * sp * 0.45;
          const py = y + dy * sp * 0.45;
          if (g > 0.06) lit.push(px, py, Math.min(g, 1));
          ctx.moveTo(px + base, py);
          ctx.arc(px, py, base, 0, Math.PI * 2);
        }
      }
      ctx.fill();

      for (let i = 0; i < lit.length; i += 3) {
        const g = lit[i + 2];
        ctx.fillStyle = alpha(c.primary, 0.25 + 0.75 * g);
        ctx.beginPath();
        ctx.arc(lit[i], lit[i + 1], base + g * sp * 0.16, 0, Math.PI * 2);
        ctx.fill();
      }

      // Where two wavefronts first touch, tie their sources together briefly.
      ctx.lineWidth = Math.max(1, s * 0.002);
      for (let i = 0; i < ripples.length; i++) {
        for (let j = i + 1; j < ripples.length; j++) {
          const a = ripples[i];
          const b = ripples[j];
          const d = Math.hypot(b.x - a.x, b.y - a.y);
          const over = speed * (t - a.born) + speed * (t - b.born) - d;
          if (over < 0 || over > s * 0.3) continue;
          const fade = (1 - over / (s * 0.3)) * clamp(1 - (t - Math.min(a.born, b.born)) / LIFE + 0.3);
          ctx.strokeStyle = alpha(c.primary, 0.7 * fade);
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.stroke();
        }
      }

      // Site markers, labelled once there is room for words.
      const m = Math.max(2, sp * 0.3);
      const fs = s * 0.021;
      ctx.font = `${fs}px ${sans}`;
      ctx.textBaseline = "middle";
      for (const site of SITES) {
        const x = ox + site.x * s;
        const y = oy + site.y * s;
        ctx.fillStyle = c.primary;
        ctx.fillRect(x - m, y - m, m * 2, m * 2);
        if (s > 280) {
          const left = site.x > 0.6;
          ctx.textAlign = left ? "right" : "left";
          ctx.fillStyle = c.muted;
          ctx.fillText(`${site.p.kind}, ${site.p.country}`, x + (left ? -m : m) * 2.5, y);
        }
      }
    };
  },
};
