// Wear history, cost per wear, search, filters and sorting. Pure functions.
import { TYPES, COLORS, CATS } from './words.js';
import { norm } from './parse.js';
export const isoDate = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const addDays = (s, n) => { const [y, m, d] = s.split('-').map(Number); return isoDate(new Date(y, m - 1, d + n, 12)); };
export const daysBetween = (a, b) => { const f = s => { const [y, m, d] = s.split('-').map(Number); return Date.UTC(y, m - 1, d); }; return Math.round((f(b) - f(a)) / 864e5); };

// A wear is { id, date, items: [item ids], t }. One item counts once a day, however often it is logged.
export function wearStats(wears) {
  const M = new Map(); for (const w of wears) for (const i of w.items) { if (!M.has(i)) M.set(i, new Set()); M.get(i).add(w.date); }
  return new Map([...M].map(([k, s]) => { const dates = [...s].sort().reverse(); return [k, { n: dates.length, last: dates[0], dates }]; }));
}
export const costPerWear = (price, n) => price === null || price === undefined || !n ? null : price / n;
export const wornOn = (wears, item, date) => wears.find(w => w.date === date && w.items.includes(item));
// Only items not already logged that day are added. Returns null when there is nothing new.
export const newWear = (wears, items, date, id, t) => { const add = [...new Set(items)].filter(i => !wornOn(wears, i, date)); return add.length ? { id, date, items: add, t } : null; };
// Change a date, or take something off a day (date null). Works on a whole entry, or on one item inside it.
export function changeWear(wears, wearId, item, date, id, t) {
  const w = wears.find(x => x.id === wearId); if (!w) return { put: [], del: [] };
  const moving = item ? w.items.filter(i => i === item) : w.items, stay = w.items.filter(i => !moving.includes(i));
  if (date === w.date) return { put: [], del: [] };
  const rest = wears.filter(x => x.id !== wearId), moved = date && newWear(rest, moving, date, stay.length ? id : w.id, t), put = [], del = [];
  if (stay.length) put.push({ ...w, items: stay }); if (moved) put.push(moved); else if (!stay.length) del.push(w.id);
  return { put, del };
}

const text = i => norm([i.name, i.brand, i.material, i.pattern, i.size, TYPES[i.type]?.[0], CATS[TYPES[i.type]?.[1]], COLORS[i.color]?.[0], COLORS[i.color2]?.[0], ...(i.season || [])].filter(Boolean).join(' '));
export function select(items, stats, { q = '', cat, color, season, brand, material, idle, noPrice, sort = 'new' } = {}, today = isoDate()) {
  const words = norm(q).split(' ').filter(Boolean), st = i => stats.get(i.id) || { n: 0, last: '' };
  const out = items.filter(i => {
    if (i.deleted) return false; const T = TYPES[i.type] || TYPES.other;
    if ((cat && T[1] !== cat) || (color && COLORS[i.color]?.[2] !== color && COLORS[i.color2]?.[2] !== color) || (season && !(i.season || []).includes(season)) || (brand && i.brand !== brand) || (material && i.material !== material)) return false;
    if (idle && !(daysBetween(st(i).last || i.bought || today, today) >= 90)) return false;
    if (noPrice && i.price !== null) return false;
    if (words.length) { const t = ` ${text(i)}`; if (!words.every(w => t.includes(' ' + w))) return false; }
    return true;
  });
  const order = Object.keys(COLORS), by = {
    new: (a, b) => b.added - a.added, name: (a, b) => a.name.localeCompare(b.name), color: (a, b) => order.indexOf(a.color) - order.indexOf(b.color),
    most: (a, b) => st(b).n - st(a).n, least: (a, b) => st(a).n - st(b).n, recent: (a, b) => (st(b).last || '').localeCompare(st(a).last || ''),
    price: (a, b) => (b.price ?? -1) - (a.price ?? -1), cpw: (a, b) => (costPerWear(b.price, Math.max(1, st(b).n)) ?? -1) - (costPerWear(a.price, Math.max(1, st(a).n)) ?? -1),
  };
  return out.sort((a, b) => by[sort](a, b) || b.added - a.added);
}
