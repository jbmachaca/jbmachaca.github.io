import { useState, type FormEvent } from "react";
import {
  aviso, barberoDe, cambiar, conDcto, corteDe, descargarIcs, esPasado, estadoSlot, fechaLarga, getDB, horaTxt,
  linkWhatsApp, luhn, pad, soles, useDB, type Cita,
} from "../lib/datos";
import { Campo, soloDigitos } from "./Campo";
import type { Seleccion } from "./Reserva";

const IconoTarjeta = () => (
  <svg width="20" height="14" viewBox="0 0 20 14" aria-hidden="true"><rect x=".75" y=".75" width="18.5" height="12.5" rx="2" fill="none" stroke="currentColor" strokeWidth="1.5" /><rect x="1" y="3.5" width="18" height="2.5" fill="currentColor" /></svg>
);

/** Pago con Yape (código de aprobación) o tarjeta de débito. Simulado en la versión de prueba. */
export function Pago({ sel, onPagado, onOcupado }: { sel: Seleccion; onPagado: (id: string) => void; onOcupado: () => void }) {
  const db = useDB();
  const u = db.usuarios[db.sesion!];
  const c = corteDe(sel.corte!), total = conDcto(c.precio);
  const [metodo, setMetodo] = useState<"yape" | "tarjeta">("yape");
  const [err, setErr] = useState("");
  const [procesando, setProcesando] = useState(false);
  const [f, setF] = useState({ cel: u?.cel || "", codigo: "", num: "", vence: "", cvv: "", nom: (u?.nombre || "").toUpperCase() });
  const set = (k: keyof typeof f, v: string) => { setErr(""); setF({ ...f, [k]: v }); };

  const pagar = (e: FormEvent) => {
    e.preventDefault();
    let detalle: string;
    if (metodo === "yape") {
      if (!/^9\d{8}$/.test(f.cel)) return setErr("El celular debe tener 9 números y empezar con 9.");
      if (!/^\d{6}$/.test(f.codigo)) return setErr("El código de aprobación tiene 6 números.");
      detalle = `Yape ···${f.cel.slice(-3)}`;
    } else {
      const num = f.num.replace(/\D/g, "");
      if (num.length < 15 || !luhn(num)) return setErr("Revisa el número de la tarjeta.");
      const m = f.vence.match(/^(\d{2})\/(\d{2})$/);
      if (!m || +m[1] < 1 || +m[1] > 12 || new Date(2000 + +m[2], +m[1], 1) <= new Date()) return setErr("Revisa la fecha de vencimiento.");
      if (!/^\d{3,4}$/.test(f.cvv)) return setErr("Revisa el CVV.");
      detalle = `Tarjeta ···${num.slice(-4)}`; // solo se guardan los 4 últimos números
    }
    setProcesando(true);
    window.setTimeout(() => {
      const d = getDB();
      if (estadoSlot(d, sel.fecha, sel.hora!, sel.barbero!) !== "libre") { onOcupado(); return; }
      const cita: Cita = {
        id: "MK-" + Math.random().toString(36).slice(2, 6).toUpperCase(),
        email: u.email, nombre: u.nombre, cel: u.cel, corte: c.id, fecha: sel.fecha, hora: sel.hora!, barbero: sel.barbero!,
        precio: c.precio, total, pago: detalle, estado: "pagada", creada: new Date().toISOString(),
      };
      cambiar((x) => { x.citas.push(cita); });
      onPagado(cita.id);
    }, 1300);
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
        <button type="button" role="tab" className="tab" aria-selected={metodo === "tarjeta"} onClick={() => { setErr(""); setMetodo("tarjeta"); }}><IconoTarjeta />Tarjeta de débito</button>
      </div>
      {metodo === "yape" ? (
        <form onSubmit={pagar} noValidate>
          <ol className="pasos-yape">
            <li>Abre tu app <b>Yape</b>.</li>
            <li>En el menú toca <b>Código de aprobación</b>.</li>
            <li>Escribe aquí tu celular y ese código de 6 números.</li>
          </ol>
          <Campo etiqueta="Celular registrado en Yape" type="tel" inputMode="numeric" autoComplete="tel-national" value={f.cel} onChange={(e) => set("cel", soloDigitos(e.target.value, 9))} />
          <Campo etiqueta="Código de aprobación" className="codigo-input" inputMode="numeric" autoComplete="off" maxLength={6} value={f.codigo} onChange={(e) => set("codigo", soloDigitos(e.target.value, 6))} />
          <p className="error">{err}</p>
          <div className="demo-caja"><b>Versión de prueba:</b> no se cobra nada. Escribe cualquier código de 6 números.</div>
          <button className="btn-oro ancho" disabled={procesando}>{procesando ? "Procesando…" : `Pagar ${soles(total)} con Yape`}</button>
        </form>
      ) : (
        <form onSubmit={pagar} noValidate>
          <div className="demo-caja"><b>Versión de prueba:</b> no escribas una tarjeta real. Usa la de prueba <b>4111 1111 1111 1111</b>, cualquier fecha futura y CVV 123.</div>
          <Campo etiqueta="Número de tarjeta" inputMode="numeric" autoComplete="off" placeholder="0000 0000 0000 0000"
            value={f.num} onChange={(e) => set("num", soloDigitos(e.target.value, 16).replace(/(\d{4})(?=\d)/g, "$1 "))} />
          <div className="dos">
            <Campo etiqueta="Vence (MM/AA)" inputMode="numeric" autoComplete="off" placeholder="MM/AA" value={f.vence}
              onChange={(e) => { const v = soloDigitos(e.target.value, 4); set("vence", v.length > 2 ? v.slice(0, 2) + "/" + v.slice(2) : v); }} />
            <Campo etiqueta="CVV" inputMode="numeric" autoComplete="off" placeholder="123" value={f.cvv} onChange={(e) => set("cvv", soloDigitos(e.target.value, 4))} />
          </div>
          <Campo etiqueta="Nombre en la tarjeta" autoComplete="off" autoCapitalize="characters" value={f.nom} onChange={(e) => set("nom", e.target.value)} />
          <p className="error">{err}</p>
          <button className="btn-oro ancho" disabled={procesando}>{procesando ? "Procesando…" : `Pagar ${soles(total)}`}</button>
        </form>
      )}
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
        <p>{c.nombre} · pagaste <b>{soles(cita.total)}</b> ({cita.pago})</p>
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
  const mias = db.citas.filter((c) => c.email === db.sesion && c.estado !== "cancelada")
    .sort((a, b) => (a.fecha + pad(a.hora)).localeCompare(b.fecha + pad(b.hora)));
  const cancelar = (cita: Cita) => {
    if (seguro !== cita.id) return setSeguro(cita.id);
    cambiar((d) => { d.citas.find((x) => x.id === cita.id)!.estado = "cancelada"; });
    aviso("Cita cancelada");
    window.open(linkWhatsApp(cita, true), "_blank", "noopener");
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
            <p>Código {cita.id} · {soles(cita.total)} ({cita.pago})</p>
            {!viejo && <div className="acciones">
              <button type="button" className="btn-texto" onClick={() => descargarIcs(cita)}>Agregar al calendario</button>
              <button type="button" className="btn-texto" onClick={() => cancelar(cita)}>{seguro === cita.id ? "¿Seguro? Toca otra vez" : "Cancelar cita"}</button>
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
        <button type="button" className="btn-texto" onClick={() => { cambiar((d) => { d.sesion = null; }); onCerrar(); aviso("Cerraste sesión"); }}>Cerrar sesión</button>
      </div>
    </>
  );
}
