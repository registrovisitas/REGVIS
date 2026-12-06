const CACHE_NAME = 'registro-visitas-v17';
const ARCHIVOS = [
  './',
  './index.html',
  './styles.css',
  './config.js',
  './app.js',
  './db.js',
  './manifest.json',
  // Librerías externas
  'https://cdn.jsdelivr.net/npm/chart.js@4.4.1/dist/chart.umd.min.js',
  'https://cdn.jsdelivr.net/npm/flatpickr/dist/flatpickr.min.css',
  'https://cdn.jsdelivr.net/npm/flatpickr/dist/themes/dark.css',
  'https://cdn.jsdelivr.net/npm/flatpickr/dist/flatpickr.min.js',
  'https://cdn.jsdelivr.net/npm/flatpickr/dist/l10n/es.js',
  // Fuentes IBM Plex
  'https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500;600&family=IBM+Plex+Sans:wght@400;500;600;700&display=swap'
];

self.addEventListener('install', (evento) => {
  self.skipWaiting();
  evento.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(ARCHIVOS).catch((err) => {
        console.warn('No se pudieron cachear todos los archivos:', err);
      });
    })
  );
});

self.addEventListener('activate', (evento) => {
  evento.waitUntil(
    caches.keys().then((nombres) =>
      Promise.all(
        nombres.filter((n) => n !== CACHE_NAME).map((n) => caches.delete(n))
      )
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (evento) => {
  // No interceptar peticiones al servidor de Apps Script (siempre van a la red)
  if (evento.request.url.includes('script.google.com')) {
    return;
  }

  evento.respondWith(
    caches.match(evento.request).then((respuesta) => {
      if (respuesta) return respuesta;

      return fetch(evento.request).then((respuestaRed) => {
        // Cachear dinámicamente fuentes de Google (woff2)
        if (
          evento.request.url.includes('fonts.gstatic.com') ||
          evento.request.url.includes('fonts.googleapis.com')
        ) {
          const copia = respuestaRed.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(evento.request, copia));
        }
        return respuestaRed;
      }).catch(() => {
        // Si falla la red y no está en caché, devolver lo que haya
        return caches.match('./index.html');
      });
    })
  );
});
