/* Prevención MINSPA · app de terreno: abre sin internet y envía los papeles pendientes al volver la señal. */
importScripts('cola.js');
var V = 'prev-app-v6';
var SHELL = ['./', 'index.html', 'app.js', 'cola.js', 'manifest.webmanifest', 'logo.png', 'icon-192.png', 'icon-512.png', 'icon-maskable.png',
  'vendor/jszip.min.js', 'vendor/docx-preview.min.js', 'vendor/jspdf.umd.min.js', 'vendor/pdf.min.js', 'vendor/pdf.worker.min.js'];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(V).then(function (c) { return c.addAll(SHELL); }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (e) {
  var primera = false;
  e.waitUntil(caches.keys().then(function (ks) {
    primera = ks.indexOf('prev-marca') < 0;
    return Promise.all(ks.filter(function (k) { return k.indexOf('prev-app-') === 0 && k !== V; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }).then(function () {
    /* Sólo la primera vez en este teléfono: si la ventana de Prevención la abrió por error el Bloc de notas antiguo
       (que vive en la raíz del sitio), se recarga una vez para que se vea Prevención. Nunca más después (marca 'prev-marca'). */
    if (!primera) return;
    return caches.open('prev-marca').then(function () {
      return self.clients.matchAll({ type: 'window' }).then(function (cs) {
        cs.forEach(function (c) { try { if (c.navigate) c.navigate(c.url).catch(function () { }); } catch (x) { } });
      });
    });
  }));
});
function guarda(req, r) { if (r && r.ok && !r.redirected) { var c = r.clone(); caches.open(V).then(function (x) { return x.put(req, c); }).catch(function () { }); } return r; }
self.addEventListener('fetch', function (e) {
  var r = e.request; if (r.method !== 'GET') return;
  var u = new URL(r.url); if (u.origin !== location.origin) return;
  var esApp = r.mode === 'navigate' || /\/(index\.html|app\.js|cola\.js|manifest\.webmanifest)$/.test(u.pathname);
  if (esApp) {
    /* la app: primero la versión nueva si hay señal (máx. 4 s); si no, la guardada */
    var clave = r.mode === 'navigate' ? 'index.html' : r;
    e.respondWith(new Promise(function (res) {
      var listo = false, cache = caches.match(clave, { ignoreSearch: true });
      /* Solo vale como versión nueva una respuesta buena y de este mismo sitio. Una página de error del servidor o el
         portal de una red wifi (que redirige a su propia página) no se guardan ni reemplazan a la app guardada. */
      var buena = function (n) { return !!n && n.ok && !n.redirected && n.type !== 'opaqueredirect' && (!n.url || new URL(n.url).origin === location.origin); };
      var red = fetch(r, { cache: 'no-store' }).then(function (n) { if (buena(n)) guarda(clave, n.clone()); return n; });
      var t = setTimeout(function () { cache.then(function (c) { if (c && !listo) { listo = true; res(c); } }); }, 4000);
      red.then(function (n) {
        if (listo) return;
        if (buena(n)) { listo = true; clearTimeout(t); res(n); return; }
        cache.then(function (c) { if (!listo) { listo = true; clearTimeout(t); res(c || n); } });   /* respuesta mala: mejor la app guardada, si hay */
      }).catch(function () { cache.then(function (c) { if (!listo) { listo = true; clearTimeout(t); res(c || Response.error()); } }); });
    }));
    return;
  }
  e.respondWith(caches.match(r, { ignoreSearch: true }).then(function (c) { return c || fetch(r).then(function (n) { return guarda(r, n); }); }));
});
/* Android/Chrome: envía la cola aunque la app esté cerrada, cuando vuelve la conexión */
self.addEventListener('sync', function (e) {
  if (e.tag !== 'prev-envio') return;
  e.waitUntil(prevEnviarCola().then(function (r) {
    if (r.red) throw new Error('sin conexión: se reintenta');
    return self.clients.matchAll().then(function (cs) { cs.forEach(function (c) { c.postMessage({ tipo: 'cola' }); }); });
  }));
});
