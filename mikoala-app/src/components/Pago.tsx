import { useEffect, useState, type FormEvent } from "react";
import { CONFIG } from "../config";
import { cancelarCita, cerrarSesion, refrescar, reservarCita } from "../lib/backend";
import {
  aviso, barberoDe, conDcto, corteDe, descargarIcs, ETIQUETA_ESTADO, esPasado, fechaLarga, horaTxt,
  linkWhatsApp, pad, REMOTO, soles, textoCita, useDB, type Cita,
} from "../lib/datos";
import { Campo, soloDigitos } from "./Campo";
import type { Seleccion } from "./Reserva";

/** Achica la foto del comprobante para que suba rápido. */
async function prepararFoto(archivo: File): Promise<string> {
  const url = URL.createObjectURL(archivo);
  try {
    const img = await new Promise<HTMLImageElement>((ok, mal) => { const i = new Image(); i.onload = () => ok(i); i.onerror = mal; i.src = url; });
    const k = Math.min(1, 1400 / Math.max(img.naturalWidth, img.naturalHeight));
    const cv = document.createElement("canvas");
    cv.width = Math.round(img.naturalWidth * k); cv.height = Math.round(img.naturalHeight * k);
    cv.getContext("2d")!.drawImage(img, 0, 0, cv.width, cv.height);
    return cv.toDataURL("image/jpeg", 0.78);
  } finally { URL.revokeObjectURL(url); }
}

