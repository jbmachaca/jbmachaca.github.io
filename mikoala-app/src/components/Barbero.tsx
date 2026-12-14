import { useState, type FormEvent } from "react";
import { CONFIG } from "../config";
import {
  aviso, cambiar, citaEn, claveSlot, corteDe, deIso, diaCorto, esPasado, fechaLarga, horaCorta, horasDe,
  listaDias, mayus, mesCorto, ocupadoDemo, sha256, soles, useAhora, useDB, type Cita, type EstadoCita,
} from "../lib/datos";
import { Campo, soloDigitos } from "./Campo";

const SESION = "mikoala_barbero";
export const barberoActivo = () => sessionStorage.getItem(SESION) === "1";
export const salirBarbero = () => sessionStorage.removeItem(SESION);

/** Acceso con la clave de barberos. */
export function IngresoBarbero({ onListo }: { onListo: () => void }) {
  const [clave, setClave] = useState("");
  const [err, setErr] = useState("");
  const [intentos, setIntentos] = useState(0);
  const enviar = async (e: FormEvent) => {
    e.preventDefault();
    if (intentos >= 5) return setErr("Demasiados intentos. Espera un momento y vuelve a intentar.");
    if ((await sha256("mikoala:" + clave)) === CONFIG.claveBarberoSha256) {
      sessionStorage.setItem(SESION, "1"); aviso("Modo barbero activado"); onListo();
    } else {
      const n = intentos + 1; setIntentos(n); setClave("");
      setErr("Clave incorrecta.");
      if (n >= 5) window.setTimeout(() => { setIntentos(0); setErr(""); }, 30_000);
    }
  };
  return (
    <form onSubmit={enviar} noValidate>
      <p>Solo para el equipo de Mikoala. Escribe la clave de 6 números.</p>
      <Campo etiqueta="Clave de barbero" type="password" className="codigo-input" inputMode="numeric" autoComplete="off" maxLength={6}
        value={clave} invalido={!!err} onChange={(e) => { setErr(""); setClave(soloDigitos(e.target.value, 6)); }} />
      <p className="error">{err}</p>
      <button className="btn-oro ancho">Entrar</button>
    </form>
  );
}

const ETIQUETA: Record<EstadoCita, string> = { pagada: "Pagada", atendida: "Atendida", "no-vino": "No vino", cancelada: "Cancelada" };

/** Agenda del día para los barberos: citas, bloqueos y totales. */
export function PanelBarbero({ onSalir }: { onSalir: () => void }) {
  const db = useDB(); useAhora();
  const dias = listaDias();
  const [fecha, setFecha] = useState(dias[0]);
  const [quien, setQuien] = useState<string>(() => localStorage.getItem("mikoala_barbero_ver") || "todos");
  const elegir = (id: string) => { setQuien(id); localStorage.setItem("mikoala_barbero_ver", id); };
  const barberos = quien === "todos" ? CONFIG.barberos : CONFIG.barberos.filter((b) => b.id === quien);
  const horas = horasDe(fecha);

  const citasDia = db.citas.filter((c) => c.fecha === fecha && c.estado !== "cancelada" && barberos.some((b) => b.id === c.barbero));
  const cobrado = citasDia.filter((c) => c.estado !== "no-vino").reduce((s, c) => s + c.total, 0);
  const libres = horas.reduce((n, h) => n + barberos.filter((b) => !esPasado(fecha, h) && !citaEn(db, fecha, h, b.id)
    && !db.bloqueos.includes(claveSlot(fecha, h, b.id)) && !ocupadoDemo(fecha, h, b.id)).length, 0);

  const marcar = (c: Cita, estado: EstadoCita) => {
    cambiar((d) => { d.citas.find((x) => x.id === c.id)!.estado = estado; });
    aviso(estado === "atendida" ? "Marcada como atendida" : estado === "no-vino" ? "Marcada: no vino" : "Cita reabierta");
  };
  const alternarBloqueo = (k: string) => cambiar((d) => {
    d.bloqueos = d.bloqueos.includes(k) ? d.bloqueos.filter((x) => x !== k) : [...d.bloqueos, k];
  });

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
        <div><b>{soles(cobrado)}</b><span>cobrado en la app</span></div>
        <div><b>{libres}</b><span>horarios libres</span></div>
      </div>

      <h2 className="panel-dia">{mayus(fechaLarga(fecha))}</h2>
      {!horas.length && <p className="vacio">Ese día no se atiende.</p>}
      <ol className="agenda">
        {horas.map((h) => (
          <li key={h} className="agenda-fila">
            <span className="agenda-hora">{horaCorta(h)}</span>
            <div className="agenda-items">
              {barberos.map((b) => {
                const k = claveSlot(fecha, h, b.id), cita = citaEn(db, fecha, h, b.id), pasado = esPasado(fecha, h);
                const quienTag = quien === "todos" && <span className="tag-barbero">{b.nombre}</span>;
                if (cita) return (
                  <div key={b.id} className={`item item-cita est-${cita.estado}`}>
                    <div className="item-top">{quienTag}<span className="estado">{ETIQUETA[cita.estado]}</span></div>
                    <b>{cita.nombre}</b>
                    <span className="item-sub">{corteDe(cita.corte).nombre} · {soles(cita.total)} · {cita.pago} · {cita.id}</span>
                    <div className="item-acc">
                      {cita.estado === "pagada" ? <>
                        <button type="button" className="mini ok" onClick={() => marcar(cita, "atendida")}>Atendido</button>
                        <button type="button" className="mini" onClick={() => marcar(cita, "no-vino")}>No vino</button>
                      </> : <button type="button" className="mini" onClick={() => marcar(cita, "pagada")}>Deshacer</button>}
                      <a className="mini" href={`https://wa.me/51${cita.cel}`} target="_blank" rel="noopener">WhatsApp</a>
                    </div>
                  </div>
                );
                if (db.bloqueos.includes(k)) return (
                  <div key={b.id} className="item item-bloq">
                    <div className="item-top">{quienTag}<span className="estado">Bloqueado</span></div>
                    {!pasado && <div className="item-acc"><button type="button" className="mini" onClick={() => alternarBloqueo(k)}>Desbloquear</button></div>}
                  </div>
                );
                if (ocupadoDemo(fecha, h, b.id)) return (
                  <div key={b.id} className="item item-demo"><div className="item-top">{quienTag}<span className="estado">Ocupado (ejemplo)</span></div></div>
                );
                return (
                  <div key={b.id} className={`item item-libre${pasado ? " pasado" : ""}`}>
                    <div className="item-top">{quienTag}<span className="estado">{pasado ? "Ya pasó" : "Libre"}</span></div>
                    {!pasado && <div className="item-acc"><button type="button" className="mini" onClick={() => alternarBloqueo(k)}>Bloquear</button></div>}
                  </div>
                );
              })}
            </div>
          </li>
        ))}
      </ol>
      <p className="demo-nota">Versión de prueba: aquí solo se ven las citas hechas en este mismo teléfono. Cuando conectemos la base de datos, verán todas.</p>
    </section>
  );
}
