// Curvas de nivel procedurales (ruido + marching squares) para el fondo topográfico.
function hash(x, y, s) {
  let n = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 1442695041)) | 0;
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  n ^= n >>> 16;
  return (n >>> 0) / 4294967296;
}
function vnoise(x, y, s) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash(xi, yi, s), b = hash(xi + 1, yi, s), c = hash(xi, yi + 1, s), d = hash(xi + 1, yi + 1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
function fbm(x, y, s) {
  let t = 0, amp = 0.5, f = 1;
  for (let o = 0; o < 4; o++) { t += amp * vnoise(x * f, y * f, s + o * 17); f *= 2; amp *= 0.5; }
  return t;
}
const TABLE = [[], [[3, 2]], [[2, 1]], [[3, 1]], [[0, 1]], [[3, 0], [2, 1]], [[0, 2]], [[3, 0]], [[3, 0]], [[0, 2]], [[0, 1], [3, 2]], [[0, 1]], [[3, 1]], [[2, 1]], [[3, 2]], []];

export function seedFrom(str) {
  let h = 2166136261;
  for (const ch of String(str)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return (h >>> 0) % 100000;
}

/** Devuelve un <svg> con curvas de nivel. */
export function terrainSVG(w, h, { seed = 7, cell = 8, levels = 12, scale = 0.006, accent = 6, peak = null } = {}) {
  const cols = Math.ceil(w / cell) + 1, rows = Math.ceil(h / cell) + 1;
  const f = new Float32Array(cols * rows);
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < cols; i++) {
      let v = fbm(i * cell * scale, j * cell * scale, seed);
      if (peak) {
        const dx = (i * cell - peak[0] * w) / w, dy = (j * cell - peak[1] * h) / h;
        v += 0.35 * Math.exp(-(dx * dx + dy * dy) * 9);
      }
      f[j * cols + i] = v;
    }
  let min = Infinity, max = -Infinity;
  for (const v of f) { if (v < min) min = v; if (v > max) max = v; }
  const r = (n) => Math.round(n * 10) / 10;
  let paths = '';
  for (let k = 1; k <= levels; k++) {
    const t = min + ((max - min) * k) / (levels + 1);
    let d = '';
    for (let j = 0; j < rows - 1; j++)
      for (let i = 0; i < cols - 1; i++) {
        const a = f[j * cols + i], b = f[j * cols + i + 1], c = f[(j + 1) * cols + i + 1], dd = f[(j + 1) * cols + i];
        const idx = ((a > t) << 3) | ((b > t) << 2) | ((c > t) << 1) | (dd > t);
        if (idx === 0 || idx === 15) continue;
        const x0 = i * cell, y0 = j * cell;
        const pt = (e) =>
          e === 0 ? [x0 + (cell * (t - a)) / (b - a), y0]
          : e === 1 ? [x0 + cell, y0 + (cell * (t - b)) / (c - b)]
          : e === 2 ? [x0 + (cell * (t - dd)) / (c - dd), y0 + cell]
          : [x0, y0 + (cell * (t - a)) / (dd - a)];
        for (const [e1, e2] of TABLE[idx]) {
          const p = pt(e1), q = pt(e2);
          d += `M${r(p[0])} ${r(p[1])}L${r(q[0])} ${r(q[1])}`;
        }
      }
    if (d) paths += `<path class="${k === accent ? 'tl tl--accent' : k % 4 === 0 ? 'tl tl--index' : 'tl'}" d="${d}"/>`;
  }
  return `<svg class="terrain" viewBox="0 0 ${w} ${h}" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">${paths}</svg>`;
}
