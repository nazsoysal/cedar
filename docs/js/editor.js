// Adding and editing. One line of typing becomes a draft, and every part of it can be tapped and fixed.
import { TYPES, COLORS, MATERIALS, PATTERNS, SEASONS, BRANDS } from './words.js';
import { parse, lesson, lines, norm, seasonFor } from './parse.js';
import { art } from './art.js';
import { isoDate } from './closet.js';
import { shrink } from './photo.js';
import * as store from './store.js';
import { $, esc, ic, pic, photos, toast, failed, view, sheet, closeSheet, money, date, plural } from './ui.js';
const S = store.state, learned = () => S.kv.learned || {}, cur = () => S.kv.cur || '$';
const FIELDS = ['type', 'color', 'color2', 'pattern', 'material', 'brand', 'size', 'price', 'cur', 'link', 'season', 'name'];
export const blank = () => ({ line: '', p: parse(''), v: { type: null, color: null, color2: null, pattern: null, material: null, brand: null, size: null, price: null, cur: cur(), link: null, season: [...SEASONS], name: '', bought: isoDate() }, mine: new Set(), photo: null });
// Typing never overwrites something that was fixed by hand.
export function type(d, line) { d.line = line; d.p = parse(line, { learned: learned(), cur: cur() }); d.p.line = line; for (const f of FIELDS) if (!d.mine.has(f)) d.v[f] = d.p[f]; if (d.photo?.color && !d.p.color && !d.mine.has('color')) d.v.color = d.photo.color; if (!d.mine.has('season')) d.v.season = seasonFor(d.v, learned()); return d; }
const fromItem = i => ({ line: '', p: parse(''), v: { ...blank().v, ...i, season: [...(i.season || SEASONS)] }, mine: new Set(FIELDS), photo: null, item: i });
export const seasonText = s => !s?.length || s.length === 4 ? 'All year' : s.join(', ');

function facts(d) {
  const v = d.v, T = TYPES[v.type], C = COLORS[v.color];
  const chip = (f, label, val, pre = '') => `<button class="chip ${val ? '' : f === 'type' && (d.line || d.item || d.photo) ? 'need' : 'unset'}" data-act="fix" data-v="${f}" aria-label="${esc(val ? `${label}: ${val}` : `Add ${label.toLowerCase()}`)}">${pre}<span>${esc(val || label)}</span></button>`;
  return `<div class="chips">${chip('type', !T && (d.line || d.photo) ? 'What is it?' : 'Type', T?.[0])}${chip('color', 'Color', C?.[0], C ? `<i class="dot" style="background:${C[1]}"></i>` : '')}${chip('material', 'Material', v.material)}${v.pattern ? chip('pattern', 'Pattern', v.pattern) : ''}${chip('brand', 'Brand', v.brand)}${chip('size', 'Size', v.size)}${chip('price', 'Price', v.price === null ? '' : money(v.price, v.cur))}${chip('season', 'Season', seasonText(v.season))}${chip('bought', 'Date', v.bought === isoDate() ? 'Bought today' : v.bought ? 'Bought ' + date(v.bought, { month: 'short', day: 'numeric', year: 'numeric' }) : '')}${chip('link', 'Product link', v.link ? 'Link saved' : '')}</div>`;
}
const look = d => { const img = d.photo ? `<img src="${d.photo.url}" alt="Your photo">` : d.v.photo ? pic(d.v, { full: true }) : ''; return img ? `<span>${img}</span><button class="round un" data-act="nophoto" aria-label="Remove the photo">${ic('x')}</button>` : `<span>${d.v.type || d.v.color ? art(d.v) : art({}, { ghost: true })}</span>`; };

