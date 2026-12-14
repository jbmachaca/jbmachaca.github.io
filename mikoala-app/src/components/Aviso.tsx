import { useAviso } from "../lib/datos";
export function Aviso() {
  const v = useAviso();
  const txt = v.slice(v.indexOf(":") + 1);
  return <div className={`aviso${v ? " ver" : ""}`} role="status" aria-live="polite">{v ? txt : ""}</div>;
}
