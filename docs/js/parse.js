// Turns one typed line into an item. Pure functions, tested in tests/parse.test.js.
import { TYPES, COLORS, MATERIALS, PATTERNS, BRANDS, SEASONS } from './words.js';
export const norm = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’'`.]/g, '').replace(/[^a-z0-9&+%/]+/g, ' ').trim();
const cap = s => s ? s[0].toUpperCase() + s.slice(1) : s;

// One dictionary for everything: phrase -> { f: field, v: value }. Later entries never override earlier ones.
const DICT = new Map();
const add = (words, f, v) => words.split(',').forEach(w => { const k = norm(w); if (k && !DICT.has(k)) DICT.set(k, { f, v }); });
for (const b of BRANDS.split(', ')) { const [name, alias = ''] = b.split('='); for (const w of [name, ...alias.split('|')]) add(w, 'brand', name); }
for (const id in TYPES) add(TYPES[id][3], 'type', id);
for (const id in COLORS) add(COLORS[id][3], 'color', id);
for (const m in MATERIALS) add(MATERIALS[m], 'material', m);
for (const p in PATTERNS) add(PATTERNS[p], 'pattern', p);
for (const [w, v] of Object.entries({ 'one size': 'One size', os: 'One size', 'extra extra large': 'XXL', 'extra large': 'XL', 'x large': 'XL', 'extra small': 'XS', 'x small': 'XS', xxs: 'XXS', xs: 'XS', s: 'S', small: 'S', m: 'M', medium: 'M', med: 'M', l: 'L', large: 'L', xl: 'XL', xxl: 'XXL', '2xl': 'XXL', '3xl': 'XXXL', xxxl: 'XXXL' })) add(w, 'size', v);
// Phrases that settle two things at once.
const PAIRS = { 'jean jacket': ['jacket', 'Denim'], 'denim jacket': ['jacket', 'Denim'], 'leather jacket': ['jacket', 'Leather'], 'puffer': ['coat', 'Down'], 'puffer jacket': ['jacket', 'Down'], 'puffer vest': ['vest', 'Down'], 'denim shirt': ['shirt', 'Denim'], 'denim shorts': ['shorts', 'Denim'], 'jean shorts': ['shorts', 'Denim'], 'flannel shirt': ['shirt', 'Flannel'], 'linen pants': ['trousers', 'Linen'], 'silk shirt': ['blouse', 'Silk'], 'silk scarf': ['scarf', 'Silk'], 'leather belt': ['belt', 'Leather'], 'straw hat': ['hat', 'Straw'], 'wool hat': ['beanie', 'Wool'], corduroys: ['trousers', 'Corduroy'], cords: ['trousers', 'Corduroy'], 'fleece jacket': ['jacket', 'Fleece'], 'fleece pullover': ['sweatshirt', 'Fleece'], cutoffs: ['shorts', 'Denim'] };
const NOTBRAND = new Set('a an the new old used vintage thrifted secondhand second hand gift gifted sale with and in on my from for of by size sz womens mens women men kids petite tall slim relaxed oversized cropped long short sleeve sleeved high low rise waisted wide leg fitted loose wash light dark perfect favorite favourite work everyday casual formal party bought paid'.split(' '));
const CUR = { dollars: '$', dollar: '$', usd: '$', bucks: '$', pounds: '£', pound: '£', gbp: '£', quid: '£', euros: '€', euro: '€', eur: '€' };

const dist1 = (a, b) => { // same word with one letter wrong, missing, extra or two swapped
  if (a === b) return true; if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0; while (i < a.length && a[i] === b[i]) i++;
  const A = a.slice(i), B = b.slice(i); return A.slice(1) === B || A === B.slice(1) || A.slice(1) === B.slice(1) || (A[0] === B[1] && A[1] === B[0] && A.slice(2) === B.slice(2));
};
const plausible = (n, type) => { // could this bare number be a size for this kind of clothing?
  const c = type && TYPES[type][1], v = +n;
  if (c === 'shoes') return (v >= 3 && v <= 15) || (v >= 34 && v <= 48);
  if (Number.isInteger(v) === false) return false;
  if (c === 'bottoms') return v <= 18 || (v >= 23 && v <= 44);
  if (c === 'dresses' || c === 'tops' || c === 'layers') return v <= 18;
  return false;
};

