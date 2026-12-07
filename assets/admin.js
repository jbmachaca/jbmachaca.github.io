// Panel de administración: editar enlaces, miniaturas, perfil y redes, y publicar al repositorio.
let store, render, resolveImg; // los entrega app.js al abrir el editor
import { seal, unseal, makeHash } from './crypto.js?v=10';
import { BRANDS, brandIcon, I } from './icons.js?v=10';

const $ = (s, r = document) => r.querySelector(s);
const LS_DRAFT = 'enlaces:draft';
const uid = (p) => p + '-' + Math.random().toString(36).slice(2, 8);
const clone = (o) => JSON.parse(JSON.stringify(o));
const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Lima' });

let published = null; // última configuración publicada (para "descartar")
let draft = null;
// PIN de cada grupo conocido en esta sesión del navegador (se borra al cerrarlo)
const groupPins = new Proxy({}, {
  get: (_, id) => { try { return JSON.parse(sessionStorage.getItem('enlaces:pins') || '{}')[id]; } catch { return undefined; } },
  set: (_, id, v) => { const m = JSON.parse(sessionStorage.getItem('enlaces:pins') || '{}'); m[id] = v; sessionStorage.setItem('enlaces:pins', JSON.stringify(m)); return true; },
});
let tab = 'links';
let openId = null;
let dirty = false;

/* ---------- utilidades DOM ---------- */
function h(tag, attrs = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'html') el.innerHTML = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (v === true) el.setAttribute(k, '');
    else el.setAttribute(k, v);
  }
  for (const k of kids.flat()) if (k != null && k !== false) el.append(k.nodeType ? k : document.createTextNode(k));
  return el;
}
function field(label, input, hint) {
  const id = uid('f');
  input.id = id;
  return h('div', { class: 'fld' }, h('label', { for: id }, label), input, hint ? h('small', {}, hint) : null);
}
const text = (value, oninput, attrs = {}) => h('input', { type: 'text', value: value || '', oninput: (e) => oninput(e.target.value), autocomplete: 'off', spellcheck: 'false', ...attrs });
const area = (value, oninput) => { const t = h('textarea', { rows: 2, oninput: (e) => oninput(e.target.value) }); t.value = value || ''; return t; };
const btn = (label, onclick, cls = 'abtn', attrs = {}) => h('button', { type: 'button', class: cls, onclick, ...attrs }, label);
const iconBtn = (icon, label, onclick, extra = {}) => h('button', { type: 'button', class: 'ibtn', 'aria-label': label, title: label, html: icon, onclick, ...extra });

/* ---------- borrador ---------- */
function change(rerenderPanel = false) {
  dirty = true;
  store.cfg = draft;
  render();
  try {
    localStorage.setItem(LS_DRAFT, JSON.stringify({ draft, pending: store.pending, groups: store.draftGroups, base: published.updated }));
  } catch { /* sin espacio: el borrador sigue en memoria */ }
  setState('Cambios sin guardar', true);
  if (rerenderPanel) paint();
}

/* ---------- imágenes ---------- */
async function pickImage({ w, h: hh, square = false, quality = 0.82 }) {
  const file = await new Promise((res) => {
    const inp = h('input', { type: 'file', accept: 'image/*' });
    inp.onchange = () => res(inp.files[0]);
    inp.click();
  });
  if (!file) return null;
  const bm = await createImageBitmap(file);
  let tw, th, sx = 0, sy = 0, sw = bm.width, sh = bm.height;
  if (square) {
    const s = Math.min(bm.width, bm.height);
    sx = (bm.width - s) / 2; sy = (bm.height - s) / 2; sw = sh = s; tw = th = Math.min(w, s);
  } else {
    // recorte 16:10 centrado, como se muestra en la tarjeta
    const target = w / hh;
    if (bm.width / bm.height > target) { sw = bm.height * target; sx = (bm.width - sw) / 2; } else { sh = bm.width / target; sy = (bm.height - sh) / 2; }
    tw = Math.min(w, Math.round(sw)); th = Math.round(tw / target);
  }
  const c = document.createElement('canvas');
  c.width = tw; c.height = th;
  const x = c.getContext('2d');
  x.imageSmoothingQuality = 'high';
  x.drawImage(bm, sx, sy, sw, sh, 0, 0, tw, th);
  let data = c.toDataURL('image/webp', quality);
  if (!data.startsWith('data:image/webp')) data = c.toDataURL('image/jpeg', quality);
  return data;
}
function addPending(dataUrl, name) {
  const ext = dataUrl.startsWith('data:image/webp') ? 'webp' : 'jpg';
  const path = `thumbs/${name}-${Date.now().toString(36)}.${ext}`;
  store.pending[path] = dataUrl;
  return path;
}

