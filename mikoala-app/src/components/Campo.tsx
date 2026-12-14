import type { InputHTMLAttributes } from "react";
export function Campo({ etiqueta, invalido, className, ...p }: InputHTMLAttributes<HTMLInputElement> & { etiqueta: string; invalido?: boolean }) {
  return (
    <label className="campo"><span>{etiqueta}</span>
      <input {...p} className={className} aria-invalid={invalido || undefined} />
    </label>
  );
}
export const soloDigitos = (v: string, max: number) => v.replace(/\D/g, "").slice(0, max);