export function parse(line, { learned = {}, cur = '$' } = {}) {
  const out = { name: '', type: null, color: null, color2: null, pattern: null, material: null, brand: null, size: null, price: null, cur, link: null }, src = {}, guess = {};
  let text = line.trim().replace(/^[-*•·]\s+|^\d+[.)]\s+/, '');
  text = text.replace(/https?:\/\/\S+/i, u => { out.link = u.replace(/[),.;]+$/, ''); return ' '; });
  // Price. "$1,200" keeps its comma, "$50,38" is a price and then a size. Only euros use a comma for cents.
  const price = (n, c) => { out.price = +n; out.cur = c; return ' '; };
  text = text.replace(/€\s?(\d+),(\d\d)(?!\d)|(\d+),(\d\d)\s?€/g, (_, a, b, c, d) => price(`${a || c}.${b || d}`, '€'));
  text = text.replace(/([$£€])\s?(\d{1,3}(?:,\d{3})+(?!\d)|\d+)(\.\d{1,2})?/g, (_, c, n, d = '') => price(n.replace(/,/g, '') + d, c));
  text = text.replace(/(\d+(?:\.\d{1,2})?)\s?(?:([$£€])|(dollars?|usd|bucks|pounds?|gbp|quid|euros?|eur)\b)/gi, (_, n, c, w) => price(n, c || CUR[w.toLowerCase()]));
  const setSize = v => { if (!out.size) out.size = v; return ' '; };
  text = text.replace(/\bW\s?(\d\d)\s*[/x ]?\s*L\s?(\d\d)\b|\b(2[2-9]|3\d|4[0-4])\s?x\s?(2[6-9]|3[0-8])\b/i, (_, a, b, c, d) => setSize(`${a || c} x ${b || d}`));
  text = text.replace(/\b(us|uk|eu|it|fr)\s?(\d{1,2}(?:\.5)?)\b/i, (_, r, n) => setSize(`${r.toUpperCase()} ${n}`));
  text = text.replace(/\b(?:size|sz)[:\s]+([a-z0-9.]+(?:\s(?:small|large)\b)?)/i, (_, v) => { const d = DICT.get(norm(v)); return setSize(d?.f === 'size' ? d.v : v.toUpperCase()); });
  text = text.replace(/\b(\d{2}[A-H]{1,2})\b(?=[^a-z]|$)/, (_, v) => setSize(v));

  const segs = text.split(/[,;|\t\n]+|\s[-–—]\s/).map(s => s.trim()).filter(Boolean).map(s => s.split(/\s+/).flatMap(raw => { const n = norm(raw); return n ? [{ raw: raw.replace(/^[^\p{L}\p{N}&]+|[^\p{L}\p{N}.%]+$/gu, ''), n }] : []; })).filter(s => s.length);
  const look = k => (Object.hasOwn(learned, k) ? { ...learned[k], mine: true } : DICT.get(k));
  const hits = [];
  segs.forEach((seg, si) => {
    const withAt = seg.findIndex(t => t.n === 'with' || t.n === 'w/');
    for (let n = Math.min(4, seg.length); n; n--) for (let i = 0; i + n <= seg.length; i++) {
      const part = seg.slice(i, i + n); if (part.some(t => t.f)) continue;
      const k = part.map(t => t.n).join(' '), d = look(k); if (!d) continue;
      if (d.f === 'type' && withAt >= 0 && i > withAt) continue; // "dress with belt" is a dress
      part.forEach(t => { t.f = d.f; }); hits.push({ ...d, k, at: si * 100 + i, end: si * 100 + i + n });
    }
  });
  hits.sort((a, b) => a.at - b.at);
  const of = f => hits.filter(h => h.f === f), take = (f, h) => { if (h) { out[f] = h.v; src[f] = h.k; } };
  // The last clothing word in the first part that has one is the noun: "sweater dress" is a dress.
  const ty = of('type'), firstSeg = ty.length && Math.floor(ty[0].at / 100); take('type', ty.filter(h => Math.floor(h.at / 100) === firstSeg).pop());
  const co = of('color'); take('color', co[0]); if (co[1] && co[1].v !== out.color) out.color2 = co[1].v;
  take('material', of('material')[0]); take('pattern', of('pattern')[0]); take('brand', of('brand')[0]);
  if (!out.size) take('size', of('size').pop());
  const pair = src.type && PAIRS[src.type]; if (pair && !out.material) out.material = pair[1];

  const free = () => segs.flatMap((s, si) => s.map((t, i) => ({ t, si, i, last: i === s.length - 1, alone: s.length === 1 }))).filter(x => !x.t.f);
  // One-letter typos, only when no clothing word was found.
  if (!out.type) for (const { t } of free()) if (t.n.length >= 5 && !NOTBRAND.has(t.n)) {
    for (const [k, d] of DICT) if (d.f === 'type' && k.length >= 5 && dist1(t.n, k)) { take('type', { v: d.v, k: t.n }); guess.type = true; t.f = 'type'; break; }
    if (out.type) break;
  }
  // Bare numbers: a size if it fits this kind of clothing, otherwise a price.
  for (const x of free()) { const m = x.t.n.match(/^\d+(\s5)?$/) || /^\d+(\.\d+)?$/.test(x.t.raw); if (!m) { if (/%$/.test(x.t.n)) x.t.f = 'drop'; continue; }
    if (!out.size && plausible(x.t.raw, out.type)) { out.size = x.t.raw; guess.size = true; x.t.f = 'size'; }
    else if (out.price === null && (x.alone || x.last)) { out.price = +x.t.raw; guess.price = true; x.t.f = 'price'; } }
  // Brand: "from X", then a part of its own that nothing recognized, then a capitalized word that isn't first.
  if (!out.brand) for (const s of segs) { const i = s.findIndex(t => t.n === 'from' || t.n === 'by'); const rest = i >= 0 ? s.slice(i + 1).filter(t => !t.f) : []; if (rest.length && rest.length <= 4) { out.brand = rest.map(t => cap(t.raw)).join(' '); src.brand = rest.map(t => t.n).join(' '); guess.brand = true; s[i].f = 'drop'; rest.forEach(t => { t.f = 'brand'; }); break; } }
  if (!out.brand && segs.length > 1) for (const s of segs) if (s.every(t => !t.f) && s.length <= 4 && !s.every(t => NOTBRAND.has(t.n)) && (out.type || s !== segs[0])) { out.brand = s.map(t => cap(t.raw)).join(' '); src.brand = s.map(t => t.n).join(' '); guess.brand = true; s.forEach(t => { t.f = 'brand'; }); break; }
  if (!out.brand && text !== text.toUpperCase()) { const run = []; for (const x of free()) { if (x.si + x.i === 0 || !/^\p{Lu}/u.test(x.t.raw) || NOTBRAND.has(x.t.n)) { if (run.length) break; continue; } run.push(x.t); } if (run.length) { out.brand = run.map(t => t.raw).join(' '); src.brand = run.map(t => t.n).join(' '); guess.brand = true; run.forEach(t => { t.f = 'brand'; }); } }
  // Sensible defaults.
  if (out.type === 'jeans' && !out.material) out.material = 'Denim';
  if (out.material === 'Denim' && !out.color) { out.color = 'denim'; guess.color = true; }
  const filler = new Set(['size', 'sz', 'for', 'paid', 'from', 'by', 'a', 'an', 'my', 'in']);
  const words = segs.flatMap(s => s.filter(t => !['brand', 'size', 'price', 'drop'].includes(t.f)));
  while (words.length && filler.has(words[words.length - 1].n) && !words[words.length - 1].f) words.pop();
  while (words.length && filler.has(words[0].n) && !words[0].f) words.shift();
  out.name = cap(words.map(t => t.raw).join(' ')) || (out.type ? TYPES[out.type][0] : '');
  out.season = seasonFor(out, learned);
  return { ...out, src, guess, rest: free().map(x => x.t.n).filter(n => !NOTBRAND.has(n) && !/^\d/.test(n)) };
}

