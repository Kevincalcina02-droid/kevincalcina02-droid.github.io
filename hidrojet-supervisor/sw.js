// Service worker · Supervisor · Informes Hidrojet
// Guarda la app en el teléfono para que abra sin internet y envía los informes pendientes cuando vuelve la señal.
const CACHE = 'hidrojet-supervisor-v1';
const API_URL = 'https://script.google.com/macros/s/AKfycbxT3gVLzIXXOXQrscXlqaKIfYI1-fQ7AL6qT_p8PxvvUo4llPLud5rSsm2tJpx40ANC/exec';
const ASSETS = ['./', './index.html', './manifest.webmanifest', './icon-192.png', './icon-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

// Archivos de la app: primero la red (para recibir actualizaciones) y si no hay señal, la copia guardada.
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  e.respondWith(
    fetch(req).then(res => {
      const copy = res.clone();
      caches.open(CACHE).then(c => c.put(req, copy)).catch(() => {});
      return res;
    }).catch(() => caches.match(req).then(r => r || caches.match('./index.html')))
  );
});

// Envío en segundo plano (Android/Chrome): manda la cola guardada en el teléfono.
self.addEventListener('sync', e => { if (e.tag === 'hj-sync') e.waitUntil(flushQueue()); });

function idb() {
  return new Promise((res, rej) => {
    const r = indexedDB.open('mi_hj_srv', 1);
    r.onupgradeneeded = () => { const d = r.result; d.createObjectStore('kv'); d.createObjectStore('queue', { keyPath: 'id' }); };
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
}
function all(db) { return new Promise((res, rej) => { const q = db.transaction('queue', 'readonly').objectStore('queue').getAll(); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); }); }
function del(db, id) { return new Promise(res => { const q = db.transaction('queue', 'readwrite').objectStore('queue').delete(id); q.onsuccess = q.onerror = () => res(); }); }

async function flushQueue() {
  const db = await idb();
  const items = await all(db);
  let sent = 0;
  for (const it of items) {
    try {
      const r = await fetch(API_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ fn: 'saveReport', args: [it.payload] }), redirect: 'follow' });
      const j = await r.json();
      if (j.ok || String(j.error || '').indexOf('ERR:') >= 0) { await del(db, it.id); sent++; }
    } catch (err) { throw err; } // sin señal: el navegador reintentará más tarde
  }
  if (sent) (await self.clients.matchAll()).forEach(c => c.postMessage('hj-synced'));
}
