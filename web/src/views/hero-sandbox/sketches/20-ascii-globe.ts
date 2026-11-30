import { alpha, CENTERS, clamp, PROJECTS, rng, type Sketch } from "../kit";
import { isLand } from "../land-mask";

const RAMP = " .:-=+*#%@";
const OCEAN = RAMP.length; // grid code for a sparse ocean dot
const DEG = Math.PI / 180;
const TILT = 18 * DEG;
const SPIN = 5 * DEG; // radians per second
const START = 15 * DEG;
const ROUTE_EVERY = 7; // seconds per traced route
const ROUTE_STEPS = 80;
// Light from the upper left, slightly in front.
const LX = -0.45;
const LY = 0.55;
const LZ = 0.7;

const PATH = 1;
const SITE = 2;
const HUB = 3;

const hash = (i: number, j: number) => {
  const s = Math.sin(i * 127.1 + j * 311.7) * 43758.5453;
  return s - Math.floor(s);
};

export const sketch: Sketch = {
  name: "Text-mode globe",
  note: "The globe kept but redrawn in characters, the way the terminal draws everything else, and spun slowly while a route is traced from a project to the city that finances it.",
  setup: () => {
    const r = rng(2020);
    const marks = new Map<number, number>();
    const route = new Float32Array(ROUTE_STEPS * 2);
    let grid = new Uint8Array(0);
    let cycle = -1;
    let site = 0;
    let hub = 0;

    return ({ ctx, w, h, t, c, mono, sans }) => {
      const s = Math.min(w, h);
      const R = s * 0.42;
      const cx = w / 2;
      const cy = h / 2 - s * 0.025;
      const lam0 = START - t * SPIN;
      const sinT = Math.sin(TILT);
      const cosT = Math.cos(TILT);

      const fs = Math.max(4, s / 46);
      ctx.font = `${fs}px ${mono}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      const cw = ctx.measureText("0").width || fs * 0.6;
      const ch = fs * 1.12;
      const cols = Math.ceil((2 * R) / cw) + 2;
      const rows = Math.ceil((2 * R) / ch) + 2;
      const x0 = cx - (cols / 2) * cw;
      const y0 = cy - (rows / 2) * ch;
      if (grid.length !== cols * rows) grid = new Uint8Array(cols * rows);

      const front = (lat: number, lng: number) => {
        const cl = Math.cos(lat);
        const dl = lng - lam0;
        return {
          x: cx + cl * Math.sin(dl) * R,
          y: cy - (cosT * Math.sin(lat) - sinT * cl * Math.cos(dl)) * R,
          z: sinT * Math.sin(lat) + cosT * cl * Math.cos(dl),
        };
      };
      const cell = (x: number, y: number) =>
        Math.floor((y - y0) / ch) * 512 + Math.floor((x - x0) / cw);

      // A new route each cycle, from a project currently facing the viewer.
      const n = Math.floor(t / ROUTE_EVERY);
      if (n !== cycle) {
        cycle = n;
        const facing = PROJECTS.map((_, i) => i).filter(
          (i) => front(PROJECTS[i].lat * DEG, PROJECTS[i].lng * DEG).z > 0.3,
        );
        site = facing.length ? facing[Math.floor(r() * facing.length)] : n % PROJECTS.length;
        const byZ = CENTERS.map((q, i) => ({ i, z: front(q.lat * DEG, q.lng * DEG).z })).sort(
          (a, b) => b.z - a.z,
        );
        hub = byZ[Math.floor(r() * 2)].i;
        // Great circle by slerp between the two unit vectors.
        const unit = (lat: number, lng: number) => [
          Math.cos(lat) * Math.cos(lng),
          Math.cos(lat) * Math.sin(lng),
          Math.sin(lat),
        ];
        const a = unit(PROJECTS[site].lat * DEG, PROJECTS[site].lng * DEG);
        const b = unit(CENTERS[hub].lat * DEG, CENTERS[hub].lng * DEG);
        const om = Math.acos(clamp(a[0] * b[0] + a[1] * b[1] + a[2] * b[2], -1, 1)) || 1e-6;
        for (let k = 0; k < ROUTE_STEPS; k++) {
          const u = k / (ROUTE_STEPS - 1);
          const ka = Math.sin((1 - u) * om) / Math.sin(om);
          const kb = Math.sin(u * om) / Math.sin(om);
          const v = [0, 1, 2].map((d) => ka * a[d] + kb * b[d]);
          route[k * 2] = Math.asin(clamp(v[2], -1, 1));
          route[k * 2 + 1] = Math.atan2(v[1], v[0]);
        }
      }
      const lt = t - n * ROUTE_EVERY;
      const drawn = Math.floor(clamp(lt / 2.6) * ROUTE_STEPS);
      const fade = clamp((ROUTE_EVERY - lt) / 0.7);

      // Markers claim their cells first; later kinds overwrite earlier ones.
      marks.clear();
      for (let k = 0; k < drawn; k++) {
        const p = front(route[k * 2], route[k * 2 + 1]);
        if (p.z > 0) marks.set(cell(p.x, p.y), PATH);
      }
      for (const q of PROJECTS) {
        const p = front(q.lat * DEG, q.lng * DEG);
        if (p.z > 0) marks.set(cell(p.x, p.y), SITE);
      }
      for (const q of CENTERS) {
        const p = front(q.lat * DEG, q.lng * DEG);
        if (p.z > 0) marks.set(cell(p.x, p.y), HUB);
      }

      // Inverse orthographic per cell: land gets a shaded glyph, sea a sparse dot.
      for (let row = 0; row < rows; row++) {
        const ny = (cy - (y0 + (row + 0.5) * ch)) / R;
        for (let col = 0; col < cols; col++) {
          const nx = (x0 + (col + 0.5) * cw - cx) / R;
          const rho2 = nx * nx + ny * ny;
          const g = row * cols + col;
          if (rho2 > 1 || marks.has(row * 512 + col)) {
            grid[g] = 0;
            continue;
          }
          const z = Math.sqrt(1 - rho2);
          const lat = Math.asin(z * sinT + ny * cosT) / DEG;
          const lng = (lam0 + Math.atan2(nx, z * cosT - ny * sinT)) / DEG;
          const light = 0.18 + 0.82 * Math.max(0, nx * LX + ny * LY + z * LZ);
          if (isLand(lat, lng)) {
            grid[g] = Math.min(RAMP.length - 1, 2 + Math.round(light * 7));
          } else {
            const sea = light > 0.3 && hash(Math.floor(lat / 4), Math.floor(lng / 4)) < 0.2;
            grid[g] = sea ? OCEAN : 0;
          }
        }
      }

      // Three passes so each color is set once: lit land, shaded land, sea.
      const pass = (fill: string, test: (code: number) => boolean) => {
        ctx.fillStyle = fill;
        for (let row = 0; row < rows; row++) {
          const y = y0 + (row + 0.5) * ch;
          for (let col = 0; col < cols; col++) {
            const code = grid[row * cols + col];
            if (code && test(code)) {
              ctx.fillText(code === OCEAN ? "." : RAMP[code], x0 + (col + 0.5) * cw, y);
            }
          }
        }
      };
      pass(alpha(c.fg, 0.85), (k) => k !== OCEAN && k >= 6);
      pass(c.muted, (k) => k !== OCEAN && k < 6);
      pass(alpha(c.muted, 0.45), (k) => k === OCEAN);

      ctx.strokeStyle = alpha(c.muted, 0.3);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(cx, cy, R + cw * 0.4, 0, Math.PI * 2);
      ctx.stroke();

      for (const [key, kind] of marks) {
        const x = x0 + ((key % 512) + 0.5) * cw;
        const y = y0 + (Math.floor(key / 512) + 0.5) * ch;
        if (kind === PATH) {
          ctx.fillStyle = alpha(c.primary, 0.85 * fade);
          ctx.fillText("o", x, y);
        } else if (kind === SITE) {
          ctx.fillStyle = c.primary;
          ctx.fillText("X", x, y);
        } else {
          ctx.fillStyle = c.secondary;
          ctx.fillText("$", x, y);
        }
      }

      // Caption for the route being traced.
      const p = PROJECTS[site];
      ctx.font = `${Math.max(6, s * 0.022)}px ${sans}`;
      ctx.fillStyle = alpha(c.muted, fade * clamp(lt / 0.5));
      ctx.fillText(`${p.kind}, ${p.country} · financed from ${CENTERS[hub].name}`, w / 2, h - s * 0.035);
    };
  },
};