const WARM = ['Wool', 'Merino', 'Cashmere', 'Alpaca', 'Mohair', 'Camel hair', 'Shearling', 'Faux fur', 'Fleece', 'Corduroy', 'Velvet', 'Tweed', 'Flannel', 'Down'], COOL = ['Linen', 'Straw'];
export const seasonKey = (type, material) => `season ${type || ''} ${norm(material || '')}`.trim();
export function seasonFor({ type, material }, learned = {}) {
  const mine = learned[seasonKey(type, material)]; if (mine) return [...mine.v];
  if (['shorts', 'sandals', 'swim'].includes(type) || COOL.includes(material)) return ['Spring', 'Summer'];
  if (['coat', 'beanie', 'gloves'].includes(type) || WARM.includes(material)) return ['Fall', 'Winter'];
  if (['sweater', 'boots', 'hoodie', 'sweatshirt', 'cardigan', 'jacket', 'vest', 'scarf'].includes(type)) return ['Spring', 'Fall', 'Winter'];
  if (['tank'].includes(type)) return ['Spring', 'Summer'];
  return [...SEASONS];
}
// What a correction teaches. Returns { k: phrase, f, v } to remember, or null when no typed word explains it.
export function lesson(p, field, value) {
  if (field === 'season') return p.type ? { k: seasonKey(p.type, p.material), f: 'season', v: value } : null;
  if (!['type', 'color', 'material', 'brand', 'pattern'].includes(field) || !value) return null;
  if (field === 'brand' && ` ${norm(p.line || '')} `.includes(` ${norm(value)} `)) return { k: norm(value), f: field, v: value };
  const k = p.src[field] || (field === 'type' ? p.rest[p.rest.length - 1] : p.rest.length === 1 ? p.rest[0] : null);
  return k ? { k, f: field, v: value } : null;
}
export const lines = t => t.split(/\r?\n/).map(s => s.trim()).filter(s => /[\p{L}]/u.test(s));