function thumbEditor(obj, { secret = false, square = false, name = 'img', key = 'thumb' } = {}) {
  const src = resolveImg(obj[key]);
  const prev = h('div', { class: 'th-prev th-prev--sq' }, src ? h('img', { src, alt: '' }) : h('span', { html: I.image(22) }));
  const setSrc = (v) => { obj[key] = v; change(true); };
  return h('div', { class: 'fld' },
    h('span', { class: 'lbl' }, square ? 'Foto de perfil' : 'Miniatura'),
    h('div', { class: 'th-row' }, prev,
      h('div', { class: 'th-actions' },
        btn(h('span', { html: I.upload(16) + ' Subir imagen' }), async () => {
          const data = await pickImage(secret ? { w: 192, h: 192, square: true, quality: 0.8 } : { w: 400, h: 400, square: true });
          if (!data) return;
          // las miniaturas de grupos con PIN van dentro del contenido cifrado
          setSrc(secret ? data : addPending(data, name));
        }),
        btn('Usar URL de imagen', () => {
          const box = h('div', { class: 'th-url' });
          const inp = text(obj[key]?.startsWith('data:') ? '' : obj[key], () => {}, { placeholder: 'https://…/imagen.jpg', inputmode: 'url' });
          box.append(inp, btn('Aplicar', () => setSrc(inp.value.trim())));
          prev.parentElement.after(box);
          inp.focus();
        }, 'abtn abtn--ghost'),
        obj[key] ? btn('Quitar', () => setSrc(''), 'abtn abtn--ghost') : null
      )
    ),
    h('small', {}, square ? 'Se recorta en círculo.' : 'Se recorta en cuadrado. Sin imagen se usa un mapa topográfico con las iniciales.')
  );
}

/* ---------- pestaña Enlaces ---------- */
function groupsList() { return draft.items.filter((x) => x.type === 'group'); }
function childList(g) { return g.locked ? store.draftGroups[g.id] : (g.items ||= []); }

/** Mueve un enlace a otra lista (página principal o grupo), en la posición index. */
function moveItem(item, fromList, target, index = null) {
  const toList = target === 'root' ? draft.items : childList(draft.items.find((g) => g.id === target));
  const from = fromList.indexOf(item);
  if (from < 0 || !toList) return;
  fromList.splice(from, 1);
  if (index == null || index > toList.length) index = toList.length;
  if (fromList === toList && from < index) index--;
  toList.splice(index, 0, item);
  const targetLocked = target !== 'root' && draft.items.find((g) => g.id === target).locked;
  if (targetLocked && item.thumb && store.pending[item.thumb]) item.thumb = store.pending[item.thumb]; // la imagen pasa a ir cifrada
  else if (!targetLocked && item.thumb?.startsWith('data:')) item.thumb = addPending(item.thumb, item.id);
  change(true);
}
let pendingDrop = null; // enlace soltado sobre un grupo con PIN aún bloqueado

function moveIn(list, i, d) { const j = i + d; if (j < 0 || j >= list.length) return; [list[i], list[j]] = [list[j], list[i]]; change(true); }

function linkEditor(item, list, inSecret) {
  const where = h('select', { onchange: (e) => moveItem(item, list, e.target.value) },
    h('option', { value: 'root' }, 'Página principal'),
    groupsList().filter((g) => !g.locked || store.draftGroups[g.id]).map((g) => h('option', { value: g.id }, `Dentro de: ${g.title}${g.locked ? ' (con PIN)' : ''}`))
  );
  where.value = list === draft.items ? 'root' : groupsList().find((g) => childList(g) === list)?.id || 'root';
  return h('div', { class: 'ed-form' },
    field('Título', text(item.title, (v) => { item.title = v; change(); })),
    field('Enlace (URL)', text(item.url, (v) => { item.url = v.trim(); change(); }, { inputmode: 'url', placeholder: 'https://claude.ai/artifact/…' })),
    field('Descripción corta', area(item.desc, (v) => { item.desc = v; change(); }), 'Opcional. Una línea basta.'),
    thumbEditor(item, { secret: inSecret, name: item.id }),
    field('Ubicación', where)
  );
}

