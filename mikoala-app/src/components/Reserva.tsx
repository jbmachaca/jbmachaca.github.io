import { CONFIG } from "../config";
import {
  barberosLibres, conDcto, corteDe, deIso, diaCorto, estadoHora, fechaLarga, horaCorta, horaTxt, horasDe,
  libresDe, listaDias, mayus, mesCorto, soles, useAhora, useDB,
} from "../lib/datos";

export interface Seleccion { corte: string | null; fecha: string; hora: number | null }
type Set = (s: Seleccion) => void;
export const completa = (s: Seleccion) => !!(s.corte && s.fecha && s.hora !== null);

export function Cortes({ sel, set }: { sel: Seleccion; set: Set }) {
  return (
    <div className="cortes" role="radiogroup" aria-label="Tipo de corte">
      {CONFIG.cortes.map((c) => {
        const [ent, dec] = conDcto(c.precio).toFixed(2).split(".");
        return (
          <button key={c.id} type="button" role="radio" aria-checked={sel.corte === c.id}
            className={`corte${c.destacado ? " top-ventas" : ""}`} onClick={() => set({ ...sel, corte: c.id })}>
            {c.destacado && <span className="badge">★ {c.destacado}</span>}
            <span className="lema">{c.lema}</span>
            <span className={`ticket ${c.id}`}>{c.nombre}</span>
            <span className="estrellas" aria-label={`${c.estrellas} de 5 estrellas`}>
              {"★".repeat(c.estrellas)}<span className="off">{"★".repeat(5 - c.estrellas)}</span>
            </span>
            <span className="precio">
              <span className="antes">S/ {c.precio.toFixed(2)}</span>
              <span className="ahora"><small>S/</small>{ent}<sup>.{dec}</sup></span>
            </span>
          </button>
        );
      })}
    </div>
  );
}

export function Dias({ sel, set }: { sel: Seleccion; set: Set }) {
  const db = useDB(); useAhora();
  return (
    <div className="dias" role="radiogroup" aria-label="Día">
      {listaDias().map((f, i) => {
        const n = libresDe(db, f);
        return (
          <button key={f} type="button" role="radio" className="dia" aria-checked={sel.fecha === f}
            aria-label={`${fechaLarga(f)}, ${n} horarios libres`} onClick={() => set({ ...sel, fecha: f, hora: null })}>
            <span className="sem">{i === 0 ? "Hoy" : i === 1 ? "Mañana" : diaCorto(f)}</span>
            <span className="n">{deIso(f).getDate()}</span>
            <span className="mes">{mesCorto(f)}</span>
            <span className={`libres${db.cargando ? " cero" : n === 0 ? " cero" : n <= 4 ? " pocos" : ""}`}>{db.cargando ? "…" : n === 0 ? "Lleno" : `${n} libres`}</span>
          </button>
        );
      })}
    </div>
  );
}

/** Horas del día: libre si al menos un barbero está libre. El barbero se asigna solo. */
export function Grilla({ sel, set }: { sel: Seleccion; set: Set }) {
  const db = useDB(); useAhora();
  const f = sel.fecha, horas = horasDe(f), h = CONFIG.horario[deIso(f).getDay()];
  const n = libresDe(db, f);
  return (
    <>
      <p className="hint">
        {h ? <><b>{mayus(fechaLarga(f))}</b>: atendemos de {horaCorta(h.abre)} a {horaCorta(h.cierra)}.{" "}
          {db.cargando ? "Cargando horarios…" : n ? <>Quedan <b>{n}</b> horas libres.</> : "Ya no quedan horas libres; prueba otro día."}</> : null}
      </p>
      <div className="leyenda" aria-hidden="true">
        <span><i className="dot libre" />Libre</span><span><i className="dot ocupado" />Lleno</span><span><i className="dot tuya" />Tu cita</span>
      </div>
      {db.sinConexion && <p className="error" role="alert">No pudimos cargar los horarios. Revisa tu internet; lo intentaremos de nuevo solos.</p>}
      <div className={`horas${db.cargando ? " cargando" : ""}`} role="radiogroup" aria-label={`Horas del ${fechaLarga(f)}`} aria-busy={db.cargando || undefined}>
        {!horas.length && <p className="cerrado">Ese día no atendemos.</p>}
        {horas.map((hr) => {
          const est = estadoHora(db, f, hr), elegido = sel.hora === hr, libres = barberosLibres(db, f, hr).length;
          const sub = { libre: elegido ? "Elegida" : libres === 1 ? "Último cupo" : `${libres} cupos`, lleno: "Lleno", pasado: "Ya pasó", tuya: "Tu cita" }[est];
          return (
            <button key={hr} type="button" role="radio" aria-checked={elegido} disabled={est !== "libre"}
              className={`hora ${est}${elegido ? " elegido" : ""}${est === "libre" && libres === 1 ? " ultimo" : ""}`}
              aria-label={`${horaTxt(hr)}: ${sub}`} onClick={() => set({ ...sel, hora: elegido ? null : hr })}>
              <b>{horaCorta(hr)}</b><span>{sub}</span>
            </button>
          );
        })}
      </div>
      <p className="hint nota-barbero">Te asignamos uno de nuestros barberos ({CONFIG.barberos.map((b) => b.nombre).join(", ")}) según quién esté libre.</p>
    </>
  );
}

export function Resumen({ sel, onReservar }: { sel: Seleccion; onReservar: () => void }) {
  if (!completa(sel)) return <div className="resumen"><p className="hint">Completa los pasos de arriba para ver tu resumen.</p></div>;
  const c = corteDe(sel.corte!), total = conDcto(c.precio);
  return (
    <div className="resumen">
      <div className="fila"><span>Corte</span><span>{c.nombre}</span></div>
      <div className="fila"><span>Día</span><span>{fechaLarga(sel.fecha)}</span></div>
      <div className="fila"><span>Hora</span><span>{horaTxt(sel.hora!)} (1 hora)</span></div>
      <div className="fila"><span>Barbero</span><span>El que esté libre</span></div>
      <div className="fila"><span>Precio en carta</span><span>{soles(c.precio)}</span></div>
      <div className="fila dcto"><span>Descuento app ({Math.round(CONFIG.descuentoApp * 100)}%)</span><span>− {soles(c.precio - total)}</span></div>
      <div className="fila total"><span>Total</span><span>{soles(total)}</span></div>
      <button type="button" className="btn-oro ancho" onClick={onReservar}>Reservar y pagar con Yape</button>
    </div>
  );
}

export function Barra({ sel, onReservar }: { sel: Seleccion; onReservar: () => void }) {
  const c = sel.corte ? corteDe(sel.corte) : null;
  let titulo = "Elige tu corte", sub = "Paso 1 de 3";
  if (c) { titulo = `${c.nombre} · ${soles(conDcto(c.precio))}`; sub = "Ahora elige el día y la hora"; }
  if (c && sel.hora !== null) sub = `${diaCorto(sel.fecha)} ${deIso(sel.fecha).getDate()}, ${horaTxt(sel.hora)}`;
  return (
    <div className="barra">
      <div className="barra-txt"><b>{titulo}</b>{sub}</div>
      <button className="btn-oro" type="button" disabled={!completa(sel)} onClick={onReservar}>Reservar</button>
    </div>
  );
}
