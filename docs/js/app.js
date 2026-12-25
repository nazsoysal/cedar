// Starts the app, moves between pages, and offers updates.
import * as store from './store.js';
import { Add, EditItem } from './editor.js';
import { Closet, Item, Worn, Settings } from './pages.js';
import { $, app, esc, ic, toast, sheetOpen, closeSheet } from './ui.js';
export const VERSION = '0.1';
const S = store.state, TABS = { closet: 'Closet', add: 'Add', worn: 'Worn', settings: 'Settings' }; let page, from = 'closet'; const at = {};
const tabs = () => `<nav class="tabs" aria-label="Main">${Object.entries(TABS).map(([k, n]) => `<button data-act="tab" data-v="${k}" ${page === k ? 'aria-current="page"' : ''}>${ic(k)}${n}</button>`).join('')}</nav>`;
function go(p, arg) {
  closeSheet(true); if (p === 'edit' || p === 'item') $('#toast div:not(.stay)')?.remove(); if (TABS[page]) { at[page] = scrollY; if (p === 'item') from = page; } const same = page === p; page = p;
  ({ closet: () => Closet(go, tabs()), add: () => Add(go, tabs()), worn: () => Worn(go, tabs()), settings: () => Settings(go, tabs(), VERSION, theme), item: () => Item(go, arg, from), edit: () => EditItem(arg, go) })[p]();
  scrollTo(0, !same && p === 'closet' ? at[p] || 0 : 0);
}
const night = matchMedia('(prefers-color-scheme: dark)');
function theme() { const t = S.kv.theme || 'auto', dark = t === 'dark' || (t === 'auto' && night.matches); document.documentElement.dataset.theme = dark ? 'dark' : 'light'; document.querySelectorAll('meta[name=theme-color]').forEach(m => { m.content = dark ? '#111513' : '#e9ebe8'; }); }
night.addEventListener('change', theme); theme();

async function worker() {
  if (!('serviceWorker' in navigator) || !isSecureContext) return;
  let asked = false; const had = !!navigator.serviceWorker.controller, r = await navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).catch(() => null);
  if (!r) return toast('The offline copy wasn’t saved. Cedar will try again next time you open it online.');
  const ready = w => toast('A new version is ready. Your closet stays as it is.', 'Update', () => { asked = true; w.postMessage('skip'); }, 0);
  if (r.waiting && had) ready(r.waiting);
  r.onupdatefound = () => { const w = r.installing; w.onstatechange = () => { if (w.state === 'installed' && navigator.serviceWorker.controller) ready(w); }; };
  navigator.serviceWorker.oncontrollerchange = () => { if (had || asked) location.reload(); };
  r.update().catch(() => {}); let last = Date.now(); addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - last > 36e5) { last = Date.now(); r.update().catch(() => {}); } });
}
let day = new Date().toDateString(); addEventListener('visibilitychange', () => { const d = new Date().toDateString(); if (!document.hidden && d !== day) { day = d; if (TABS[page] && page !== 'add' && !sheetOpen()) go(page); } }); // "today" moves on when the phone was asleep overnight
(async () => {
  try { await store.open(); } catch (e) { console.error(e); app.innerHTML = `<main class="page"><h1>Cedar can’t open your closet</h1><p style="margin:12px 0 20px">The phone didn’t give access to its storage. Your clothes haven’t been touched. Close the app fully and open it again. If you’re in a Private tab, use a normal one.</p><button class="btn" id="re">Try again</button><p class="small muted" style="margin-top:14px">${esc(e?.name || '')}</p></main>`; $('#re').onclick = () => location.reload(); return; }
  theme(); if (!S.kv.since) store.set('since', Date.now()).catch(() => {});
  store.purge([...S.items.values()].filter(i => i.deleted && Date.now() - i.deleted > 30 * 864e5).map(i => i.id)).catch(() => {});
  go([...S.items.values()].filter(i => !i.deleted).length < 3 ? 'add' : 'closet'); worker();
})();
