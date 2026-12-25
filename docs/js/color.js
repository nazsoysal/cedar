// Color maths: naming a photo's main color, and shades for the drawings.
import { COLORS } from './words.js';
export const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
export const hex = c => '#' + c.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
export const mix = (a, b, t) => { const x = rgb(a), y = rgb(b); return hex(x.map((v, i) => v + (y[i] - v) * t)); };
export function lab([r, g, b]) {
  const f = v => { v /= 255; return v > 0.04045 ? ((v + 0.055) / 1.055) ** 2.4 : v / 12.92; }, R = f(r), G = f(g), B = f(b);
  const c = v => v > 0.008856 ? Math.cbrt(v) : 7.787 * v + 16 / 116, x = c((0.4124 * R + 0.3576 * G + 0.1805 * B) / 0.95047), y = c(0.2126 * R + 0.7152 * G + 0.0722 * B), z = c((0.0193 * R + 0.1192 * G + 0.9505 * B) / 1.08883);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}
const d2 = (a, b) => (a[0] - b[0]) ** 2 * 0.6 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2; // lighting changes lightness more than hue
const NAMED = Object.entries(COLORS).filter(([k]) => !['multi', 'silver', 'gold'].includes(k)).map(([k, c]) => [k, lab(rgb(c[1]))]);
export const nearest = c => { const l = lab(c); return NAMED.reduce((m, [k, x]) => { const d = d2(l, x); return d < m[1] ? [k, d] : m; }, ['grey', Infinity])[0]; };
// Biggest group of similar colors, returned as an average.
function main(P) {
  const bins = new Map(); let best = null;
  for (const p of P) { const k = p.lab.map(v => Math.round(v / 14)).join(); let b = bins.get(k); if (!b) bins.set(k, b = { w: 0, s: [0, 0, 0], l: [0, 0, 0] }); b.w += p.w; for (let i = 0; i < 3; i++) { b.s[i] += p.c[i] * p.w; b.l[i] += p.lab[i] * p.w; } }
  for (const b of bins.values()) { let w = 0; const l = b.l.map(v => v / b.w); for (const o of bins.values()) if (d2(l, o.l.map(v => v / o.w)) < 260) w += o.w; if (!best || w > best.near) best = { near: w, lab: l }; }
  const near = P.filter(p => d2(p.lab, best.lab) < 260), W = near.reduce((a, p) => a + p.w, 0);
  return { share: W / P.reduce((a, p) => a + p.w, 0), lab: best.lab, c: [0, 1, 2].map(i => near.reduce((a, p) => a + p.c[i] * p.w, 0) / W) };
}
// data: RGBA pixels of a small copy of the photo. The edge tells us the background, the middle is the clothes.
export function photoColor(data, w, h) {
  const px = [], edge = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4; if (data[i + 3] < 128) continue; const c = [data[i], data[i + 1], data[i + 2]], u = Math.abs(x / (w - 1) - 0.5) * 2, v = Math.abs(y / (h - 1) - 0.5) * 2;
    const p = { c, lab: lab(c), w: Math.max(0.05, 1 - (u * u + v * v) / 1.6) }; px.push(p); if (Math.max(u, v) > 0.88) edge.push({ ...p, w: 1 });
  }
  if (!px.length) return null; let use = px;
  if (edge.length) { const bg = main(edge); if (bg.share > 0.45) { const rest = px.filter(p => d2(p.lab, bg.lab) > 160); if (rest.length > px.length * 0.08) use = rest; } }
  return nearest(main(use).c);
}
