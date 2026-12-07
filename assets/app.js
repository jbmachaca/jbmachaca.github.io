import { unseal, verifyHash } from './crypto.js';
import { terrainSVG, seedFrom } from './terrain.js';
import { BRANDS, brandIcon, I } from './icons.js';

const $ = (s, r = document) => r.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const host = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };
const pad = (n) => String(n).padStart(2, '0');

export const store = {
  cfg: null,       // configuración que se está mostrando (publicada o borrador del admin)
  pending: {},     // imágenes nuevas aún no publicadas: ruta -> dataURL
  draftGroups: {}, // grupos protegidos desbloqueados en el editor: id -> items
};
const SS_PIN = 'enlaces:pins';

export const resolveImg = (src) => (src && store.pending[src]) || src || '';

/* ---------- Miniatura de reserva: curvas de nivel + iniciales ---------- */
function placeholder(item, w = 640, h = 400) {
  const initials = (item.title || '?').replace(/[^\p{L}\p{N} ]/gu, ' ').trim().split(/\s+/).slice(0, 2).map((p) => p[0]).join('').toUpperCase();
  return `<div class="ph">${terrainSVG(w, h, { seed: seedFrom(item.id || item.title), cell: 10, levels: 9, scale: 0.008, accent: 8 })}<span class="ph__txt">${esc(initials)}</span></div>`;
}

function media(item, w, h) {
  const src = resolveImg(item.thumb);
  if (!src) return placeholder(item, w, h);
  return `<img src="${esc(src)}" alt="" loading="lazy" decoding="async" width="${w}" height="${h}" data-ph="${esc(item.id || '')}" data-title="${esc(item.title || '')}" onerror="window.__ph(this)">`;
}

function card(item, i, { inSheet = false } = {}) {
  const isGroup = item.type === 'group';
  const wide = item.featured && !inSheet;
  const cls = `card${wide ? ' card--wide' : ''}${isGroup ? ' card--group' : ''}`;
  const count = isGroup && !item.locked ? `${(item.items || []).length} enlaces` : '';
  const meta = isGroup
    ? item.locked
      ? `<span class="tag tag--lock">${I.lock(14)} Acceso con PIN</span>`
      : `<span class="tag">${I.layers(14)} ${esc(count)}</span>`
    : `<span class="card__host">${esc(host(item.url))}</span>`;
  const body = `
    <div class="card__media">${media(item, 640, 400)}</div>
    <div class="card__body">
      <span class="card__idx" aria-hidden="true">${pad(i + 1)}</span>
      <h3 class="card__title">${esc(item.title)}</h3>
      ${item.desc ? `<p class="card__desc">${esc(item.desc)}</p>` : ''}
      <div class="card__meta">${meta}<span class="card__go" aria-hidden="true">${isGroup && item.locked ? I.key(18) : I.arrow(18)}</span></div>
    </div>`;
  if (isGroup)
    return `<button type="button" class="${cls}" data-group="${esc(item.id)}" aria-haspopup="dialog" aria-label="${esc(item.title)}${item.locked ? ' (requiere PIN)' : ''}">${body}</button>`;
  return `<a class="${cls}" href="${esc(item.url)}" target="_blank" rel="noopener">${body}</a>`;
}

function socials(list) {
  return (list || [])
    .filter((s) => s.value)
    .map((s) => {
      const b = BRANDS[s.type] || BRANDS.web;
      return `<a class="social" href="${esc(b.url(s.value))}" target="_blank" rel="noopener">${brandIcon(s.type, 18)}<span>${esc(s.label || b.label)}</span></a>`;
    })
    .join('');
}

function avatar(p) {
  const src = resolveImg(p.avatar);
  const ini = (p.name || '').split(/\s+/).slice(0, 2).map((x) => x[0] || '').join('');
  return `<span class="avatar" data-ini="${esc(ini)}">${src ? `<img src="${esc(src)}" alt="" width="96" height="96" onerror="this.remove()">` : ''}</span>`;
}

window.__ph = (img) => { img.outerHTML = placeholder({ id: img.dataset.ph, title: img.dataset.title }); };

let terrainDrawn = false;
export function render() {
  const c = store.cfg;
  const p = c.profile || {};
  document.title = `${p.name || 'Enlaces'} · ${p.role || ''}`.trim();

  const topo = $('#topo');
  if (!terrainDrawn) {
    topo.innerHTML = terrainSVG(900, 900, { seed: 1907, cell: 9, levels: 16, scale: 0.0042, accent: 13, peak: [0.68, 0.36] });
    terrainDrawn = true;
  }
  $('#profile-body').innerHTML = `
    ${avatar(p)}
    <p class="handle">${esc(p.handle || '')}</p>
    <h1 class="name">${esc(p.name || '')}</h1>
    <p class="role">${esc(p.role || '')}</p>
    ${p.bio ? `<p class="bio">${esc(p.bio)}</p>` : ''}
    <nav class="socials" aria-label="Redes sociales">${socials(c.socials)}</nav>
    ${p.location ? `<p class="loc">${I.pin(15)} ${esc(p.location)}</p>` : ''}`;

  const items = c.items || [];
  $('#count').textContent = pad(items.length);
  $('#grid').innerHTML = items.length
    ? items.map((it, i) => card(it, i)).join('')
    : `<p class="empty">Aún no hay enlaces. Entra como admin para agregar el primero.</p>`;
  $('#updated').textContent = c.updated ? `Actualizado ${new Date(c.updated + 'T12:00:00').toLocaleDateString('es-PE', { day: 'numeric', month: 'short', year: 'numeric' })}` : '';
}

