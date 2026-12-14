import { useState, type FormEvent } from "react";
import { aviso, cambiar, getDB, sha256 } from "../lib/datos";
import { Campo, soloDigitos } from "./Campo";

const reEmail = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
type Paso = "inicio" | "social" | "clave" | "codigo" | "crear";

const IconoG = () => (
  <svg viewBox="0 0 48 48" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" /><path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" /><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z" /><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" /></svg>
);
const IconoF = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="12" fill="#1877F2" /><path fill="#fff" d="M13.4 19.5v-6.1h2l.3-2.4h-2.3V9.5c0-.7.2-1.2 1.2-1.2h1.3V6.2c-.2 0-1-.1-1.9-.1-1.9 0-3.2 1.2-3.2 3.3V11H8.7v2.4h2.1v6.1h2.6z" /></svg>
);

const nuevoCodigo = () => ({ codigo: String(Math.floor(100000 + Math.random() * 900000)), vence: Date.now() + 10 * 60_000 });

/** Registro rápido: Google, Facebook o correo → código al correo → contraseña. */
export function Ingreso({ onListo, setTitulo }: { onListo: () => void; setTitulo: (t: string) => void }) {
  const [paso, irA] = useState<Paso>("inicio");
  const [red, setRed] = useState("correo");
  const [email, setEmail] = useState("");
  const [cod, setCod] = useState(nuevoCodigo);
  const [err, setErr] = useState("");
  const [f, setF] = useState({ codigo: "", clave: "", nombre: "", cel: "", c1: "", c2: "" });
  const campo = (k: keyof typeof f) => ({ value: f[k], onChange: (e: { target: { value: string } }) => { setErr(""); setF({ ...f, [k]: e.target.value }); } });

  const ir = (p: Paso) => {
    setErr(""); irA(p);
    setTitulo({ inicio: "Ingresa para reservar", social: `Continuar con ${red}`, clave: "Hola de nuevo", codigo: "Revisa tu correo", crear: getDB().usuarios[email] ? "Nueva contraseña" : "Crea tu contraseña" }[p]);
  };
  const entrar = (e: string) => {
    cambiar((d) => { d.sesion = e; });
    aviso(`¡Hola, ${getDB().usuarios[e].nombre.split(" ")[0]}!`);
    onListo();
  };

  const enviarEmail = (ev: FormEvent) => {
    ev.preventDefault();
    const e = email.trim().toLowerCase();
    if (!reEmail.test(e)) return setErr("Revisa tu correo, parece incompleto.");
    setEmail(e);
    if (getDB().usuarios[e]) ir("clave"); else { setCod(nuevoCodigo()); ir("codigo"); }
  };
  const login = async (ev: FormEvent) => {
    ev.preventDefault();
    const u = getDB().usuarios[email];
    if (u && (await sha256(email + ":" + f.clave)) === u.clave) entrar(email);
    else setErr("Contraseña incorrecta. Inténtalo otra vez o toca “Olvidé mi contraseña”.");
  };
  const verificar = (ev: FormEvent) => {
    ev.preventDefault();
    if (Date.now() > cod.vence) return setErr("El código venció. Pide otro.");
    if (f.codigo !== cod.codigo) return setErr("Ese código no coincide.");
    ir("crear");
  };
  const crear = async (ev: FormEvent) => {
    ev.preventDefault();
    const existe = getDB().usuarios[email];
    const nombre = existe ? existe.nombre : f.nombre.trim(), cel = existe ? existe.cel : f.cel.replace(/\D/g, "");
    if (!existe && nombre.length < 2) return setErr("Escribe tu nombre.");
    if (!existe && !/^9\d{8}$/.test(cel)) return setErr("El celular debe tener 9 números y empezar con 9.");
    if (f.c1.length < 6) return setErr("La contraseña debe tener al menos 6 caracteres.");
    if (f.c1 !== f.c2) return setErr("Las contraseñas no coinciden.");
    const clave = await sha256(email + ":" + f.c1);
    cambiar((d) => { d.usuarios[email] = { nombre, cel, email, red: existe?.red || red, clave }; });
    entrar(email);
  };

  const formEmail = (lbl: string, ph: string) => (
    <form onSubmit={enviarEmail} noValidate>
      <Campo etiqueta={lbl} type="email" inputMode="email" autoComplete="email" autoCapitalize="off" spellCheck={false}
        placeholder={ph} value={email} invalido={!!err} onChange={(e) => { setErr(""); setEmail(e.target.value); }} />
      <p className="error">{err}</p>
      <button className="btn-oro ancho">Continuar</button>
    </form>
  );

  if (paso === "inicio") return (
    <>
      <p>Es rápido: entra con tu cuenta y listo.</p>
      <div className="pila">
        <button type="button" className="btn-linea" onClick={() => { setRed("Google"); setTitulo("Continuar con Google"); irA("social"); }}><IconoG /> Continuar con Google</button>
        <button type="button" className="btn-linea" onClick={() => { setRed("Facebook"); setTitulo("Continuar con Facebook"); irA("social"); }}><IconoF /> Continuar con Facebook</button>
      </div>
      <div className="separador">o con tu correo</div>
      {formEmail("Correo electrónico", "tucorreo@gmail.com")}
    </>
  );
  if (paso === "social") return (
    <>
      <div className="demo-caja"><b>Versión de prueba.</b> Cuando conectemos {red} de verdad, aquí se abrirá su ventana para elegir tu cuenta. Por ahora escribe el correo de tu cuenta de {red}.</div>
      {formEmail(`Correo de ${red}`, red === "Google" ? "tucorreo@gmail.com" : "tucorreo@hotmail.com")}
      <button type="button" className="btn-texto" onClick={() => ir("inicio")}>Volver</button>
    </>
  );
  if (paso === "clave") return (
    <>
      <p>Ingresa la contraseña de <b>{email}</b>.</p>
      <form onSubmit={login} noValidate>
        <Campo etiqueta="Contraseña" type="password" autoComplete="current-password" invalido={!!err} {...campo("clave")} />
        <p className="error">{err}</p>
        <button className="btn-oro ancho">Ingresar</button>
      </form>
      <button type="button" className="btn-texto" onClick={() => { setCod(nuevoCodigo()); ir("codigo"); }}>Olvidé mi contraseña</button>{" "}
      <button type="button" className="btn-texto" onClick={() => ir("inicio")}>Usar otro correo</button>
    </>
  );
  if (paso === "codigo") return (
    <>
      <p>Te enviamos un código de 6 números a <b>{email}</b>. Escríbelo para crear tu contraseña.</p>
      <div className="demo-caja"><b>Versión de prueba:</b> todavía no se envían correos. Tu código es <b className="codigo-demo">{cod.codigo}</b>.</div>
      <form onSubmit={verificar} noValidate>
        <Campo etiqueta="Código" className="codigo-input" inputMode="numeric" autoComplete="one-time-code" maxLength={6}
          invalido={!!err} value={f.codigo} onChange={(e) => { setErr(""); setF({ ...f, codigo: soloDigitos(e.target.value, 6) }); }} />
        <p className="error">{err}</p>
        <button className="btn-oro ancho">Verificar</button>
      </form>
      <button type="button" className="btn-texto" onClick={() => { setCod(nuevoCodigo()); aviso("Te enviamos otro código"); }}>Enviar otro código</button>
    </>
  );
  const existe = !!getDB().usuarios[email];
  return (
    <>
      <p>Así podrás entrar desde cualquier teléfono con tu correo y contraseña.</p>
      <form onSubmit={crear} noValidate>
        {!existe && <>
          <Campo etiqueta="Tu nombre" autoComplete="name" autoCapitalize="words" {...campo("nombre")} />
          <Campo etiqueta="Celular (para recordarte la cita)" type="tel" inputMode="numeric" autoComplete="tel-national" placeholder="9XX XXX XXX"
            value={f.cel} onChange={(e) => { setErr(""); setF({ ...f, cel: soloDigitos(e.target.value, 9) }); }} />
        </>}
        <Campo etiqueta="Contraseña (mínimo 6 caracteres)" type="password" autoComplete="new-password" {...campo("c1")} />
        <Campo etiqueta="Repite la contraseña" type="password" autoComplete="new-password" {...campo("c2")} />
        <p className="error">{err}</p>
        <button className="btn-oro ancho">{existe ? "Guardar contraseña" : "Crear cuenta"}</button>
      </form>
    </>
  );
}
