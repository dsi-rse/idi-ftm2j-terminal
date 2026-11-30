import { alpha, clamp, entityName, JURISDICTIONS, pick, PROJECTS, rng, type Sketch } from "../kit";

const S = 0.55; // each shell is this fraction of its parent
const PX = 0.58; // where the nesting converges, in box units — off-center on purpose
const PY = 0.6;
const LEVEL = 3.6; // seconds to zoom through one shell
const DEPTH = 10; // shells drawn per frame
const PER_PROJECT = 4; // shells per core project before it changes

type Layer = { name: string; jur: string; stake: number };

export const sketch: Sketch = {
  name: "Shell within shell",
  note: "An endless zoom through holding companies, each in another jurisdiction, toward a mine that never gets closer: how ownership hides.",
  setup: () => {
    const layers = new Map<number, Layer>();
    const layer = (L: number): Layer => {
      let l = layers.get(L);
      if (!l) {
        const r = rng(L * 7919 + 5);
        const j = pick(r, JURISDICTIONS);
        const base = entityName(r).split(" ").slice(0, 2).join(" ");
        l = {
          name: `${base} ${j.suffix}`,
          jur: j.name,
          stake: r() < 0.65 ? 100 : Math.round(51 + r() * 49),
        };
        layers.set(L, l);
        if (layers.size > 64) layers.delete(layers.keys().next().value as number);
      }
      return l;
    };

    return ({ ctx, w, h, t, c, mono, sans }) => {
      const m = Math.min(w, h);
      const side0 = m * 0.84;
      const cx = w / 2;
      const cy = h / 2;
      // Exponential zoom about the fixed point, wrapped every shell so it loops.
      const z = t / LEVEL;
      const base = Math.floor(z);
      const ph = z - base;
      const zoom = S ** -ph;
      ctx.textBaseline = "middle";

      for (let j = 0; j < DEPTH; j++) {
        const k = side0 * S ** j * zoom;
        if (k < 3) break;
        const x = cx - PX * k;
        const y = cy - PY * k;
        const a = j === 0 ? 1 - ph : clamp((k - m * 0.015) / (m * 0.05));
        if (a <= 0) continue;

        ctx.fillStyle = alpha(c.fg, 0.022 * a);
        ctx.fillRect(x, y, k, k);
        ctx.strokeStyle = alpha(c.muted, 0.55 * a);
        ctx.lineWidth = 1;
        ctx.strokeRect(x, y, k, k);

        // Corner brackets hand over from the shell we are leaving to the next.
        const tick = j === 0 ? 1 - ph : j === 1 ? ph : 0;
        if (tick > 0) {
          const L = k * 0.06;
          ctx.strokeStyle = alpha(c.primary, 0.9 * tick);
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          for (const [ox, oy, sx, sy] of [
            [x, y, 1, 1], [x + k, y, -1, 1], [x, y + k, 1, -1], [x + k, y + k, -1, -1],
          ]) {
            ctx.moveTo(ox + sx * L, oy);
            ctx.lineTo(ox, oy);
            ctx.lineTo(ox, oy + sy * L);
          }
          ctx.stroke();
        }

        const fs = Math.min(k * 0.045, m * 0.04);
        if (fs < 5.5) continue;
        const l = layer(base + j);
        const lx = x + fs * 0.9;
        const ly = y + fs * 1.4;
        ctx.globalAlpha = a * clamp((fs - 5.5) / 3);
        ctx.font = `600 ${fs}px ${sans}`;
        ctx.fillStyle = c.fg;
        ctx.fillText(l.name, lx, ly);
        ctx.font = `${fs * 0.85}px ${mono}`;
        ctx.fillStyle = c.muted;
        ctx.textAlign = "right";
        ctx.fillText(`L${base + j + 1}`, x + k - fs * 0.9, ly);
        ctx.textAlign = "left";
        ctx.font = `${fs * 0.85}px ${sans}`;
        ctx.fillText(l.jur, lx, ly + fs * 1.35);
        const jw = ctx.measureText(l.jur).width;
        ctx.font = `${fs * 0.85}px ${mono}`;
        ctx.fillText(`${l.stake}%`, lx + jw + fs * 0.7, ly + fs * 1.35);
        ctx.globalAlpha = 1;
      }

      // The core: the asset all of this is wrapped around.
      const pr = PROJECTS[Math.floor(base / PER_PROJECT) % PROJECTS.length];
      const pz = z % PER_PROJECT;
      const pa = clamp(pz / 0.4) * clamp((PER_PROJECT - pz) / 0.4);
      const fs = clamp(m * 0.032, 7, 15);
      const label = `${pr.kind} · ${pr.country}`;
      ctx.font = `600 ${fs}px ${sans}`;
      const tw = ctx.measureText(label).width;
      ctx.globalAlpha = pa;
      ctx.fillStyle = alpha(c.bg, 0.85);
      ctx.fillRect(cx + fs * 0.7, cy - fs * 0.85, tw + fs * 0.9, fs * 1.7);
      ctx.fillStyle = c.primary;
      ctx.fillText(label, cx + fs * 1.15, cy);
      ctx.beginPath();
      ctx.arc(cx, cy, fs * 0.25, 0, Math.PI * 2);
      ctx.fill();
      const ring = (t * 0.6) % 1;
      ctx.strokeStyle = alpha(c.primary, 0.6 * (1 - ring) * pa);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(cx, cy, fs * (0.3 + ring * 1.2), 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;

      // Depth counter, in the label voice.
      const hf = clamp(m * 0.024, 7, 11);
      ctx.font = `${hf}px ${sans}`;
      ctx.letterSpacing = "0.08em";
      ctx.fillStyle = c.muted;
      ctx.fillText("LAYERS DEEP", m * 0.04, h - m * 0.04);
      const lw = ctx.measureText("LAYERS DEEP").width;
      ctx.letterSpacing = "0px";
      ctx.font = `${hf * 1.2}px ${mono}`;
      ctx.fillStyle = c.primary;
      ctx.fillText(String(base + 1), m * 0.04 + lw + hf * 0.8, h - m * 0.04);
    };
  },
};
