import { unseal, verifyHash } from './crypto.js?v=10';
import { terrainSVG, seedFrom } from './terrain.js?v=10';
import { BRANDS, brandIcon, I } from './icons.js?v=10';

const $ = (s, r = document) => r.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const host = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };

export const store = {
  cfg: null,       // configuración que se está mostrando (publicada o borrador del admin)
  pending: {},     // imágenes nuevas aún no publicadas: ruta -> dataURL
  draftGroups: {}, // grupos protegidos desbloqueados en el editor: id -> items
};
const SS_PIN = 'enlaces:pins';
const VER = new URL(import.meta.url).searchParams.get('v') || '1';

export const resolveImg = (src) => (src && store.pending[src]) || src || '';

/* ---------- Miniatura de reserva: curvas de nivel + iniciales ---------- */
function placeholder(item) {
  const initials = (item.title || '?').replace(/[^\p{L}\p{N} ]/gu, ' ').trim().split(/\s+/).slice(0, 2).map((p) => p[0]).join('').toUpperCase();
  return `<span class="ph">${terrainSVG(96, 96, { seed: seedFrom(item.id || item.title), cell: 6, levels: 6, scale: 0.02, accent: 5 })}<span class="ph__txt">${esc(initials)}</span></span>`;
}
window.__ph = (img) => { img.outerHTML = placeholder({ id: img.dataset.ph, title: img.dataset.title }); };

function thumb(item) {
  const src = resolveImg(item.thumb);
  if (!src) return placeholder(item);
  return `<img src="${esc(src)}" alt="" loading="lazy" decoding="async" width="96" height="96" data-ph="${esc(item.id || '')}" data-title="${esc(item.title || '')}" onerror="window.__ph(this)">`;
}

function row(item) {
  return `<a class="row" href="${esc(item.url)}" target="_blank" rel="noopener">
    <span class="row__thumb">${thumb(item)}</span>
    <span class="row__title">${esc(item.title)}</span>
    <span class="row__go" aria-hidden="true">${I.arrow(16)}</span>
  </a>`;
}

const pins = () => { try { return JSON.parse(sessionStorage.getItem(SS_PIN) || '{}'); } catch { return {}; } };
const savePin = (id, pin) => { const m = pins(); m[id] = pin; sessionStorage.setItem(SS_PIN, JSON.stringify(m)); };
const opened = {}; // id -> items descifrados en esta visita

function groupBlock(g) {
  const kids = !g.locked ? g.items || [] : store.draftGroups[g.id] || opened[g.id];
  const head = g.locked && !kids
    ? `<button type="button" class="row row--locked" data-group="${esc(g.id)}" aria-haspopup="dialog">
        <span class="row__thumb row__thumb--lock">${I.lock(18)}</span>
        <span class="row__title">${esc(g.title)}</span>
        <span class="row__go" aria-hidden="true">${I.key(16)}</span>
      </button>`
    : `<h2 class="group__title">${g.locked ? I.unlock(15) : ''}${esc(g.title)}</h2>`;
  const list = kids ? (kids.length ? kids.map(row).join('') : '<p class="empty">Este grupo aún no tiene enlaces.</p>') : '';
  const relock = g.locked && kids && !store.draftGroups[g.id] ? `<button type="button" class="linkbtn" data-relock="${esc(g.id)}">Bloquear de nuevo</button>` : '';
  return `<section class="group${kids ? ' is-open' : ''}" aria-label="${esc(g.title)}">${head}${list}${relock}</section>`;
}

function socials(list) {
  return (list || [])
    .filter((s) => s.value)
    .map((s) => {
      const b = BRANDS[s.type] || BRANDS.web;
      return `<a class="social" href="${esc(b.url(s.value))}" target="_blank" rel="noopener" aria-label="${esc(s.label || b.label)}" title="${esc(s.label || b.label)}">${brandIcon(s.type, 22)}</a>`;
    })
    .join('');
}

function avatar(p) {
  const src = resolveImg(p.avatar);
  const ini = (p.name || '').split(/\s+/).slice(0, 2).map((x) => x[0] || '').join('');
  return `<span class="avatar" data-ini="${esc(ini)}">${src ? `<img src="${esc(src)}" alt="" width="112" height="112" onerror="this.remove()">` : ''}</span>`;
}

