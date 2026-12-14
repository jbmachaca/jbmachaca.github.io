import { useEffect, useState } from "react";
import { Hoja } from "./Hoja";

interface EventoInstalar extends Event { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> }

const yaInstalada = () =>
  window.matchMedia("(display-mode: standalone)").matches || (navigator as unknown as { standalone?: boolean }).standalone === true;
const esIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

let guardado: EventoInstalar | null = null;
window.addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); guardado = e as EventoInstalar; window.dispatchEvent(new Event("mikoala-instalable")); });

/** Botón "Instalar app": en Android/Chrome abre el aviso de instalación; en iPhone explica cómo agregarla. */
export function Instalar({ variante }: { variante: "barra" | "tarjeta" }) {
  const [evento, setEvento] = useState<EventoInstalar | null>(guardado);
  const [instalada, setInstalada] = useState(yaInstalada);
  const [ayuda, setAyuda] = useState(false);
  useEffect(() => {
    const listo = () => setEvento(guardado);
    const fin = () => { setInstalada(true); setEvento(null); };
    window.addEventListener("mikoala-instalable", listo);
    window.addEventListener("appinstalled", fin);
    return () => { window.removeEventListener("mikoala-instalable", listo); window.removeEventListener("appinstalled", fin); };
  }, []);
  if (instalada || (!evento && !esIOS())) return null;

  const instalar = async () => {
    if (!evento) return setAyuda(true);
    await evento.prompt();
    const r = await evento.userChoice;
    if (r.outcome === "accepted") { guardado = null; setEvento(null); }
  };

  return (
    <>
      {variante === "barra"
        ? <button type="button" className="chip-btn instalar-chip" onClick={instalar}>Instalar app</button>
        : (
          <div className="instalar-tarjeta">
            <img src={`${import.meta.env.BASE_URL}img/icon-192.png`} alt="" width={52} height={52} />
            <div><b>Instala la app Mikoala</b><span>Ábrela desde tu pantalla de inicio y reserva en segundos.</span></div>
            <button type="button" className="btn-oro" onClick={instalar}>Instalar</button>
          </div>
        )}
      {ayuda && (
        <Hoja titulo="Instalar en iPhone" onCerrar={() => setAyuda(false)}>
          <ol className="pasos-yape pasos-ios">
            <li>Abre esta página en <b>Safari</b>.</li>
            <li>Toca el botón <b>Compartir</b> <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 3 7.5 7.5l1.4 1.4L11 6.8V15h2V6.8l2.1 2.1 1.4-1.4L12 3ZM5 11v9a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-9h-2v8H7v-8H5Z" /></svg> (el cuadrado con la flecha hacia arriba).</li>
            <li>Elige <b>Agregar a inicio</b> y toca <b>Agregar</b>.</li>
          </ol>
          <p className="hint">Listo: verás el koala de Mikoala en tu pantalla de inicio, como cualquier otra app.</p>
          <button type="button" className="btn-oro ancho" onClick={() => setAyuda(false)}>Entendido</button>
        </Hoja>
      )}
    </>
  );
}
