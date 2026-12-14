/* Mikoala Barber Shop · reservas (versión de prueba, todo se guarda en este dispositivo) */
(() => {
  "use strict";
  const C = window.MIKOALA;
  const CLAVE = "mikoala_v1";
  const $ = (s, r = document) => r.querySelector(s);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const DIAS = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];
  const DIAS_LARGO = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
  const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "set", "oct", "nov", "dic"];
  const MESES_LARGO = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "setiembre", "octubre", "noviembre", "diciembre"];

  /* ---------- Datos guardados ---------- */
  function leer() {
    try { return Object.assign({ usuarios: {}, sesion: null, citas: [] }, JSON.parse(localStorage.getItem(CLAVE) || "{}")); }
    catch { return { usuarios: {}, sesion: null, citas: [] }; }
  }
  let db = leer();
  const guardar = () => localStorage.setItem(CLAVE, JSON.stringify(db));
  const usuario = () => (db.sesion && db.usuarios[db.sesion]) || null;

  /* ---------- Utilidades de fecha y dinero ---------- */
  const pad = (n) => String(n).padStart(2, "0");
  const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const deIso = (s) => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };
  const horaTxt = (h) => { const h12 = ((h + 11) % 12) + 1; return `${h12}:00 ${h < 12 ? "a. m." : "p. m."}`; };
  const fechaLarga = (s) => { const d = deIso(s); return `${DIAS_LARGO[d.getDay()]} ${d.getDate()} de ${MESES_LARGO[d.getMonth()]}`; };
  const soles = (n) => `S/ ${n.toFixed(2)}`;
  const conDcto = (p) => Math.round(p * (1 - C.descuentoApp) * 100) / 100;
  const corteDe = (id) => C.cortes.find((c) => c.id === id);
  const barberoDe = (id) => C.barberos.find((b) => b.id === id);

  function horasDe(fecha) {
    const h = C.horario[deIso(fecha).getDay()];
    if (!h) return [];
    const paso = C.duracionMinutos / 60, out = [];
    for (let t = h.abre; t + paso <= h.cierra; t += paso) out.push(t);
    return out;
  }

  // Ocupación de demostración: siempre la misma para cada fecha/hora/barbero.
  function ocupadoDemo(fecha, hora, barbero) {
    if (!C.ocupacionDemo) return false;
    let x = 2166136261;
    for (const ch of `${fecha}|${hora}|${barbero}`) { x ^= ch.charCodeAt(0); x = Math.imul(x, 16777619); }
    return ((x >>> 0) % 1000) / 1000 < C.ocupacionDemo;
  }
  const citaEn = (fecha, hora, barbero) => db.citas.find((c) => c.estado !== "cancelada" && c.fecha === fecha && c.hora === hora && c.barbero === barbero);
  function pasado(fecha, hora) {
    const d = deIso(fecha); d.setHours(hora, 0, 0, 0);
    return d.getTime() <= Date.now();
  }
  function estadoSlot(fecha, hora, barbero) {
    if (pasado(fecha, hora)) return "pasado";
    const c = citaEn(fecha, hora, barbero);
    if (c) return c.email === db.sesion ? "tuya" : "ocupado";
    return ocupadoDemo(fecha, hora, barbero) ? "ocupado" : "libre";
  }
  const libresDe = (fecha) => horasDe(fecha).reduce((n, h) => n + C.barberos.filter((b) => estadoSlot(fecha, h, b.id) === "libre").length, 0);

  /* ---------- Estado de la reserva ---------- */
  const sel = { corte: null, fecha: null, hora: null, barbero: null };

  /* ---------- Paso 1: cortes ---------- */
  function pintarCortes() {
    $("#cortes").innerHTML = C.cortes.map((c) => {
      const estrellas = "★".repeat(c.estrellas) + `<span class="off">${"★".repeat(5 - c.estrellas)}</span>`;
      const p = conDcto(c.precio), [ent, dec] = p.toFixed(2).split(".");
      return `<button type="button" role="radio" class="corte ${c.destacado ? "top-ventas" : ""}" data-corte="${c.id}" aria-checked="${sel.corte === c.id}">
        ${c.destacado ? `<span class="badge">★ ${esc(c.destacado)}</span>` : ""}
        <span class="lema">${esc(c.lema)}</span>
        <span class="ticket ${c.id}">${esc(c.nombre)}</span>
        <span class="estrellas" aria-label="${c.estrellas} de 5 estrellas">${estrellas}</span>
        <span class="precio"><span class="antes">S/ ${c.precio.toFixed(2)}</span>
        <span class="ahora"><small>S/</small>${ent}<sup>.${dec}</sup></span></span>
      </button>`;
    }).join("");
  }
  $("#cortes").addEventListener("click", (e) => {
    const b = e.target.closest("[data-corte]"); if (!b) return;
    sel.corte = b.dataset.corte; pintarCortes(); actualizar();
  });

  /* ---------- Paso 2: días ---------- */
  function listaDias() {
    const out = [], hoy = new Date();
    for (let i = 0; i < C.diasVisibles; i++) { const d = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() + i); out.push(iso(d)); }
    return out;
  }
  function pintarDias() {
    $("#dias").innerHTML = listaDias().map((f, i) => {
      const d = deIso(f), n = libresDe(f);
      const cls = n === 0 ? "cero" : n <= 4 ? "pocos" : "";
      const etiqueta = i === 0 ? "Hoy" : i === 1 ? "Mañana" : DIAS[d.getDay()];
      return `<button type="button" role="radio" class="dia" data-fecha="${f}" aria-checked="${sel.fecha === f}"
        aria-label="${fechaLarga(f)}, ${n} horarios libres">
        <span class="sem">${etiqueta}</span><span class="n">${d.getDate()}</span><span class="mes">${MESES[d.getMonth()]}</span>
        <span class="libres ${cls}">${n === 0 ? "Lleno" : n + " libres"}</span></button>`;
    }).join("");
  }
  $("#dias").addEventListener("click", (e) => {
    const b = e.target.closest("[data-fecha]"); if (!b) return;
    sel.fecha = b.dataset.fecha; sel.hora = sel.barbero = null;
    pintarDias(); pintarGrilla(); actualizar();
  });

  /* ---------- Paso 3: grilla ---------- */
  function pintarGrilla() {
    const t = $("#grilla"), f = sel.fecha, horas = horasDe(f);
    const cab = `<caption class="sr-only">Horarios del ${fechaLarga(f)}</caption><thead><tr><th scope="col">Hora</th>${C.barberos.map((b) => `<th scope="col">${esc(b.nombre)}</th>`).join("")}</tr></thead>`;
    if (!horas.length) { t.innerHTML = cab + `<tbody><tr><td colspan="${C.barberos.length + 1}" class="cerrado">Ese día no atendemos.</td></tr></tbody>`; $("#resumenDia").textContent = ""; return; }
    const filas = horas.map((h) => `<tr><th scope="row">${horaTxt(h).replace(" a. m.", " am").replace(" p. m.", " pm")}</th>${C.barberos.map((b) => {
      const est = estadoSlot(f, h, b.id), elegido = sel.hora === h && sel.barbero === b.id;
      const txt = { libre: elegido ? "Elegido" : "Libre", ocupado: "Ocupado", pasado: "—", tuya: "Tu cita" }[est];
      const lbl = `${horaTxt(h)} con ${b.nombre}: ${txt}`;
      return `<td><button type="button" class="slot ${est}${elegido ? " elegido" : ""}" data-h="${h}" data-b="${b.id}" aria-label="${esc(lbl)}"
        ${est === "libre" ? `aria-pressed="${elegido}"` : "disabled"}>${txt}</button></td>`;
    }).join("")}</tr>`).join("");
    t.innerHTML = cab + `<tbody>${filas}</tbody>`;
    const n = libresDe(f), h = C.horario[deIso(f).getDay()];
    $("#resumenDia").innerHTML = `<b>${fechaLarga(f)[0].toUpperCase() + fechaLarga(f).slice(1)}</b>: atendemos de ${horaTxt(h.abre).replace(" a. m.", " am").replace(" p. m.", " pm")} a ${horaTxt(h.cierra).replace(" a. m.", " am").replace(" p. m.", " pm")}. ${n ? `Quedan <b>${n}</b> horarios libres.` : "Ya no quedan horarios libres; prueba otro día."}`;
  }
  $("#grilla").addEventListener("click", (e) => {
    const b = e.target.closest("button.slot.libre"); if (!b) return;
    const h = Number(b.dataset.h), id = b.dataset.b;
    if (sel.hora === h && sel.barbero === id) { sel.hora = sel.barbero = null; }
    else { sel.hora = h; sel.barbero = id; }
    pintarGrilla(); actualizar();
  });

  /* ---------- Paso 4 y barra ---------- */
  const completo = () => sel.corte && sel.fecha && sel.hora !== null && sel.barbero;
  function actualizar() {
    const barra = $("#barra"), txt = $("#barraTxt"), btn = $("#btnContinuar");
    barra.hidden = false;
    const c = sel.corte && corteDe(sel.corte);
    if (!c) { txt.innerHTML = `<b>Elige tu corte</b>Paso 1 de 3`; btn.disabled = true; }
    else if (sel.hora === null) { txt.innerHTML = `<b>${esc(c.nombre)} · ${soles(conDcto(c.precio))}</b>Ahora elige hora y barbero`; btn.disabled = true; }
    else { txt.innerHTML = `<b>${esc(c.nombre)} · ${soles(conDcto(c.precio))}</b>${DIAS[deIso(sel.fecha).getDay()]} ${deIso(sel.fecha).getDate()}, ${horaTxt(sel.hora)} · ${esc(barberoDe(sel.barbero).nombre)}`; btn.disabled = false; }

    const r = $("#resumen");
    if (!completo()) { r.innerHTML = `<p class="hint">Completa los pasos de arriba para ver tu resumen.</p>`; return; }
    const dcto = c.precio - conDcto(c.precio);
    r.innerHTML = `
      <div class="fila"><span>Corte</span><span>${esc(c.nombre)}</span></div>
      <div class="fila"><span>Día</span><span>${fechaLarga(sel.fecha)}</span></div>
      <div class="fila"><span>Hora</span><span>${horaTxt(sel.hora)} (1 hora)</span></div>
      <div class="fila"><span>Barbero</span><span>${esc(barberoDe(sel.barbero).nombre)}</span></div>
      <div class="fila"><span>Precio en carta</span><span>${soles(c.precio)}</span></div>
      <div class="fila dcto"><span>Descuento app (${Math.round(C.descuentoApp * 100)}%)</span><span>− ${soles(dcto)}</span></div>
      <div class="fila total"><span>Total</span><span>${soles(conDcto(c.precio))}</span></div>
      <button type="button" class="btn-oro" data-accion="reservar">Reservar y pagar</button>`;
  }
  const iniciarReserva = () => { if (!completo()) return; usuario() ? abrirPago() : abrirAuth(abrirPago); };
  $("#btnContinuar").addEventListener("click", iniciarReserva);
  $("#resumen").addEventListener("click", (e) => { if (e.target.closest('[data-accion="reservar"]')) iniciarReserva(); });

  /* ---------- Hoja (diálogo) ---------- */
  const hoja = $("#hoja");
  function abrirHoja(titulo, html) {
    $("#hojaTitulo").textContent = titulo;
    $("#hojaCuerpo").innerHTML = html;
    if (!hoja.open) hoja.showModal();
    $("#hojaCuerpo").scrollTop = 0;
    const primero = $("#hojaCuerpo input");
    if (primero && window.matchMedia("(pointer: fine)").matches) primero.focus();
  }
  const cerrarHoja = () => hoja.open && hoja.close();
  $("#hojaCerrar").addEventListener("click", cerrarHoja);
  hoja.addEventListener("click", (e) => { if (e.target === hoja) cerrarHoja(); });

  let avisoT;
  function aviso(msg) {
    const a = $("#aviso"); a.textContent = msg; a.classList.add("ver");
    clearTimeout(avisoT); avisoT = setTimeout(() => a.classList.remove("ver"), 3200);
  }
  const error = (id, msg) => { const el = $("#" + id); if (el) el.textContent = msg || ""; };

  /* ---------- Registro / ingreso ---------- */
  const ICONO_G = `<svg viewBox="0 0 48 48" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>`;
  const ICONO_F = `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="12" fill="#1877F2"/><path fill="#fff" d="M13.4 19.5v-6.1h2l.3-2.4h-2.3V9.5c0-.7.2-1.2 1.2-1.2h1.3V6.2c-.2 0-1-.1-1.9-.1-1.9 0-3.2 1.2-3.2 3.3V11H8.7v2.4h2.1v6.1h2.6z"/></svg>`;
  const reEmail = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  let despues = null;   // qué hacer al terminar de ingresar
  let flujo = {};       // datos del registro en curso

  function abrirAuth(siguiente) {
    despues = siguiente || null;
    flujo = {};
    abrirHoja("Ingresa para reservar", `
      <p>Es rápido: entra con tu cuenta y listo.</p>
      <div class="pila">
        <button type="button" class="btn-linea" data-social="Google">${ICONO_G} Continuar con Google</button>
        <button type="button" class="btn-linea" data-social="Facebook">${ICONO_F} Continuar con Facebook</button>
      </div>
      <div class="separador">o con tu correo</div>
      <form id="fEmail" novalidate>
        <label class="campo"><span>Correo electrónico</span>
          <input id="email" type="email" inputmode="email" autocomplete="email" autocapitalize="off" spellcheck="false" placeholder="tucorreo@gmail.com" required></label>
        <p class="error" id="eEmail"></p>
        <button class="btn-oro" style="width:100%">Continuar</button>
      </form>`);
  }

  function pantallaSocial(red) {
    flujo.red = red;
    abrirHoja(`Continuar con ${red}`, `
      <div class="demo-caja"><b>Versión de prueba.</b> Cuando conectemos ${red} de verdad, aquí se abrirá su ventana para elegir tu cuenta. Por ahora escribe el correo de tu cuenta de ${red}.</div>
      <form id="fEmail" novalidate>
        <label class="campo"><span>Correo de ${red}</span>
          <input id="email" type="email" inputmode="email" autocomplete="email" autocapitalize="off" spellcheck="false" placeholder="${red === "Google" ? "tucorreo@gmail.com" : "tucorreo@hotmail.com"}" required></label>
        <p class="error" id="eEmail"></p>
        <button class="btn-oro" style="width:100%">Continuar</button>
      </form>
      <button type="button" class="btn-texto" data-ir="inicio">Volver</button>`);
  }

  function pantallaClave(email) {
    abrirHoja("Hola de nuevo", `
      <p>Ingresa la contraseña de <b>${esc(email)}</b>.</p>
      <form id="fLogin" novalidate>
        <label class="campo"><span>Contraseña</span>
          <input id="clave" type="password" autocomplete="current-password" required></label>
        <p class="error" id="eClave"></p>
        <button class="btn-oro" style="width:100%">Ingresar</button>
      </form>
      <button type="button" class="btn-texto" data-ir="olvide">Olvidé mi contraseña</button>
      <button type="button" class="btn-texto" data-ir="inicio">Usar otro correo</button>`);
  }

  function enviarCodigo() {
    flujo.codigo = String(Math.floor(100000 + Math.random() * 900000));
    flujo.vence = Date.now() + 10 * 60 * 1000;
  }

  function pantallaCodigo() {
    enviarCodigo();
    abrirHoja("Revisa tu correo", `
      <p>Te enviamos un código de 6 números a <b>${esc(flujo.email)}</b>. Escríbelo para crear tu contraseña.</p>
      <div class="demo-caja" id="demoCodigo"><b>Versión de prueba:</b> todavía no se envían correos. Tu código es <b>${flujo.codigo}</b>.</div>
      <form id="fCodigo" novalidate>
        <label class="campo"><span>Código</span>
          <input id="codigo" class="codigo-input" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]*" maxlength="6" required></label>
        <p class="error" id="eCodigo"></p>
        <button class="btn-oro" style="width:100%">Verificar</button>
      </form>
      <button type="button" class="btn-texto" data-ir="reenviar">Enviar otro código</button>`);
  }

  function pantallaCrear() {
    const u = db.usuarios[flujo.email];
    abrirHoja(u ? "Nueva contraseña" : "Crea tu contraseña", `
      <p>Así podrás entrar desde cualquier teléfono con tu correo y contraseña.</p>
      <form id="fCrear" novalidate>
        ${u ? "" : `<label class="campo"><span>Tu nombre</span><input id="nombre" autocomplete="name" autocapitalize="words" required></label>
        <label class="campo"><span>Celular (para recordarte la cita)</span><input id="cel" type="tel" inputmode="numeric" autocomplete="tel-national" placeholder="9XX XXX XXX" maxlength="11" required></label>`}
        <label class="campo"><span>Contraseña (mínimo 6 caracteres)</span><input id="clave1" type="password" autocomplete="new-password" minlength="6" required></label>
        <label class="campo"><span>Repite la contraseña</span><input id="clave2" type="password" autocomplete="new-password" required></label>
        <p class="error" id="eCrear"></p>
        <button class="btn-oro" style="width:100%">${u ? "Guardar contraseña" : "Crear cuenta"}</button>
      </form>`);
  }

  async function hash(clave, sal) {
    const datos = new TextEncoder().encode(sal + ":" + clave);
    const buf = await crypto.subtle.digest("SHA-256", datos);
    return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
  }
  function entrar(email) {
    db.sesion = email; guardar(); pintarCuenta();
    const u = usuario(); aviso(`¡Hola, ${u.nombre.split(" ")[0]}!`);
    const sig = despues; despues = null;
    if (sig) sig(); else cerrarHoja();
    pintarDias(); if (sel.fecha) pintarGrilla();
  }

  hoja.addEventListener("click", (e) => {
    const s = e.target.closest("[data-social]"); if (s) return pantallaSocial(s.dataset.social);
    const ir = e.target.closest("[data-ir]"); if (!ir) return;
    const a = ir.dataset.ir;
    if (a === "inicio") abrirAuth(despues);
    if (a === "olvide") pantallaCodigo();
    if (a === "reenviar") { enviarCodigo(); $("#demoCodigo").innerHTML = `<b>Versión de prueba:</b> nuevo código: <b>${flujo.codigo}</b>.`; aviso("Te enviamos otro código"); }
  });

  hoja.addEventListener("submit", async (e) => {
    e.preventDefault();
    const id = e.target.id;
    if (id === "fEmail") {
      const email = $("#email").value.trim().toLowerCase();
      if (!reEmail.test(email)) { $("#email").setAttribute("aria-invalid", "true"); return error("eEmail", "Revisa tu correo, parece incompleto."); }
      flujo.email = email;
      if (db.usuarios[email]) pantallaClave(email); else pantallaCodigo();
    }
    if (id === "fLogin") {
      const u = db.usuarios[flujo.email];
      if (u && (await hash($("#clave").value, flujo.email)) === u.clave) entrar(flujo.email);
      else { $("#clave").setAttribute("aria-invalid", "true"); error("eClave", "Contraseña incorrecta. Inténtalo otra vez o toca “Olvidé mi contraseña”."); }
    }
    if (id === "fCodigo") {
      const v = $("#codigo").value.replace(/\D/g, "");
      if (Date.now() > flujo.vence) return error("eCodigo", "El código venció. Pide otro.");
      if (v !== flujo.codigo) { $("#codigo").setAttribute("aria-invalid", "true"); return error("eCodigo", "Ese código no coincide."); }
      pantallaCrear();
    }
    if (id === "fCrear") {
      const existe = db.usuarios[flujo.email];
      const nombre = existe ? existe.nombre : $("#nombre").value.trim();
      const cel = existe ? existe.cel : $("#cel").value.replace(/\D/g, "");
      const c1 = $("#clave1").value, c2 = $("#clave2").value;
      if (!existe && nombre.length < 2) return error("eCrear", "Escribe tu nombre.");
      if (!existe && !/^9\d{8}$/.test(cel)) return error("eCrear", "El celular debe tener 9 números y empezar con 9.");
      if (c1.length < 6) return error("eCrear", "La contraseña debe tener al menos 6 caracteres.");
      if (c1 !== c2) return error("eCrear", "Las contraseñas no coinciden.");
      db.usuarios[flujo.email] = { nombre, cel, email: flujo.email, red: (existe && existe.red) || flujo.red || "correo", clave: await hash(c1, flujo.email) };
      guardar(); entrar(flujo.email);
    }
    if (id === "fYape" || id === "fTarjeta") pagar(id === "fYape" ? "yape" : "tarjeta");
  });

  hoja.addEventListener("input", (e) => {
    const t = e.target;
    t.removeAttribute("aria-invalid");
    if (t.id === "codigo" || t.id === "yCodigo") t.value = t.value.replace(/\D/g, "").slice(0, 6);
    if (t.id === "tNum") t.value = t.value.replace(/\D/g, "").slice(0, 16).replace(/(\d{4})(?=\d)/g, "$1 ");
    if (t.id === "tVence") { let v = t.value.replace(/\D/g, "").slice(0, 4); if (v.length > 2) v = v.slice(0, 2) + "/" + v.slice(2); t.value = v; }
    if (t.id === "tCvv") t.value = t.value.replace(/\D/g, "").slice(0, 4);
    if (t.id === "yCel" || t.id === "cel") t.value = t.value.replace(/[^\d ]/g, "").slice(0, 11);
  });

  /* ---------- Pago ---------- */
  function abrirPago(metodo = "yape") {
    const c = corteDe(sel.corte), total = conDcto(c.precio), u = usuario();
    abrirHoja("Pagar tu cita", `
      <div class="monto"><div class="lbl">${esc(c.nombre)} · ${fechaLarga(sel.fecha)}, ${horaTxt(sel.hora)}</div>
        <div class="val"><small>S/</small>${total.toFixed(2)}</div>
        <div class="ahorro">Ahorras ${soles(c.precio - total)} por reservar en la app</div></div>
      <div class="tabs" role="tablist">
        <button type="button" role="tab" class="tab" data-metodo="yape" aria-selected="${metodo === "yape"}"><span class="yape-dot"></span>Yape</button>
        <button type="button" role="tab" class="tab" data-metodo="tarjeta" aria-selected="${metodo === "tarjeta"}"><svg width="20" height="14" viewBox="0 0 20 14" aria-hidden="true"><rect x=".75" y=".75" width="18.5" height="12.5" rx="2" fill="none" stroke="currentColor" stroke-width="1.5"/><rect x="1" y="3.5" width="18" height="2.5" fill="currentColor"/></svg>Tarjeta de débito</button>
      </div>
      ${metodo === "yape" ? `
      <ol class="pasos-yape">
        <li>Abre tu app <b>Yape</b>.</li>
        <li>En el menú toca <b>Código de aprobación</b>.</li>
        <li>Escribe aquí tu celular y ese código de 6 números.</li>
      </ol>
      <form id="fYape" novalidate>
        <label class="campo"><span>Celular registrado en Yape</span><input id="yCel" type="tel" inputmode="numeric" autocomplete="tel-national" value="${esc(u.cel || "")}" required></label>
        <label class="campo"><span>Código de aprobación</span><input id="yCodigo" class="codigo-input" inputmode="numeric" autocomplete="off" maxlength="6" required></label>
        <p class="error" id="ePago"></p>
        <div class="demo-caja"><b>Versión de prueba:</b> no se cobra nada. Escribe cualquier código de 6 números.</div>
        <button class="btn-oro" style="width:100%">Pagar ${soles(total)} con Yape</button>
      </form>` : `
      <form id="fTarjeta" novalidate>
        <div class="demo-caja"><b>Versión de prueba:</b> no escribas una tarjeta real. Usa la de prueba <b>4111 1111 1111 1111</b>, cualquier fecha futura y CVV 123.</div>
        <label class="campo"><span>Número de tarjeta</span><input id="tNum" inputmode="numeric" autocomplete="off" placeholder="0000 0000 0000 0000" required></label>
        <div class="dos">
          <label class="campo"><span>Vence (MM/AA)</span><input id="tVence" inputmode="numeric" autocomplete="off" placeholder="MM/AA" required></label>
          <label class="campo"><span>CVV</span><input id="tCvv" inputmode="numeric" autocomplete="off" placeholder="123" required></label>
        </div>
        <label class="campo"><span>Nombre en la tarjeta</span><input id="tNom" autocomplete="off" autocapitalize="characters" value="${esc(u.nombre.toUpperCase())}" required></label>
        <p class="error" id="ePago"></p>
        <button class="btn-oro" style="width:100%">Pagar ${soles(total)}</button>
      </form>`}`);
  }
  hoja.addEventListener("click", (e) => { const t = e.target.closest("[data-metodo]"); if (t) abrirPago(t.dataset.metodo); });

  function luhn(num) {
    let s = 0, dbl = false;
    for (let i = num.length - 1; i >= 0; i--) { let d = +num[i]; if (dbl) { d *= 2; if (d > 9) d -= 9; } s += d; dbl = !dbl; }
    return s % 10 === 0;
  }

  function pagar(metodo) {
    let detalle;
    if (metodo === "yape") {
      const cel = $("#yCel").value.replace(/\D/g, ""), cod = $("#yCodigo").value;
      if (!/^9\d{8}$/.test(cel)) return error("ePago", "El celular debe tener 9 números y empezar con 9.");
      if (!/^\d{6}$/.test(cod)) return error("ePago", "El código de aprobación tiene 6 números.");
      detalle = `Yape ···${cel.slice(-3)}`;
    } else {
      const num = $("#tNum").value.replace(/\D/g, ""), v = $("#tVence").value, cvv = $("#tCvv").value;
      if (num.length < 15 || !luhn(num)) return error("ePago", "Revisa el número de la tarjeta.");
      const m = v.match(/^(\d{2})\/(\d{2})$/);
      const fin = m && new Date(2000 + +m[2], +m[1], 1);
      if (!m || +m[1] < 1 || +m[1] > 12 || fin <= new Date()) return error("ePago", "Revisa la fecha de vencimiento.");
      if (!/^\d{3,4}$/.test(cvv)) return error("ePago", "Revisa el CVV.");
      detalle = `Tarjeta ···${num.slice(-4)}`; // solo se guardan los 4 últimos números
    }
    const btn = $("#hojaCuerpo .btn-oro"); btn.disabled = true; btn.textContent = "Procesando…";
    setTimeout(() => {
      if (estadoSlot(sel.fecha, sel.hora, sel.barbero) !== "libre") {
        cerrarHoja(); aviso("Ese horario se acaba de ocupar. Elige otro, por favor.");
        sel.hora = sel.barbero = null; pintarDias(); pintarGrilla(); actualizar(); return;
      }
      const c = corteDe(sel.corte), u = usuario();
      const cita = {
        id: "MK-" + Math.random().toString(36).slice(2, 6).toUpperCase(),
        email: u.email, nombre: u.nombre, cel: u.cel,
        corte: c.id, fecha: sel.fecha, hora: sel.hora, barbero: sel.barbero,
        precio: c.precio, total: conDcto(c.precio), pago: detalle, estado: "pagada", creada: new Date().toISOString()
      };
      db.citas.push(cita); guardar();
      sel.hora = sel.barbero = null; pintarDias(); pintarGrilla(); actualizar();
      pantallaExito(cita);
    }, 1300);
  }

  function textoWhatsApp(cita, cancelar) {
    const c = corteDe(cita.corte), b = barberoDe(cita.barbero);
    return cancelar
      ? `Hola Mikoala, soy ${cita.nombre}. Cancelo mi cita ${cita.id} del ${fechaLarga(cita.fecha)} a las ${horaTxt(cita.hora)} con ${b.nombre}.`
      : `Hola Mikoala, soy ${cita.nombre}. Separé una cita desde la app:\n• Código: ${cita.id}\n• Corte: ${c.nombre}\n• Día: ${fechaLarga(cita.fecha)}\n• Hora: ${horaTxt(cita.hora)}\n• Barbero: ${b.nombre}\n• Pagado: ${soles(cita.total)} (${cita.pago})`;
  }
  const linkWa = (cita, cancelar) => `https://wa.me/${C.whatsapp}?text=${encodeURIComponent(textoWhatsApp(cita, cancelar))}`;

  function pantallaExito(cita) {
    const c = corteDe(cita.corte), b = barberoDe(cita.barbero);
    abrirHoja("¡Cita separada!", `
      <div class="exito">
        <div class="check" aria-hidden="true">✓</div>
        <p>Te esperamos el <b>${fechaLarga(cita.fecha)}</b> a las <b>${horaTxt(cita.hora)}</b> con <b>${esc(b.nombre)}</b>.</p>
        <p>${esc(c.nombre)} · pagaste <b>${soles(cita.total)}</b> (${esc(cita.pago)})</p>
        <p>Código de tu cita<br><span class="codigo">${cita.id}</span></p>
      </div>
      <div class="pila">
        <a class="btn-oro" style="text-align:center;text-decoration:none;display:grid;place-items:center" href="${linkWa(cita)}" target="_blank" rel="noopener">Avisar por WhatsApp</a>
        <button type="button" class="btn-linea" data-ics="${cita.id}">Agregar a mi calendario</button>
        <button type="button" class="btn-linea" data-cerrar>Listo</button>
      </div>`);
  }

  function descargarIcs(cita) {
    const c = corteDe(cita.corte), b = barberoDe(cita.barbero);
    const f = cita.fecha.replace(/-/g, ""), h1 = pad(cita.hora) + "0000", h2 = pad(cita.hora + C.duracionMinutos / 60) + "0000";
    const ics = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Mikoala//Reservas//ES", "BEGIN:VEVENT",
      `UID:${cita.id}@mikoala`, `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, "").slice(0, 15)}Z`,
      `DTSTART:${f}T${h1}`, `DTEND:${f}T${h2}`,
      `SUMMARY:Corte ${c.nombre} en Mikoala Barber Shop`,
      `DESCRIPTION:Código ${cita.id} · Barbero: ${b.nombre}`,
      "LOCATION:Mercado Santa Rosa\\, Tacna", "BEGIN:VALARM", "TRIGGER:-PT1H", "ACTION:DISPLAY", "DESCRIPTION:Tu corte en Mikoala", "END:VALARM",
      "END:VEVENT", "END:VCALENDAR"].join("\r\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([ics], { type: "text/calendar" }));
    a.download = `mikoala-${cita.id}.ics`; document.body.appendChild(a); a.click(); a.remove();
  }

  hoja.addEventListener("click", (e) => {
    if (e.target.closest("[data-cerrar]")) return cerrarHoja();
    const ics = e.target.closest("[data-ics]"); if (ics) return descargarIcs(db.citas.find((c) => c.id === ics.dataset.ics));
    const can = e.target.closest("[data-cancelar]");
    if (can) {
      const cita = db.citas.find((c) => c.id === can.dataset.cancelar);
      if (can.dataset.seguro !== "1") { can.dataset.seguro = "1"; can.textContent = "¿Seguro? Toca otra vez"; return; }
      cita.estado = "cancelada"; guardar(); pintarDias(); if (sel.fecha) pintarGrilla();
      abrirMisCitas(); aviso("Cita cancelada");
      window.open(linkWa(cita, true), "_blank", "noopener");
    }
    if (e.target.closest("[data-salir]")) { db.sesion = null; guardar(); pintarCuenta(); cerrarHoja(); pintarDias(); if (sel.fecha) pintarGrilla(); aviso("Cerraste sesión"); }
  });

  /* ---------- Mis citas y cuenta ---------- */
  function abrirMisCitas() {
    const u = usuario(); if (!u) return abrirAuth(abrirMisCitas);
    const mias = db.citas.filter((c) => c.email === u.email && c.estado !== "cancelada")
      .sort((a, b) => (a.fecha + pad(a.hora)).localeCompare(b.fecha + pad(b.hora)));
    const html = mias.length ? mias.map((c) => {
      const viejo = pasado(c.fecha, c.hora), k = corteDe(c.corte), b = barberoDe(c.barbero);
      return `<div class="cita ${viejo ? "pasada" : ""}">
        <h4>${esc(k.nombre)} · ${horaTxt(c.hora)}</h4>
        <p>${fechaLarga(c.fecha)} · ${esc(b.nombre)}</p>
        <p>Código ${c.id} · ${soles(c.total)} (${esc(c.pago)})</p>
        ${viejo ? "" : `<div class="acciones"><button type="button" class="btn-texto" data-ics="${c.id}">Agregar al calendario</button>
        <button type="button" class="btn-texto" data-cancelar="${c.id}">Cancelar cita</button></div>`}
      </div>`;
    }).join("") : `<p class="vacio">Todavía no tienes citas. ¡Separa la primera!</p>`;
    abrirHoja("Mis citas", html + `<button type="button" class="btn-linea" data-cerrar>Cerrar</button>`);
  }
  function abrirCuenta() {
    const u = usuario(); if (!u) return abrirAuth();
    abrirHoja("Mi cuenta", `
      <div class="fila"><span>Nombre</span><span>${esc(u.nombre)}</span></div>
      <div class="fila"><span>Correo</span><span>${esc(u.email)}</span></div>
      <div class="fila"><span>Celular</span><span>${esc(u.cel)}</span></div>
      <div class="pila" style="margin-top:16px">
        <button type="button" class="btn-linea" data-cerrar>Cerrar</button>
        <button type="button" class="btn-texto" data-salir>Cerrar sesión</button>
      </div>`);
  }
  function pintarCuenta() {
    const u = usuario();
    $("#btnCuenta").textContent = u ? u.nombre.split(" ")[0] : "Ingresar";
  }
  $("#btnCuenta").addEventListener("click", abrirCuenta);
  $("#btnMisCitas").addEventListener("click", abrirMisCitas);

  /* ---------- Inicio ---------- */
  const dias = listaDias();
  sel.fecha = dias.find((f) => libresDe(f) > 0) || dias[0];
  pintarCortes(); pintarDias(); pintarGrilla(); pintarCuenta(); actualizar();
  // Refresca cada minuto para que las horas que ya pasaron se bloqueen solas.
  setInterval(() => { pintarDias(); pintarGrilla(); }, 60000);
})();
