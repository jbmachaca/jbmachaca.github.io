import { useEffect, useState, type FormEvent } from "react";
import { CONFIG } from "../config";
import { cancelarCita, cerrarSesion, refrescar, reservarCita } from "../lib/backend";
import {
  aviso, barberoDe, conDcto, corteDe, descargarIcs, ETIQUETA_ESTADO, esPasado, fechaLarga, horaTxt,
  linkWhatsApp, pad, REMOTO, soles, useDB, type Cita,
} from "../lib/datos";
import { Campo, soloDigitos } from "./Campo";
import type { Seleccion } from "./Reserva";

const IconoTarjeta = () => (
  <svg width="20" height="14" viewBox="0 0 20 14" aria-hidden="true"><rect x=".75" y=".75" width="18.5" height="12.5" rx="2" fill="none" stroke="currentColor" strokeWidth="1.5" /><rect x="1" y="3.5" width="18" height="2.5" fill="currentColor" /></svg>
);

/** Pago con Yape (al número de la barbería, con número de operación) o en el local. */
export function Pago({ sel, onPagado, onOcupado }: { sel: Seleccion; onPagado: (id: string) => void; onOcupado: () => void }) {
  const c = corteDe(sel.corte!), total = conDcto(c.precio);
  const [metodo, setMetodo] = useState<"yape" | "local">("yape");
  const [err, setErr] = useState("");
  const [procesando, setProcesando] = useState(false);
  const [operacion, setOperacion] = useState("");
  const numeroYape = CONFIG.yape.numero.replace(/\D/g, "");

  const confirmar = async (e: FormEvent) => {
    e.preventDefault();
    if (metodo === "yape" && (operacion.length < 6 || operacion.length > 14)) return setErr("Escribe el número de operación que te muestra Yape (de 6 a 14 números).");
    setProcesando(true); setErr("");
    try {
      const cita = await reservarCita({ corte: c.id, fecha: sel.fecha, hora: sel.hora!, barbero: sel.barbero!, metodo, operacion });
      onPagado(cita.id);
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
    <>
      <div className="monto">
        <div className="lbl">{c.nombre} · {fechaLarga(sel.fecha)}, {horaTxt(sel.hora!)}</div>
        <div className="val"><small>S/</small>{total.toFixed(2)}</div>
        <div className="ahorro">Ahorras {soles(c.precio - total)} por reservar en la app</div>
      </div>
      <div className="tabs" role="tablist">
        <button type="button" role="tab" className="tab" aria-selected={metodo === "yape"} onClick={() => { setErr(""); setMetodo("yape"); }}><span className="yape-dot" />Yape</button>
        <button type="button" role="tab" className="tab" aria-selected={metodo === "local"} onClick={() => { setErr(""); setMetodo("local"); }}><IconoTarjeta />Pagar en el local</button>
      </div>
      <form onSubmit={confirmar} noValidate>
        {metodo === "yape" ? (<>
          <div className="yape-caja">
            <span>Yapea <b>{soles(total)}</b> a</span>
            <b className="yape-num">{CONFIG.yape.numero}</b>
            <span>{CONFIG.yape.titular}</span>
            <button type="button" className="mini" onClick={copiar}>Copiar número</button>
          </div>
          <ol className="pasos-yape">
            <li>Abre <b>Yape</b> y yapea el monto exacto a ese número.</li>
            <li>En la constancia busca el <b>Nro. de operación</b>.</li>
            <li>Escríbelo aquí. Tu barbero lo verifica.</li>
          </ol>
          <Campo etiqueta="Número de operación de Yape" inputMode="numeric" autoComplete="off" maxLength={14}
            value={operacion} invalido={!!err} onChange={(e) => { setErr(""); setOperacion(soloDigitos(e.target.value, 14)); }} />
        </>) : (
          <p className="nota-local">Separas tu cita ahora y pagas <b>{soles(total)}</b> al llegar, con efectivo, Yape o tarjeta de débito. Mantienes el 10% de descuento.</p>
        )}
        <p className="error" role="alert">{err}</p>
        {!REMOTO && <div className="demo-caja"><b>Modo de prueba:</b> la cita se guarda solo en este teléfono.</div>}
        <button className="btn-oro ancho" disabled={procesando}>
          {procesando ? "Separando tu cita…" : metodo === "yape" ? "Ya yapeé, separar mi cita" : "Separar mi cita"}
        </button>
      </form>
    </>
  );
}

export function Exito({ id, onCerrar }: { id: string; onCerrar: () => void }) {
  const cita = useDB().citas.find((c) => c.id === id)!;
  const c = corteDe(cita.corte), b = barberoDe(cita.barbero);
  return (
    <>
      <div className="exito">
        <div className="check" aria-hidden="true">✓</div>
        <p>Te esperamos el <b>{fechaLarga(cita.fecha)}</b> a las <b>{horaTxt(cita.hora)}</b> con <b>{b.nombre}</b>.</p>
        <p>{c.nombre} · <b>{soles(cita.total)}</b> · {ETIQUETA_ESTADO[cita.estado]}</p>
        {cita.estado === "por-verificar" && <p className="hint">Tu barbero revisará tu Yape. Te enviamos el resumen a tu correo.</p>}
        <p>Código de tu cita<br /><span className="codigo">{cita.id}</span></p>
      </div>
      <div className="pila">
        <a className="btn-oro ancho" href={linkWhatsApp(cita)} target="_blank" rel="noopener">Avisar por WhatsApp</a>
        <button type="button" className="btn-linea" onClick={() => descargarIcs(cita)}>Agregar a mi calendario</button>
        <button type="button" className="btn-linea" onClick={onCerrar}>Listo</button>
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
