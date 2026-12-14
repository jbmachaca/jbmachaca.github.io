import { useEffect, useState, type FormEvent } from "react";
import { CONFIG } from "../config";
import { cancelarCita, cerrarSesion, refrescar, reservarCita } from "../lib/backend";
import {
  aviso, barberoDe, conDcto, corteDe, descargarIcs, ETIQUETA_ESTADO, esPasado, fechaLarga, horaTxt,
  linkWhatsApp, pad, REMOTO, soles, useDB, type Cita,
} from "../lib/datos";
import type { Seleccion } from "./Reserva";

/** Pago solo con Yape: yapea, toca "Reservar cita" y se abre WhatsApp para mandar la captura. */
export function Pago({ sel, onPagado, onOcupado }: { sel: Seleccion; onPagado: (id: string) => void; onOcupado: () => void }) {
  const c = corteDe(sel.corte!), total = conDcto(c.precio);
  const [err, setErr] = useState("");
  const [procesando, setProcesando] = useState(false);
  const numeroYape = CONFIG.yape.numero.replace(/\D/g, "");

  const confirmar = async (e: FormEvent) => {
    e.preventDefault();
    setProcesando(true); setErr("");
    try {
      const cita = await reservarCita({ corte: c.id, fecha: sel.fecha, hora: sel.hora! });
      onPagado(cita.id);
      // Abre el chat de WhatsApp de la barbería con el mensaje listo.
      window.setTimeout(() => { window.location.href = linkWhatsApp(cita); }, 350);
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
        <span>Yapea <b>{soles(total)}</b> a</span>
        <b className="yape-num">{CONFIG.yape.numero}</b>
        <span>{CONFIG.yape.titular}</span>
        <button type="button" className="mini" onClick={copiar}>Copiar número</button>
      </div>
      <ol className="pasos-yape">
        <li>Yapea el monto exacto y toma <b>captura</b> de la constancia.</li>
        <li>Toca <b>Reservar cita</b>: tu cita queda separada y se abre WhatsApp.</li>
        <li>En el chat, <b>adjunta la captura</b> y envía el mensaje.</li>
      </ol>
      <p className="error" role="alert">{err}</p>
      {!REMOTO && <div className="demo-caja"><b>Modo de prueba:</b> la cita se guarda solo en este teléfono.</div>}
      <button className="btn-oro ancho btn-wa" disabled={procesando}>
        {procesando ? "Reservando…" : <><IconoWA /> Reservar cita</>}
      </button>
    </form>
  );
}

const IconoWA = () => (
  <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm0 18.2c-1.6 0-3.1-.4-4.4-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2Zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.3-.4.8-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.8 11.9 11.9 0 0 0 4.6 4c1.7.7 2.4.8 3.2.7.5-.1 1.5-.6 1.8-1.2.2-.6.2-1.1.1-1.2l-.5-.3Z" /></svg>
);

export function Exito({ id, onCerrar }: { id: string; onCerrar: () => void }) {
  const cita = useDB().citas.find((c) => c.id === id)!;
  const c = corteDe(cita.corte), b = barberoDe(cita.barbero);
  return (
    <>
      <div className="exito">
        <div className="check" aria-hidden="true">✓</div>
        <p>Tu cita quedó reservada para el <b>{fechaLarga(cita.fecha)}</b> a las <b>{horaTxt(cita.hora)}</b></p>
        <p>Te atenderá <b>{b.nombre}</b> · {c.nombre} · {soles(cita.total)}</p>
        <p>Código de tu cita<br /><span className="codigo">{cita.id}</span></p>
      </div>
      <p className="hint centro">Envía la captura de tu Yape por WhatsApp. Si no se abrió solo, toca aquí:</p>
      <div className="pila">
        <a className="btn-oro ancho btn-wa" href={linkWhatsApp(cita)}><IconoWA /> Abrir WhatsApp</a>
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