/* ---------- Grupos y PIN ---------- */
const pins = () => { try { return JSON.parse(sessionStorage.getItem(SS_PIN) || '{}'); } catch { return {}; } };
const savePin = (id, pin) => { const m = pins(); m[id] = pin; sessionStorage.setItem(SS_PIN, JSON.stringify(m)); };

function openSheet(group, items) {
  const dlg = $('#sheet');
  $('#sheet-title').textContent = group.title;
  $('#sheet-sub').innerHTML = group.locked ? `${I.unlock(14)} Desbloqueado en este dispositivo hasta cerrar el navegador` : `${items.length} enlaces`;
  $('#sheet-list').innerHTML = items.length ? items.map((it, i) => card(it, i, { inSheet: true })).join('') : '<p class="empty">Este grupo aún no tiene enlaces.</p>';
  $('#sheet-lock').hidden = !group.locked;
  $('#sheet-lock').onclick = () => { const m = pins(); delete m[group.id]; sessionStorage.setItem(SS_PIN, JSON.stringify(m)); dlg.close(); };
  if (!dlg.open) dlg.showModal();
  $('#sheet-title').focus();
}

async function openGroup(id) {
  const g = (store.cfg.items || []).find((x) => x.id === id);
  if (!g) return;
  if (!g.locked) return openSheet(g, g.items || []);
  if (store.draftGroups[id]) return openSheet(g, store.draftGroups[id]);
  const saved = pins()[id];
  if (saved) {
    const data = await unseal(g.vault, saved);
    if (data) return openSheet(g, data.items || []);
  }
  askPin(g);
}

let fails = 0, lockUntil = 0;
function askPin(g) {
  const dlg = $('#pin'), input = $('#pin-input'), cells = [...dlg.querySelectorAll('.pin__cell')], msg = $('#pin-msg');
  $('#pin-title').textContent = g.title;
  input.value = '';
  msg.textContent = '';
  dlg.classList.remove('is-busy', 'is-bad');
  const paint = () => {
    const v = input.value;
    cells.forEach((c, i) => { c.textContent = v[i] ? '•' : ''; c.classList.toggle('is-on', i === Math.min(v.length, 5) && document.activeElement === input); });
  };
  input.oninput = async () => {
    input.value = input.value.replace(/\D/g, '').slice(0, 6);
    paint();
    if (input.value.length < 6) return;
    if (Date.now() < lockUntil) { msg.textContent = `Demasiados intentos. Espera ${Math.ceil((lockUntil - Date.now()) / 1000)} s.`; return; }
    dlg.classList.add('is-busy');
    msg.textContent = 'Verificando…';
    const pin = input.value;
    const data = await unseal(g.vault, pin);
    dlg.classList.remove('is-busy');
    if (data) {
      fails = 0;
      savePin(g.id, pin);
      dlg.close();
      openSheet(g, data.items || []);
    } else {
      fails++;
      if (fails >= 5) { lockUntil = Date.now() + 30000; fails = 0; }
      dlg.classList.remove('is-bad'); void dlg.offsetWidth; dlg.classList.add('is-bad');
      msg.textContent = 'PIN incorrecto. Inténtalo otra vez.';
      input.value = '';
      paint();
    }
  };
  input.onfocus = input.onblur = paint;
  dlg.showModal();
  input.focus();
  paint();
}

/* ---------- Admin ---------- */
const SS_ADMIN = 'enlaces:admin';
async function openAdmin() {
  if (sessionStorage.getItem(SS_ADMIN) === '1') return startEditor();
  const dlg = $('#login'), form = $('#login-form'), msg = $('#login-msg');
  msg.textContent = '';
  form.reset();
  form.onsubmit = async (e) => {
    e.preventDefault();
    const user = form.user.value.trim().toLowerCase();
    const pass = form.pass.value;
    const rec = store.cfg.admin || {};
    form.classList.add('is-busy');
    msg.textContent = 'Verificando…';
    const ok = user === (rec.user || 'admin').toLowerCase() && (await verifyHash(`${user}:${pass}`, rec));
    form.classList.remove('is-busy');
    if (!ok) { msg.textContent = 'Usuario o clave incorrectos.'; form.pass.select(); return; }
    sessionStorage.setItem(SS_ADMIN, '1');
    dlg.close();
    startEditor();
  };
  dlg.showModal();
  form.user.focus();
}
async function startEditor() {
  const m = await import('./admin.js');
  m.openEditor();
}

/* ---------- Arranque ---------- */
async function boot() {
  try {
    const r = await fetch('data/config.json?v=' + Date.now(), { cache: 'no-store' });
    store.cfg = await r.json();
  } catch (e) {
    $('#grid').innerHTML = '<p class="empty">No se pudo cargar la lista de enlaces. Recarga la página.</p>';
    return;
  }
  render();
  document.body.classList.add('is-ready');

  document.addEventListener('click', (e) => {
    const g = e.target.closest('[data-group]');
    if (g) { e.preventDefault(); openGroup(g.dataset.group); }
    const close = e.target.closest('[data-close]');
    if (close) close.closest('dialog').close();
  });
  document.querySelectorAll('dialog').forEach((d) =>
    d.addEventListener('click', (e) => { if (e.target === d) d.close(); })
  );
  $('#admin-btn').addEventListener('click', openAdmin);
  if (sessionStorage.getItem(SS_ADMIN) === '1') $('#admin-btn').querySelector('span').textContent = 'Editar';
}
boot();