/** Pago solo con Yape: yapea, adjunta la captura y la cita queda reservada al instante. */
export function Pago({ sel, onPagado, onOcupado }: { sel: Seleccion; onPagado: (id: string, foto: File | null) => void; onOcupado: () => void }) {
  const c = corteDe(sel.corte!), total = conDcto(c.precio);
  const [err, setErr] = useState("");
  const [procesando, setProcesando] = useState(false);
  const [operacion, setOperacion] = useState("");
  const [foto, setFoto] = useState<{ archivo: File; datos: string } | null>(null);
  const numeroYape = CONFIG.yape.numero.replace(/\D/g, "");

  const elegirFoto = async (archivo?: File) => {
    if (!archivo) return;
    setErr("");
    try { setFoto({ archivo, datos: await prepararFoto(archivo) }); }
    catch { setErr("No pudimos abrir esa imagen. Prueba con una captura de pantalla."); }
  };
  const confirmar = async (e: FormEvent) => {
    e.preventDefault();
    if (!foto) return setErr("Adjunta la captura de tu Yape para reservar.");
    setProcesando(true); setErr("");
    try {
      const cita = await reservarCita({ corte: c.id, fecha: sel.fecha, hora: sel.hora!, operacion, comprobante: foto.datos });
      onPagado(cita.id, foto.archivo);
    } catch (e) {
      const m = (e as Error).message;
      if (m === "OCUPADO") return onOcupado();
      setErr(m); setProcesando(false);
    }
  };
  const copiar = async () => {
    try { await navigator.clipboard.writeText(numeroYape); aviso("Número copiado"); } catch { aviso(CONFIG.yape.numero); }
  };

  return (
    <form onSubmit={confirmar} noValidate>
      <div className="monto">
        <div className="lbl">{c.nombre} · {fechaLarga(sel.fecha)}, {horaTxt(sel.hora!)}</div>
        <div className="val"><small>S/</small>{total.toFixed(2)}</div>
        <div className="ahorro">Ahorras {soles(c.precio - total)} por reservar en la app</div>
      </div>
      <div className="yape-caja">
        <span>1. Yapea <b>{soles(total)}</b> a</span>
        <b className="yape-num">{CONFIG.yape.numero}</b>
        <span>{CONFIG.yape.titular}</span>
        <button type="button" className="mini" onClick={copiar}>Copiar número</button>
      </div>
      <p className="paso-txt">2. Adjunta la captura de la constancia de Yape.</p>
      <label className={`subir${foto ? " listo" : ""}`}>
        <input type="file" accept="image/*" onChange={(e) => elegirFoto(e.target.files?.[0])} />
        {foto ? <><img src={foto.datos} alt="Tu comprobante de Yape" /><span>Cambiar foto</span></>
          : <><svg width="28" height="28" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M9 3 7.2 5H4a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-3.2L15 3H9Zm3 5a5 5 0 1 1 0 10 5 5 0 0 1 0-10Zm0 2a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z" /></svg><span>Subir captura del Yape</span></>}
      </label>
      <Campo etiqueta="Nro. de operación (opcional)" inputMode="numeric" autoComplete="off" maxLength={14}
        value={operacion} onChange={(e) => { setErr(""); setOperacion(soloDigitos(e.target.value, 14)); }} />
      <p className="error" role="alert">{err}</p>
      {!REMOTO && <div className="demo-caja"><b>Modo de prueba:</b> la cita se guarda solo en este teléfono.</div>}
      <button className="btn-oro ancho" disabled={procesando}>{procesando ? "Reservando tu cita…" : "3. Reservar mi cita"}</button>
    </form>
  );
}

export function Exito({ id, foto, onCerrar }: { id: string; foto: File | null; onCerrar: () => void }) {
  const cita = useDB().citas.find((c) => c.id === id)!;
  const c = corteDe(cita.corte), b = barberoDe(cita.barbero);
  const puedeCompartir = !!foto && typeof navigator.canShare === "function" && navigator.canShare({ files: [foto] });
  const compartir = async () => {
    try { await navigator.share({ files: [foto!], text: textoCita(cita) }); } catch { /* la persona cerró el menú */ }
  };
  return (
    <>
      <div className="exito">
        <div className="check" aria-hidden="true">✓</div>
        <p>Tu cita quedó reservada para el <b>{fechaLarga(cita.fecha)}</b> a las <b>{horaTxt(cita.hora)}</b></p>
        <p>Te atenderá <b>{b.nombre}</b> · {c.nombre} · {soles(cita.total)}</p>
        <p>Código de tu cita<br /><span className="codigo">{cita.id}</span></p>
      </div>
      <p className="hint centro">Último paso: envía tu comprobante al WhatsApp de la barbería.</p>
      <div className="pila">
        <a className="btn-oro ancho" href={linkWhatsApp(cita)} target="_blank" rel="noopener">Enviar comprobante por WhatsApp</a>
        {puedeCompartir && <button type="button" className="btn-linea" onClick={compartir}>Compartir la foto del Yape</button>}
        <button type="button" className="btn-linea" onClick={() => descargarIcs(cita)}>Agregar a mi calendario</button>
        <button type="button" className="btn-texto" onClick={onCerrar}>Listo</button>
      </div>
    </>
  );
}

export function MisCitas({ onCerrar }: { onCerrar: () => void }) {
  const db = useDB();
  const [seguro, setSeguro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  useEffect(() => { refrescar(); }, []);
  const mias = db.citas.filter((c) => c.email && c.email === db.sesion && c.estado !== "cancelada")
    .sort((a, b) => (a.fecha + pad(a.hora)).localeCompare(b.fecha + pad(b.hora)));
  const cancelar = async (cita: Cita) => {
    if (seguro !== cita.id) return setSeguro(cita.id);
    setOcupado(true);
    try { await cancelarCita(cita.id); aviso("Cita cancelada"); window.open(linkWhatsApp(cita, true), "_blank", "noopener"); }
    catch (e) { aviso((e as Error).message); }
    finally { setOcupado(false); setSeguro(null); }
  };
  return (
    <>
      {!mias.length && <p className="vacio">Todavía no tienes citas. ¡Separa la primera!</p>}
      {mias.map((cita) => {
        const viejo = esPasado(cita.fecha, cita.hora);
        return (
          <div key={cita.id} className={`cita${viejo ? " pasada" : ""}`}>
            <h4>{corteDe(cita.corte).nombre} · {horaTxt(cita.hora)}</h4>
            <p>{fechaLarga(cita.fecha)} · {barberoDe(cita.barbero).nombre}</p>
            <p>Código {cita.id} · {soles(cita.total)} · {ETIQUETA_ESTADO[cita.estado]}</p>
            {!viejo && <div className="acciones">
              <button type="button" className="btn-texto" onClick={() => descargarIcs(cita)}>Agregar al calendario</button>
              <button type="button" className="btn-texto" disabled={ocupado} onClick={() => cancelar(cita)}>{seguro === cita.id ? "¿Seguro? Toca otra vez" : "Cancelar cita"}</button>
            </div>}
          </div>
        );
      })}
      <button type="button" className="btn-linea" onClick={onCerrar}>Cerrar</button>
    </>
  );
}

export function Cuenta({ onCerrar }: { onCerrar: () => void }) {
  const db = useDB(), u = db.usuarios[db.sesion!];
  if (!u) return null;
  return (
    <>
      <div className="fila"><span>Nombre</span><span>{u.nombre}</span></div>
      <div className="fila"><span>Correo</span><span>{u.email}</span></div>
      <div className="fila"><span>Celular</span><span>{u.cel}</span></div>
      <div className="pila" style={{ marginTop: 16 }}>
        <button type="button" className="btn-linea" onClick={onCerrar}>Cerrar</button>
        <button type="button" className="btn-texto" onClick={() => { cerrarSesion(); onCerrar(); aviso("Cerraste sesión"); }}>Cerrar sesión</button>
      </div>
    </>
  );
}