/* ---------- fixing one detail ---------- */
const options = { size: ['XS', 'S', 'M', 'L', 'XL', 'XXL', 'One size'] };
const sizesFor = t => { const c = TYPES[t]?.[1]; return c === 'shoes' ? ['5', '5.5', '6', '6.5', '7', '7.5', '8', '8.5', '9', '9.5', '10', '10.5', '11', '12'] : c === 'bottoms' || c === 'dresses' ? ['0', '2', '4', '6', '8', '10', '12', '14', ...options.size] : options.size; };
const usedBrands = () => { const n = new Map(); for (const i of S.items.values()) if (i.brand) n.set(i.brand, (n.get(i.brand) || 0) + 1); return [...n].sort((a, b) => b[1] - a[1]).map(x => x[0]); };
const ALLBRANDS = BRANDS.split(', ').map(b => b.split('=')[0]);
export function fix(d, f, done) {
  const v = d.v, set = async (val, keep) => {
    const was = v[f]; v[f] = val; d.mine.add(f); if (f === 'price') d.mine.add('cur'); if (['type', 'material'].includes(f) && !d.mine.has('season')) v.season = seasonFor(v, learned());
    if (!keep) closeSheet(true); done(); if (JSON.stringify(was) !== JSON.stringify(val) && !keep) teach(d, f, val);
  };
  const chips = (L, on, act = 'set') => `<div class="chips">${L.map(x => `<button class="chip ${on === x ? 'on' : ''}" data-act="${act}" data-v="${esc(x)}">${esc(x)}</button>`).join('')}</div>`;
  const form = (id, attrs, val, tail = '') => `<label class="vh" for="${id}">${id}</label><input class="input" id="${id}" value="${esc(val ?? '')}" ${attrs}><p class="err" role="alert"></p>${tail}<p style="height:12px"></p><button class="btn" data-act="ok">Done</button>`;
  const enter = (b, go) => { const i = $('input', b); i.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); go(); } }; };
  const clear = `<p style="height:10px"></p><button class="btn quiet" data-act="clear">Leave blank</button>`, H = { set: (_, x) => set(x), clear: () => set(null) };
  if (f === 'type') sheet('What is it?', `<div class="types">${Object.entries(TYPES).map(([k, t]) => `<button class="${v.type === k ? 'on' : ''}" data-act="set" data-v="${k}">${art({ type: k, color: v.color || 'cream' }, { bare: true })}${esc(t[0])}</button>`).join('')}</div>`, H);
  if (f === 'color') sheet('Main color', `<div class="colors">${Object.entries(COLORS).map(([k, c]) => `<button class="${v.color === k ? 'on' : ''}" data-act="set" data-v="${k}"><i style="background:${k === 'multi' ? 'linear-gradient(135deg,#d98a74,#d9c07a,#6f9aa8)' : c[1]}"></i>${c[0]}</button>`).join('')}</div>${v.pattern ? '' : `<h3>Pattern</h3>${chips(Object.keys(PATTERNS), v.pattern, 'pat')}`}`, { ...H, pat: (_, x) => { v.pattern = x; d.mine.add('pattern'); closeSheet(true); done(); } });
  if (f === 'pattern') sheet('Pattern', chips(Object.keys(PATTERNS), v.pattern) + `<p style="height:10px"></p><button class="btn quiet" data-act="clear">Plain</button>`, H);
  if (f === 'material') sheet('Material', chips(Object.keys(MATERIALS), v.material) + clear, H);
  if (f === 'size') { const b = sheet('Size', chips(sizesFor(v.type), v.size) + '<h3>Or type it</h3>' + form('Size', 'maxlength="20" autocomplete="off" enterkeyhint="done"', v.size), { ...H, ok: () => go() }); const go = () => set($('input', b).value.trim() || null); enter(b, go); }
  if (f === 'brand') {
    const near = q => { const n = norm(q), L = [...new Set([...usedBrands(), ...ALLBRANDS])]; return (n ? L.filter(x => (' ' + norm(x)).includes(' ' + n)) : usedBrands()).slice(0, 6); }, row = q => chips(near(q), v.brand);
    const b = sheet('Brand', form('Brand', 'maxlength="60" autocomplete="off" autocorrect="off" autocapitalize="words" enterkeyhint="done"', v.brand, `<div class="near" style="margin-top:10px">${row('')}</div>`), { ...H, ok: () => go() }, { focus: 'input' }), go = () => set($('input', b).value.trim() || null); $('input', b).oninput = e => { $('.near', b).innerHTML = row(e.target.value); }; enter(b, go);
  }
  if (f === 'price') {
    const b = sheet('What did it cost?', `<div class="seg" style="margin-bottom:10px">${['$', '£', '€'].map(c => `<button class="${v.cur === c ? 'on' : ''}" data-act="cur" data-v="${c}">${c}</button>`).join('')}</div>` + form('Price', 'inputmode="decimal" maxlength="9" autocomplete="off" placeholder="0"', v.price), { cur: (el, c) => { v.cur = c; d.mine.add('cur'); b.querySelectorAll('.seg button').forEach(x => x.classList.toggle('on', x === el)); done(); }, ok: () => go() }, { focus: 'input' });
    const go = () => { const t = $('input', b).value.trim().replace(/,(\d{1,2})$/, '.$1').replace(/[,\s$£€]/g, ''); if (t && !/^\d*\.?\d+$|^\d+\.$/.test(t)) { $('.err', b).textContent = 'Use numbers only, like 49.99.'; return; } set(t ? Math.round(+t * 100) / 100 : null); }; enter(b, go);
  }
  if (f === 'link') { const b = sheet('Product link', form('Link', 'type="url" inputmode="url" autocapitalize="none" autocomplete="off" placeholder="Paste the address"', v.link), { ok: () => go() }, { focus: 'input' }), go = () => { let t = $('input', b).value.trim(); if (t && !/^https?:\/\//i.test(t)) t = 'https://' + t; if (t && !safeLink(t)) { $('.err', b).textContent = 'That doesn’t look like a web address.'; return; } set(t || null); }; enter(b, go); }
  if (f === 'bought') { const b = sheet('When did you buy it?', form('Date', `type="date" max="${isoDate()}"`, v.bought) + `<p style="height:10px"></p><button class="btn quiet" data-act="clear">I don’t remember</button>`, { ...H, ok: () => { const x = $('input', b).value; if (x && x > isoDate()) { $('.err', b).textContent = 'That date is in the future.'; return; } set(x || null); } }); }
  if (f === 'season') { let on = new Set(v.season); const draw = () => `<div class="chips">${SEASONS.map(s => `<button class="chip ${on.has(s) ? 'on' : ''}" aria-pressed="${on.has(s)}" data-act="tog" data-v="${s}">${s}</button>`).join('')}</div><p style="height:16px"></p><button class="btn" data-act="ok">Done</button>`, b = sheet('When do you wear it?', draw(), { tog: (_, s) => { on.has(s) ? on.delete(s) : on.add(s); b.innerHTML = draw(); }, ok: () => set(SEASONS.filter(s => !on.size || on.has(s))) }); }
}
export const safeLink = u => { try { const x = new URL(u); return /^https?:$/.test(x.protocol) && x.hostname.includes('.') ? x.href : null; } catch { return null; } };
// A correction is remembered for next time, always out loud and always undoable.
async function teach(d, f, val) {
  if (d.item) return; const L = lesson(f === 'season' ? { ...d.p, type: d.v.type, material: d.v.material } : d.p, f, val); if (!L) return; const old = learned(); if (JSON.stringify(old[L.k]?.v) === JSON.stringify(val)) return;
  try { await store.set('learned', { ...old, [L.k]: { f: L.f, v: L.v } }); } catch (e) { return failed(e); }
  const say = f === 'season' ? `Next time: ${TYPES[d.v.type][0]}${d.v.material ? ` in ${d.v.material.toLowerCase()}` : ''}, ${seasonText(val).toLowerCase()}.` : `Remembered: “${L.k}” means ${f === 'type' ? TYPES[val][0] : f === 'color' ? COLORS[val][0] : val}.`;
  toast(say, 'Forget', () => store.set('learned', old).catch(failed));
}
const toItem = d => { const now = Date.now(), v = { ...d.v }; delete v.src; if (!v.name) v.name = [COLORS[v.color]?.[0], TYPES[v.type][0].toLowerCase()].filter(Boolean).join(' '); v.name = v.name[0].toUpperCase() + v.name.slice(1);
  const item = { photo: null, ...(d.item || { id: store.newId(), added: now }), ...v, updated: now }, photo = d.photo && { full: d.photo.full, thumb: d.photo.thumb }; if (photo) item.photo = store.newId(); return { item, photo }; };
const pickPhoto = (d, done) => { const i = document.createElement('input'); i.type = 'file'; i.accept = 'image/*'; i.id = 'pick'; i.hidden = true; $('#pick')?.remove(); document.body.append(i); i.onchange = async () => { const f = i.files[0]; i.remove(); if (!f) return; toast('Shrinking the photo', null, null, 0); try { const ph = await shrink(f); d.photo = ph; if (!d.v.color || (d.photoColor && !d.mine.has('color'))) { d.v.color = ph.color; d.photoColor = true; toast(ph.color ? `The main color looks like ${COLORS[ph.color][0].toLowerCase()}. Tap it to change.` : 'Photo added'); } else toast('Photo added'); } catch { toast('That photo couldn’t be opened. Try another one, or take a screenshot of it.'); } done(); }; i.click(); };

/* ---------- the Add page ---------- */
let D = blank(); const EX = ['navy wool sweater, Uniqlo, medium, $50', 'black ankle boots, size 8, $140', 'striped linen shirt, white and blue'];
export function Add(go, tabs) {
  view(`<main class="edit"><header><h1>Add clothes</h1><button class="link" data-act="list">Paste a list</button></header><div class="scroll-y"><div class="look" id="look"></div><div class="mid"></div></div><div class="type"><button class="round" data-act="photo" aria-label="Add a photo">${ic('camera')}</button><label class="vh" for="line">Describe the item</label><input id="line" type="text" placeholder="What is it?" autocomplete="off" autocorrect="off" spellcheck="false" autocapitalize="none" enterkeyhint="done" maxlength="300"><button class="btn" data-act="save">Save</button></div></main>${tabs}`, {
    fix: (_, f) => fix(D, f, draw), photo: () => pickPhoto(D, draw), nophoto: () => { D.photo = null; draw(); }, save, list: () => pasteList(go), try: el => { const L = $('#line'); L.value = el.textContent; type(D, L.value); draw(); L.focus(); }, tab: (_, p) => go(p),
  });
  const input = $('#line'); input.value = D.line;
  let shown = ''; const draw = () => { if (!$('.look')) return; const empty = !D.line && !D.photo && !D.mine.size, k = JSON.stringify([D.v.type, D.v.color, D.v.color2, D.v.pattern, D.photo?.url]); if (k !== shown) { shown = k; $('.look').innerHTML = look(D); } $('.mid').innerHTML = empty ? `<div class="hint"><p class="muted">Type it the way you’d say it. For example:</p>${EX.map(e => `<button data-act="try">${e}</button>`).join('')}</div>` : `<div class="facts">${facts(D)}</div>`; $('.type .btn').disabled = empty; $('#look').classList.toggle('bare', empty); };
  input.oninput = () => { type(D, input.value); draw(); }; input.onkeydown = e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); save().catch(failed); } };
  input.onpaste = e => { const t = e.clipboardData?.getData('text') || ''; if (lines(t).length > 1) { e.preventDefault(); review(lines(t), go); } };
  let busy = false; async function save() {
    if (busy || $('.type .btn').disabled) return; if (!D.v.type) { fix(D, 'type', draw); return; } busy = true;
    try { const d = D, r = toItem(d); await store.saveItems([r]); D = blank(); input.value = ''; draw(); input.focus(); toast(`${r.item.name} is in your closet.`, 'View', () => go('item', r.item.id)); if (r.item.cur !== cur() && !S.kv.cur) store.set('cur', r.item.cur).catch(() => {}); } finally { busy = false; }
  }
  draw();
}
function pasteList(go) {
  const b = sheet('Paste a list', `<p class="muted" style="margin-bottom:10px">One item per line.</p><textarea class="input" aria-label="Your list" autocapitalize="none" spellcheck="false" placeholder="navy wool sweater, Uniqlo, M, $50&#10;black jeans, Levi’s, 28, $98"></textarea><p class="err" role="alert"></p><p style="height:12px"></p><button class="btn" data-act="ok">Sort them</button>`, { ok: () => { const L = lines($('textarea', b).value); if (!L.length) { $('.err', b).textContent = 'Paste or type at least one item.'; return; } closeSheet(true); review(L, go); } }, { focus: 'textarea' });
}
function review(L, go) {
  let list = L.map(l => type(blank(), l)), busy = false;
  const draw = () => { const need = list.filter(d => !d.v.type).length; view(`<main class="edit over"><header><h1>Check your list</h1><button class="round" data-act="quit" aria-label="Close">${ic('x')}</button></header><div class="scroll-y" style="display:block;padding:0 var(--pad)"><p class="muted">${need ? `${plural(need, 'item')} still ${need === 1 ? 'needs' : 'need'} a type. Tap to fix.` : 'Tap anything that needs fixing.'}</p><div class="rows">${list.map((d, i) => `<button class="row" data-act="edit" data-v="${i}"><span class="mini">${art(d.v, { bare: true })}</span><span>${esc(d.v.name || d.line)}<br><span class="small muted" ${d.v.type ? '' : 'style="color:var(--main);font-weight:600"'}>${esc(d.v.type ? [TYPES[d.v.type][0], d.v.brand, d.v.size, money(d.v.price, d.v.cur)].filter(Boolean).join(', ') : 'What is it?')}</span></span>${ic('more')}</button>`).join('')}</div></div><div class="type"><button class="btn" style="flex:1" data-act="save" ${list.length ? '' : 'disabled'}>Add ${plural(list.length, 'item')}</button></div></main>`, {
    quit: () => sheet('Leave this list?', `<p style="margin-bottom:16px">Nothing from it has been added yet.</p><div class="stack"><button class="btn" data-act="stay">Keep checking</button><button class="btn bad" data-act="leave">Leave the list</button></div>`, { stay: () => closeSheet(), leave: () => { closeSheet(true); go('add'); } }),
    edit: (_, i) => edit(list[i], { title: 'Fix this item', done: draw, remove: () => { list.splice(i, 1); list.length ? draw() : go('add'); } }),
    save: async () => { if (busy) return; const bad = list.findIndex(d => !d.v.type); if (bad >= 0) { fix(list[bad], 'type', draw); return; } busy = true; try { const now = Date.now(), R = list.map(toItem); R.forEach((r, n) => { r.item.added = now + R.length - n; }); await store.saveItems(R); go('closet'); toast(`${plural(R.length, 'item')} added.`); } finally { busy = false; } } }); };
  draw();
}
/* ---------- editing something that exists ---------- */
function edit(d, { title, done, save, remove }) {
  const drawFacts = () => { if (!$('.facts')) return; $('.look').innerHTML = look(d); $('.facts').innerHTML = facts(d); photos($('.look')); };
  const leave = () => { if (!save) d.v.name = $('#nm').value.trim() || d.v.name; done(); };
  view(`<main class="edit over"><header><button class="round" data-act="x" aria-label="Back" style="margin-left:-10px">${ic('back')}</button><h1 style="font-size:24px">${title}</h1>${remove ? '<button class="link" style="color:var(--bad)" data-act="rm">Remove</button>' : '<span style="width:44px"></span>'}</header><div class="scroll-y"><div class="look"></div><div class="facts"></div></div><div class="type"><button class="round" data-act="photo" aria-label="${d.v.photo ? 'Change the photo' : 'Add a photo'}">${ic('camera')}</button><label class="vh" for="nm">Name</label><input id="nm" value="${esc(d.v.name)}" placeholder="Name" maxlength="120" autocomplete="off" enterkeyhint="done"><button class="btn" data-act="ok">${save ? 'Save' : 'Done'}</button></div></main>`, {
    x: () => done(), rm: () => remove(), fix: (_, f) => fix(d, f, drawFacts), photo: () => pickPhoto(d, drawFacts), nophoto: () => { d.photo = null; d.v.photo = null; drawFacts(); },
    ok: async () => { d.v.name = $('#nm').value.trim() || d.v.name; d.mine.add('name'); if (save) await save(d); else leave(); } });
  drawFacts();
}
export const EditItem = (id, go) => { const d = fromItem(S.items.get(id)); edit(d, { title: 'Edit', done: () => go('item', id), save: async x => { const r = toItem(x), old = x.item.photo; if (!r.photo) r.item.photo = x.v.photo; await store.saveItems([r]); if (old && old !== r.item.photo && !r.photo) await store.dropPhoto(old); go('item', id); toast('Saved'); } }); };
