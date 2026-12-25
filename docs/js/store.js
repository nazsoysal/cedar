// The closet lives in IndexedDB on the phone. Items and wears are read into memory once; photos are read when needed.
// RULE: never delete or rename a store, and only ever add new ones in onupgradeneeded. Updates must not touch saved clothes.
import { makeBackup, readBackup, merge } from './backup.js';
let db; const S = { items: new Map(), wears: [], kv: {}, persisted: false }; export const state = S;
const ALL = ['items', 'wears', 'photos', 'kv'], req = r => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
export const newId = () => [...crypto.getRandomValues(new Uint8Array(10))].map(b => b.toString(16).padStart(2, '0')).join('');
function connect() {
  const r = indexedDB.open('cedar-closet', 1);
  r.onupgradeneeded = () => { const d = r.result, has = d.objectStoreNames; for (const s of ['items', 'wears', 'photos']) if (!has.contains(s)) d.createObjectStore(s, { keyPath: 'id' }); if (!has.contains('kv')) d.createObjectStore('kv'); };
  return req(r).then(d => { db = d; d.onversionchange = () => d.close(); });
}
export async function open() {
  await connect(); await load();
  try { S.persisted = await navigator.storage?.persisted?.() || await navigator.storage?.persist?.() || false; } catch { /* older Safari */ }
}
async function load() {
  const t = db.transaction(['items', 'wears', 'kv']), [i, w, k, v] = await Promise.all([req(t.objectStore('items').getAll()), req(t.objectStore('wears').getAll()), req(t.objectStore('kv').getAllKeys()), req(t.objectStore('kv').getAll())]);
  S.items = new Map(i.map(x => [x.id, x])); S.wears = w; S.kv = Object.fromEntries(k.map((x, n) => [x, v[n]]));
}
// Resolves only once the phone has really saved it. iOS sometimes drops the connection in the background, so reconnect once.
async function write(stores, fn, again = true) {
  try { return await new Promise((ok, no) => { const t = db.transaction(stores, 'readwrite'); t.oncomplete = () => ok(); t.onabort = t.onerror = () => no(t.error || new Error('aborted')); fn(t); }); }
  catch (e) { if (again && e?.name !== 'QuotaExceededError') { await connect(); return write(stores, fn, false); } throw e; }
}
const bump = t => { S.kv.changes = (S.kv.changes || 0) + 1; t.objectStore('kv').put(S.kv.changes, 'changes'); };
export const set = async (k, v) => { await write(['kv'], t => t.objectStore('kv').put(v, k)); S.kv[k] = v; };
// rows: [{ item, photo?: { full, thumb } }]. An item and its photo are saved together or not at all.
export async function saveItems(rows) {
  const old = rows.map(r => r.photo && S.items.get(r.item.id)?.photo).filter(Boolean);
  await write(['items', 'photos', 'kv'], t => { for (const { item, photo } of rows) { t.objectStore('items').put(item); if (photo) t.objectStore('photos').put({ id: item.photo, type: 'image/jpeg', ...photo }); } old.forEach(p => t.objectStore('photos').delete(p)); bump(t); });
  rows.forEach(r => S.items.set(r.item.id, r.item)); old.forEach(forget);
}
export async function saveWears({ put = [], del = [] }) {
  await write(['wears', 'kv'], t => { put.forEach(w => t.objectStore('wears').put(w)); del.forEach(i => t.objectStore('wears').delete(i)); bump(t); });
  const gone = new Set([...del, ...put.map(w => w.id)]); S.wears = [...S.wears.filter(w => !gone.has(w.id)), ...put];
}
// Deleting only marks an item. It leaves for good after 30 days, or when asked from Settings.
export async function purge(ids) {
  const L = ids.map(i => S.items.get(i)).filter(Boolean); if (!L.length) return;
  await write(['items', 'photos'], t => L.forEach(i => { t.objectStore('items').delete(i.id); if (i.photo) t.objectStore('photos').delete(i.photo); }));
  L.forEach(i => { S.items.delete(i.id); forget(i.photo); });
}
export const dropPhoto = async id => { await write(['photos'], t => t.objectStore('photos').delete(id)); forget(id); };
const urls = new Map(), forget = id => { for (const k of ['full', 'thumb']) { const u = urls.get(id + k); if (u) URL.revokeObjectURL(u); urls.delete(id + k); } };
const getPhoto = async id => { try { return await req(db.transaction('photos').objectStore('photos').get(id)); } catch { await connect(); return req(db.transaction('photos').objectStore('photos').get(id)); } };
export async function photoUrl(id, size = 'thumb') {
  if (!urls.has(id + size)) { const p = await getPhoto(id); if (!p) return null; if (!urls.has(id + size)) urls.set(id + size, URL.createObjectURL(new Blob([p[size]], { type: 'image/jpeg' }))); }
  return urls.get(id + size);
}
export async function exportBlob() {
  const items = [...S.items.values()].filter(i => !i.deleted), photos = []; let lost = 0;
  for (const i of items) if (i.photo) { const p = await getPhoto(i.photo); if (p) photos.push({ id: p.id, type: p.type, full: new Uint8Array(p.full), thumb: new Uint8Array(p.thumb) }); else { i.photo = null; lost++; } }
  const { changes, backupAt, snooze, since, ...kv } = S.kv;
  return { blob: new Blob(makeBackup({ items, wears: S.wears, kv, photos }, Date.now()), { type: 'application/zip' }), items: items.length, photos: photos.length, changes: changes || 0, lost };
}
export async function markBackedUp(changesThen) { const left = Math.max(0, (S.kv.changes || 0) - changesThen), now = Date.now(); await write(['kv'], t => { t.objectStore('kv').put(now, 'backupAt'); t.objectStore('kv').put(left, 'changes'); }); S.kv.backupAt = now; S.kv.changes = left; }
export const readFile = async file => readBackup(new Uint8Array(await file.arrayBuffer()));
export async function importBackup(b, replace) { // everything happens in one step: if anything fails, the closet is as it was
  const cur = { items: [...S.items.values()], wears: S.wears, kv: S.kv }, m = replace ? b : merge(cur, b);
  await write(ALL, t => {
    if (replace) for (const s of ['items', 'wears', 'photos']) t.objectStore(s).clear();
    m.items.forEach(i => t.objectStore('items').put(i)); m.wears.forEach(w => t.objectStore('wears').put(w));
    const need = new Set(m.items.map(i => i.photo)); b.photos.filter(p => need.has(p.id)).forEach(p => t.objectStore('photos').put({ id: p.id, type: p.type, full: p.full.slice().buffer, thumb: p.thumb.slice().buffer }));
    for (const k in m.kv) t.objectStore('kv').put(m.kv[k], k);
  });
  for (const k of [...urls.keys()]) { URL.revokeObjectURL(urls.get(k)); urls.delete(k); } await load();
}
