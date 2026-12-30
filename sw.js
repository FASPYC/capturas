// ================= FASPYC CAPTURAS · sw.js =================
// Guarda la app en el móvil para que se abra y funcione SIN COBERTURA.
// Si se cambia algún archivo de la app, subir el número de VERSION para que los móviles se actualicen.
var VERSION = 'faspyc-capturas-v13';
var ARCHIVOS = [
  './',
  './index.html',
  './manifest.json',
  './datos.js',
  './qr.js',
  './pantalla.js',
  './lago.js',
  './permiso.js',
  'https://cdn.jsdelivr.net/npm/jsqr@1.4.0/dist/jsQR.js'
];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(VERSION).then(function (c) {
    return Promise.all(ARCHIVOS.map(function (a) {
      return c.add(a).catch(function () { /* si uno falla, los demás se guardan igual */ });
    }));
  }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (ks) {
    return Promise.all(ks.filter(function (k) { return k.indexOf('faspyc-director-') !== 0 && k !== VERSION; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;                       // los envíos de capturas van siempre a la red
  if (req.url.indexOf('script.google.com') >= 0) return;  // el receptor nunca se guarda
  e.respondWith(caches.open(VERSION).then(function (c) {
    return c.match(req, { ignoreSearch: true }).then(function (guardado) {
      var red = fetch(req).then(function (res) {
        if (res && (res.ok || res.type === 'opaque')) c.put(req, res.clone());
        return res;
      }).catch(function () {
        return guardado || (req.mode === 'navigate' ? c.match('./index.html') : undefined);
      });
      return guardado || red;
    });
  }));
});
