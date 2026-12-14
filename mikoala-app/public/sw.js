/* Mikoala: permite instalar la app y abrirla rápido aunque la señal sea mala. */
const CACHE = "mikoala-v1";
const BASE = ["./", "./index.html", "./manifest.webmanifest", "./img/logo.webp", "./img/icon-192.png", "./img/icon-512.png"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(BASE)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", (e) => {
  const r = e.request, url = new URL(r.url);
  if (r.method !== "GET") return;                      // las reservas siempre van a internet
  if (url.origin !== location.origin && !/fonts\.(googleapis|gstatic)\.com$/.test(url.hostname)) return;
  if (r.mode === "navigate") {
    // La página: primero internet (para tener siempre la última versión), si no hay señal, la guardada.
    e.respondWith(fetch(r).then((res) => { const c = res.clone(); caches.open(CACHE).then((x) => x.put("./index.html", c)); return res; })
      .catch(() => caches.match("./index.html")));
    return;
  }
  // Archivos (diseño, código, imágenes, letras): primero lo guardado, así abre al instante.
  e.respondWith(caches.match(r).then((hit) => hit || fetch(r).then((res) => {
    if (res.ok || res.type === "opaque") { const c = res.clone(); caches.open(CACHE).then((x) => x.put(r, c)); }
    return res;
  })));
});
