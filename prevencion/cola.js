/* Prevención MINSPA · app de terreno
 * Guardado en el teléfono (IndexedDB) y cola de papeles diarios.
 * Lo usan la página y el service worker: si no hay señal, los papeles quedan aquí y se envían solos al volver. */
var PREV_API = 'https://script.google.com/macros/s/AKfycbzmOaIqR4mW1pSn2uXWfh4ZyOPqNzk3BKD5iCxdG3QBAmSk185-D_B3xkZetZYRlbKA/exec';
var PREV_DB = null;

function prevDB() {
  if (!PREV_DB) PREV_DB = new Promise(function (res, rej) {
    var r = indexedDB.open('prevencion-app', 1);
    r.onupgradeneeded = function () {
      var db = r.result;
      db.createObjectStore('kv');
      db.createObjectStore('carpetas', { keyPath: 'id' }).createIndex('owner', 'owner');
      db.createObjectStore('archivos', { keyPath: 'id' }).createIndex('carpeta', 'carpeta');
      db.createObjectStore('cola', { keyPath: 'uid' }).createIndex('owner', 'owner');
    };
    r.onsuccess = function () { res(r.result); };
    r.onerror = function () { PREV_DB = null; rej(r.error); };
  });
  return PREV_DB;
}
function idbReq(r) { return new Promise(function (res, rej) { r.onsuccess = function () { res(r.result); }; r.onerror = function () { rej(r.error); }; }); }
function idbFin(t) { return new Promise(function (res, rej) { t.oncomplete = function () { res(); }; t.onerror = function () { rej(t.error); }; t.onabort = function () { rej(t.error || new Error('No se pudo guardar en el teléfono.')); }; }); }
async function dbGet(store, key) { var db = await prevDB(); return idbReq(db.transaction(store).objectStore(store).get(key)); }
async function dbAll(store) { var db = await prevDB(); return idbReq(db.transaction(store).objectStore(store).getAll()); }
async function dbIndex(store, index, val) { var db = await prevDB(); return idbReq(db.transaction(store).objectStore(store).index(index).getAll(val)); }
async function dbPut(store, val, key) { var db = await prevDB(), t = db.transaction(store, 'readwrite'); if (key === undefined) t.objectStore(store).put(val); else t.objectStore(store).put(val, key); return idbFin(t); }
async function dbDel(store, key) { var db = await prevDB(), t = db.transaction(store, 'readwrite'); t.objectStore(store).delete(key); return idbFin(t); }

async function b64DeBlob(blob) {
  var u = new Uint8Array(await blob.arrayBuffer()), s = '';
  for (var i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000));
  return btoa(s);
}
async function prevPost(a, p, t, ms) {
  var ctl = typeof AbortController === 'function' ? new AbortController() : null, tm = ctl ? setTimeout(function () { ctl.abort(); }, ms || 120000) : 0;
  try {
    var r = await fetch(PREV_API, { method: 'POST', body: JSON.stringify({ a: a, p: p || {}, t: t || '' }), cache: 'no-store', signal: ctl ? ctl.signal : undefined });
    var j; try { j = await r.json(); } catch (e) { var x = new Error('La página central no respondió como se esperaba.'); x.red = 1; throw x; }
    if (j && j.err) { var y = new Error(j.err); y.srv = 1; throw y; }
    return j.ok;
  } catch (e) {
    if (!e.srv) { e.red = 1; if (e.name === 'AbortError') e.message = 'La página central tardó demasiado en responder.'; }
    throw e;
  } finally { clearTimeout(tm); }
}

/* ¿Hay internet? Pregunta por un archivo propio de la app (pesa menos de 1 KB y no pasa por la copia guardada). */
async function prevHayInternet() {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return false;
  var ctl = typeof AbortController === 'function' ? new AbortController() : null, tm = ctl ? setTimeout(function () { ctl.abort(); }, 8000) : 0;
  try {
    var r = await fetch(new URL('manifest.webmanifest', self.location.href).href.split('?')[0] + '?ping=' + Date.now(), { method: 'HEAD', cache: 'no-store', signal: ctl ? ctl.signal : undefined });
    return !!r && r.status > 0 && r.status < 500;
  } catch (e) { return false; } finally { clearTimeout(tm); }
}
/* ¿Responde la página central? Una llamada mínima (unos 100 bytes), para no gastar datos subiendo un archivo
 * completo cuando la central está cerrada o no hay conexión de verdad. */
