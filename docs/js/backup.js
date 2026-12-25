// The backup is an ordinary ZIP: closet.json plus a photos folder, so it can also be opened on a computer. Pure functions.
export const FORMAT = 1;
const TABLE = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
export const crc32 = b => { let c = 0xffffffff; for (let i = 0; i < b.length; i++) c = TABLE[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
export const utf8 = s => { const e = unescape(encodeURIComponent(s)), b = new Uint8Array(e.length); for (let i = 0; i < e.length; i++) b[i] = e.charCodeAt(i); return b; };
export const text = b => { let s = ''; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode.apply(null, b.subarray(i, i + 8192)); return decodeURIComponent(escape(s)); };
const le = (...f) => { const b = []; for (const [v, n] of f) for (let i = 0; i < n; i++) b.push(Math.floor(v / 2 ** (8 * i)) & 255); return new Uint8Array(b); };
// files: [{ name, data: Uint8Array }]. Returns pieces for a Blob. Photos are already compressed, so nothing is squeezed again.
export function zip(files) {
  const out = [], dir = []; let at = 0, dirLen = 0;
  for (const f of files) {
    const n = utf8(f.name), common = [[20, 2], [0x0800, 2], [0, 2], [0, 2], [0x21, 2], [crc32(f.data), 4], [f.data.length, 4], [f.data.length, 4], [n.length, 2], [0, 2]];
    out.push(le([0x04034b50, 4], ...common), n, f.data);
    const d = le([0x02014b50, 4], [20, 2], ...common, [0, 2], [0, 2], [0, 2], [0, 4], [at, 4]); dir.push(d, n); dirLen += d.length + n.length; at += 30 + n.length + f.data.length;
  }
  return [...out, ...dir, le([0x06054b50, 4], [0, 2], [0, 2], [files.length, 2], [files.length, 2], [dirLen, 4], [at, 4], [0, 2])];
}
const BAD = "This file isn't a Cedar backup, or it's damaged. Nothing was changed.";
export function unzip(b) {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength), M = new Map(); let e = b.length - 22; const stop = Math.max(0, e - 65535);
  while (e >= stop && v.getUint32(e, true) !== 0x06054b50) e--; if (e < stop || e < 0) throw new Error(BAD);
  let n = v.getUint16(e + 10, true), p = v.getUint32(e + 16, true);
  while (n--) {
    if (p + 46 > b.length || v.getUint32(p, true) !== 0x02014b50) throw new Error(BAD);
    const how = v.getUint16(p + 10, true), crc = v.getUint32(p + 16, true), size = v.getUint32(p + 24, true), nl = v.getUint16(p + 28, true), xl = v.getUint16(p + 30, true), cl = v.getUint16(p + 32, true), at = v.getUint32(p + 42, true), name = text(b.subarray(p + 46, p + 46 + nl));
    p += 46 + nl + xl + cl; if (name.endsWith('/') || name.startsWith('__MACOSX')) continue;
    if (how) throw new Error('This backup was unpacked and compressed again, so it can’t be read. Use the original file. Nothing was changed.');
    const s = at + 30 + v.getUint16(at + 26, true) + v.getUint16(at + 28, true), data = b.subarray(s, s + size); if (data.length !== size || crc32(data) !== crc) throw new Error(BAD);
    M.set(name, data);
  }
  return M;
}
// photos: [{ id, type, full: Uint8Array, thumb: Uint8Array }]
export function makeBackup({ items, wears, kv, photos }, now) {
  const head = { app: 'cedar', format: FORMAT, exportedAt: new Date(now).toISOString(), items, wears, kv, photos: photos.map(p => ({ id: p.id, type: p.type })) };
  return zip([{ name: 'closet.json', data: utf8(JSON.stringify(head)) }, ...photos.flatMap(p => [{ name: `photos/${p.id}.jpg`, data: p.full }, { name: `thumbs/${p.id}.jpg`, data: p.thumb }])]);
}
const day = s => typeof s === 'string' && /^\d{4}-\d\d-\d\d$/.test(s), id = s => typeof s === 'string' && /^[\w-]{1,64}$/.test(s);
export function readBackup(bytes) {
  let M, h; try { M = unzip(bytes); h = JSON.parse(text(M.get('closet.json'))); } catch (e) { throw new Error(/Nothing was changed/.test(e.message) ? e.message : BAD); }
  if (h?.app !== 'cedar' || typeof h.format !== 'number') throw new Error(BAD);
  if (h.format > FORMAT) throw new Error('This backup comes from a newer version of the app. Update the app, then import it again. Nothing was changed.');
  if (![h.items, h.wears, h.photos].every(Array.isArray)) throw new Error(BAD);
  for (const i of h.items) if (!i || !id(i.id) || typeof i.name !== 'string' || !(i.price === null || Number.isFinite(i.price)) || (i.photo && !id(i.photo)) || (i.season && !Array.isArray(i.season))) throw new Error(BAD);
  for (const w of h.wears) if (!w || !id(w.id) || !day(w.date) || !Array.isArray(w.items) || !w.items.every(id)) throw new Error(BAD);
  const photos = h.photos.map(p => { const full = id(p?.id) && M.get(`photos/${p.id}.jpg`), thumb = full && M.get(`thumbs/${p.id}.jpg`); if (!full || !thumb) throw new Error('This backup is missing some of its photos. Nothing was changed.'); return { id: p.id, type: 'image/jpeg', full, thumb }; });
  return { items: h.items, wears: h.wears, kv: h.kv && typeof h.kv === 'object' ? h.kv : {}, photos, exportedAt: h.exportedAt };
}
// Combine: the newer edit of each item wins, a deleted item comes back if the backup still has it, and every wear is kept once.
export function merge(cur, inc) {
  const items = new Map(cur.items.map(i => [i.id, i])), wears = new Map(cur.wears.map(w => [w.id, w]));
  for (const i of inc.items) { const o = items.get(i.id); if (!o || o.deleted || (i.updated || 0) > (o.updated || 0)) items.set(i.id, i); }
  for (const w of inc.wears) { const o = wears.get(w.id); if (!o || (w.t || 0) > (o.t || 0)) wears.set(w.id, w); }
  return { items: [...items.values()], wears: [...wears.values()], kv: { ...inc.kv, ...cur.kv, learned: { ...inc.kv.learned, ...cur.kv.learned } } };
}
// Remind after 10 changes, or two weeks after the last backup if anything changed since.
export const backupDue = ({ changes = 0, backupAt, since, snooze = 0 }, now) => changes > 0 && now > snooze && (changes >= 10 || now - (backupAt || since || now) > 14 * 864e5);