function unlockForm(g, note) {
  const pin = h('input', { type: 'password', inputmode: 'numeric', maxlength: 8, autocomplete: 'off', placeholder: '••••' });
  const msg = h('small', { class: 'err', 'aria-live': 'polite' });
  const go = async () => {
    msg.textContent = 'Verificando…';
    const data = await unseal(g.vault, pin.value);
    if (!data) { msg.textContent = 'PIN incorrecto.'; return; }
    store.draftGroups[g.id] = data.items || [];
    groupPins[g.id] = pin.value;
    if (pendingDrop && pendingDrop.target === g.id) {
      const { item, fromList } = pendingDrop; pendingDrop = null;
      moveItem(item, fromList, g.id);
      toast(`"${item.title}" se añadió a ${g.title}`);
    } else { render(); paint(); }
  };
  pin.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); });
  return h('div', { class: 'vault-note' },
    h('p', { html: `${I.lock(16)} ${note}` }),
    h('div', { class: 'th-url' }, pin, btn('Ver enlaces', go)), msg);
}

/** Ajustes del grupo (se muestran al abrir la fila del grupo). */
function groupEditor(g) {
  const unlocked = !g.locked || store.draftGroups[g.id];
  const box = h('div', { class: 'ed-form' },
    field('Título del grupo', text(g.title, (v) => { g.title = v; change(); })),
    field('Descripción corta', area(g.desc, (v) => { g.desc = v; change(); })),
    thumbEditor(g, { name: g.id })
  );
  if (!unlocked) return box;
  const pinInput = h('input', { type: 'password', inputmode: 'numeric', maxlength: 8, autocomplete: 'new-password', placeholder: g.locked && groupPins[g.id] ? 'Vacío = mantener el PIN actual' : 'Escribe el PIN (4 a 8 dígitos)',
    oninput: (e) => { e.target.value = e.target.value.replace(/\D/g, '').slice(0, 8); g._newPin = e.target.value; dirty = true; } });
  box.append(
    h('label', { class: 'chk' }, h('input', { type: 'checkbox', checked: !!g.locked, onchange: (e) => {
      if (e.target.checked) { g.locked = true; store.draftGroups[g.id] = g.items || []; delete g.items; }
      else { g.locked = false; g.items = store.draftGroups[g.id] || []; delete store.draftGroups[g.id]; delete g.vault; delete g._newPin; }
      change(true);
    } }), 'Pedir PIN para abrir este grupo'),
    g.locked ? field(groupPins[g.id] ? 'Cambiar PIN' : 'PIN del grupo', pinInput, 'Al guardar, los enlaces del grupo se guardan cifrados con este PIN.') : null
  );
  return box;
}

/** Enlaces del grupo: siempre visibles debajo del grupo. */
function groupChildren(g) {
  if (g.locked && !store.draftGroups[g.id]) {
    return h('div', { class: 'ed-kids' }, unlockForm(g, 'Escribe el PIN del grupo para ver y editar sus enlaces aquí.'));
  }
  const kids = childList(g);
  return h('div', { class: 'ed-kids' },
    h('ul', { class: 'ed-list' }, kids.length ? kids.map((k, i) => row(k, i, kids, !!g.locked)) : h('li', { class: 'ed-empty' }, 'Arrastra un enlace aquí o agrégalo con el botón.')),
    btn(h('span', { html: I.plus(16) + ' Agregar enlace al grupo' }), () => { const n = { id: uid('l'), type: 'link', title: 'Nuevo enlace', url: '', desc: '', thumb: '' }; kids.push(n); openId = n.id; change(true); }, 'abtn abtn--ghost')
  );
}

