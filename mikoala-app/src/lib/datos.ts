import { useSyncExternalStore } from "react";
import { CONFIG } from "../config";

/* ---------- Tipos ---------- */
export type EstadoCita = "reservada" | "atendida" | "no-vino" | "cancelada" | "por-verificar" | "pagada" | "en-local";
export type EstadoPago = "por-verificar" | "verificado" | "rechazado";
export const REMOTO = !!CONFIG.apiUrl;
export interface Cita {
  id: string; email: string; nombre: string; cel: string;
  corte: string; fecha: string; hora: number; barbero: string;
  precio: number; total: number; pago: string; estado: EstadoCita; creada: string;
  pagoEstado?: EstadoPago; comprobante?: string;
}
export interface Usuario { nombre: string; cel: string; email: string; red: string; clave: string }
export interface DB {
  usuarios: Record<string, Usuario>;
  sesion: string | null;
  citas: Cita[];
  bloqueos: string[]; // "fecha|hora|barbero" que el barbero cerró
  sinAdornos?: boolean;
  token?: string; // sesión con Google Sheets
  cargando?: boolean;
  sinConexion?: boolean;
}

/* ---------- Guardado local (versión de prueba) ---------- */
const CLAVE = "mikoala_v1";
const CLAVE_REMOTA = "mikoala_sheets_v1";
function leer(): DB {
  const base: DB = { usuarios: {}, sesion: null, citas: [], bloqueos: [] };
  try {
    if (REMOTO) {
      // Con Google Sheets solo se guarda en el teléfono la sesión y la preferencia de adornos.
      const g = JSON.parse(localStorage.getItem(CLAVE_REMOTA) || "{}");
      return { ...base, ...g, citas: [], bloqueos: [], cargando: true };
    }
    return { ...base, ...JSON.parse(localStorage.getItem(CLAVE) || "{}") };
  } catch { return base; }
}
function persistir() {
  if (REMOTO) {
    const { sesion, token, usuarios, sinAdornos } = db;
    localStorage.setItem(CLAVE_REMOTA, JSON.stringify({ sesion, token, sinAdornos, usuarios: sesion && usuarios[sesion] ? { [sesion]: usuarios[sesion] } : {} }));
  } else localStorage.setItem(CLAVE, JSON.stringify(db));
}
let db = leer();
const oyentes = new Set<() => void>();
export function cambiar(fn: (d: DB) => DB | void) {
  const copia: DB = structuredClone(db);
  db = fn(copia) || copia;
  persistir();
  oyentes.forEach((o) => o());
}
const suscribir = (o: () => void) => { oyentes.add(o); return () => oyentes.delete(o); };
export const useDB = () => useSyncExternalStore(suscribir, () => db);
export const getDB = () => db;
window.addEventListener("storage", (e) => { if (e.key === CLAVE && !REMOTO) { db = leer(); oyentes.forEach((o) => o()); } });

/* ---------- Reloj: refresca cada minuto para bloquear horas pasadas ---------- */
let ahora = Date.now();
const oyentesReloj = new Set<() => void>();
setInterval(() => { ahora = Date.now(); oyentesReloj.forEach((o) => o()); }, 60_000);
export const useAhora = () => useSyncExternalStore((o) => { oyentesReloj.add(o); return () => oyentesReloj.delete(o); }, () => ahora);

/* ---------- Fechas y dinero ---------- */
const DIAS = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];
const DIAS_LARGO = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "set", "oct", "nov", "dic"];
const MESES_LARGO = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "setiembre", "octubre", "noviembre", "diciembre"];
export const pad = (n: number) => String(n).padStart(2, "0");
export const iso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const deIso = (s: string) => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };
export const horaTxt = (h: number) => `${((h + 11) % 12) + 1}:00 ${h < 12 ? "a. m." : "p. m."}`;
export const horaCorta = (h: number) => `${((h + 11) % 12) + 1}:00 ${h < 12 ? "am" : "pm"}`;
export const diaCorto = (s: string) => DIAS[deIso(s).getDay()];
export const mesCorto = (s: string) => MESES[deIso(s).getMonth()];
export const fechaLarga = (s: string) => { const d = deIso(s); return `${DIAS_LARGO[d.getDay()]} ${d.getDate()} de ${MESES_LARGO[d.getMonth()]}`; };
export const mayus = (s: string) => s[0].toUpperCase() + s.slice(1);
export const soles = (n: number) => `S/ ${n.toFixed(2)}`;
export const conDcto = (p: number) => Math.round(p * (1 - CONFIG.descuentoApp) * 100) / 100;
export const corteDe = (id: string) => CONFIG.cortes.find((c) => c.id === id)!;
export const barberoDe = (id: string) => CONFIG.barberos.find((b) => b.id === id)!;

