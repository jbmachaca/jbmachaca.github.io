import { useEffect, useRef, type ReactNode } from "react";

/** Ventana inferior (en teléfono) o centrada (en computadora). */
export function Hoja({ titulo, onCerrar, children }: { titulo: string; onCerrar: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current!;
    if (!d.open) d.showModal();
    const alCancelar = (e: Event) => { e.preventDefault(); onCerrar(); };
    d.addEventListener("cancel", alCancelar);
    return () => d.removeEventListener("cancel", alCancelar);
  }, [onCerrar]);
  useEffect(() => { ref.current?.querySelector(".hoja-cuerpo")?.scrollTo(0, 0); }, [titulo]);
  return (
    <dialog ref={ref} className="hoja" aria-label={titulo} onClick={(e) => { if (e.target === ref.current) onCerrar(); }}>
      <div className="hoja-cab">
        <h3>{titulo}</h3>
        <button className="cerrar" type="button" aria-label="Cerrar" onClick={onCerrar}>&times;</button>
      </div>
      <div className="hoja-cuerpo">{children}</div>
    </dialog>
  );
}
