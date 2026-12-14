/**
 * Operaciones de la app. Con CONFIG.apiUrl usa Google Sheets (Apps Script);
 * sin ella, todo se guarda en el teléfono (modo de prueba).
 */
import { CONFIG } from "../config";
import {
  aviso, cambiar, citaEn, claveSlot, conDcto, corteDe, elegirBarbero, getDB, REMOTO, sha256,
  type Cita, type EstadoCita, type EstadoPago, type Usuario,
} from "./datos";

export class ErrorSesion extends Error {}

async function llamar<T>(accion: string, datos: Record<string, unknown> = {}): Promise<T> {
  let r: Response;
  try {
    // text/plain evita la consulta previa (CORS) que Apps Script no responde.
    r = await fetch(CONFIG.apiUrl, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify({ accion, ...datos }) });
  } catch {
    throw new Error("No hay conexión. Revisa tu internet e inténtalo otra vez.");
  }
  const j = await r.json().catch(() => ({ ok: false, error: "El servidor no respondió bien. Inténtalo otra vez." }));
  if (!j.ok) {
    if (j.error === "SESION") throw new ErrorSesion("Tu sesión venció. Vuelve a ingresar.");
    throw new Error(j.error);
  }
  return j.datos as T;
}

interface Slot { f: string; h: number; b: string }
const slotACita = (s: Slot): Cita => ({ id: `x-${s.f}-${s.h}-${s.b}`, email: "", nombre: "", cel: "", corte: "", fecha: s.f, hora: s.h, barbero: s.b, precio: 0, total: 0, pago: "", estado: "pagada", creada: "" });

/* ---------- Horarios ---------- */
let refrescando: Promise<void> | null = null;
export function refrescar(): Promise<void> {
  if (!REMOTO) return Promise.resolve();
  if (refrescando) return refrescando;
  refrescando = (async () => {
    try {
      const token = getDB().token;
      const [oc, mias] = await Promise.all([
        llamar<{ citas: Slot[]; bloqueos: Slot[] }>("ocupados"),
        token ? llamar<{ usuario: { email: string; nombre: string; cel: string }; citas: Cita[] }>("misCitas", { token }).catch((e) => { if (e instanceof ErrorSesion) return null; throw e; }) : Promise.resolve(null),
      ]);
      cambiar((d) => {
        const propias = mias ? mias.citas : [];
        const ajenas = oc.citas.filter((s) => !propias.some((c) => c.estado !== "cancelada" && c.fecha === s.f && c.hora === s.h && c.barbero === s.b));
        d.citas = [...propias, ...ajenas.map(slotACita)];
        d.bloqueos = oc.bloqueos.map((s) => claveSlot(s.f, s.h, s.b));
        if (token && !mias) { d.sesion = null; d.token = undefined; }
        if (mias) d.usuarios[mias.usuario.email] = { ...mias.usuario, red: "correo", clave: "" };
        d.cargando = false; d.sinConexion = false;
      });
    } catch {
      cambiar((d) => { d.cargando = false; d.sinConexion = true; });
    } finally { refrescando = null; }
  })();
  return refrescando;
}
if (REMOTO) {
  refrescar();
  setInterval(() => { if (!document.hidden) refrescar(); }, 120_000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) refrescar(); });
}

/* ---------- Cuentas ---------- */
const codigosDemo = new Map<string, { codigo: string; vence: number }>();

export async function existeCuenta(email: string): Promise<boolean> {
  if (REMOTO) return (await llamar<{ existe: boolean }>("existe", { email })).existe;
  return !!getDB().usuarios[email];
}

/** Envía el código al correo. En modo de prueba lo devuelve para mostrarlo en pantalla. */
export async function pedirCodigo(email: string): Promise<string | null> {
  if (REMOTO) { await llamar("enviarCodigo", { email }); return null; }
  const codigo = String(Math.floor(100000 + Math.random() * 900000));
  codigosDemo.set(email, { codigo, vence: Date.now() + 10 * 60_000 });
  return codigo;
}

