// Service worker: cachea el shell estático para que la PWA abra rápido.
// Estáticos: RED PRIMERO (siempre lo más nuevo) con caché de respaldo para offline.
// Las llamadas a /api y /auth siempre van a la red (datos frescos).
const CACHE = 'sobras-v2';
const SHELL = [
  '/css/style.css', '/css/funcional.css', '/js/common.js', '/js/registro-trabajos.js', '/js/mobile.js',
  '/js/desktop.js', '/js/desktop-colores.js', '/js/desktop-proyectos.js',
  '/js/login.js', '/manifest.webmanifest',
  '/img/icon-192.png', '/img/icon-512.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) =>
    Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  // Datos y navegación: red directa.
  if (url.pathname.startsWith('/api') || url.pathname.startsWith('/auth') ||
      url.pathname === '/' || url.pathname === '/login') return;
  // Estáticos: red primero; si falla (offline), caché.
  e.respondWith(
    fetch(e.request)
      .then((r) => {
        const copia = r.clone();
        caches.open(CACHE).then((c) => c.put(e.request, copia));
        return r;
      })
      .catch(() => caches.match(e.request))
  );
});
