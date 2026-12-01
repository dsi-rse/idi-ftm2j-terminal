import { alpha, branch, caps, clamp, easeInOut, type Exhibit, fit, lerp, makeExhibit, type Sketch } from "../kit";

const K = 7; // filing lines per page
const PAGES = 3;
const LEAD = 0.8;
const STEP = 0.42; // seconds per line read
const FLY = 0.38;
const CYCLE = LEAD + K * PAGES * STEP + 2.6;

export const sketch: Sketch = {
  name: "As filed",
  note: "The Exhibit 21 itself on top, read line by line; each line drops into the Corporate Tree below unchanged, the way the site reproduces names and jurisdictions exactly as filed.",
  setup: () => {
    let cycle = -1;
    let ex: Exhibit;

    return (f) => {
      const { ctx, w, h, t, c, sans, mono } = f;
      const n = Math.floor(t / CYCLE);
      if (n !== cycle) {
        cycle = n;
        ex = makeExhibit(20 + n, K * PAGES);
      }
      const lt = t - n * CYCLE;
      const fade = Math.min(clamp(lt / 0.4), clamp((CYCLE - lt) / 0.5));
      const s = (lt - LEAD) / STEP;
      const read = Math.floor(s); // index of the line being read, -1 before the first

      const fs = clamp(w / 38, 9, 14);
      const dfs = fs * 0.85;
      const dlh = dfs * 1.5;
      const lh = fs * 1.85;
      const pad = fs * 1.2;
      const left = pad;
      const right = w - pad;
      ctx.textBaseline = "middle";
      ctx.globalAlpha = fade;

      // Where the document lives.
      let y = pad + fs * 0.5;
      ctx.font = `${fs * 0.78}px ${mono}`;
      ctx.fillStyle = c.muted;
      ctx.fillText(
        fit(ctx, `sec.gov/Archives/edgar/data/${Number(ex.cik)}/ex21.htm`, right - left),
        left,
        y,
      );

      // The filing page.
      const docTop = y + fs;
      const docH = dlh * (K + 4.2);
      const page = Math.floor(clamp(read, 0, K * PAGES - 1) / K);
      ctx.fillStyle = alpha(c.fg, c.dark ? 0.05 : 0.035);
      ctx.strokeStyle = alpha(c.muted, 0.25);
      ctx.beginPath();
      ctx.roundRect(left + 0.5, docTop + 0.5, right - left - 1, docH, 2);
      ctx.fill();
      ctx.stroke();
      const dl = left + fs;
      const dr = right - fs;
      y = docTop + dlh;
      ctx.textAlign = "center";
      ctx.font = `600 ${dfs}px ${sans}`;
      ctx.fillStyle = alpha(c.fg, 0.8);
      ctx.fillText("Exhibit 21", w / 2, y);
      ctx.font = `${dfs}px ${sans}`;
      ctx.fillText(fit(ctx, `Subsidiaries of ${ex.registrant.name}`, dr - dl), w / 2, y + dlh);
      ctx.textAlign = "left";
      y += dlh * 2.2;
      ctx.fillStyle = c.muted;
      ctx.fillText("Name", dl, y);
      ctx.textAlign = "right";
      ctx.fillText(fit(ctx, "Jurisdiction of Incorporation", (dr - dl) * 0.45), dr, y);
      ctx.fillText(`${page + 1} of ${PAGES}`, dr, docTop + dlh);
      ctx.textAlign = "left";
      ctx.fillStyle = alpha(c.muted, 0.4);
      ctx.fillRect(dl, y + dlh * 0.5, dr - dl, 1);
      const linesTop = y + dlh;
      const lineY = (i: number) => linesTop + (i % K) * dlh;
      for (let k = 0; k < K; k++) {
        const i = page * K + k;
        const sub = ex.subsidiaries[i];
        const ly = lineY(i);
        const done = i < read;
        if (i === read) {
          ctx.fillStyle = alpha(c.primary, 0.18 * (1 - (s - read)) + 0.06);
          ctx.fillRect(dl - fs * 0.4, ly - dlh / 2, dr - dl + fs * 0.8, dlh);
        }
        ctx.font = `${dfs}px ${sans}`;
        ctx.fillStyle = alpha(c.fg, done ? 0.35 : 0.75);
        ctx.fillText(fit(ctx, sub.name, (dr - dl) * 0.55), dl, ly);
        ctx.textAlign = "right";
        ctx.fillText(sub.jurisdiction.label, dr, ly);
        ctx.textAlign = "left";
        if (i <= read) {
          ctx.fillStyle = c.primary;
          ctx.fillRect(left + fs * 0.35, ly - dfs * 0.35, 2, dfs * 0.7);
        }
      }

      // Between the two: what the pipeline does to a line, which is nothing.
      y = docTop + docH + fs * 1.6;
      caps(f, "↓ Reproduced as filed", left, y, fs * 0.75);

      // The tree, scrolling as lines land.
      const treeTop = y + fs * 1.2;
      const srcY = h - pad - fs * 0.4;
      const M = Math.max(3, Math.floor((srcY - fs * 1.6 - treeTop) / lh));
      const scrolled = Math.max(0, Math.min(s, K * PAGES - 1) + 2 - M);
      const slotY = (row: number) => treeTop + (row - scrolled) * lh + lh / 2;
      const jurW = Math.min(fs * 11, (right - left) * 0.36);
      const nx = left + fs * 2.1;

      ctx.save();
      ctx.beginPath();
      ctx.rect(0, treeTop, w, M * lh);
      ctx.clip();
      const row = (name: string, jur: string | null, ry: number, size: number, on: boolean) => {
        ctx.font = `600 ${size}px ${sans}`;
        ctx.fillStyle = on ? c.primary : c.fg;
        if (jur === null) {
          ctx.fillText(fit(ctx, name, right - left), left, ry);
          return;
        }
        ctx.fillText(fit(ctx, name, right - jurW - nx - fs), nx, ry);
        ctx.font = `${size * 0.92}px ${sans}`;
        ctx.fillStyle = on ? c.primary : c.muted;
        ctx.textAlign = "right";
        ctx.fillText(fit(ctx, jur, jurW), right, ry);
        ctx.textAlign = "left";
      };
      const ry0 = slotY(0);
      const topFade = (ry: number) => clamp((ry - treeTop) / lh);
      ctx.globalAlpha = fade * topFade(ry0);
      row(ex.registrant.name, null, ry0, fs, false);
      ex.subsidiaries.forEach((sub, i) => {
        const u = clamp((lt - LEAD - i * STEP) / FLY);
        if (u >= 1) {
          const ry = slotY(i + 1);
          ctx.globalAlpha = fade * topFade(ry);
          ctx.strokeStyle = c.muted;
          branch(ctx, left + fs * 1.5, ry, fs);
          row(sub.name, sub.jurisdiction.label, ry, fs, lt - LEAD - i * STEP - FLY < 0.35);
        }
      });
      ctx.restore();

      // Lines in flight, drawn over both.
      ex.subsidiaries.forEach((sub, i) => {
        const u = clamp((lt - LEAD - i * STEP) / FLY);
        if (u <= 0 || u >= 1) return;
        const v = easeInOut(u);
        const ry = lerp(lineY(i), slotY(i + 1), v);
        ctx.globalAlpha = fade;
        ctx.font = `600 ${lerp(dfs, fs, v)}px ${sans}`;
        ctx.fillStyle = c.primary;
        ctx.fillText(fit(ctx, sub.name, right - jurW - nx - fs), lerp(dl, nx, v), ry);
        ctx.textAlign = "right";
        ctx.font = `${lerp(dfs, fs * 0.92, v)}px ${sans}`;
        ctx.fillText(sub.jurisdiction.label, lerp(dr, right, v), ry);
        ctx.textAlign = "left";
      });

      // Source line.
      ctx.globalAlpha = fade;
      ctx.strokeStyle = alpha(c.muted, 0.25);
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