function guardarSesion(token: string | undefined, u: { email: string; nombre: string; cel: string }, clave = "") {
  cambiar((d) => { d.sesion = u.email; d.token = token; d.usuarios[u.email] = { ...(d.usuarios[u.email] || { red: "correo" }), ...u, clave: clave || d.usuarios[u.email]?.clave || "" } as Usuario; });
  aviso(`¡Hola, ${u.nombre.split(" ")[0]}!`);
  refrescar();
}

export async function crearCuenta(p: { email: string; codigo: string; nombre: string; cel: string; clave: string }) {
  if (REMOTO) {
    const r = await llamar<{ token: string; usuario: { email: string; nombre: string; cel: string } }>("crearCuenta", p);
    return guardarSesion(r.token, r.usuario);
  }
  const c = codigosDemo.get(p.email);
  if (!c) throw new Error("Pide un código primero.");
  if (Date.now() > c.vence) throw new Error("El código venció. Pide otro.");
  if (c.codigo !== p.codigo) throw new Error("Ese código no coincide.");
  codigosDemo.delete(p.email);
  const existe = getDB().usuarios[p.email];
  const nombre = existe ? existe.nombre : p.nombre.trim(), cel = existe ? existe.cel : p.cel;
  guardarSesion(undefined, { email: p.email, nombre, cel }, await sha256(p.email + ":" + p.clave));
}

/** Solo en modo de prueba: revisa el código antes de pasar a la contraseña. */
export function codigoCorrecto(email: string, codigo: string) {
  if (REMOTO) return true; // el servidor lo revisa al crear la cuenta
  const c = codigosDemo.get(email);
  return !!c && c.codigo === codigo && Date.now() <= c.vence;
}

export async function iniciarSesion(email: string, clave: string) {
  if (REMOTO) {
    const r = await llamar<{ token: string; usuario: { email: string; nombre: string; cel: string } }>("login", { email, clave });
    return guardarSesion(r.token, r.usuario);
  }
  const u = getDB().usuarios[email];
  if (!u || (await sha256(email + ":" + clave)) !== u.clave) throw new Error("Contraseña incorrecta. Inténtalo otra vez o toca “Olvidé mi contraseña”.");
  guardarSesion(undefined, u);
}

export function cerrarSesion() {
  cambiar((d) => {
    d.sesion = null; d.token = undefined;
    if (REMOTO) { d.usuarios = {}; d.citas = d.citas.map((c) => (c.email ? { ...c, email: "" } : c)); }
  });
}

/* ---------- Citas ---------- */
export interface NuevaCita { corte: string; fecha: string; hora: number }

/** Imagen chiquita de reemplazo, solo para versiones antiguas del programa de la hoja que exigían foto. */
function imagenAviso() {
  const cv = document.createElement("canvas"); cv.width = 480; cv.height = 120;
  const x = cv.getContext("2d")!;
  x.fillStyle = "#3c1150"; x.fillRect(0, 0, 480, 120); x.fillStyle = "#fff"; x.font = "20px sans-serif";
  x.fillText("La captura del Yape se envió por WhatsApp", 24, 66);
  return cv.toDataURL("image/jpeg", 0.7);
}

