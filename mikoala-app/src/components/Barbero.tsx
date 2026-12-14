import { useCallback, useEffect, useState, type FormEvent } from "react";
import { CONFIG } from "../config";
import { alternarBloqueo, cargarAgenda, ErrorSesion, loginBarbero, marcarCita, marcarPago, type Agenda } from "../lib/backend";
import {
  aviso, claveSlot, corteDe, deIso, diaCorto, ETIQUETA_ESTADO, ETIQUETA_PAGO, esPasado, fechaLarga, horaCorta, horasDe,
  listaDias, mayus, mesCorto, ocupadoDemo, REMOTO, soles, useAhora, useDB, type Cita, type EstadoCita,
} from "../lib/datos";
import { Campo, soloDigitos } from "./Campo";

/** Acceso con la clave de barberos. */
export function IngresoBarbero({ onListo }: { onListo: () => void }) {
  const [clave, setClave] = useState("");
  const [err, setErr] = useState("");
  const [intentos, setIntentos] = useState(0);
  const [ocupado, setOcupado] = useState(false);
  const enviar = async (e: FormEvent) => {
    e.preventDefault();
    if (intentos >= 5) return setErr("Demasiados intentos. Espera un momento y vuelve a intentar.");
    setOcupado(true);
    try { await loginBarbero(clave); aviso("Modo barbero activado"); onListo(); }
    catch (er) {
      const n = intentos + 1; setIntentos(n); setClave("");
      setErr((er as Error).message);
      if (n >= 5) window.setTimeout(() => { setIntentos(0); setErr(""); }, 30_000);
    } finally { setOcupado(false); }
  };
  return (
    <form onSubmit={enviar} noValidate>
      <p>Solo para el equipo de Mikoala. Escribe la clave de 6 números.</p>
      <Campo etiqueta="Clave de barbero" type="password" className="codigo-input" inputMode="numeric" autoComplete="off" maxLength={6}
        value={clave} invalido={!!err} onChange={(e) => { setErr(""); setClave(soloDigitos(e.target.value, 6)); }} />
      <p className="error">{err}</p>
      <button className="btn-oro ancho" disabled={ocupado}>{ocupado ? "Un momento…" : "Entrar"}</button>
    </form>
  );
}