export function listaDias(): string[] {
  const hoy = new Date(), out: string[] = [];
  for (let i = 0; i < CONFIG.diasVisibles; i++) out.push(iso(new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() + i)));
  return out;
}
export function horasDe(fecha: string): number[] {
  const h = CONFIG.horario[deIso(fecha).getDay()];
  if (!h) return [];
  const paso = CONFIG.duracionMinutos / 60, out: number[] = [];
  for (let t = h.abre; t + paso <= h.cierra; t += paso) out.push(t);
  return out;
}

/* ---------- Disponibilidad ---------- */
export function ocupadoDemo(fecha: string, hora: number, barbero: string) {
  if (REMOTO || !CONFIG.ocupacionDemo) return false;
  let x = 2166136261;
  for (const ch of `${fecha}|${hora}|${barbero}`) { x ^= ch.charCodeAt(0); x = Math.imul(x, 16777619); }
  return ((x >>> 0) % 1000) / 1000 < CONFIG.ocupacionDemo;
}
export const claveSlot = (fecha: string, hora: number, barbero: string) => `${fecha}|${hora}|${barbero}`;
export const citaEn = (d: DB, fecha: string, hora: number, barbero: string) =>
  d.citas.find((c) => c.estado !== "cancelada" && c.fecha === fecha && c.hora === hora && c.barbero === barbero);
export function esPasado(fecha: string, hora: number) {
  const d = deIso(fecha); d.setHours(hora, 0, 0, 0);
  return d.getTime() <= Date.now();
}
export type EstadoSlot = "libre" | "ocupado" | "pasado" | "tuya";
export function estadoSlot(d: DB, fecha: string, hora: number, barbero: string): EstadoSlot {
  if (esPasado(fecha, hora)) return "pasado";
  const c = citaEn(d, fecha, hora, barbero);
  if (c) return c.email === d.sesion ? "tuya" : "ocupado";
  if (d.bloqueos.includes(claveSlot(fecha, hora, barbero))) return "ocupado";
  return ocupadoDemo(fecha, hora, barbero) ? "ocupado" : "libre";
}
/** Cuántas horas del día tienen al menos un barbero libre. */
export const libresDe = (d: DB, fecha: string) => horasDe(fecha).filter((h) => estadoHora(d, fecha, h) === "libre").length;

/* ---------- Varios ---------- */
export async function sha256(texto: string) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(texto));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
export function luhn(num: string) {
  let s = 0, dbl = false;
  for (let i = num.length - 1; i >= 0; i--) { let d = +num[i]; if (dbl) { d *= 2; if (d > 9) d -= 9; } s += d; dbl = !dbl; }
  return s % 10 === 0;
}
export const ETIQUETA_ESTADO: Record<EstadoCita, string> = {
  reservada: "Reservada", atendida: "Atendida", "no-vino": "No vino", cancelada: "Cancelada",
  "por-verificar": "Reservada", pagada: "Reservada", "en-local": "Reservada",
};
export const ETIQUETA_PAGO: Record<EstadoPago, string> = { "por-verificar": "Yape por verificar", verificado: "Yape verificado", rechazado: "Yape rechazado" };
export const activa = (c: Cita) => c.estado !== "cancelada";