/** Reserva la cita con el barbero libre que toque. Lanza Error("OCUPADO") si ya no queda ninguno. */
export async function reservarCita(n: NuevaCita): Promise<Cita> {
  const d0 = getDB();
  if (REMOTO) {
    try {
      let cita: Cita;
      try { cita = await llamar<Cita>("reservar", { token: d0.token, ...n }); }
      catch (e) {
        if (!/foto de tu Yape/.test((e as Error).message)) throw e;
        cita = await llamar<Cita>("reservar", { token: d0.token, ...n, comprobante: imagenAviso() });
      }
      cambiar((d) => { d.citas = [cita, ...d.citas.filter((c) => !(c.fecha === cita.fecha && c.hora === cita.hora && c.barbero === cita.barbero))]; });
      refrescar();
      return cita;
    } catch (e) {
      if (e instanceof ErrorSesion) cerrarSesion();
      if ((e as Error).message === "OCUPADO") refrescar();
      throw e;
    }
  }
  await new Promise((r) => setTimeout(r, 900));
  const barbero = elegirBarbero(getDB(), n.fecha, n.hora);
  if (!barbero) throw new Error("OCUPADO");
  const u = d0.usuarios[d0.sesion!], c = corteDe(n.corte);
  const cita: Cita = {
    id: "MK-" + Math.random().toString(36).slice(2, 6).toUpperCase(), email: u.email, nombre: u.nombre, cel: u.cel,
    corte: c.id, fecha: n.fecha, hora: n.hora, barbero, precio: c.precio, total: conDcto(c.precio),
    pago: "Yape", estado: "reservada", pagoEstado: "por-verificar",
    creada: new Date().toISOString(),
  };
  cambiar((d) => { d.citas.push(cita); });
  return cita;
}

export async function cancelarCita(id: string) {
  if (REMOTO) {
    try { await llamar("cancelar", { token: getDB().token, id }); }
    catch (e) { if (e instanceof ErrorSesion) cerrarSesion(); throw e; }
  }
  cambiar((d) => { const c = d.citas.find((x) => x.id === id); if (c) c.estado = "cancelada"; });
}

/* ---------- Barberos ---------- */
const SESION_B = "mikoala_barbero";
export const barberoActivo = () => !!sessionStorage.getItem(SESION_B);
export const salirBarbero = () => sessionStorage.removeItem(SESION_B);

export async function loginBarbero(clave: string) {
  if (REMOTO) {
    const r = await llamar<{ token: string }>("loginBarbero", { clave });
    sessionStorage.setItem(SESION_B, r.token);
    return;
  }
  void clave;
  throw new Error("El acceso de barberos funciona cuando la app está conectada a Google Sheets.");
}

export interface Agenda { citas: Cita[]; bloqueos: string[] }

async function conBarbero<T>(accion: string, datos: Record<string, unknown> = {}) {
  try { return await llamar<T>(accion, { token: sessionStorage.getItem(SESION_B), ...datos }); }
  catch (e) { if (e instanceof ErrorSesion) salirBarbero(); throw e; }
}

export async function cargarAgenda(): Promise<Agenda> {
  if (REMOTO) {
    const r = await conBarbero<{ citas: Cita[]; bloqueos: Slot[] }>("agenda");
    return { citas: r.citas, bloqueos: r.bloqueos.map((s) => claveSlot(s.f, s.h, s.b)) };
  }
  const d = getDB();
  return { citas: d.citas, bloqueos: d.bloqueos };
}

export async function marcarCita(id: string, estado: EstadoCita) {
  if (REMOTO) await conBarbero("marcar", { id, estado });
  else cambiar((d) => { const c = d.citas.find((x) => x.id === id); if (c) c.estado = estado; });
}

export async function marcarPago(id: string, estado: EstadoPago) {
  if (REMOTO) await conBarbero("marcarPago", { id, estado });
  else cambiar((d) => { const c = d.citas.find((x) => x.id === id); if (c) c.pagoEstado = estado; });
}

export async function alternarBloqueo(fecha: string, hora: number, barbero: string) {
  if (REMOTO) { await conBarbero("bloquear", { fecha, hora, barbero }); refrescar(); return; }
  const k = claveSlot(fecha, hora, barbero);
  if (!getDB().bloqueos.includes(k) && citaEn(getDB(), fecha, hora, barbero)) return;
  cambiar((d) => { d.bloqueos = d.bloqueos.includes(k) ? d.bloqueos.filter((x) => x !== k) : [...d.bloqueos, k]; });
}