function row(item, i, list, inSecret = false) {
  const isOpen = openId === item.id;
  const src = resolveImg(item.thumb);
  const li = h('li', { class: `ed-row${isOpen ? ' is-open' : ''}`, 'data-id': item.id, 'data-gid': item.type === 'group' ? item.id : null },
    h('div', { class: 'ed-head' },
      h('span', { class: 'ed-grip', title: 'Arrastra para mover', 'aria-hidden': 'true', html: I.grip(16), onpointerdown: (e) => startDrag(e, item, list, li) }),
      h('span', { class: 'ed-thumb' }, src ? h('img', { src, alt: '' }) : h('span', { html: item.type === 'group' ? I.layers(16) : I.image(16) })),
      h('button', { type: 'button', class: 'ed-title', 'aria-expanded': String(isOpen), onclick: () => { openId = isOpen ? null : item.id; paint(); } },
        h('strong', {}, item.title || 'Sin título'),
        h('small', {}, item.type === 'group' ? `${item.locked ? 'Grupo con PIN' : 'Grupo'}${childList(item) ? ` · ${childList(item).length} enlaces` : ''}` : (item.url || 'Falta el enlace'))
      ),
      h('div', { class: 'ed-tools' },
        iconBtn(I.up(16), 'Subir', () => moveIn(list, i, -1), { disabled: i === 0 }),
        iconBtn(I.down(16), 'Bajar', () => moveIn(list, i, 1), { disabled: i === list.length - 1 }),
        iconBtn(I.trash(16), 'Eliminar', () => {
          if (!confirmDelete(item)) return;
          list.splice(i, 1); change(true);
        })
      )
    )
  );
  if (item.type === 'group') { if (isOpen) li.append(groupEditor(item)); li.append(groupChildren(item)); }
  else if (isOpen) li.append(linkEditor(item, list, inSecret));
  return li;
}
/* ---------- arrastrar y soltar (mouse y dedo) ---------- */
function listOf(li) {
  const parentGroup = li.parentElement.closest('.ed-row[data-gid]');
  if (!parentGroup) return { list: draft.items, target: 'root' };
  const g = draft.items.find((x) => x.id === parentGroup.dataset.gid);
  return { list: childList(g), target: g.id };
}
function startDrag(e, item, list, li) {
  if (e.button !== undefined && e.button !== 0) return;
  e.preventDefault();
  const body = $('#ed-body');
  const rect = li.getBoundingClientRect();
  const ghost = li.querySelector('.ed-head').cloneNode(true);
  ghost.className = 'ed-ghost';
  ghost.style.width = rect.width + 'px';
  document.body.append(ghost);
  li.classList.add('is-dragging');
  const mark = h('div', { class: 'ed-drop-line' });
  let drop = null;
  const move = (ev) => {
    ghost.style.transform = `translate(${rect.left}px, ${ev.clientY - 28}px)`;
    // desplazar el panel si el dedo llega al borde
    const br = body.getBoundingClientRect();
    if (ev.clientY < br.top + 40) body.scrollTop -= 10; else if (ev.clientY > br.bottom - 40) body.scrollTop += 10;
    ghost.style.visibility = 'hidden';
    const under = document.elementFromPoint(ev.clientX, ev.clientY);
    ghost.style.visibility = '';
    document.querySelectorAll('.ed-row.is-target').forEach((x) => x.classList.remove('is-target'));
    mark.remove(); drop = null;
    const row = under?.closest('#ed-body .ed-row');
    if (!row || row === li || li.contains(row)) return;
    const r = row.querySelector('.ed-head').getBoundingClientRect();
    const isGroup = row.dataset.gid && item.type !== 'group';
    const y = (ev.clientY - r.top) / r.height;
    if (isGroup && y > 0.25 && y < 0.75) {
      row.classList.add('is-target');
      drop = { into: row.dataset.gid };
    } else {
      const before = y < 0.5;
      const { list: toList, target } = listOf(row);
      if (item.type === 'group' && target !== 'root') return; // un grupo no va dentro de otro
      const idx = toList.findIndex((x) => x.id === row.dataset.id) + (before ? 0 : 1);
      row.parentElement.insertBefore(mark, before ? row : row.nextSibling);
      drop = { target, index: idx };
    }
  };
  const up = () => {
    window.removeEventListener('pointermove', move);
    window.removeEventListener('pointerup', up);
    window.removeEventListener('pointercancel', up);
    ghost.remove(); mark.remove(); li.classList.remove('is-dragging');
    document.querySelectorAll('.ed-row.is-target').forEach((x) => x.classList.remove('is-target'));
    if (!drop) return;
    if (drop.into) {
      const g = draft.items.find((x) => x.id === drop.into);
      if (g.locked && !store.draftGroups[g.id]) {
        pendingDrop = { item, fromList: list, target: g.id };
        openId = g.id; paint();
        toast(`Escribe el PIN de ${g.title} para añadir "${item.title}"`);
        setTimeout(() => document.querySelector('.vault-note input')?.focus(), 50);
        return;
      }
      moveItem(item, list, g.id);
      toast(`"${item.title}" se añadió a ${g.title}`);
    } else moveItem(item, list, drop.target, drop.index);
  };
  move(e);
  window.addEventListener('pointermove', move);
  window.addEventListener('pointerup', up);
  window.addEventListener('pointercancel', up);
}

