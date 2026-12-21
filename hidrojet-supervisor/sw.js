/* Service worker · Supervisor · Informes Hidrojet
   - Guarda la app en el teléfono para que abra al instante, con o sin señal.
   - Envía en segundo plano (Android) los informes que quedaron pendientes. */
const PREFIX = 'hidrojet-supervisor-v', CACHE = PREFIX + '3', API_URL = 'https://script.google.com/macros/s/AKfycbxT3gVLzIXXOXQrscXlqaKIfYI1-fQ7AL6qT_p8PxvvUo4llPLud5rSsm2tJpx40ANC/exec';
const ASSETS = ['./', './index.html', './manifest.webmanifest', './icon-192.png', './icon-512.png'];

self.addEventListener('install', e => {
  // 'reload': se pide al servidor, sin usar la copia intermedia del navegador (que puede ser la versión anterior)
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

// Solo se borran las copias antiguas de ESTA app. En el mismo sitio viven otras apps
// (Bloc de notas, Prevención, Entrega de EPP, la otra app Hidrojet) con sus propias copias.
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.indexOf(PREFIX) === 0 && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

function avisar(msg) { return self.clients.matchAll({ includeUncontrolled: true }).then(cs => cs.forEach(c => c.postMessage(msg))); }

// Archivos de la app: se responde al instante con la copia guardada y, si hay señal,
// se descarga la versión nueva para la próxima vez que se abra.
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  const pagina = req.mode === 'navigate';
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const clave = pagina ? './index.html' : req;
    const copia = await cache.match(clave, { ignoreSearch: true });
    const red = fetch(pagina ? new Request(req.url, { cache: 'no-cache' }) : req).then(async res => {
      if (res.ok) {
        const a = copia && copia.headers.get('etag'), b = res.headers.get('etag');
        await cache.put(clave, res.clone());
        if (pagina && a && b && a !== b) avisar({ type: 'hj-update' });
      }
      return res;
    });
    if (copia) { e.waitUntil(red.catch(() => { })); return copia; }
    return red.catch(() => cache.match('./index.html'));
  })());
});

/* ---------- Envío en segundo plano ----------
   Misma lógica que la app: fotos y firmas de a una, después el registro. Usa el mismo
   candado ('hj-flush') que la app para que nunca envíen lo mismo las dos a la vez. */
const FOTO_KEYS = ['cam.fotos', 'hj.fotos', 'fotos'], SIG_KEYS = ['sigOp', 'sigSup', 'sigMant'];
const getP = (o, p) => p.split('.').reduce((a, k) => a == null ? undefined : a[k], o);
function strHash(s) { let h = 5381; for (let i = 0; i < s.length; i += 5) h = ((h << 5) + h + s.charCodeAt(i)) | 0; return (h >>> 0).toString(36) + s.length.toString(36); }

self.addEventListener('sync', e => { if (e.tag === 'hj-sync') e.waitUntil(flushQueue()); });
self.addEventListener('message', e => { if (e.data === 'hj-flush') e.waitUntil(flushQueue().catch(() => { })); });

function idb() {
  return new Promise((res, rej) => {
    const r = indexedDB.open('mi_hj_srv', 1);
    r.onupgradeneeded = () => { const d = r.result; d.createObjectStore('kv'); d.createObjectStore('queue', { keyPath: 'id' }); };
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
}
const pide = q => new Promise((res, rej) => { q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); });
const cola = (db, modo) => db.transaction('queue', modo).objectStore('queue');

async function api(fn, args) {
  const r = await fetch(API_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ fn, args }), redirect: 'follow' });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  const j = await r.json();
  if (!j.ok) { const err = new Error(j.error || 'error'); err.rechazo = /ERR:/.test(String(j.error)); throw err; }
  return j.data;
}
async function avance(db, it) { const cur = await pide(cola(db, 'readonly').get(it.id)); if (cur && cur.ts === it.ts) await pide(cola(db, 'readwrite').put(it)); }
async function enviar(db, it) {
  if (it.fn) return api(it.fn, it.args || []);
  const p = it.payload;
  // Pendientes de la versión anterior: se fija el nombre de cada foto antes de subir, para que un reintento no la duplique.
  let sinNombre = false, n = 0;
  FOTO_KEYS.forEach(k => (getP(p, k) || []).forEach(f => { if (!f.id && f.data && !f.cid) { f.cid = 'r' + Date.now().toString(36) + (n++).toString(36) + Math.random().toString(36).slice(2, 6); sinNombre = true; } }));
  if (sinNombre) await avance(db, it);
  for (const k of FOTO_KEYS) for (const f of (getP(p, k) || [])) {
    if (f.id || !f.data) continue;
    f.id = await api('saveFile', [p.equipo, p.folio + '_' + f.cid + '.jpg', f.data]); delete f.data; await avance(db, it);
  }
  for (const k of SIG_KEYS) {
    if (!p[k] || p[k + 'Id']) continue;
    p[k + 'Id'] = await api('saveFile', [p.equipo, p.folio + '_firma_' + k + '_' + ((it.sig && it.sig[k]) || strHash(p[k])) + '.png', p[k]]); delete p[k]; await avance(db, it);
  }
  return api('saveReport', [p]);
}
async function vaciar() {
  const db = await idb();
  const items = (await pide(cola(db, 'readonly').getAll())).sort((a, b) => a.ts - b.ts), hechos = [];
  for (const q0 of items) {
    const it = await pide(cola(db, 'readonly').get(q0.id));
    if (!it) continue;                                   // lo envió la app mientras tanto
    try {
      const res = await enviar(db, it);
      const cur = await pide(cola(db, 'readonly').get(it.id));
      if (cur && cur.ts === it.ts) await pide(cola(db, 'readwrite').delete(it.id));
      if (!it.fn) hechos.push({ it, res });
    } catch (err) {
      if (err.rechazo) continue;                         // rechazado por el servidor: lo resuelve la app, a la vista de la persona
      throw err;                                         // sin señal: el teléfono reintenta más tarde
    } finally { if (hechos.length) await avisar({ type: 'hj-synced', done: hechos.splice(0) }); }
  }
}
function flushQueue() { return (self.navigator && navigator.locks && navigator.locks.request) ? navigator.locks.request('hj-flush', vaciar) : vaciar(); }