async function prevCentralViva() {
  try { await prevPost('app_ping', {}, '', 20000); return true; }
  catch (e) { return !e.red; }      /* si contestó, aunque sea con un error, está viva */
}
/* Errores pasajeros de la página central (muchos envíos a la vez, servicio ocupado): se reintenta solo, no se bloquea el papel. */
function prevPasajero(msg) { return /bloqueo|lock|simult|too many|demasiadas solicitudes|service invoked|timed? ?out|tiempo de espera|internal|interno|no disponible|unavailable|try again|int[eé]ntalo de nuevo|exceeded maximum execution|tiempo m[aá]ximo/i.test(String(msg || '')); }
/* Pausa entre intentos cuando no se pudo enviar: 30 s, 1 min, 2 min… hasta 15 min. Un toque de la persona la salta. */
async function prevPausa(fallo) {
  var p = (await dbGet('kv', 'envio:pausa').catch(function () { return null; })) || { n: 0, hasta: 0 };
  if (fallo === undefined) return p;
  if (!fallo) { if (p.n) await dbDel('kv', 'envio:pausa').catch(function () { }); return { n: 0, hasta: 0 }; }
  p.n = Math.min((p.n || 0) + 1, 8); p.hasta = Date.now() + Math.min(900000, 30000 * Math.pow(2, p.n - 1));
  await dbPut('kv', p, 'envio:pausa').catch(function () { }); return p;
}

/* Envía todo lo pendiente (de cualquier persona que haya usado este teléfono, cada uno con su propia llave).
 * Devuelve { enviados, pendientes, red } — red = se cortó por falta de conexión. */
async function prevEnviarCola(aviso, forzar) {
  var correr = async function () {
    var items = (await dbAll('cola')).sort(function (a, b) { return a.creado - b.creado; }), out = { enviados: 0, pendientes: 0, red: false, central: false };
    var listos = items.filter(function (x) { return !x.bloqueado; });
    if (!listos.length) { out.pendientes = items.length; return out; }
    /* antes de subir archivos: respetar la pausa y comprobar con una llamada mínima que la central responde */
    if (!forzar && Date.now() < (await prevPausa()).hasta) { out.pendientes = items.length; out.red = true; out.enPausa = true; return out; }
    if (!(await prevCentralViva())) {
      out.pendientes = items.length; out.red = true; out.central = await prevHayInternet();   /* hay internet pero la central no responde: está cerrada o caída */
      await prevPausa(true); return out;
    }
    for (var i = 0; i < items.length; i++) {
      var it = items[i];
      if (it.bloqueado) { out.pendientes++; continue; }       /* la página central lo rechazó: espera que la persona lo revise */
      if (out.red) { out.pendientes++; continue; }
      it.estado = 'enviando'; it.error = ''; await dbPut('cola', it); if (aviso) aviso();
      try {
        var r = await prevPost('app_diario_subir', { tipo: it.tipo, fecha: it.fecha, detalle: it.detalle, uid: it.uid, file: { b64: await b64DeBlob(it.blob) } }, it.t, 180000);
        await dbDel('cola', it.uid); out.enviados++;
        var k = 'mios:' + it.owner, mios = (await dbGet('kv', k)) || { lista: [] };
        mios.lista = [{ id: r.id, fecha: r.fecha, tipo: r.tipo, detalle: it.detalle, mime: it.mime, tam: it.blob.size, creado: '', uid: it.uid }].concat((mios.lista || []).filter(function (x) { return x.id !== r.id; }));
        await dbPut('kv', mios, k);
      } catch (e) {
        if (e.red) { it.estado = 'espera'; it.error = ''; out.red = true; out.pendientes++; }
        else if (prevPasajero(e.message) && (it.intentos || 0) < 12) { it.estado = 'espera'; it.error = ''; out.ocupada = true; out.pendientes++; }   /* la central está ocupada: se reintenta solo */
        else { it.estado = 'error'; it.bloqueado = 1; it.sesion = e.message === 'SESION' ? 1 : 0; it.error = e.message === 'SESION' ? 'Tu sesión ya no es válida. Entra de nuevo y vuelve a intentar.' : e.message; out.pendientes++; }
        it.intentos = (it.intentos || 0) + 1; await dbPut('cola', it);
      }
      if (aviso) aviso();
    }
    await prevPausa(out.red || out.ocupada ? true : false);
    return out;
  };
  /* que la página y el service worker no envíen lo mismo a la vez */
  if (typeof navigator !== 'undefined' && navigator.locks && navigator.locks.request) {
    return navigator.locks.request('prev-envio', { ifAvailable: true }, function (lock) { return lock ? correr() : { enviados: 0, pendientes: -1, red: false, ocupado: true }; });
  }
  return correr();
}
