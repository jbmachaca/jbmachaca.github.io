/**
 * MIKOALA BARBER SHOP · Base de datos en Google Sheets
 *
 * Cómo instalarlo (una sola vez):
 *  1. En la hoja de cálculo: Extensiones > Apps Script. Borra lo que haya y pega este archivo. Guarda.
 *  2. Escribe la clave de barberos (6 números) en CLAVE_BARBERO, aquí abajo. Guarda.
 *     Arriba elige la función "configurar" y toca Ejecutar. Acepta los permisos.
 *     Luego borra la clave de CLAVE_BARBERO (deja "") y guarda: ya quedó guardada cifrada.
 *     (Te pedirá permiso para la hoja, enviar correos y guardar los comprobantes en tu Drive.)
 *  3. Implementar > Nueva implementación > tipo "Aplicación web".
 *     Ejecutar como: Yo. Quién tiene acceso: Cualquier usuario. Copia la URL que termina en /exec.
 *
 * Si cambias este código: Implementar > Gestionar implementaciones > editar (lápiz) > Versión: Nueva > Implementar.
 */

/* ---------- Clave de barberos: escríbela solo para "configurar" o "cambiarClaveBarbero", después bórrala ---------- */
var CLAVE_BARBERO = "";

/* ---------- Datos del negocio (deben coincidir con la app) ---------- */
var NEGOCIO = {
  nombre: "Mikoala Barber Shop",
  descuento: 0.10,
  diasVisibles: 14,
  zona: "America/Lima",
  cortes: { clasico: { nombre: "Clásico", precio: 20 }, degradado: { nombre: "Degradado", precio: 25 }, tendencia: { nombre: "Tendencia", precio: 30 } },
  barberos: { b1: "Gelmuth", b2: "Fernando", b3: "Jhossep" },
  horario: { 0: [9, 15], 1: [9, 21], 2: [9, 21], 3: [9, 21], 4: [9, 21], 5: [9, 21], 6: [9, 21] }
};

var COLUMNAS = {
  Citas: ["id", "creada", "email", "nombre", "celular", "corte", "fecha", "hora", "barbero", "barbero_nombre", "precio", "total", "estado", "pago_id"],
  Usuarios: ["email", "nombre", "celular", "creado", "clave_hash"],
  Pagos: ["id", "creado", "cita_id", "email", "nombre", "celular", "monto", "metodo", "operacion", "comprobante", "estado"],
  Bloqueos: ["fecha", "hora", "barbero", "creado"],
  Codigos: ["email", "codigo_hash", "vence", "intentos"]
};

/* ---------- Instalación ---------- */
function configurar() {
  var libro = SpreadsheetApp.getActiveSpreadsheet();
  Object.keys(COLUMNAS).forEach(function (nombre) {
    var hoja = libro.getSheetByName(nombre) || libro.insertSheet(nombre);
    var cols = COLUMNAS[nombre];
    hoja.getRange(1, 1, 1, cols.length).setValues([cols]).setFontWeight("bold").setBackground("#2b1d3a").setFontColor("#f0d08a");
    hoja.getRange(1, 1, hoja.getMaxRows(), cols.length).setNumberFormat("@");
    hoja.setFrozenRows(1);
  });
  ["Hoja 1", "Hoja1", "Sheet1"].forEach(function (n) {
    var h = libro.getSheetByName(n);
    if (h && h.getLastRow() === 0 && libro.getSheets().length > 1) libro.deleteSheet(h);
  });
  var p = PropertiesService.getScriptProperties();
  if (!p.getProperty("CARPETA")) p.setProperty("CARPETA", DriveApp.createFolder("Mikoala - comprobantes Yape").getId());
  if (!p.getProperty("SECRETO")) p.setProperty("SECRETO", Utilities.getUuid() + Utilities.getUuid());
  if (/^\d{6}$/.test(CLAVE_BARBERO)) p.setProperty("CLAVE_BARBERO", hash_(CLAVE_BARBERO, "barbero"));
  if (!p.getProperty("CLAVE_BARBERO")) throw new Error("Escribe la clave de barberos (6 números) en CLAVE_BARBERO, arriba, y vuelve a ejecutar configurar.");
  // Pide los permisos de correo durante la instalación.
  MailApp.getRemainingDailyQuota();
  SpreadsheetApp.getActive().toast("Listo. Ahora: Implementar > Nueva implementación > Aplicación web.", "Mikoala", 10);
}

