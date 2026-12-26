// Caché para que la app abra al instante y funcione sin cobertura (salvo hablar con Claude).
// VERSION y los ?v= los pone scripts/version_web.py al publicar.
const VERSION = "v12";
const CACHE = `etiquetas-${VERSION}`;
const ARCHIVOS = [
  "./", "index.html", "estilo.css?v=12", "manifest.webmanifest?v=12",
  "js/app.js?v=12", "js/claude.js?v=12", "js/config.js?v=12", "js/caducidad.js?v=12", "js/plantillas.js?v=12",
  "js/plantillas_base.js?v=12", "js/iconos_red.js?v=12", "js/selector_iconos.js?v=12", "js/galeria.js?v=12", "js/historial.js?v=12", "js/render.js?v=12", "js/raster.js?v=12", "js/printer.js?v=12",
  "data/caducidades.json?v=12", "data/iconos.json?v=12", "vendor/anthropic-sdk-1.21.0.js",
  "icons/icono-192.png", "icons/icono-512.png",
  "fonts/BarlowCondensed-Bold.ttf", "fonts/BarlowCondensed-SemiBold.ttf",
  "fonts/BarlowSemiCondensed-Bold.ttf", "fonts/BarlowSemiCondensed-SemiBold.ttf",
  "fonts/Barlow-SemiBold.ttf", "fonts/Oswald.ttf", "fonts/BebasNeue-Regular.ttf",
  "fonts/Fredoka.ttf", "fonts/Anton-Regular.ttf", "fonts/Pacifico-Regular.ttf",
  "fonts/Lobster-Regular.ttf", "fonts/MountainsofChristmas-Bold.ttf",
  "fonts/AlfaSlabOne-Regular.ttf", "fonts/Bangers-Regular.ttf", "fonts/Bungee-Regular.ttf",
  "fonts/PermanentMarker-Regular.ttf", "fonts/KaushanScript-Regular.ttf", "fonts/CourierPrime-Bold.ttf",
  "fonts/Creepster-Regular.ttf", "fonts/Jost.ttf",
];

self.addEventListener("install", (ev) => {
  ev.waitUntil(caches.open(CACHE).then((c) => c.addAll(ARCHIVOS.map((a) => new Request(a, { cache: "reload" })))).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (ev) => {
  ev.waitUntil(caches.keys()
    .then((claves) => Promise.all(claves.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener("fetch", (ev) => {
  const url = new URL(ev.request.url);
  if (ev.request.method !== "GET" || url.hostname === "api.anthropic.com") return;
  // Las letras y el SDK no cambian dentro de una versión: directos de la caché, para abrir antes.
  if (url.origin === location.origin && /\/(fonts|vendor)\//.test(url.pathname)) {
    ev.respondWith(caches.match(ev.request).then((r) => r || fetch(ev.request)));
    return;
  }
  // Archivos propios: primero la red (para coger cambios); sin conexión, la caché.
  if (url.searchParams.has("t")) return; // comprobación de versión: siempre a la red
  if (url.origin === location.origin) {
    ev.respondWith(fetch(ev.request).then((r) => {
      if (r.ok) {
        const copia = r.clone();
        caches.open(CACHE).then((c) => c.put(ev.request, copia));
      }
      return r;
    }).catch(async () => (await caches.match(ev.request)) || (ev.request.mode === "navigate" ? caches.match("./") : Response.error())));
  }
});