/** Agenda del día para los barberos: citas, bloqueos y totales. */
export function PanelBarbero({ onSalir }: { onSalir: () => void }) {
  const local = useDB(); useAhora();
  const [agenda, setAgenda] = useState<Agenda | null>(null);
  const [errorRed, setErrorRed] = useState("");
  const [trabajando, setTrabajando] = useState<string | null>(null);
  const cargar = useCallback(async () => {
    try { setAgenda(await cargarAgenda()); setErrorRed(""); }
    catch (e) { if (e instanceof ErrorSesion) { aviso(e.message); onSalir(); } else setErrorRed((e as Error).message); }
  }, [onSalir]);
  useEffect(() => {
    cargar();
    if (!REMOTO) return;
    const t = setInterval(() => { if (!document.hidden) cargar(); }, 60_000);
    return () => clearInterval(t);
  }, [cargar]);
  // En modo de prueba la agenda sale directo de lo guardado en el teléfono.
  const db: Agenda = REMOTO ? agenda || { citas: [], bloqueos: [] } : { citas: local.citas, bloqueos: local.bloqueos };
  const citaEn = (f: string, h: number, b: string) => db.citas.find((c) => c.estado !== "cancelada" && c.fecha === f && c.hora === h && c.barbero === b);
  const dias = listaDias();
  const [fecha, setFecha] = useState(dias[0]);
  const [quien, setQuien] = useState<string>(() => localStorage.getItem("mikoala_barbero_ver") || "todos");
  const elegir = (id: string) => { setQuien(id); localStorage.setItem("mikoala_barbero_ver", id); };
  const barberos = quien === "todos" ? CONFIG.barberos : CONFIG.barberos.filter((b) => b.id === quien);
  const horas = horasDe(fecha);

  const citasDia = db.citas.filter((c) => c.fecha === fecha && c.estado !== "cancelada" && barberos.some((b) => b.id === c.barbero));
  const cobrado = citasDia.filter((c) => c.estado !== "no-vino").reduce((s, c) => s + c.total, 0);
  const libres = horas.reduce((n, h) => n + barberos.filter((b) => !esPasado(fecha, h) && !citaEn(fecha, h, b.id)
    && !db.bloqueos.includes(claveSlot(fecha, h, b.id)) && !ocupadoDemo(fecha, h, b.id)).length, 0);

  const hacer = async (id: string, fn: () => Promise<unknown>, msg: string) => {
    setTrabajando(id);
    try { await fn(); await cargar(); aviso(msg); }
    catch (e) { if (e instanceof ErrorSesion) { aviso(e.message); onSalir(); } else aviso((e as Error).message); }
    finally { setTrabajando(null); }
  };
  const MSG: Partial<Record<EstadoCita, string>> = { atendida: "Marcada como atendida", "no-vino": "Marcada: no vino", reservada: "Cita reabierta" };
  const marcar = (c: Cita, estado: EstadoCita) => hacer(c.id, () => marcarCita(c.id, estado), MSG[estado] || "Listo");
  const verificar = (c: Cita) => hacer(c.id, () => marcarPago(c.id, "verificado"), "Pago verificado");
  const bloquear = (f: string, h: number, b: string, k: string) => hacer(k, () => alternarBloqueo(f, h, b), "Listo");

  return (
    <section className="panel" aria-labelledby="tPanel">
      <div className="panel-cab">
        <div>
          <p className="panel-eyebrow">Modo barbero</p>
          <h1 id="tPanel">Agenda</h1>
        </div>
        <button type="button" className="chip-btn" onClick={onSalir}>Salir</button>
      </div>

      <div className="chips" role="radiogroup" aria-label="Barbero">
        {[{ id: "todos", nombre: "Todos" }, ...CONFIG.barberos].map((b) => (
          <button key={b.id} type="button" role="radio" aria-checked={quien === b.id} className="chip" onClick={() => elegir(b.id)}>{b.nombre}</button>
        ))}
      </div>

      <div className="dias" role="radiogroup" aria-label="Día">
        {dias.map((f, i) => {
          const n = db.citas.filter((c) => c.fecha === f && c.estado !== "cancelada" && barberos.some((b) => b.id === c.barbero)).length;
          return (
            <button key={f} type="button" role="radio" className="dia" aria-checked={fecha === f} onClick={() => setFecha(f)}>
              <span className="sem">{i === 0 ? "Hoy" : i === 1 ? "Mañana" : diaCorto(f)}</span>
              <span className="n">{deIso(f).getDate()}</span>
              <span className="mes">{mesCorto(f)}</span>
              <span className={`libres${n ? "" : " cero"}`}>{n === 1 ? "1 cita" : `${n} citas`}</span>
            </button>
          );
        })}
      </div>

      <div className="stats">
        <div><b>{citasDia.length}</b><span>citas de la app</span></div>
        <div><b>{soles(cobrado)}</b><span>total del día</span></div>
        <div><b>{libres}</b><span>horarios libres</span></div>
      </div>

      {errorRed && <p className="error" role="alert">{errorRed} <button type="button" className="btn-texto" onClick={cargar}>Reintentar</button></p>}
      {REMOTO && !agenda && !errorRed && <p className="hint">Cargando agenda…</p>}
      <h2 className="panel-dia">{mayus(fechaLarga(fecha))}</h2>
      {!horas.length && <p className="vacio">Ese día no se atiende.</p>}
      <ol className="agenda">
        {horas.map((h) => (
          <li key={h} className="agenda-fila">
            <span className="agenda-hora">{horaCorta(h)}</span>
            <div className="agenda-items">
              {barberos.map((b) => {
                const k = claveSlot(fecha, h, b.id), cita = citaEn(fecha, h, b.id), pasado = esPasado(fecha, h), ocup = trabajando === k || (!!cita && trabajando === cita.id);
                const quienTag = quien === "todos" && <span className="tag-barbero">{b.nombre}</span>;
                if (cita) return (
                  <div key={b.id} className={`item item-cita est-${cita.estado}`}>
                    <div className="item-top">{quienTag}<span className="estado">{cita.estado === "reservada" || !ETIQUETA_ESTADO[cita.estado] ? ETIQUETA_PAGO[cita.pagoEstado || "por-verificar"] : ETIQUETA_ESTADO[cita.estado]}</span></div>
                    <b>{cita.nombre}</b>
                    <span className="item-sub">{corteDe(cita.corte).nombre} · {soles(cita.total)} · {cita.pago} · {cita.id}</span>
                    <div className="item-acc">
                      {(cita.pagoEstado || "por-verificar") === "por-verificar" && <button type="button" className="mini ok" disabled={ocup} onClick={() => verificar(cita)}>Pago verificado</button>}
                      {cita.comprobante && <a className="mini" href={cita.comprobante} target="_blank" rel="noopener">Ver comprobante</a>}
                      {!["atendida", "no-vino", "cancelada"].includes(cita.estado) ? <>
                        <button type="button" className="mini ok" disabled={ocup} onClick={() => marcar(cita, "atendida")}>Atendido</button>
                        <button type="button" className="mini" disabled={ocup} onClick={() => marcar(cita, "no-vino")}>No vino</button>
                      </> : <button type="button" className="mini" disabled={ocup} onClick={() => marcar(cita, "reservada")}>Deshacer</button>}
                      <a className="mini" href={`https://wa.me/51${cita.cel}`} target="_blank" rel="noopener">WhatsApp</a>
                    </div>
                  </div>
                );
                if (db.bloqueos.includes(k)) return (
                  <div key={b.id} className="item item-bloq">
                    <div className="item-top">{quienTag}<span className="estado">Bloqueado</span></div>
                    {!pasado && <div className="item-acc"><button type="button" className="mini" disabled={ocup} onClick={() => bloquear(fecha, h, b.id, k)}>Desbloquear</button></div>}
                  </div>
                );
                if (ocupadoDemo(fecha, h, b.id)) return (
                  <div key={b.id} className="item item-demo"><div className="item-top">{quienTag}<span className="estado">Ocupado (ejemplo)</span></div></div>
                );
                return (
                  <div key={b.id} className={`item item-libre${pasado ? " pasado" : ""}`}>
                    <div className="item-top">{quienTag}<span className="estado">{pasado ? "Ya pasó" : "Libre"}</span></div>
                    {!pasado && <div className="item-acc"><button type="button" className="mini" disabled={ocup} onClick={() => bloquear(fecha, h, b.id, k)}>Bloquear</button></div>}
                  </div>
                );
              })}
            </div>
          </li>
        ))}
      </ol>
      {!REMOTO && <p className="demo-nota">Modo de prueba: aquí solo se ven las citas hechas en este mismo teléfono.</p>}
    </section>
  );
}