function confirmDelete(item) {
  // confirmación en línea (sin ventanas del navegador): segundo clic dentro de 3 s
  if (confirmDelete.last === item.id && Date.now() - confirmDelete.at < 3000) return true;
  confirmDelete.last = item.id; confirmDelete.at = Date.now();
  toast(`Pulsa eliminar otra vez para borrar "${item.title}"`);
  return false;
}

function tabLinks() {
  return h('div', {},
    h('div', { class: 'ed-bar' },
      btn(h('span', { html: I.plus(16) + ' Enlace' }), () => { const n = { id: uid('l'), type: 'link', title: 'Nuevo enlace', url: '', desc: '', thumb: '', featured: false }; draft.items.unshift(n); openId = n.id; change(true); }),
      btn(h('span', { html: I.layers(16) + ' Grupo' }), () => { const n = { id: uid('g'), type: 'group', title: 'Nuevo grupo', desc: '', thumb: '', items: [] }; draft.items.unshift(n); openId = n.id; change(true); }, 'abtn abtn--ghost')
    ),
    h('ul', { class: 'ed-list' }, draft.items.map((it, i) => row(it, i, draft.items)))
  );
}

/* ---------- pestaña Perfil ---------- */
function tabProfile() {
  const p = (draft.profile ||= {});
  return h('div', { class: 'ed-form' },
    thumbEditor(p, { square: true, name: 'avatar', key: 'avatar' }),
    field('Nombre', text(p.name, (v) => { p.name = v; change(); })),
    field('Usuario o marca', text(p.handle, (v) => { p.handle = v; change(); })),
    field('Cargo / especialidad', text(p.role, (v) => { p.role = v; change(); })),
    field('Presentación', area(p.bio, (v) => { p.bio = v; change(); })),
    field('Ubicación', text(p.location, (v) => { p.location = v; change(); }))
  );
}

/* ---------- pestaña Redes ---------- */
function tabSocials() {
  const list = (draft.socials ||= []);
  return h('div', {},
    h('ul', { class: 'ed-list' }, list.map((s, i) => {
      const b = BRANDS[s.type] || BRANDS.web;
      const sel = h('select', { onchange: (e) => { s.type = e.target.value; s.label = BRANDS[s.type].label; change(true); } },
        Object.entries(BRANDS).map(([k, v]) => h('option', { value: k }, v.label)));
      sel.value = s.type;
      return h('li', { class: 'ed-row is-open' },
        h('div', { class: 'ed-head' },
          h('span', { class: 'ed-thumb', html: brandIcon(s.type, 18) }),
          h('div', { class: 'ed-title' }, h('strong', {}, s.label || b.label), h('small', {}, s.value ? b.url(s.value) : 'Sin completar')),
          h('div', { class: 'ed-tools' },
            iconBtn(I.up(16), 'Subir', () => moveIn(list, i, -1), { disabled: i === 0 }),
            iconBtn(I.down(16), 'Bajar', () => moveIn(list, i, 1), { disabled: i === list.length - 1 }),
            iconBtn(I.trash(16), 'Eliminar', () => { list.splice(i, 1); change(true); }))
        ),
        h('div', { class: 'ed-form ed-form--row' },
          field('Red', sel),
          field(s.type === 'whatsapp' ? 'Número' : s.type === 'email' ? 'Correo' : 'Enlace', text(s.value, (v) => { s.value = v.trim(); change(); }, { inputmode: s.type === 'whatsapp' ? 'tel' : s.type === 'email' ? 'email' : 'url' }), b.hint),
          field('Texto del botón', text(s.label, (v) => { s.label = v; change(); }))
        ));
    })),
    btn(h('span', { html: I.plus(16) + ' Agregar red' }), () => { list.push({ id: uid('s'), type: 'web', label: 'Sitio web', value: '' }); change(true); })
  );
}

