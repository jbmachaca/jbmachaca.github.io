import { useCallback, useState } from "react";
import { Aviso } from "./components/Aviso";
import { IngresoBarbero, PanelBarbero } from "./components/Barbero";
import { barberoActivo, salirBarbero } from "./lib/backend";
import { Hoja } from "./components/Hoja";
import { Ingreso } from "./components/Ingreso";
import { Instalar } from "./components/Instalar";
import { Esferas, Gorro, Guirnalda, Nieve } from "./components/Navidad";
import { Cuenta, Exito, MisCitas, Pago } from "./components/Pago";
import { Barra, completa, Cortes, Dias, Grilla, Resumen, type Seleccion } from "./components/Reserva";
import { aviso, cambiar, getDB, libresDe, listaDias, REMOTO, useDB } from "./lib/datos";

type Ventana =
  | { tipo: "ingreso"; luego: "pago" | "citas" | null }
  | { tipo: "pago" } | { tipo: "exito"; id: string } | { tipo: "citas" } | { tipo: "cuenta" } | { tipo: "barbero" };

const LOGO = `${import.meta.env.BASE_URL}img/logo.webp`;

export function App() {
  const db = useDB();
  const usuario = db.sesion ? db.usuarios[db.sesion] : null;
  const [modoBarbero, setModoBarbero] = useState(barberoActivo);
  const [sel, setSel] = useState<Seleccion>(() => {
    const d = listaDias();
    return { corte: null, fecha: d.find((f) => libresDe(getDB(), f) > 0) || d[0], hora: null };
  });
  const [ventana, setVentana] = useState<Ventana | null>(null);
  const [tituloIngreso, setTituloIngreso] = useState("Ingresa para reservar");
  const cerrar = useCallback(() => setVentana(null), []);
  const salir = useCallback(() => { salirBarbero(); setModoBarbero(false); scrollTo(0, 0); }, []);
  const adornos = !db.sinAdornos;

  const reservar = () => {
    if (!completa(sel)) return;
    if (usuario) setVentana({ tipo: "pago" });
    else { setTituloIngreso("Ingresa para reservar"); setVentana({ tipo: "ingreso", luego: "pago" }); }
  };
  const abrirCitas = () => {
    if (usuario) setVentana({ tipo: "citas" });
    else { setTituloIngreso("Ingresa para ver tus citas"); setVentana({ tipo: "ingreso", luego: "citas" }); }
  };

  let hoja = null;
  if (ventana) {
    const t = ventana.tipo;
    const titulo = t === "ingreso" ? tituloIngreso : { pago: "Pagar tu cita", exito: "¡Cita reservada!", citas: "Mis citas", cuenta: "Mi cuenta", barbero: "Acceso barberos" }[t];
    hoja = (
      <Hoja titulo={titulo} onCerrar={cerrar}>
        {ventana.tipo === "ingreso" && <Ingreso setTitulo={setTituloIngreso} onListo={() => setVentana(ventana.luego ? { tipo: ventana.luego } : null)} />}
        {ventana.tipo === "pago" && usuario && <Pago sel={sel}
          onPagado={(id) => { setSel({ ...sel, hora: null }); setVentana({ tipo: "exito", id }); }}
          onOcupado={() => { setSel({ ...sel, hora: null }); cerrar(); aviso("Esa hora se acaba de llenar. Elige otra, por favor."); }} />}
        {ventana.tipo === "exito" && <Exito id={ventana.id} onCerrar={cerrar} />}
        {ventana.tipo === "citas" && <MisCitas onCerrar={cerrar} />}
        {ventana.tipo === "cuenta" && <Cuenta onCerrar={cerrar} />}
        {ventana.tipo === "barbero" && <IngresoBarbero onListo={() => { setModoBarbero(true); cerrar(); scrollTo(0, 0); }} />}
      </Hoja>
    );
  }

  return (
    <>
      {adornos && <Nieve />}
      <header className="top">
        <div className="top-inner">
          <a className="brand" href="./" aria-label="Mikoala Barber Shop, inicio">
            <img src={LOGO} alt="" width={44} height={44} />
            <span><b>Mikoala</b><small>Barber Shop</small></span>
          </a>
          {!modoBarbero && (
            <nav className="top-actions">
              <button className="link-btn" type="button" onClick={abrirCitas}>Mis citas</button>
              <button className="chip-btn" type="button" onClick={() => usuario ? setVentana({ tipo: "cuenta" }) : (setTituloIngreso("Ingresa"), setVentana({ tipo: "ingreso", luego: null }))}>
                {usuario ? usuario.nombre.split(" ")[0] : "Ingresar"}
              </button>
            </nav>
          )}
        </div>
      </header>

      <main>
        {modoBarbero ? (
          <PanelBarbero onSalir={salir} />
        ) : (
          <>
            <section className="hero">
              {adornos && <><Guirnalda /><Esferas /></>}
              <div className="hero-logo-wrap">
                <img className="hero-logo" src={LOGO} alt="Logo de Mikoala Barber Shop: un koala con corbatín" width={640} height={640} />
                {adornos && <Gorro />}
              </div>
              <h1>Separa tu corte</h1>
              <p className="hero-sub">Elige tu corte, el día y la hora. Te atiende el barbero que esté libre. Todos los días en el Mercado Santa Rosa, Tacna.</p>
              <p className="promo"><strong>10% de descuento</strong> por reservar desde aquí</p>
              <Instalar variante="tarjeta" />
              {adornos && <p className="felices">¡Felices fiestas! Luce bien en Navidad y Año Nuevo.</p>}
            </section>

            <section className="step" aria-labelledby="t1">
              <h2 id="t1"><span className="num">1</span> Elige tu corte</h2>
              <Cortes sel={sel} set={setSel} />
            </section>
            <section className="step" aria-labelledby="t2">
              <h2 id="t2"><span className="num">2</span> Elige el día</h2>
              <Dias sel={sel} set={setSel} />
            </section>
            <section className="step" aria-labelledby="t3">
              <h2 id="t3"><span className="num">3</span> Elige la hora</h2>
              <Grilla sel={sel} set={setSel} />
            </section>
            <section className="step" aria-labelledby="t4">
              <h2 id="t4"><span className="num">4</span> Paga con Yape</h2>
              <Resumen sel={sel} onReservar={reservar} />
            </section>
          </>
        )}

        <footer className="pie">
          <p><b>Mikoala Barber Shop</b> · Mercado Santa Rosa, Tacna</p>
          <p><a href="https://wa.me/51964335238" target="_blank" rel="noopener">WhatsApp +51 964 335 238</a></p>
          <p className="pie-links">
            {!modoBarbero && <button type="button" className="btn-texto" onClick={() => setVentana({ tipo: "barbero" })}>Acceso barberos</button>}
            <button type="button" className="btn-texto" onClick={() => cambiar((d) => { d.sinAdornos = !d.sinAdornos; })}>
              {adornos ? "Quitar adornos navideños" : "Poner adornos navideños"}
            </button>
          </p>
          {!REMOTO && <p className="demo-nota">Modo de prueba: las cuentas y las citas se guardan solo en este teléfono.</p>}
        </footer>
      </main>

      {!modoBarbero && <Barra sel={sel} onReservar={reservar} />}
      {hoja}
      <Aviso />
    </>
  );
}
