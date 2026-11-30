import { alpha, clamp, noise2, PROJECTS, rng, type Sketch } from "../kit";

const CELLS = 60; // grid cells across the short side
const LO = 0.15; // lowest contour level
const STEP = 0.025; // contour interval
const LEVELS = 28;
const SWEEP = 10; // seconds per scan pass
// Marching-squares segments per case, as edge pairs: 0 top, 1 right, 2 bottom, 3 left.
const SEG = [
  [], [3, 2], [2, 1], [3, 1], [0, 1], [3, 0, 2, 1], [0, 2], [3, 0],
  [3, 0], [0, 2], [0, 1, 3, 2], [0, 1], [3, 1], [2, 1], [3, 2], [],
];
const SPOTS = [
  [0.26, 0.3], [0.72, 0.24], [0.64, 0.7], [0.28, 0.74],
] as const;

const coord = (lat: number, lng: number) =>
  `${Math.abs(lat).toFixed(2)}°${lat < 0 ? "S" : "N"} ${Math.abs(lng).toFixed(2)}°${lng < 0 ? "W" : "E"}`;

export const sketch: Sketch = {
  name: "Survey",
  note: "Slowly shifting topographic contours with project sites and a concession boundary, swept by a scan: the land the money lands on.",
  setup: () => {
    const r = rng(23);
    const sites = [0, 6, 4, 11].map((p, i) => ({
      p: PROJECTS[p],
      nx: SPOTS[i][0] + (r() - 0.5) * 0.06,
      ny: SPOTS[i][1] + (r() - 0.5) * 0.06,
    }));
    // A rough concession polygon around the first site, in units of the short side.
    const fence = Array.from({ length: 7 }, (_, k) => {
      const a = (k / 7) * Math.PI * 2 + (r() - 0.5) * 0.4;
      const d = 0.08 + r() * 0.05;
      return [Math.cos(a) * d, Math.sin(a) * d] as const;
    });
    let field = new Float32Array(0);
    let cols = 0;
    let rows = 0;
    let px = 0;
    let py = 0;
    /** Where level `l` crosses edge `e` of the cell at (x0, y0); writes px/py. */
    const edge = (
      e: number, x0: number, y0: number, cs: number, l: number,
      a: number, b: number, cc: number, d: number,
    ) => {
      if (e === 0) {
        px = x0 + (cs * (l - a)) / (b - a);
        py = y0;
      } else if (e === 1) {
        px = x0 + cs;
        py = y0 + (cs * (l - b)) / (cc - b);
      } else if (e === 2) {
        px = x0 + (cs * (l - d)) / (cc - d);
        py = y0 + cs;
      } else {
        px = x0;
        py = y0 + (cs * (l - a)) / (d - a);
      }
    };

    return ({ ctx, w, h, t, c, mono, sans }) => {
      const m = Math.min(w, h);
      const fs = clamp(m / 44, 6.5, 12);
      const cs = m / CELLS;
      const nc = Math.ceil(w / cs) + 1;
      const nr = Math.ceil(h / cs) + 1;
      if (nc !== cols || nr !== rows) {
        cols = nc;
        rows = nr;
        field = new Float32Array(cols * rows);
      }

      // The terrain, drifting.
      const tt = t * 0.02;
      for (let j = 0; j < rows; j++) {
        for (let i = 0; i < cols; i++) {
          const x = (i / CELLS) * 4.2;
          const y = (j / CELLS) * 4.2;
          field[j * cols + i] =
            noise2(x + tt, y - tt * 0.6) * 0.62 +
            noise2(x * 2.3 - tt * 0.7, y * 2.3 + 5.2) * 0.28 +
            noise2(x * 5.1, y * 5.1 + tt) * 0.1;
        }
      }

      // Marching squares, visiting only the levels each cell actually spans.
      const paths = Array.from({ length: LEVELS }, () => new Path2D());
      for (let j = 0; j < rows - 1; j++) {
        for (let i = 0; i < cols - 1; i++) {
          const a = field[j * cols + i];
          const b = field[j * cols + i + 1];
          const cc = field[(j + 1) * cols + i + 1];
          const d = field[(j + 1) * cols + i];
          const lo = Math.min(a, b, cc, d);
          const hi = Math.max(a, b, cc, d);
          const first = Math.max(0, Math.ceil((lo - LO) / STEP));
          const last = Math.min(LEVELS - 1, Math.floor((hi - LO) / STEP));
          const x0 = i * cs;
          const y0 = j * cs;
          for (let li = first; li <= last; li++) {
            const l = LO + li * STEP;
            const seg = SEG[(a > l ? 8 : 0) | (b > l ? 4 : 0) | (cc > l ? 2 : 0) | (d > l ? 1 : 0)];
            for (let s = 0; s < seg.length; s += 2) {
              edge(seg[s], x0, y0, cs, l, a, b, cc, d);
              paths[li].moveTo(px, py);
              edge(seg[s + 1], x0, y0, cs, l, a, b, cc, d);
              paths[li].lineTo(px, py);
            }
          }
        }
      }

      paths.forEach((p, li) => {
        const index = li % 5 === 0;
        ctx.strokeStyle = alpha(c.muted, index ? 0.55 : 0.22);
        ctx.lineWidth = index ? 1.2 : 0.8;
        ctx.stroke(p);
      });

      // The scan: a trailing glow on the lines it has just crossed.
      const scanX = ((t / SWEEP) % 1) * (w + m * 0.4) - m * 0.2;
      const g = ctx.createLinearGradient(scanX - m * 0.14, 0, scanX + m * 0.01, 0);
      g.addColorStop(0, alpha(c.primary, 0));
      g.addColorStop(0.9, alpha(c.primary, 0.85));
      g.addColorStop(1, alpha(c.primary, 0));
      ctx.strokeStyle = g;
      ctx.lineWidth = 1.2;
      paths.forEach((p) => ctx.stroke(p));
      ctx.fillStyle = alpha(c.primary, 0.5);
      ctx.fillRect(scanX, 0, 1, h);

      // Feather the edges so the map has no hard frame.
      const mask = ctx.createRadialGradient(w / 2, h / 2, m * 0.3, w / 2, h / 2, m * 0.72);
      mask.addColorStop(0, alpha(c.fg, 1));
      mask.addColorStop(1, alpha(c.fg, 0));
      ctx.globalCompositeOperation = "destination-in";
      ctx.fillStyle = mask;
      ctx.fillRect(0, 0, w, h);
      ctx.globalCompositeOperation = "source-over";

      // Concession boundary around the first site.
      const s0x = sites[0].nx * w;
      const s0y = sites[0].ny * h;
      ctx.setLineDash([4, 3]);
      ctx.strokeStyle = alpha(c.primary, 0.6);
      ctx.lineWidth = 1;
      ctx.beginPath();
      fence.forEach(([fx, fy], k) => {
        if (k === 0) ctx.moveTo(s0x + fx * m, s0y + fy * m);
        else ctx.lineTo(s0x + fx * m, s0y + fy * m);
      });
      ctx.closePath();
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.textBaseline = "middle";
      ctx.font = `${fs * 0.72}px ${sans}`;
      ctx.letterSpacing = "0.08em";
      ctx.fillStyle = alpha(c.primary, 0.8);
      ctx.fillText("CONCESSION", s0x - m * 0.08, s0y - m * 0.15);
      ctx.fillStyle = c.muted;
      ctx.fillText("CONTOUR INTERVAL 20 M", m * 0.04, h - m * 0.04);
      ctx.letterSpacing = "0px";

      // Site markers: crosshairs that light up as the scan passes.
      for (const s of sites) {
        const x = s.nx * w;
        const y = s.ny * h;
        const passed = scanX - x;
        const glow = passed > 0 ? clamp(1 - passed / (m * 0.35)) : 0;
        const rr = fs * 0.7;
        ctx.strokeStyle = alpha(c.primary, 0.55 + 0.45 * glow);
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(x, y, rr, 0, Math.PI * 2);
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          ctx.moveTo(x + dx * rr, y + dy * rr);
          ctx.lineTo(x + dx * rr * 1.9, y + dy * rr * 1.9);
        }
        ctx.stroke();
        ctx.fillStyle = c.primary;
        ctx.fillRect(x - 1, y - 1, 2, 2);
        if (glow > 0) {
          ctx.strokeStyle = alpha(c.primary, 0.5 * glow);
          ctx.beginPath();
          ctx.arc(x, y, rr * (1 + (1 - glow) * 3), 0, Math.PI * 2);
          ctx.stroke();
        }

        const right = s.nx < 0.6;
        const lx = x + (right ? rr * 2.4 : -rr * 2.4);
        ctx.textAlign = right ? "left" : "right";
        ctx.font = `600 ${fs}px ${sans}`;
        ctx.fillStyle = glow > 0.2 ? c.primary : c.fg;
        ctx.fillText(`${s.p.kind} · ${s.p.country}`, lx, y - fs * 0.55);
        ctx.font = `${fs * 0.85}px ${mono}`;
        ctx.fillStyle = c.muted;
        ctx.fillText(coord(s.p.lat, s.p.lng), lx, y + fs * 0.75);
        ctx.textAlign = "left";
      }
    };
  },
};
