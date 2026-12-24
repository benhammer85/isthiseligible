/* Offline cache for the installed (home-screen) app. Bump VERSION when files change. */
const VERSION = 'blockface-v19';
const FILES = ['./', 'index.html', 'css/app.css', 'js/data.js', 'js/geometry.js', 'js/combo.js', 'js/extras.js', 'js/solver.js', 'js/shapes.js', 'js/groovy.js', 'fonts/archivo.woff2', 'fonts/newsreader-italic.woff2', 'js/view3d.js', 'js/app.js', 'js/modular.js', 'js/build.js', 'js/sheet.js', 'js/make.js', 'js/flow.js',
  'manifest.webmanifest', 'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png'];
self.addEventListener('install', (e) => e.waitUntil(caches.open(VERSION).then((c) => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  // network first so updates arrive, cache when offline
  e.respondWith(fetch(e.request).then((r) => { const copy = r.clone(); caches.open(VERSION).then((c) => c.put(e.request, copy)); return r; }).catch(() => caches.match(e.request)));
});