/** Para cambiar la clave de barberos: escribe la nueva en CLAVE_BARBERO, ejecuta esta función y vuelve a dejar las comillas vacías. */
function cambiarClaveBarbero() {
  if (!/^\d{6}$/.test(CLAVE_BARBERO)) throw new Error("Escribe una clave de 6 números en CLAVE_BARBERO.");
  PropertiesService.getScriptProperties().setProperty("CLAVE_BARBERO", hash_(CLAVE_BARBERO, "barbero"));
}

/* ---------- Entrada web ---------- */
function doGet() { return json_({ ok: true, app: "mikoala" }); }

function doPost(e) {
  try {
    var req = JSON.parse(e.postData.contents);
    var fn = ACCIONES[req.accion];
    if (!fn) throw new Error("Acción desconocida");
    return json_({ ok: true, datos: fn(req) });
  } catch (err) {
    return json_({ ok: false, error: String(err && err.message || err) });
  }
}

var ACCIONES = {
  /** Horarios ocupados de los próximos días (sin datos personales). */
  ocupados: function () {
    var hoy = hoy_(), hasta = sumarDias_(hoy, NEGOCIO.diasVisibles);
    var citas = filas_("Citas").filter(function (c) { return c.estado !== "cancelada" && c.fecha >= hoy && c.fecha <= hasta; })
      .map(function (c) { return { f: c.fecha, h: Number(c.hora), b: c.barbero }; });
    var bloq = filas_("Bloqueos").filter(function (b) { return b.fecha >= hoy && b.fecha <= hasta; })
      .map(function (b) { return { f: b.fecha, h: Number(b.hora), b: b.barbero }; });
    return { citas: citas, bloqueos: bloq };
  },

  existe: function (r) { return { existe: !!cliente_(email_(r.email)) }; },

  /** Envía un código de 6 números al correo. */
  enviarCodigo: function (r) {
    var email = email_(r.email);
    var cache = CacheService.getScriptCache(), k = "envio:" + email;
    if (cache.get(k)) throw new Error("Espera un minuto antes de pedir otro código.");
    cache.put(k, "1", 60);
    var codigo = String(Math.floor(100000 + Math.random() * 900000));
    var hoja = hoja_("Codigos"), datos = hoja.getDataRange().getValues();
    for (var i = datos.length - 1; i >= 1; i--) if (String(datos[i][0]) === email) hoja.deleteRow(i + 1);
    hoja.appendRow([email, hash_(codigo, email), String(Date.now() + 15 * 60000), "0"]);
    MailApp.sendEmail({
      to: email, name: NEGOCIO.nombre, subject: "Tu código Mikoala: " + codigo,
      htmlBody: '<div style="font-family:Arial,sans-serif;font-size:16px;color:#222">' +
        "<p>Hola, este es tu código para crear tu contraseña en <b>" + NEGOCIO.nombre + "</b>:</p>" +
        '<p style="font-size:32px;letter-spacing:6px;font-weight:bold;color:#7a5a12">' + codigo + "</p>" +
        "<p>Vence en 15 minutos. Si no lo pediste, ignora este correo.</p></div>"
    });
    return { enviado: true };
  },

  /** Verifica el código y crea la cuenta (o cambia la contraseña). Devuelve la sesión. */
  crearCuenta: function (r) {
    var email = email_(r.email);
    validarCodigo_(email, String(r.codigo || ""));
    if (String(r.clave || "").length < 6) throw new Error("La contraseña debe tener al menos 6 caracteres.");
    var lock = bloquear_();
    try {
      var hoja = hoja_("Usuarios"), fila = buscarFila_(hoja, 0, email), clave = hash_(r.clave, email);
      if (fila) {
        hoja.getRange(fila, 5).setValue(clave);
      } else {
        var nombre = String(r.nombre || "").trim().slice(0, 60), cel = String(r.cel || "").replace(/\D/g, "");
        if (nombre.length < 2) throw new Error("Escribe tu nombre.");
        if (!/^9\d{8}$/.test(cel)) throw new Error("El celular debe tener 9 números y empezar con 9.");
        hoja.appendRow([email, nombre, cel, ahora_(), clave]);
      }
    } finally { lock.releaseLock(); }
    return sesion_(email);
  },

  login: function (r) {
    var email = email_(r.email), c = cliente_(email);
    if (!c || c.clave_hash !== hash_(String(r.clave || ""), email)) throw new Error("Correo o contraseña incorrectos.");
    return sesion_(email);
  },

  /** Separa una cita y registra el pago con su comprobante. El servidor elige el barbero libre y calcula el precio. */
  reservar: function (r) {
    var email = token_(r.token, "cliente"), c = cliente_(email);
    var corte = NEGOCIO.cortes[r.corte];
    if (!corte) throw new Error("Corte no válido.");
    var hora = Number(r.hora);
    validarHorario_(r.fecha, hora);
    var operacion = String(r.operacion || "").replace(/\D/g, "").slice(0, 14);
    var foto = String(r.comprobante || "");
    // La captura del Yape ahora la envía el cliente por WhatsApp; aquí es opcional.
    if (foto && !/^data:image\/(jpeg|png|webp);base64,/.test(foto)) foto = "";
    if (foto.length > 4000000) throw new Error("La foto es muy pesada. Prueba con una captura de pantalla.");
    var lock = bloquear_();
    var cita, pago;
    try {
      var barbero = elegirBarbero_(r.fecha, hora);
      if (!barbero) throw new Error("OCUPADO");
      var total = Math.round(corte.precio * (1 - NEGOCIO.descuento) * 100) / 100;
      var idCita = "MK-" + Utilities.getUuid().slice(0, 4).toUpperCase();
      pago = { id: "PG-" + Utilities.getUuid().slice(0, 6).toUpperCase(), creado: ahora_(), cita_id: idCita, email: email, nombre: c.nombre,
        celular: c.celular, monto: String(total), metodo: "yape", operacion: operacion, comprobante: "", estado: "por-verificar" };
      cita = { id: idCita, creada: ahora_(), email: email, nombre: c.nombre, celular: c.celular, corte: r.corte, fecha: r.fecha, hora: String(hora),
        barbero: barbero, barbero_nombre: NEGOCIO.barberos[barbero], precio: String(corte.precio), total: String(total), estado: "reservada", pago_id: pago.id };
      hoja_("Citas").appendRow(COLUMNAS.Citas.map(function (k) { return cita[k]; }));
      hoja_("Pagos").appendRow(COLUMNAS.Pagos.map(function (k) { return pago[k]; }));
    } finally { lock.releaseLock(); }
    // La foto (si vino) se guarda después de soltar el candado para no hacer esperar a otros.
    if (foto) try {
      var tipo = foto.slice(5, foto.indexOf(";")), datos = Utilities.base64Decode(foto.slice(foto.indexOf(",") + 1));
      var archivo = carpeta_().createFile(Utilities.newBlob(datos, tipo, cita.id + " - " + c.nombre + ".jpg"));
      pago.comprobante = archivo.getUrl();
      var hp = hoja_("Pagos"), fila = buscarFila_(hp, 0, pago.id);
      if (fila) hp.getRange(fila, COLUMNAS.Pagos.indexOf("comprobante") + 1).setValue(pago.comprobante);
    } catch (e) { /* si Drive falla, la cita igual queda */ }
    avisarCita_(cita, pago);
    return publica_(cita, pago);
  },

  misCitas: function (r) {
    var email = token_(r.token, "cliente"), c = cliente_(email);
    return {
      usuario: { email: email, nombre: c.nombre, cel: c.celular },
      citas: conPagos_(filas_("Citas").filter(function (x) { return x.email === email; }))
    };
  },

  cancelar: function (r) {
    var email = token_(r.token, "cliente");
    var lock = bloquear_();
    try {
      var hoja = hoja_("Citas"), fila = buscarFila_(hoja, 0, String(r.id));
      if (!fila) throw new Error("No encontré esa cita.");
      var col = COLUMNAS.Citas;
      var v = hoja.getRange(fila, 1, 1, col.length).getValues()[0];
      if (String(v[col.indexOf("email")]) !== email) throw new Error("Esa cita no es tuya.");
      hoja.getRange(fila, col.indexOf("estado") + 1).setValue("cancelada");
    } finally { lock.releaseLock(); }
    return { cancelada: true };
  },

  /* ----- Barberos ----- */
  loginBarbero: function (r) {
    var cache = CacheService.getScriptCache(), fallos = Number(cache.get("fallosBarbero") || 0);
    if (fallos >= 8) throw new Error("Demasiados intentos. Espera 10 minutos.");
    if (hash_(String(r.clave || ""), "barbero") !== PropertiesService.getScriptProperties().getProperty("CLAVE_BARBERO")) {
      cache.put("fallosBarbero", String(fallos + 1), 600);
      throw new Error("Clave incorrecta.");
    }
    return { token: firmar_("barbero", "equipo", 12 * 3600 * 1000) };
  },

  agenda: function (r) {
    token_(r.token, "barbero");
    var hoy = hoy_(), hasta = sumarDias_(hoy, NEGOCIO.diasVisibles);
    return {
      citas: conPagos_(filas_("Citas").filter(function (c) { return c.fecha >= hoy && c.fecha <= hasta; })),
      bloqueos: filas_("Bloqueos").filter(function (b) { return b.fecha >= hoy && b.fecha <= hasta; })
        .map(function (b) { return { f: b.fecha, h: Number(b.hora), b: b.barbero }; })
    };
  },

  marcar: function (r) {
    token_(r.token, "barbero");
    var validos = ["reservada", "atendida", "no-vino", "cancelada"];
    if (validos.indexOf(r.estado) < 0) throw new Error("Estado no válido.");
    var lock = bloquear_();
    try {
      var hoja = hoja_("Citas"), fila = buscarFila_(hoja, 0, String(r.id));
      if (!fila) throw new Error("No encontré esa cita.");
      hoja.getRange(fila, COLUMNAS.Citas.indexOf("estado") + 1).setValue(r.estado);
    } finally { lock.releaseLock(); }
    return { ok: true };
  },

  marcarPago: function (r) {
    token_(r.token, "barbero");
    if (["por-verificar", "verificado", "rechazado"].indexOf(r.estado) < 0) throw new Error("Estado no válido.");
    var lock = bloquear_();
    try {
      var hc = hoja_("Citas"), fc = buscarFila_(hc, 0, String(r.id));
      if (!fc) throw new Error("No encontré esa cita.");
      var pagoId = String(hc.getRange(fc, COLUMNAS.Citas.indexOf("pago_id") + 1).getValues()[0][0]);
      var hp = hoja_("Pagos"), fp = buscarFila_(hp, 0, pagoId);
      if (!fp) throw new Error("No encontré el pago.");
      hp.getRange(fp, COLUMNAS.Pagos.indexOf("estado") + 1).setValue(r.estado);
    } finally { lock.releaseLock(); }
    return { ok: true };
  },

  bloquear: function (r) {
    token_(r.token, "barbero");
    var lock = bloquear_();
    try {
      var hoja = hoja_("Bloqueos"), datos = hoja.getDataRange().getValues(), hora = String(r.hora);
      for (var i = datos.length - 1; i >= 1; i--) {
        if (texto_(datos[i][0], "fecha") === r.fecha && String(datos[i][1]) === hora && datos[i][2] === r.barbero) { hoja.deleteRow(i + 1); return { bloqueado: false }; }
      }
      if (!NEGOCIO.barberos[r.barbero]) throw new Error("Barbero no válido.");
      validarHorario_(r.fecha, Number(r.hora));
      hoja.appendRow([r.fecha, hora, r.barbero, ahora_()]);
      return { bloqueado: true };
    } finally { lock.releaseLock(); }
  }
};