/* ---------- Guardar (publicar en GitHub) ---------- */
// La llave de GitHub se guarda una sola vez, cifrada con tu usuario y clave de admin,
// dentro del propio repositorio. Así "Guardar" funciona desde cualquier dispositivo
// con solo entrar como admin.
const SS_SECRET = 'enlaces:secret';
let ghToken = null;
const secret = () => sessionStorage.getItem(SS_SECRET) || '';
function repoConf() {
  const m = location.hostname.match(/^([^.]+)\.github\.io$/);
  const owner = m ? m[1] : 'jbmachaca';
  const repo = m ? location.pathname.split('/')[1] || `${owner}.github.io` : `${owner}.github.io`;
  return { owner, repo, branch: 'main', token: ghToken };
}
async function loadToken() {
  if (ghToken) return ghToken;
  const v = draft?.admin?.vault || published?.admin?.vault;
  if (!v || !secret()) return null;
  const data = await unseal(v, secret());
  ghToken = data?.token || null;
  return ghToken;
}
async function gh(conf, path, opts = {}) {
  const r = await fetch(`https://api.github.com/repos/${conf.owner}/${conf.repo}${path}`, {
    ...opts,
    headers: { Authorization: `Bearer ${conf.token}`, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', ...(opts.body ? { 'Content-Type': 'application/json' } : {}) },
  });
  if (!r.ok) {
    const hint = r.status === 401 ? 'La conexión con GitHub ya no es válida (la llave venció o se borró). Vuelve a conectarla en Ajustes.'
      : r.status === 403 || r.status === 404 ? 'La llave no tiene permiso para escribir en este repositorio (revisa que tenga Contents: Read and write).' : `GitHub respondió con un error (${r.status}). Intenta de nuevo en un minuto.`;
    const e = new Error(hint); e.status = r.status; throw e;
  }
  return r.json();
}

async function buildOutput() {
  const out = clone(draft);
  for (const g of out.items) {
    if (g.type !== 'group') continue;
    const newPin = g._newPin; delete g._newPin;
    if (!g.locked) { delete g.vault; continue; }
    const kids = store.draftGroups[g.id];
    const pin = newPin || groupPins[g.id];
    if (kids) {
      if (!pin || pin.length < 4) { const e = new Error(`Para guardar, escribe el PIN de "${g.title}" en el campo "PIN del grupo" (el mismo de siempre) y pulsa Guardar otra vez.`); e.group = g.id; throw e; }
      g.pinLength = pin.length;
      g.vault = await seal({ items: kids }, pin);
      groupPins[g.id] = pin;
    } else if (!g.vault) throw new Error(`El grupo "${g.title}" no tiene contenido cifrado.`);
    delete g.items;
  }
  out.updated = today();
  out.rev = Date.now();
  return out;
}
function usedPending(out) {
  const json = JSON.stringify(out);
  return Object.keys(store.pending).filter((p) => json.includes(`"${p}"`));
}

async function publish() {
  const conf = repoConf();
  const out = await buildOutput();
  const files = usedPending(out);
  const ref = await gh(conf, `/git/ref/heads/${conf.branch}`);
  const base = await gh(conf, `/git/commits/${ref.object.sha}`);
  const tree = [];
  for (const p of files) {
    const blob = await gh(conf, '/git/blobs', { method: 'POST', body: JSON.stringify({ content: store.pending[p].split(',')[1], encoding: 'base64' }) });
    tree.push({ path: p, mode: '100644', type: 'blob', sha: blob.sha });
  }
  tree.push({ path: 'data/config.json', mode: '100644', type: 'blob', content: JSON.stringify(out, null, 2) + '\n' });
  const nt = await gh(conf, '/git/trees', { method: 'POST', body: JSON.stringify({ base_tree: base.tree.sha, tree }) });
  const nc = await gh(conf, '/git/commits', { method: 'POST', body: JSON.stringify({ message: `Actualizar enlaces (${today()})`, tree: nt.sha, parents: [ref.object.sha] }) });
  await gh(conf, `/git/refs/heads/${conf.branch}`, { method: 'PATCH', body: JSON.stringify({ sha: nc.sha }) });
  // tus cambios se ven al instante en este navegador mientras GitHub actualiza la copia pública (1-2 min)
  const keep = clone(out);
  for (const p of files) keep.__img = Object.assign(keep.__img || {}, { [p]: store.pending[p] });
  try { localStorage.setItem('enlaces:latest', JSON.stringify(keep)); } catch {}
  published = clone(out);
  draft = clone(out);
  localStorage.removeItem(LS_DRAFT);
  dirty = false;
  store.cfg = draft;
  render();
}

function showError(m) {
  let box = $('#ed-error');
  if (!box) { box = h('div', { id: 'ed-error', class: 'ed-error', role: 'alert' }); $('.tabs').after(box); }
  box.textContent = m; box.hidden = !m;
}
function setState(text, isDirty) {
  if (!/No se pudo/.test(text)) showError('');
  const st = $('#ed-state');
  st.textContent = text;
  st.classList.toggle('is-dirty', !!isDirty);
  $('#ed-save').disabled = !isDirty;
}

async function save() {
  const b = $('#ed-save');
  b.disabled = true;
  setState('Guardando…', true);
  try {
    if (!(await loadToken())) { setState('Falta conectar con GitHub (solo una vez)', true); tab = 'settings'; paint(); toast('Conecta GitHub una sola vez para poder guardar'); return; }
    await publish();
    setState('Guardado ✓', false);
    toast('Guardado. Ya ves los cambios en tu página; para los demás aparecen en 1 o 2 minutos.');
    if (tab === 'settings') paint();
  } catch (err) {
    console.error('Guardar:', err);
    if (err.status === 401) { ghToken = null; }
    setState('No se pudo guardar', true);
    showError(err.message);
    if (err.group) { tab = 'links'; openId = err.group; paint(); setTimeout(() => document.querySelector('#ed-body input[type=password]')?.focus(), 50); }
  }
}

function tabSettings() {
  const conf = repoConf();
  const connected = !!(draft.admin?.vault);
  const token = h('input', { type: 'password', autocomplete: 'off', spellcheck: 'false', placeholder: 'github_pat_…' });
  const msg = h('small', { 'aria-live': 'polite' });
  const connect = async () => {
    const t = token.value.trim();
    if (!t) { msg.textContent = 'Pega la llave primero.'; return; }
    msg.textContent = 'Comprobando…';
    try {
      const r = await gh({ ...conf, token: t }, '');
      if (!r.permissions?.push) { msg.textContent = 'Esa llave no tiene permiso de escritura en este repositorio.'; return; }
      ghToken = t;
      draft.admin = { ...(draft.admin || {}), vault: await seal({ token: t }, secret(), 600000) };
      token.value = '';
      msg.textContent = 'Conectado. Guardando…';
      change();
      await save();
      msg.textContent = dirty ? 'Conectado, pero falta un paso: mira el aviso de arriba.' : 'Conectado y guardado ✓';
    } catch (err) { msg.textContent = err.message; }
  };

  const newUser = text(draft.admin?.user || 'Admin', () => {});
  const newPass = h('input', { type: 'password', autocomplete: 'new-password' });
  const msgPass = h('small', { 'aria-live': 'polite' });

  return h('div', { class: 'ed-form' },
    h('section', { class: 'ed-card' },
      h('h3', {}, connected ? 'Conexión con GitHub: lista ✓' : 'Conectar con GitHub (solo una vez)'),
      connected
        ? h('p', {}, 'El botón Guardar ya publica tus cambios desde cualquier dispositivo, solo con tu usuario y clave de admin. Si alguna vez dice que la conexión venció, crea una llave nueva y pégala aquí.')
        : h('p', { html: 'GitHub pide una llave para dejar que la página se guarde sola. Se hace <b>una sola vez</b>: después solo usas Guardar. Créala en <a href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noopener">GitHub → nueva llave</a>: en <i>Repository access</i> elige solo <b>' + conf.repo + '</b>, en <i>Contents</i> elige <b>Read and write</b>, pulsa <i>Generate token</i> y copia el texto que empieza con <b>github_pat_</b>.' }),
      field(connected ? 'Reemplazar llave' : 'Llave de GitHub', token),
      btn(connected ? 'Reemplazar y guardar' : 'Conectar y guardar', connect),
      msg
    ),
    h('section', { class: 'ed-card' },
      h('h3', {}, 'Acceso de administrador'),
      h('p', {}, 'Cambia el usuario o la clave del botón Admin. Se aplica al guardar.'),
      h('div', { class: 'ed-form--row' }, field('Usuario', newUser), field('Nueva clave', newPass)),
      btn('Cambiar acceso', async () => {
        const u = newUser.value.trim();
        if (!u || newPass.value.length < 4) { msgPass.textContent = 'Escribe un usuario y una clave de al menos 4 caracteres.'; return; }
        const sec = `${u.toLowerCase()}:${newPass.value}`;
        const tok = await loadToken();
        const rec = await makeHash(sec);
        draft.admin = { user: u, ...rec, ...(tok ? { vault: await seal({ token: tok }, sec, 600000) } : {}) };
        sessionStorage.setItem(SS_SECRET, sec);
        newPass.value = '';
        msgPass.textContent = 'Listo. Pulsa Guardar para que quede.';
        change();
      }, 'abtn abtn--ghost'),
      msgPass
    ),
    h('section', { class: 'ed-card' },
      h('h3', {}, 'Respaldo'),
      h('div', { class: 'ed-bar' },
        btn('Descargar respaldo', async () => {
          try {
            const out = await buildOutput();
            h('a', { href: URL.createObjectURL(new Blob([JSON.stringify(out, null, 2)], { type: 'application/json' })), download: `config-${today()}.json` }).click();
          } catch (err) { toast(err.message); }
        }, 'abtn abtn--ghost'),
        btn('Descartar cambios sin guardar', () => {
          draft = clone(published); store.pending = {}; store.draftGroups = {}; localStorage.removeItem(LS_DRAFT); dirty = false;
          store.cfg = draft; render(); paint(); setState('Sin cambios', false);
        }, 'abtn abtn--ghost')
      )
    ),
    h('p', { class: 'ed-foot' }, btn('Cerrar sesión de admin', () => { sessionStorage.removeItem('enlaces:admin'); sessionStorage.removeItem(SS_SECRET); ghToken = null; $('#editor').close(); $('#admin-btn span').textContent = 'Admin'; }, 'abtn abtn--ghost'))
  );
}

/* ---------- panel ---------- */
let toastT;
function toast(m) {
  const t = $('#toast');
  t.textContent = m; t.hidden = false;
  clearTimeout(toastT); toastT = setTimeout(() => (t.hidden = true), 3200);
}

function paint() {
  const body = $('#ed-body');
  const y = body.scrollTop;
  body.replaceChildren(tab === 'links' ? tabLinks() : tab === 'profile' ? tabProfile() : tab === 'socials' ? tabSocials() : tabSettings());
  body.scrollTop = y;
  document.querySelectorAll('#editor [role=tab]').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.tab === tab)));
}

