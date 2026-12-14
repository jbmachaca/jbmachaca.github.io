import { useEffect, useRef } from "react";

const reducido = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Nieve que cae sobre toda la página (lienzo liviano, se pausa si la pestaña no se ve). */
export function Nieve() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current!, ctx = cv.getContext("2d")!;
    let w = 0, h = 0, raf = 0, ultimo = performance.now();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const medir = () => { w = innerWidth; h = innerHeight; cv.width = w * dpr; cv.height = h * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0); };
    medir();
    const n = Math.round(Math.min(70, Math.max(28, w / 14)));
    const copos = Array.from({ length: n }, () => ({
      x: Math.random() * w, y: Math.random() * h, r: 0.8 + Math.random() * 2.4,
      v: 18 + Math.random() * 38, fase: Math.random() * Math.PI * 2, a: 0.35 + Math.random() * 0.5,
    }));
    const pintar = (t: number) => {
      const dt = Math.min(0.05, (t - ultimo) / 1000); ultimo = t;
      ctx.clearRect(0, 0, w, h);
      for (const c of copos) {
        c.y += c.v * dt; c.fase += dt * 0.9; c.x += Math.sin(c.fase) * 12 * dt;
        if (c.y > h + 4) { c.y = -4; c.x = Math.random() * w; }
        ctx.globalAlpha = c.a; ctx.beginPath(); ctx.arc(c.x, c.y, c.r, 0, Math.PI * 2); ctx.fillStyle = "#fff"; ctx.fill();
      }
      raf = requestAnimationFrame(pintar);
    };
    const arrancar = () => { cancelAnimationFrame(raf); if (!document.hidden) { ultimo = performance.now(); raf = requestAnimationFrame(pintar); } };
    if (reducido()) { pintar(performance.now()); cancelAnimationFrame(raf); }
    else arrancar();
    addEventListener("resize", medir);
    document.addEventListener("visibilitychange", arrancar);
    return () => { cancelAnimationFrame(raf); removeEventListener("resize", medir); document.removeEventListener("visibilitychange", arrancar); };
  }, []);
  return <canvas ref={ref} className="nieve" aria-hidden="true" />;
}

const COLORES = ["#e2483d", "#f2c14e", "#3fae6a", "#5aa8f0", "#e2483d", "#f2c14e", "#b07bff"];

/** Guirnalda de luces que titilan, colgada arriba de la portada. */
export function Guirnalda() {
  const focos = Array.from({ length: 15 }, (_, i) => {
    const x = 10 + i * (380 / 14);
    const y = 16 + Math.sin((i / 14) * Math.PI * 3) * 8 + 6;
    return { x, y, c: COLORES[i % COLORES.length], d: (i * 0.37) % 2 };
  });
  const cable = focos.map((f, i) => `${i ? "L" : "M"}${f.x},${f.y - 6}`).join(" ");
  return (
    <svg className="guirnalda" viewBox="0 0 400 46" preserveAspectRatio="none" aria-hidden="true">
      <path d={cable} fill="none" stroke="#2f5a34" strokeWidth="2" strokeLinejoin="round" />
      {focos.map((f, i) => (
        <g key={i} transform={`translate(${f.x} ${f.y - 6})`}>
          <rect x="-2.2" y="0" width="4.4" height="4" rx="1" fill="#6b6b6b" />
          <ellipse className="foco" cx="0" cy="9" rx="4" ry="6" fill={f.c} style={{ animationDelay: `${f.d}s`, color: f.c }} />
        </g>
      ))}
    </svg>
  );
}

/** Esferas que se balancean colgadas de hilos, a los costados de la portada. */
export function Esferas() {
  const esferas = [
    { lado: "izq", pos: 4, largo: 34, color: "#d8b26a", tam: 30, d: 0 },
    { lado: "izq", pos: 16, largo: 70, color: "#c0392b", tam: 24, d: 0.6 },
    { lado: "der", pos: 4, largo: 52, color: "#2e8b57", tam: 28, d: 0.3 },
    { lado: "der", pos: 17, largo: 24, color: "#8b6cd6", tam: 22, d: 0.9 },
  ];
  return (
    <div className="esferas" aria-hidden="true">
      {esferas.map((e, i) => (
        <div key={i} className="colgante" style={{ [e.lado === "izq" ? "left" : "right"]: `${e.pos}%`, animationDelay: `${-e.d * 3}s` }}>
          <span className="hilo" style={{ height: e.largo }} />
          <svg width={e.tam} height={e.tam + 6} viewBox="0 0 30 36">
            <rect x="11" y="0" width="8" height="6" rx="1.5" fill="#b8a27a" />
            <circle cx="15" cy="20" r="14" fill={e.color} />
            <ellipse cx="10" cy="14" rx="4" ry="2.6" fill="#fff" opacity=".45" transform="rotate(-30 10 14)" />
            <path d="M3 22c6 3 18 3 24 0" stroke="#fff" strokeOpacity=".35" strokeWidth="1.6" fill="none" />
          </svg>
        </div>
      ))}
    </div>
  );
}

/** Gorro de Papá Noel que se mece sobre la cabeza del koala. */
export function Gorro() {
  // Borde de piel: círculos que se superponen para que se vea esponjoso.
  const piel = [[22, 118, 15], [40, 121, 16], [60, 123, 16], [80, 123, 16], [100, 121, 16], [119, 117, 15], [136, 111, 13],
    [30, 108, 12], [52, 111, 13], [74, 112, 13], [96, 110, 13], [116, 106, 12]];
  const pompon = [[172, 96, 14], [162, 88, 9], [182, 88, 9], [184, 104, 9], [164, 106, 9], [173, 84, 8]];
  return (
    <svg className="gorro" viewBox="0 0 200 150" aria-hidden="true">
      <defs>
        <linearGradient id="gRojo" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ff5a4e" /><stop offset=".55" stopColor="#d7261e" /><stop offset="1" stopColor="#8f1310" />
        </linearGradient>
        <radialGradient id="gPiel" cx=".4" cy=".35" r=".7">
          <stop offset="0" stopColor="#ffffff" /><stop offset=".7" stopColor="#f1eef4" /><stop offset="1" stopColor="#cfc8d8" />
        </radialGradient>
      </defs>
      {/* cuerpo del gorro, caído hacia la derecha */}
      <path d="M14 112 C 22 64, 58 22, 106 14 C 140 9, 168 26, 176 58 C 179 72, 177 84, 172 94 C 166 78, 156 64, 140 58 C 132 76, 134 96, 140 110 Z" fill="url(#gRojo)" />
      {/* pliegue y brillo */}
      <path d="M140 58 C 150 46, 166 50, 172 94 C 164 74, 154 62, 140 58 Z" fill="#7d0f0c" opacity=".55" />
      <path d="M38 96 C 48 62, 74 36, 108 28" stroke="#ff9a8c" strokeWidth="7" strokeLinecap="round" fill="none" opacity=".35" />
      {/* borde de piel */}
      <g fill="url(#gPiel)">{piel.map(([x, y, r], i) => <circle key={i} cx={x} cy={y} r={r} />)}</g>
      <path d="M14 124 C 50 134, 100 132, 140 116" stroke="#b9b0c6" strokeWidth="3" fill="none" opacity=".5" />
      {/* pompón */}
      <g fill="url(#gPiel)">{pompon.map(([x, y, r], i) => <circle key={i} cx={x} cy={y} r={r} />)}</g>
    </svg>
  );
}