let terrainDrawn = false;
export function render() {
  const c = store.cfg;
  const p = c.profile || {};
  document.title = `${p.name || 'Enlaces'} · ${p.role || ''}`.trim();
  const topo = $('#topo');
  if (!terrainDrawn) {
    topo.innerHTML = terrainSVG(720, 300, { seed: 1907, cell: 7, levels: 12, scale: 0.006, accent: 10, peak: [0.5, 0.55] });
    terrainDrawn = true;
  }
  $('#profile-body').innerHTML = `
    ${avatar(p)}
    <h1 class="name">${esc(p.name || p.handle || '')}</h1>
    ${p.handle && p.name ? `<p class="handle">${esc(p.handle)}</p>` : ''}
    ${p.role ? `<p class="role">${esc(p.role)}</p>` : ''}
    ${p.bio ? `<p class="bio">${esc(p.bio)}</p>` : ''}
    <nav class="socials" aria-label="Redes sociales">${socials(c.socials)}</nav>`;
  const items = c.items || [];
  $('#grid').innerHTML = items.length
    ? items.map((it) => (it.type === 'group' ? groupBlock(it) : row(it))).join('')
    : `<p class="empty">Aún no hay enlaces. Entra como admin para agregar el primero.</p>`;
  $('#updated').textContent = c.updated ? `Actualizado ${new Date(c.updated + 'T12:00:00').toLocaleDateString('es-PE', { day: 'numeric', month: 'short', year: 'numeric' })}` : '';
}

async function openGroup(id) {
  const g = (store.cfg.items || []).find((x) => x.id === id);
  if (!g) return;
  const saved = pins()[id];
  if (saved) {
    const data = await unseal(g.vault, saved);
    if (data) { opened[id] = data.items || []; return render(); }
  }
  askPin(g);
}
async function restoreOpened() {
  for (const g of store.cfg.items || []) {
    const pin = g.locked && pins()[g.id];
    if (!pin) continue;
    const data = await unseal(g.vault, pin);
    if (data) opened[g.id] = data.items || [];
  }
}

let fails = 0, lockUntil = 0;
function askPin(g) {
  const len = g.pinLength || 6;
  const dlg = $('#pin'), input = $('#pin-input'), msg = $('#pin-msg');
  const box = dlg.querySelector('.pin__cells');
  box.style.gridTemplateColumns = `repeat(${len}, 1fr)`;
  box.innerHTML = '<span class="pin__cell"></span>'.repeat(len);
  const cells = [...box.children];
  input.maxLength = len;
  $('#pin-sub').textContent = `Ingresa el PIN de ${len} dígitos para abrir esta sección.`;
  $('#pin-title').textContent = g.title;
  input.value = '';
  msg.textContent = '';
  dlg.classList.remove('is-busy', 'is-bad');
  const paint = () => {
    const v = input.value;
    cells.forEach((c, i) => { c.textContent = v[i] ? '•' : ''; c.classList.toggle('is-on', i === Math.min(v.length, len - 1) && document.activeElement === input); });
  };
  input.oninput = async () => {
    input.value = input.value.replace(/\D/g, '').slice(0, len);
    paint();
    if (input.value.length < len) return;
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
      opened[g.id] = data.items || [];
      render();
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
  if (sessionStorage.getItem(SS_ADMIN) === '1' && sessionStorage.getItem('enlaces:secret')) return startEditor();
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
    sessionStorage.setItem('enlaces:secret', `${user}:${pass}`);
    dlg.close();
    startEditor();
  };
  dlg.showModal();
  form.user.focus();
}
async function startEditor() {
  const m = await import(`./admin.js?v=${VER}`);
  m.openEditor({ store, render, resolveImg });
}

/* ---------- Arranque ---------- */
async function boot() {
  try {
    const r = await fetch('data/config.json?v=' + Date.now(), { cache: 'no-store' });
    store.cfg = await r.json();
    // justo después de Guardar, GitHub tarda 1-2 min: mostrar en este navegador lo recién guardado
    try {
      const mine = JSON.parse(localStorage.getItem('enlaces:latest') || 'null');
      if (mine && (mine.rev || 0) > (store.cfg.rev || 0)) { Object.assign(store.pending, mine.__img || {}); delete mine.__img; store.cfg = mine; }
      else localStorage.removeItem('enlaces:latest');
    } catch {}
  } catch (e) {
    $('#grid').innerHTML = '<p class="empty">No se pudo cargar la lista de enlaces. Recarga la página.</p>';
    return;
  }
  render();
  document.body.classList.add('is-ready');
  restoreOpened().then(() => Object.keys(opened).length && render());

  document.addEventListener('click', (e) => {
    const g = e.target.closest('[data-group]');
    if (g) { e.preventDefault(); openGroup(g.dataset.group); }
    const rl = e.target.closest('[data-relock]');
    if (rl) { const m = pins(); delete m[rl.dataset.relock]; sessionStorage.setItem(SS_PIN, JSON.stringify(m)); delete opened[rl.dataset.relock]; render(); }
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