export function openEditor(api) {
  ({ store, render, resolveImg } = api);
  const dlg = $('#editor');
  if (!published) {
    published = clone(store.cfg);
    draft = clone(store.cfg);
    try {
      const saved = JSON.parse(localStorage.getItem(LS_DRAFT) || 'null');
      if (saved && saved.base === published.updated) {
        draft = saved.draft; store.pending = saved.pending || {};
        // los grupos con PIN guardados en el borrador necesitan su PIN otra vez
        store.draftGroups = saved.groups || {};
        dirty = true;
        store.cfg = draft; render();
      }
    } catch {}
  }
  setState(dirty ? 'Cambios sin guardar' : 'Sin cambios', dirty);
  $('#ed-save').onclick = save;
  // grupos que ya abriste con su PIN en esta sesión: mostrar sus enlaces sin pedirlo otra vez
  (async () => {
    let any = false;
    for (const g of draft.items) {
      if (g.type !== 'group' || !g.locked || store.draftGroups[g.id] || !groupPins[g.id] || !g.vault) continue;
      const data = await unseal(g.vault, groupPins[g.id]);
      if (data) { store.draftGroups[g.id] = data.items || []; any = true; }
    }
    if (any) paint();
  })();
  document.querySelectorAll('#editor [role=tab]').forEach((b) => (b.onclick = () => { tab = b.dataset.tab; paint(); }));
  $('#admin-btn span').textContent = 'Editar';
  paint();
  if (!dlg.open) dlg.showModal();
}