/* ---------- Ayudantes ---------- */
function json_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function hoja_(n) { return SpreadsheetApp.getActiveSpreadsheet().getSheetByName(n); }
function filas_(n) {
  var v = hoja_(n).getDataRange().getValues(), cab = v.shift();
  return v.map(function (f) { var o = {}; cab.forEach(function (k, i) { o[k] = texto_(f[i], k); }); return o; });
}
/** Si Sheets convirtió una fecha o número, lo vuelve a texto. */
function texto_(v, col) {
  if (v instanceof Date) return Utilities.formatDate(v, NEGOCIO.zona, col === "fecha" ? "yyyy-MM-dd" : "yyyy-MM-dd HH:mm");
  return String(v);
}
function buscarFila_(hoja, col, valor) {
  var v = hoja.getRange(1, col + 1, hoja.getLastRow() || 1, 1).getValues();
  for (var i = 1; i < v.length; i++) if (String(v[i][0]) === valor) return i + 1;
  return 0;
}
function cliente_(email) { return filas_("Usuarios").filter(function (c) { return c.email === email; })[0] || null; }
function email_(e) {
  e = String(e || "").trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e)) throw new Error("Revisa tu correo.");
  return e;
}
function hash_(texto, sal) {
  var b = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, sal + ":" + texto + ":" + secreto_());
  return b.map(function (x) { return ("0" + (x & 255).toString(16)).slice(-2); }).join("");
}
function secreto_() { return PropertiesService.getScriptProperties().getProperty("SECRETO") || ""; }
function firmar_(tipo, quien, ms) {
  var cuerpo = tipo + "|" + quien + "|" + (Date.now() + ms);
  var firma = Utilities.base64EncodeWebSafe(Utilities.computeHmacSha256Signature(cuerpo, secreto_()));
  return Utilities.base64EncodeWebSafe(cuerpo) + "." + firma;
}
function token_(t, tipo) {
  var partes = String(t || "").split(".");
  if (partes.length !== 2) throw new Error("SESION");
  var cuerpo = Utilities.newBlob(Utilities.base64DecodeWebSafe(partes[0])).getDataAsString();
  var firma = Utilities.base64EncodeWebSafe(Utilities.computeHmacSha256Signature(cuerpo, secreto_()));
  var d = cuerpo.split("|");
  if (firma !== partes[1] || d[0] !== tipo || Number(d[2]) < Date.now()) throw new Error("SESION");
  return d[1];
}
function sesion_(email) {
  var c = cliente_(email);
  return { token: firmar_("cliente", email, 90 * 24 * 3600 * 1000), usuario: { email: email, nombre: c.nombre, cel: c.celular } };
}
function validarCodigo_(email, codigo) {
  var hoja = hoja_("Codigos"), fila = buscarFila_(hoja, 0, email);
  if (!fila) throw new Error("Pide un código primero.");
  var v = hoja.getRange(fila, 1, 1, 4).getValues()[0];
  if (Number(v[3]) >= 5) { hoja.deleteRow(fila); throw new Error("Demasiados intentos. Pide otro código."); }
  if (Number(v[2]) < Date.now()) { hoja.deleteRow(fila); throw new Error("El código venció. Pide otro."); }
  if (String(v[1]) !== hash_(codigo, email)) { hoja.getRange(fila, 4).setValue(String(Number(v[3]) + 1)); throw new Error("Ese código no coincide."); }
  hoja.deleteRow(fila);
}
function validarHorario_(fecha, hora) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(fecha))) throw new Error("Fecha no válida.");
  var p = fecha.split("-"), d = new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]));
  var h = NEGOCIO.horario[d.getDay()];
  if (!h || hora < h[0] || hora + 1 > h[1] || hora % 1) throw new Error("Ese horario no está disponible.");
  var hoy = hoy_();
  if (fecha < hoy || fecha > sumarDias_(hoy, NEGOCIO.diasVisibles)) throw new Error("Esa fecha no está disponible.");
  var horaActual = Number(Utilities.formatDate(new Date(), NEGOCIO.zona, "H"));
  if (fecha === hoy && hora <= horaActual) throw new Error("Esa hora ya pasó.");
}
/** Elige el barbero libre a esa hora que tenga menos citas ese día (así se reparte el trabajo). */
function elegirBarbero_(fecha, hora) {
  var h = String(hora), citas = filas_("Citas").filter(function (c) { return c.estado !== "cancelada" && c.fecha === fecha; });
  var bloq = filas_("Bloqueos").filter(function (b) { return b.fecha === fecha && b.hora === h; });
  var libres = Object.keys(NEGOCIO.barberos).filter(function (b) {
    return !citas.some(function (c) { return c.hora === h && c.barbero === b; }) && !bloq.some(function (x) { return x.barbero === b; });
  });
  if (!libres.length) return null;
  var carga = function (b) { return citas.filter(function (c) { return c.barbero === b; }).length; };
  var menor = Math.min.apply(null, libres.map(carga));
  var empatados = libres.filter(function (b) { return carga(b) === menor; });
  return empatados[Math.floor(Math.random() * empatados.length)];
}
function carpeta_() {
  var p = PropertiesService.getScriptProperties(), id = p.getProperty("CARPETA");
  try { if (id) return DriveApp.getFolderById(id); } catch (e) { }
  var f = DriveApp.createFolder("Mikoala - comprobantes Yape"); p.setProperty("CARPETA", f.getId()); return f;
}
function conPagos_(citas) {
  var pagos = {}; filas_("Pagos").forEach(function (p) { pagos[p.id] = p; });
  return citas.map(function (c) { return publica_(c, pagos[c.pago_id]); });
}
function publica_(c, p) {
  return { id: c.id, email: c.email, nombre: c.nombre, cel: c.celular, corte: c.corte, fecha: c.fecha, hora: Number(c.hora), barbero: c.barbero,
    precio: Number(c.precio), total: Number(c.total), estado: c.estado, creada: c.creada,
    pago: p ? "Yape" + (p.operacion ? " op. " + p.operacion : "") : "Yape", pagoEstado: p ? p.estado : "por-verificar", comprobante: p ? p.comprobante : "" };
}
function bloquear_() { var l = LockService.getScriptLock(); l.waitLock(20000); return l; }
function hoy_() { return Utilities.formatDate(new Date(), NEGOCIO.zona, "yyyy-MM-dd"); }
function ahora_() { return Utilities.formatDate(new Date(), NEGOCIO.zona, "yyyy-MM-dd HH:mm"); }
function sumarDias_(f, n) {
  var p = f.split("-"), d = new Date(Date.UTC(Number(p[0]), Number(p[1]) - 1, Number(p[2]) + n));
  return Utilities.formatDate(d, "UTC", "yyyy-MM-dd");
}
function avisarCita_(c, p) {
  try {
    var corte = NEGOCIO.cortes[c.corte].nombre, barbero = NEGOCIO.barberos[c.barbero];
    var pago = "Yape" + (p.operacion ? ", operación " + p.operacion : "") + " (captura por WhatsApp, por verificar)" +
      (p.comprobante ? ' · <a href="' + p.comprobante + '">ver comprobante</a>' : "");
    var cuerpo = "<p><b>" + c.id + "</b> · " + corte + " · " + c.fecha + " a las " + c.hora + ":00 con " + barbero + "</p>" +
      "<p>Total: S/ " + Number(c.total).toFixed(2) + " · " + pago + "</p>";
    MailApp.sendEmail({ to: c.email, name: NEGOCIO.nombre, subject: "Tu cita en Mikoala: " + c.fecha + " " + c.hora + ":00",
      htmlBody: "<p>¡Hola " + c.nombre + "! Tu cita quedó reservada.</p><p><b>" + c.id + "</b> · " + corte + " · " + c.fecha + " a las " + c.hora +
        ":00 con " + barbero + "</p><p>Total: S/ " + Number(c.total).toFixed(2) + " (Yape)</p><p>Mercado Santa Rosa, Tacna · WhatsApp +51 964 335 238</p>" });
    var dueno = Session.getEffectiveUser().getEmail();
    if (dueno) MailApp.sendEmail({ to: dueno, name: "Reservas Mikoala", subject: "Nueva cita: " + c.nombre + " · " + c.fecha + " " + c.hora + ":00",
      htmlBody: cuerpo + "<p>Cliente: " + c.nombre + " · " + c.email + " · " + c.celular + "</p>" });
  } catch (e) { /* si falla el correo, la cita igual queda guardada */ }
}