/** Barberos libres a esa hora (para asignar uno solo). */
export const barberosLibres = (d: DB, fecha: string, hora: number) => CONFIG.barberos.filter((b) => estadoSlot(d, fecha, hora, b.id) === "libre");
export type EstadoHora = "libre" | "lleno" | "pasado" | "tuya";
export function estadoHora(d: DB, fecha: string, hora: number): EstadoHora {
  if (esPasado(fecha, hora)) return "pasado";
  if (d.sesion && d.citas.some((c) => activa(c) && c.email === d.sesion && c.fecha === fecha && c.hora === hora)) return "tuya";
  return barberosLibres(d, fecha, hora).length ? "libre" : "lleno";
}
/** Elige el barbero libre con menos citas ese día (lo mismo que hace el servidor). */
export function elegirBarbero(d: DB, fecha: string, hora: number): string | null {
  const libres = barberosLibres(d, fecha, hora);
  if (!libres.length) return null;
  const carga = (id: string) => d.citas.filter((c) => activa(c) && c.fecha === fecha && c.barbero === id).length;
  const menor = Math.min(...libres.map((b) => carga(b.id)));
  const emp = libres.filter((b) => carga(b.id) === menor);
  return emp[Math.floor(Math.random() * emp.length)].id;
}

export function textoCita(cita: Cita) {
  const c = corteDe(cita.corte), b = barberoDe(cita.barbero);
  return `Hola Mikoala, soy ${cita.nombre}. Reservé desde la app y envío mi comprobante de Yape:\n• Código: ${cita.id}\n• Corte: ${c.nombre}\n• Día: ${fechaLarga(cita.fecha)}\n• Hora: ${horaTxt(cita.hora)}\n• Barbero: ${b.nombre}\n• Yapeé: ${soles(cita.total)}${cita.pago.includes("op.") ? ` (${cita.pago})` : ""}${cita.comprobante ? `\n• Comprobante: ${cita.comprobante}` : ""}`;
}
export function linkWhatsApp(cita: Cita, cancelar = false, numero = CONFIG.whatsapp) {
  const b = barberoDe(cita.barbero);
  const txt = cancelar
    ? `Hola Mikoala, soy ${cita.nombre}. Cancelo mi cita ${cita.id} del ${fechaLarga(cita.fecha)} a las ${horaTxt(cita.hora)} con ${b.nombre}.`
    : textoCita(cita);
  return `https://wa.me/${numero}?text=${encodeURIComponent(txt)}`;
}
export function descargarIcs(cita: Cita) {
  const c = corteDe(cita.corte), b = barberoDe(cita.barbero);
  const f = cita.fecha.replace(/-/g, ""), h1 = pad(cita.hora) + "0000", h2 = pad(cita.hora + CONFIG.duracionMinutos / 60) + "0000";
  const ics = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Mikoala//Reservas//ES", "BEGIN:VEVENT",
    `UID:${cita.id}@mikoala`, `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, "").slice(0, 15)}Z`,
    `DTSTART:${f}T${h1}`, `DTEND:${f}T${h2}`, `SUMMARY:Corte ${c.nombre} en Mikoala Barber Shop`,
    `DESCRIPTION:Código ${cita.id} · Barbero: ${b.nombre}`, "LOCATION:Mercado Santa Rosa\\, Tacna",
    "BEGIN:VALARM", "TRIGGER:-PT1H", "ACTION:DISPLAY", "DESCRIPTION:Tu corte en Mikoala", "END:VALARM",
    "END:VEVENT", "END:VCALENDAR"].join("\r\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([ics], { type: "text/calendar" }));
  a.download = `mikoala-${cita.id}.ics`; document.body.appendChild(a); a.click(); a.remove();
}

/* ---------- Avisos flotantes ---------- */
let avisoTxt = "", avisoN = 0;
const oyentesAviso = new Set<() => void>();
let avisoT: number | undefined;
export function aviso(msg: string) {
  avisoTxt = msg; avisoN++; oyentesAviso.forEach((o) => o());
  clearTimeout(avisoT); avisoT = window.setTimeout(() => { avisoTxt = ""; oyentesAviso.forEach((o) => o()); }, 3200);
}
export const useAviso = () => useSyncExternalStore((o) => { oyentesAviso.add(o); return () => oyentesAviso.delete(o); }, () => (avisoTxt ? `${avisoN}:${avisoTxt}` : ""));
