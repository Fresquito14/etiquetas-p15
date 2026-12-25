// Caché para que la app abra al instante y funcione sin cobertura (salvo hablar con Claude).
// Sube VERSION cada vez que publiques cambios.
const VERSION = "v4";
const CACHE = `etiquetas-${VERSION}`;
const ARCHIVOS = [
  "./", "index.html", "estilo.css", "manifest.webmanifest",
  "js/app.js", "js/claude.js", "js/config.js", "js/caducidad.js", "js/plantillas.js",
  "js/plantillas_base.js", "js/iconos_red.js", "js/selector_iconos.js", "js/galeria.js", "js/historial.js", "js/render.js", "js/raster.js", "js/printer.js",
  "data/caducidades.json", "data/iconos.json", "vendor/anthropic-sdk-1.21.0.js",
  "icons/icono-192.png", "icons/icono-512.png",
  "fonts/BarlowCondensed-Bold.ttf", "fonts/BarlowCondensed-SemiBold.ttf",
  "fonts/BarlowSemiCondensed-Bold.ttf", "fonts/BarlowSemiCondensed-SemiBold.ttf",
  "fonts/Barlow-SemiBold.ttf", "fonts/Oswald.ttf", "fonts/BebasNeue-Regular.ttf",
  "fonts/Fredoka.ttf", "fonts/Anton-Regular.ttf", "fonts/Pacifico-Regular.ttf",
  "fonts/Lobster-Regular.ttf", "fonts/MountainsofChristmas-Bold.ttf",
];

self.addEventListener("install", (ev) => {
  ev.waitUntil(caches.open(CACHE).then((c) => c.addAll(ARCHIVOS)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (ev) => {
  ev.waitUntil(caches.keys()
    .then((claves) => Promise.all(claves.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener("fetch", (ev) => {
  const url = new URL(ev.request.url);
  if (ev.request.method !== "GET" || url.hostname === "api.anthropic.com") return;
  // Archivos propios: primero la red (para coger cambios); sin conexión, la caché.
  if (url.origin === location.origin) {
    ev.respondWith(fetch(ev.request).then((r) => {
      if (r.ok) {
        const copia = r.clone();
        caches.open(CACHE).then((c) => c.put(ev.request, copia));
      }
      return r;
    }).catch(() => caches.match(ev.request)));
  }
});
