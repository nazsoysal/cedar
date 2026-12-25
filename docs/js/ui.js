// Shared interface pieces: icons, sheets, messages, the keyboard, and pictures of items.
import { art } from './art.js';
import * as store from './store.js';
export const $ = (s, el = document) => el.querySelector(s), app = $('#app');
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const I = { closet: '<path d="M12 8V6.6c0-.8 1.8-1 1.8-2.6a1.8 1.8 0 0 0-3.6 0M12 8 3 15.2c-1 .8-.5 2.3.8 2.3h16.4c1.3 0 1.8-1.5.8-2.3z"/>', worn: '<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M8 3v4M16 3v4M9 15l2 2 4-4"/>', add: '<path d="M12 5v14M5 12h14"/>', settings: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>', check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>', camera: '<path d="M4 8h3.5L9 5.5h6L16.5 8H20v11H4z"/><circle cx="12" cy="13" r="3.4"/>', x: '<path d="M6 6l12 12M18 6L6 18"/>', back: '<path d="M15 5l-7 7 7 7"/>', search: '<circle cx="11" cy="11" r="6"/><path d="M15.5 15.5L20 20"/>', filter: '<path d="M4 7h16M7 12h10M10 17h4"/>', more: '<path d="M9 5l7 7-7 7"/>' };
export const ic = k => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${I[k]}</svg>`;

// Pictures: a drawing at once, replaced by the photo when it has been read.
export const pic = (i, o) => i.photo ? `<img data-photo="${esc(i.photo)}" data-size="${o?.full ? 'full' : 'thumb'}" alt="">` : art(i, o);
export function photos(root = document) { for (const im of root.querySelectorAll('img[data-photo]')) if (!im.src) see.observe(im); }
const see = new IntersectionObserver(E => E.forEach(async e => { if (!e.isIntersecting) return; see.unobserve(e.target); const u = await store.photoUrl(e.target.dataset.photo, e.target.dataset.size).catch(() => null); if (u) e.target.src = u; }), { rootMargin: '600px' });

let timer; export function toast(msg, act, fn, ms = 6000) {
  const t = document.createElement('div'); t.className = act && !ms ? 'stay' : ''; t.innerHTML = `<span>${esc(msg)}</span>${act ? `<button>${esc(act)}</button>` : ''}`; if (act) $('button', t).onclick = () => { t.remove(); fn(); };
  $('#toast').replaceChildren(t); clearTimeout(timer); if (ms) timer = setTimeout(() => t.remove(), ms);
}
export const failed = e => { console.error(e); toast(e?.name === 'QuotaExceededError' ? 'Not saved: your phone is out of storage. Free some space and try again.' : 'That wasn’t saved. Please try again.', null, null, 9000); };

// A page draws its HTML and says what each data-act does.
let H = {}; export function view(html, handlers = {}) { H = handlers; app.innerHTML = html; photos(app); }
const run = (h, e) => { const b = e.target.closest('[data-act]'); if (b && h[b.dataset.act]) { e.preventDefault(); Promise.resolve().then(() => h[b.dataset.act](b, b.dataset.v)).catch(failed); } };
app.addEventListener('click', e => run(H, e));

let open = null; export const sheetOpen = () => !!open;
export function sheet(title, body, handlers = {}, { onClose, focus } = {}) {
  if (open) closeSheet(true); $('#toast div:not(.stay)')?.remove(); const back = document.activeElement; back?.blur?.();
  const el = $('#sheet'); el.innerHTML = `<div class="veil"></div><section class="sheet" role="dialog" aria-modal="true" aria-label="${esc(title)}"><header><h2 tabindex="-1">${esc(title)}</h2><button class="round" aria-label="Close">${ic('x')}</button></header><div class="body">${body}</div></section>`;
  app.inert = true; open = { onClose, back }; $('.veil', el).onclick = $('header button', el).onclick = () => closeSheet(); $('.body', el).onclick = e => run(handlers, e); photos(el);
  (focus ? $(focus, el) : $('h2', el)).focus({ preventScroll: true }); return $('.body', el);
}
export function closeSheet(quiet) { if (!open) return; const o = open; open = null; $('#sheet').innerHTML = ''; app.inert = false; if (o.back?.isConnected && !/INPUT|TEXTAREA/.test(o.back.tagName)) o.back.focus({ preventScroll: true }); if (!quiet) o.onClose?.(); }
addEventListener('keydown', e => { if (e.key === 'Escape') closeSheet(); });

// Keep fields above the iPhone keyboard.
const vv = window.visualViewport, root = document.documentElement;
function fit() { const kb = Math.max(0, innerHeight - vv.height - vv.offsetTop), up = innerHeight - vv.height > 120 && vv.scale < 1.05; root.classList.toggle('kb', up); root.style.setProperty('--kb', up ? kb + 'px' : '0px'); root.style.setProperty('--vvh', vv.scale < 1.05 ? vv.height + 'px' : '100dvh'); root.style.setProperty('--vvt', vv.scale < 1.05 ? vv.offsetTop + 'px' : '0px'); }
if (vv) { vv.addEventListener('resize', fit); vv.addEventListener('scroll', fit); addEventListener('resize', fit); fit(); }

export const money = (n, cur = '$') => n === null || n === undefined ? '' : cur + (Number.isInteger(n) ? n.toLocaleString('en-US') : n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
export const date = (s, o = { day: 'numeric', month: 'long', year: 'numeric' }) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d, 12).toLocaleDateString('en-US', o); };
export const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
