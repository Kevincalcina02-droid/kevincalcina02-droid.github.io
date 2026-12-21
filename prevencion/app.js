/* Prevención MINSPA · app de terreno (carpeta de cuadrilla y papeles diarios)
 * - Cada persona entra con su nombre y su RUT; la sesión queda en el teléfono hasta que la cierre.
 * - Solo ve lo suyo: sus carpetas guardadas, sus papeles enviados y pendientes.
 * - Las carpetas quedan guardadas en el teléfono y se abren sin señal.
 * - Los papeles diarios se guardan primero en el teléfono y se envían solos cuando hay conexión. */
'use strict';
const VER_APP = 'v6';
const S = { ses: null, tab: 'carpeta', base: null, arm: null, dia: null, red: navigator.onLine, enviando: false, guardando: false };
const $ = s => document.querySelector(s);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const hoy = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
const fF = f => { const m = String(f || '').match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? m[3] + '-' + m[2] + '-' + m[1] : String(f || ''); };
const tam = n => !n ? '' : n < 1024 * 1024 ? Math.max(1, Math.round(n / 1024)) + ' KB' : (n / 1048576).toFixed(1).replace('.', ',') + ' MB';
const TIPOS = [['ART', 'ART'], ['RIT', 'RIT'], ['CHECK', 'Check list'], ['OTRO', 'Otros']];
const tipoTxt = t => (TIPOS.find(x => x[0] === t) || [t, t])[1];
const GRUPOS = { CAPATAZ: ['👷', 'Capataz', 'Capataces'], OPERADOR: ['🚜', 'Operador', 'Operadores'], ROBOTICO: ['🤖', 'Operador robótico', 'Robóticos'] };
const corto = n => { const w = String(n || '').trim().split(/\s+/); return w.length > 2 ? w[0] + ' ' + w[w.length - 2] : w.join(' '); };
const fmtRut = r => { const m = String(r || '').match(/^(\d+)-([\dK])$/); return m ? m[1].replace(/\B(?=(\d{3})+(?!\d))/g, '.') + '-' + m[2] : r; };
const numProc = p => { const m = String(p.codigo || '').match(/(\d+)\s*$/); return m ? Number(m[1]) : 999; };
const ordenProcs = L => L.slice().sort((a, b) => numProc(a) - numProc(b) || String(a.codigo).localeCompare(String(b.codigo)));
const esProcRob = p => /ROB/i.test(p.codigo || '') || /ROBOT|RADIO ?CONTROL|CONTROL REMOTO/i.test(String(p.nombre || '').normalize('NFD').replace(/[̀-ͯ]/g, ''));
const normTxt = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const limpioN = s => String(s || '').replace(/[\\/:*?"<>|#%&{}$!'@+`=]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 90);

const bytesDeB64 = b => { const t = atob(b), u = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) u[i] = t.charCodeAt(i); return u; };
const sinEspacio = e => !!e && (e.name === 'QuotaExceededError' || /quota|storage full|no space/i.test(e.message || ''));
const enlaceOk = u => /^https?:\/\//i.test(String(u || ''));       /* solo enlaces de internet (nunca javascript: ni otros) */
const CENTRAL_TXT = 'La página central no responde en este momento (puede estar cerrada). Lo que ya está guardado en el teléfono sigue funcionando.';

function toast(m, err) { const t = $('#toast'); t.textContent = m; t.className = 'toast on' + (err ? ' err' : ''); clearTimeout(t._t); t._t = setTimeout(() => { t.className = 'toast'; }, err ? 5200 : 3200); }
function main(h) { $('#main').innerHTML = h; window.scrollTo(0, 0); }
function modal(h) { cerrarModal(); const m = document.createElement('div'); m.className = 'modal'; m.id = 'modal'; m.innerHTML = '<div class="mc">' + h + '</div>'; m.onclick = e => { if (e.target === m) cerrarModal(); }; document.body.appendChild(m); return m; }
function cerrarModal() { const m = $('#modal'); if (m) m.remove(); }

/* ---------- conexión con la página central ---------- */
/* true = en línea · false = sin señal · 'central' = hay internet pero la página central no responde (cerrada o caída) */
function marcarRed(ok) {
  S.red = ok; const r = $('#hRed'); if (!r) return;
  r.className = 'red' + (ok === true ? '' : ok === 'central' ? ' cen' : ' off');
  r.querySelector('span').textContent = ok === true ? 'En línea' : ok === 'central' ? 'Central no disponible' : 'Sin señal';
}
async function api(a, p, ms) {
  if (!navigator.onLine) { marcarRed(false); throw Object.assign(new Error('Sin señal. Intenta de nuevo cuando tengas conexión.'), { red: 1 }); }
  try { const r = await prevPost(a, p, S.ses && S.ses.t, ms); marcarRed(true); return r; }
  catch (e) {
    if (e.red) {
      /* ¿no hay internet, o hay internet y es la central la que no responde? */
      const hay = typeof prevHayInternet === 'function' ? await prevHayInternet() : false; e.central = hay ? 1 : 0; marcarRed(hay ? 'central' : false);
      if (hay) e.message = CENTRAL_TXT;
      else if (/Failed to fetch|NetworkError|Load failed/i.test(e.message)) e.message = 'No se pudo conectar. Revisa tu señal.';
    }
    if (e.message === 'SESION') { sesionTerminada(); e.message = 'Tu sesión terminó. Entra de nuevo.'; }
    throw e;
  }
}
async function cargando(btn, fn) {
  const b = typeof btn === 'string' ? $(btn) : btn, txt = b ? b.innerHTML : '';
  if (b) { b.disabled = true; b.innerHTML = '<span class="carg"></span> ' + txt; }
  try { return await fn(); } catch (e) { toast(e.message || String(e), true); return null; }
  finally { if (b && b.isConnected) { b.disabled = false; b.innerHTML = txt; } }
}

/* ---------- sesión ---------- */
function leerSesion() { try { return JSON.parse(localStorage.getItem('prev.ses') || 'null'); } catch (e) { return null; } }
function guardarSesion(s) { S.ses = s; if (s) localStorage.setItem('prev.ses', JSON.stringify(s)); else localStorage.removeItem('prev.ses'); }
function sesionTerminada() { guardarSesion(null); S.base = null; S.arm = null; vEntrar('Tu sesión ya no es válida (puede que hayas cambiado de cargo o dejado la dotación). Entra de nuevo.'); }

async function vEntrar(msg) {
  $('#hd').hidden = true; $('#nav').hidden = true;
  S.login = S.login || { g: 'CAPATAZ', t: localStorage.getItem('prev.turno') || '', q: '' };
  main(`<div class="hero centro"><img src="logo.png" alt=""><h2>Prevención · Carpeta y papeles diarios</h2><p class="muted sm" style="margin-top:-4px">Para capataces, operadores y operadores robóticos</p></div>
    ${msg ? `<div class="aviso">${esc(msg)}</div>` : ''}<div class="slotInst">${htmlInstalar()}</div>
    <div class="box"><b>¿Quién eres?</b><p class="muted sm" style="margin:2px 0 10px">Elige tu turno y tu cargo, y busca tu nombre. Después confirmas con tu RUT.</p>
      <label class="l" style="margin-top:0">Turno</label><div class="chips" id="lgT"></div>
      <label class="l">Cargo</label><div class="chips" id="lgG">${Object.keys(GRUPOS).map(g => `<button type="button" class="chip ${S.login.g === g ? 'on' : ''}" onclick="S.login.g='${g}';pintarPersonas()">${GRUPOS[g][0]} ${GRUPOS[g][2]}</button>`).join('')}</div>
      <input type="search" id="lgQ" placeholder="Busca tu nombre" value="${esc(S.login.q)}" style="margin-top:10px" oninput="S.login.q=this.value;pintarPersonas()" autocomplete="off">
      <div class="lista" id="lgL"><div class="vacio"><span class="carg"></span> Cargando nombres…</div></div></div>`);
  try { const L = await api('app_personas', {}); S.personas = L; dbPut('kv', L, 'personas').catch(() => { }); }
  catch (e) { S.personas = await dbGet('kv', 'personas').catch(() => null); if (!S.personas) { $('#lgL').innerHTML = `<div class="aviso">${esc(e.message)}${e.central ? '' : '<br>Para entrar la primera vez necesitas señal.'}</div><button class="btn sec" onclick="vEntrar()">Reintentar</button>`; return; } }
  pintarPersonas();
}
const turnoTxt = t => /^[A-Z]$/i.test(t) ? 'Turno ' + t : /TRAN?S?VERSAL/i.test(t) ? 'Transversal' : t.charAt(0).toUpperCase() + t.slice(1).toLowerCase();
function elegirTurno(t) { S.login.t = t; try { localStorage.setItem('prev.turno', t); } catch (e) { } pintarPersonas(); }
function pintarPersonas() {
  document.querySelectorAll('#lgG .chip').forEach((b, i) => b.classList.toggle('on', Object.keys(GRUPOS)[i] === S.login.g));
  const el = $('#lgL'); if (!el || !S.personas) return;
  /* turnos de la lista (A, B…); los que no tienen turno quedan en «Todos» */
  const ts = [...new Set(S.personas.map(p => p.t).filter(Boolean))].sort((a, b) => a.length - b.length || a.localeCompare(b));
  if (S.login.t && !ts.includes(S.login.t)) S.login.t = '';
  $('#lgT').innerHTML = [['', 'Todos']].concat(ts.map(t => [t, turnoTxt(t)])).map(x => `<button type="button" class="chip ${S.login.t === x[0] ? 'on' : ''}" data-t="${esc(x[0])}" onclick="elegirTurno(this.dataset.t)">${esc(x[1])}</button>`).join('');
  const q = normTxt(S.login.q), L = S.personas.filter(p => p.g === S.login.g && (!S.login.t || p.t === S.login.t) && (!q || q.split(/\s+/).every(w => normTxt(p.n).includes(w))));
  el.innerHTML = L.slice(0, 60).map(p => `<button type="button" class="it" onclick="pedirRut(${S.personas.indexOf(p)})"><span class="ic">${GRUPOS[p.g][0]}</span><span class="tx"><b>${esc(p.n)}</b>${p.t ? `<small>${esc(turnoTxt(p.t))}</small>` : ''}</span><span class="muted">›</span></button>`).join('')
    + (L.length > 60 ? `<p class="muted sm centro">${L.length - 60} más: escribe parte de tu nombre.</p>` : '') + (!L.length ? `<p class="vacio">Nadie con ese nombre en este cargo${S.login.t ? ' y turno' : ''}.</p>` : '');
}
function pedirRut(i) {
  const p = S.personas[i];
  modal(`<h3 style="margin-top:0">Hola, ${esc(corto(p.n))}</h3><p class="muted sm">Para confirmar que eres tú, escribe tu RUT. Cada ingreso queda registrado. La sesión queda abierta en este teléfono hasta que la cierres.</p>
    <label class="l">Tu RUT</label><input id="lgR" placeholder="12.345.678-9" autocomplete="off" autocapitalize="characters" enterkeyhint="go">
    <div class="fila" style="margin-top:14px"><button class="btn sec" onclick="cerrarModal()">Cancelar</button><span class="sp"></span><button class="btn" id="lgB" onclick="entrar(${i})">Entrar</button></div>`);
  const r = $('#lgR'); r.focus(); r.onkeydown = e => { if (e.key === 'Enter') entrar(i); };
}
async function entrar(i) {
  const p = S.personas[i], rut = $('#lgR').value.trim();
  if (rut.replace(/[^0-9kK]/g, '').length < 7) return toast('Escribe tu RUT completo, con dígito verificador.', true);
  const u = navigator.userAgent, equipo = /iPhone|iPad/.test(u) ? 'iPhone/iPad' : /Android/.test(u) ? 'Android' : /Windows/.test(u) ? 'PC Windows' : /Mac/.test(u) ? 'Mac' : 'Otro';
  const r = await cargando('#lgB', () => api('app_entrar', { nombre: p.n, rut: rut, equipo: equipo })); if (!r) return;
  cerrarModal(); guardarSesion({ t: r.t, yo: r.yo, razon: r.razon });
  try { for (const x of await dbIndex('cola', 'owner', r.yo.rut)) { x.t = r.t; if (x.sesion || /sesi[oó]n/i.test(x.error || '')) { x.bloqueado = 0; x.sesion = 0; x.error = ''; x.estado = 'espera'; } await dbPut('cola', x); } } catch (e) { }
  S.tab = 'carpeta'; S.base = null; S.arm = null; S.dia = null; inicio();
  toast('Bienvenido, ' + corto(r.yo.nombre));
}
function menu() {
  const y = S.ses.yo;
  modal(`<h3 style="margin-top:0">${GRUPOS[y.grupo][0]} ${esc(y.nombre)}</h3><p class="muted sm" style="margin-top:-6px">${esc(y.cargo)}${y.area ? ' · ' + esc(y.area) : ''}${y.turno ? ' · Turno ' + esc(y.turno) : ''}<br>RUT ${esc(fmtRut(y.rut))}</p>
    <p class="sm" id="mEsp"><span class="carg"></span> Calculando espacio usado…</p>
    <p class="muted sm">App ${VER_APP}. ${esc(S.ses.razon || '')}</p>
    ${!standalone() ? '<button class="btn sec" style="width:100%;margin-top:6px" onclick="cerrarModal();try{localStorage.removeItem(\'prev.inst-no\')}catch(e){};ir(\'carpeta\');setTimeout(()=>{if(DIP)instalar();else toast(\'Sigue las instrucciones del recuadro «Instala Prevención».\')},300)">📲 Instalar esta app</button>' : ''}
    ${usaOperaciones() ? '<button class="btn sec" style="width:100%;margin-top:6px" onclick="location.href=\'../index.html?app=ops\'">📝 Abrir Operaciones (Bloc de notas)</button>' : ''}
    <div class="fila" style="margin-top:12px"><button class="btn sec" onclick="location.reload()">🔄 Actualizar app</button><span class="sp"></span><button class="btn peligro" onclick="pedirSalir()">Cerrar sesión</button></div>`);
  espacioMio().then(t => { const e = $('#mEsp'); if (e) e.textContent = 'Tus carpetas guardadas en este teléfono: ' + (t ? tam(t) : 'ninguna') + '.'; });
}
/* en este teléfono también se usa la app de Operaciones (Bloc de notas): se ofrece abrirla. No se leen sus datos. */
function usaOperaciones() { try { return !!(localStorage.getItem('ro:app-cap') || localStorage.getItem('ro-tok')); } catch (e) { return false; } }
async function espacioMio() { const cs = await dbIndex('carpetas', 'owner', S.ses.yo.rut).catch(() => []); return cs.reduce((a, c) => a + (c.tam || 0), 0); }
async function pedirSalir() {
  const pend = (await dbIndex('cola', 'owner', S.ses.yo.rut).catch(() => [])).length, n = (await dbIndex('carpetas', 'owner', S.ses.yo.rut).catch(() => [])).length;
  modal(`<h3 style="margin-top:0">¿Cerrar sesión?</h3><p class="sm">Para volver a entrar tendrás que elegir tu nombre y escribir tu RUT.</p>
    ${pend ? `<div class="aviso">Tienes ${pend} papel(es) sin enviar. Se enviarán igual cuando vuelva la señal.</div>` : ''}
    ${n ? `<label class="ck"><input type="checkbox" id="sBorrar"><span class="tx">Borrar también mis ${n} carpeta(s) guardada(s) en este teléfono<small>Si no las borras, quedan ocultas y vuelven a aparecer cuando entres.</small></span></label>` : ''}
    <div class="fila" style="margin-top:14px"><button class="btn sec" onclick="cerrarModal()">Cancelar</button><span class="sp"></span><button class="btn peligro" onclick="salir()">Cerrar sesión</button></div>`);
}
async function salir() {
  if ($('#sBorrar') && $('#sBorrar').checked) { for (const c of await dbIndex('carpetas', 'owner', S.ses.yo.rut)) await borrarCarpetaDB(c); }
  cerrarModal(); guardarSesion(null); S.base = null; S.arm = null; S.dia = null; vEntrar();
}

/* ---------- inicio ---------- */
function inicio() {
  const y = S.ses.yo;
  $('#hd').hidden = false; $('#nav').hidden = false;
  $('#hNom').textContent = y.nombre; $('#hCar').textContent = GRUPOS[y.grupo][1] + (y.turno ? ' · Turno ' + y.turno : '') + (y.area ? ' · ' + y.area : '');
  $('#hMenu').onclick = menu; marcarRed(navigator.onLine);
  document.querySelectorAll('#nav button').forEach(b => { b.onclick = () => ir(b.dataset.t); });
  ir(S.tab);
  contarPendientes(); enviar(true, true);
  if (navigator.onLine) api('app_yo', {}).then(r => { if (r && r.yo) { S.ses.yo = r.yo; S.ses.razon = r.razon; guardarSesion(S.ses); $('#hNom').textContent = r.yo.nombre; } }).catch(() => { });
}
function ir(t) {
  S.tab = t; document.querySelectorAll('#nav button').forEach(b => b.classList.toggle('on', b.dataset.t === t));
  t === 'diarios' ? vDiarios() : vCarpeta();
}

/* =================== CARPETA =================== */
async function vCarpeta() {
  const y = S.ses.yo, cap = y.grupo === 'CAPATAZ';
  main(`<div class="slotInst">${htmlInstalar()}</div><h2>📂 ${cap ? 'Carpeta de cuadrilla' : 'Mi carpeta'}</h2>
    <p class="muted sm" style="margin-top:-6px">${cap ? 'Elige a tu cuadrilla y los procedimientos: se baja el procedimiento, las pruebas, las difusiones y los certificados de cada uno, y queda guardado en este teléfono.' : 'Elige los procedimientos: se baja el procedimiento, tu prueba, tu difusión y tus certificados, y queda guardado en este teléfono.'}</p>
    <button class="btn grande" onclick="nuevaCarpeta()">＋ Armar carpeta nueva</button>
    <p class="muted sm centro" id="cRedTxt" ${navigator.onLine ? 'hidden' : ''}>Para armar una carpeta nueva necesitas señal. Las guardadas se abren sin señal.</p>
    <h3>Guardadas en este teléfono</h3><div id="cLista" class="lista"><div class="vacio"><span class="carg"></span></div></div>`);
  const cs = (await dbIndex('carpetas', 'owner', y.rut).catch(() => [])).sort((a, b) => String(b.creado).localeCompare(String(a.creado)));
  $('#cLista').innerHTML = cs.length ? cs.map(c => {
    const n = c.items.filter(i => i.arch).length, err = c.items.filter(i => i.error).length, vj = c.items.filter(i => i.viejo).length;
    return `<button type="button" class="it" onclick="vVerCarpeta('${c.id}')"><span class="ic">📂</span><span class="tx"><b>${esc(c.titulo)}</b><small>${esc(c.procsTxt)}</small><small>${fF(c.creado)} ${esc(String(c.creado).slice(11, 16))} · ${n} archivo(s) · ${tam(c.tam)}${err ? ' · <span style="color:var(--warn)">⚠ ' + err + ' sin bajar</span>' : ''}${vj ? ' · <span style="color:var(--warn)">⚠ ' + vj + ' sin actualizar</span>' : ''}</small></span><span class="muted">›</span></button>`;
  }).join('') : '<div class="vacio">Todavía no tienes carpetas guardadas en este teléfono.</div>';
}

/* ----- armar ----- */
async function nuevaCarpeta() {
  if (!navigator.onLine) return toast('Necesitas señal para armar una carpeta nueva.', true);
  const y = S.ses.yo;
  main('<div class="vacio"><span class="carg"></span> Cargando procedimientos…</div>');
  try { S.base = await api('app_base', {}); dbPut('kv', S.base, 'base:' + y.rut).catch(() => { }); }
  catch (e) { S.base = await dbGet('kv', 'base:' + y.rut).catch(() => null); if (!S.base) { toast(e.message, true); return vCarpeta(); } }
  S.arm = { ruts: [], procs: [], q: '', qp: '', nota: '' };
  const q = S.base.cuadrilla;
  if (y.grupo === 'CAPATAZ' && q) {
    S.arm.ruts = (q.miembros || []).filter(r => (S.base.gente || []).some(p => p.rut === r));
    S.arm.procs = (q.procs || []).filter(id => S.base.procs.some(p => p.id === id));
    if (S.arm.ruts.length || S.arm.procs.length) S.arm.nota = 'Se cargó tu cuadrilla guardada' + (q.actualizado ? ' (' + fF(q.actualizado) + ')' : '') + '. Cambia lo que haga falta.';
  }
  vArmar();
}
const gentePor = rut => (S.base.gente || []).find(p => p.rut === rut);
function vArmar() {
  const y = S.ses.yo, cap = y.grupo === 'CAPATAZ';
  main(`<div class="fila"><button class="btn sec chico" onclick="S.arm=null;vCarpeta()">← Volver</button><span class="sp"></span></div>
    <h2>${cap ? 'Nueva carpeta de cuadrilla' : 'Nueva carpeta'}</h2>
    ${S.arm.nota ? `<div class="info">${esc(S.arm.nota)}</div>` : ''}
    <div class="box"><b>1. ${cap ? 'Personal de la cuadrilla' : 'Personal'}</b>
      <div class="lista" id="aGente"></div>
      ${cap ? `<input type="search" id="aQ" placeholder="Agregar trabajador (nombre o RUT)" style="margin-top:10px" autocomplete="off" oninput="S.arm.q=this.value;pintarBusca()">
      <div class="lista" id="aBusca"></div>
      <div class="fila" style="margin-top:8px"><button class="btn sec chico" onclick="todoTurno()">👥 Todo mi turno y área</button>${S.base.cuadrilla ? '<button class="btn sec chico" onclick="cargarGuardada()">↺ Mi cuadrilla guardada</button>' : ''}</div>
      <p class="muted sm" style="margin:8px 0 0">Los operadores robóticos también pueden ir en tu cuadrilla (por ejemplo, para aseo manual).</p>` : '<p class="muted sm" style="margin:8px 0 0">La carpeta es solo tuya: no necesitas capataz.</p>'}</div>
    <div class="box"><div class="fila"><b>2. Procedimientos que van a realizar</b><span class="sp"></span><span class="tag azul" id="aNP"></span></div>
      <input type="search" placeholder="Buscar por número o nombre" style="margin-top:8px" value="${esc(S.arm.qp)}" oninput="S.arm.qp=this.value;pintarProcs()" autocomplete="off">
      ${y.grupo === 'ROBOTICO' ? '<div class="fila" style="margin-top:8px"><button class="btn sec chico" onclick="marcarRob()">🤖 Marcar procedimientos robóticos</button></div>' : ''}
      <div class="procs" id="aProcs"></div></div>
    <button class="btn grande" id="aSig" onclick="revisar()">Siguiente: revisar ➜</button>`);
  pintarGente(); pintarProcs();
}
function pintarGente() {
  const y = S.ses.yo, el = $('#aGente'); if (!el) return;
  el.innerHTML = `<div class="pers"><span>${GRUPOS[y.grupo][0]}</span><span class="tx"><b>${esc(y.nombre)}</b> <span class="tag azul">tú</span><small>${esc(y.cargo)}</small></span></div>`
    + S.arm.ruts.map(r => { const p = gentePor(r) || { nombre: r, cargo: '' }; return `<div class="pers"><span>${p.g ? GRUPOS[p.g][0] : '👤'}</span><span class="tx"><b>${esc(p.nombre)}</b><small>${esc(p.cargo)}${p.turno ? ' · Turno ' + esc(p.turno) : ''}</small></span><button class="x" aria-label="Quitar" onclick="quitarPers('${r}')">✕</button></div>`; }).join('')
    + (y.grupo === 'CAPATAZ' ? `<p class="muted sm" style="margin:4px 0 0">${S.arm.ruts.length + 1} persona(s) en la carpeta.</p>` : '');
}
function pintarBusca() {
  const el = $('#aBusca'); if (!el) return;
  const q = normTxt(S.arm.q).trim(), qr = String(S.arm.q || '').replace(/[^0-9kK]/g, '');
  if (q.length < 2) { el.innerHTML = ''; return; }
  const L = (S.base.gente || []).filter(p => !S.arm.ruts.includes(p.rut) && (q.split(/\s+/).every(w => normTxt(p.nombre).includes(w)) || (qr.length >= 4 && p.rut.replace('-', '').includes(qr.toUpperCase())))).slice(0, 20);
  el.innerHTML = L.map(p => `<button type="button" class="it" onclick="agregarPers('${p.rut}')"><span class="ic">${p.g ? GRUPOS[p.g][0] : '👤'}</span><span class="tx"><b>${esc(p.nombre)}</b><small>${esc(p.cargo)}${p.turno ? ' · Turno ' + esc(p.turno) : ''}${p.area ? ' · ' + esc(p.area) : ''}</small></span><span style="font-size:20px;color:var(--acc)">＋</span></button>`).join('') || '<p class="muted sm">Nadie coincide.</p>';
}
function agregarPers(r) { if (!S.arm.ruts.includes(r)) S.arm.ruts.push(r); S.arm.q = ''; const q = $('#aQ'); if (q) { q.value = ''; q.focus(); } pintarBusca(); pintarGente(); }
function quitarPers(r) { S.arm.ruts = S.arm.ruts.filter(x => x !== r); pintarGente(); }
function todoTurno() {
  const y = S.ses.yo, nuevos = (S.base.gente || []).filter(p => p.area === y.area && p.turno === y.turno && p.g !== 'CAPATAZ' && !S.arm.ruts.includes(p.rut));
  nuevos.forEach(p => S.arm.ruts.push(p.rut)); pintarGente();
  toast(nuevos.length ? nuevos.length + ' agregado(s) de tu turno y área. Quita a quien no corresponda.' : 'Ya estaban todos los de tu turno y área.');
}
function cargarGuardada() { const q = S.base.cuadrilla; S.arm.ruts = (q.miembros || []).filter(r => gentePor(r)); S.arm.procs = (q.procs || []).filter(id => S.base.procs.some(p => p.id === id)); pintarGente(); pintarProcs(); toast('Cuadrilla guardada cargada'); }
function pintarProcs() {
  const el = $('#aProcs'); if (!el) return;
  const q = normTxt(S.arm.qp).trim(), sel = new Set(S.arm.procs);
  const L = ordenProcs(S.base.procs).filter(p => !q || sel.has(p.id) || normTxt(p.codigo + ' ' + p.nombre).includes(q) || String(numProc(p)) === q.replace(/^0+/, ''));
  L.sort((a, b) => sel.has(b.id) - sel.has(a.id));
  el.innerHTML = L.map(p => `<label><input type="checkbox" value="${p.id}" ${sel.has(p.id) ? 'checked' : ''} onchange="marcarProc(this)"><span><b>${esc(p.codigo)}</b> ${esc(p.nombre)}${p.revision ? ' <span class="muted sm">(Rev. ' + esc(p.revision) + ')</span>' : ''}</span></label>`).join('') || '<p class="vacio">Ningún procedimiento coincide.</p>';
  $('#aNP').textContent = S.arm.procs.length + ' elegido(s)';
}
function marcarProc(cb) { S.arm.procs = S.arm.procs.filter(x => x !== cb.value); if (cb.checked) S.arm.procs.push(cb.value); $('#aNP').textContent = S.arm.procs.length + ' elegido(s)'; }
function marcarRob() { const rs = S.base.procs.filter(esProcRob); if (!rs.length) return toast('No hay procedimientos de equipos robóticos.', true); rs.forEach(p => { if (!S.arm.procs.includes(p.id)) S.arm.procs.push(p.id); }); pintarProcs(); toast('Marcado(s): ' + rs.map(p => p.codigo).join(', ')); }

/* ----- revisar y descartar certificados ----- */
async function revisar() {
  if (!S.arm.procs.length) return toast('Marca al menos un procedimiento.', true);
  const y = S.ses.yo, cap = y.grupo === 'CAPATAZ';
  const man = await cargando('#aSig', () => api('app_carpeta', { ruts: S.arm.ruts, procs: S.arm.procs }, 120000)); if (!man) return;
  if (cap) api('app_cuad_guardar', { ruts: S.arm.ruts, procs: S.arm.procs }).catch(() => { });
  S.arm.man = man; S.arm.fuera = {};
  /* operadores robóticos en la cuadrilla de un capataz: sus certificaciones de equipos robóticos no se necesitan para aseo manual */
  if (cap) man.gente.forEach(g => { if (g.g === 'ROBOTICO') (man.certs.find(c => c.rut === g.rut) || { items: [] }).items.forEach(i => { if (i.rob) S.arm.fuera[i.id] = 1; }); });
  vRevisar();
}
function vRevisar() {
  const man = S.arm.man, nom = r => (man.gente.find(g => g.rut === r) || {}).nombre || r, cap = S.ses.yo.grupo === 'CAPATAZ';
  const robCuad = cap && man.gente.some(g => g.g === 'ROBOTICO' && (man.certs.find(c => c.rut === g.rut) || { items: [] }).items.some(i => i.rob));
  main(`<div class="fila"><button class="btn sec chico" onclick="vArmar()">← Cambiar</button><span class="sp"></span></div>
    <h2>Revisar antes de bajar</h2>
    <div class="box"><b>Procedimientos</b>${man.procs.map(p => {
      const sinP = p.pruebas.filter(x => x.sin).map(x => nom(x.rut)), conD = p.difs.reduce((a, d) => a + d.ruts.length, 0);
      return `<div style="margin-top:10px"><b class="sm">${esc(p.codigo)}</b> <span class="sm">${esc(p.nombre)}</span>
        <div class="chips" style="margin-top:4px"><span class="tag ${p.archivos.length ? 'verde' : 'rojo'}">📄 ${p.archivos.length ? 'procedimiento' : 'sin documento'}</span><span class="tag ${sinP.length ? 'amar' : 'verde'}">📝 prueba ${man.gente.length - sinP.length} de ${man.gente.length}</span><span class="tag ${p.sinDif.length ? 'amar' : 'verde'}">📣 difusión ${conD} de ${man.gente.length}</span></div>
        ${sinP.length ? `<div class="muted sm">Sin prueba: ${sinP.map(esc).join(', ')}</div>` : ''}${p.sinDif.length ? `<div class="muted sm">Sin difusión: ${p.sinDif.map(nom).map(esc).join(', ')}</div>` : ''}</div>`;
    }).join('')}</div>
    <div class="box"><div class="fila"><b>Certificados que van en la carpeta</b><span class="sp"></span><span class="tag azul" id="rN"></span></div>
      <p class="muted sm" style="margin:2px 0 6px">Desmarca los que no se necesiten.</p>
      ${robCuad ? '<div class="info">Se desmarcaron las certificaciones de equipos robóticos de los operadores robóticos de tu cuadrilla (no se necesitan para aseo manual). Márcalas si las necesitas.</div>' : ''}
      ${man.certs.map(c => { const g = man.gente.find(x => x.rut === c.rut) || {}; return `<div style="margin-top:12px"><b class="sm">${g.g ? GRUPOS[g.g][0] : '👤'} ${esc(g.nombre)}</b>${c.items.length > 1 ? `<div class="fila" style="margin:4px 0 2px"><button class="chip" style="padding:3px 10px;font-size:12.5px" onclick="todosCert('${c.rut}',1)">Todos</button><button class="chip" style="padding:3px 10px;font-size:12.5px" onclick="todosCert('${c.rut}',0)">Ninguno</button></div>` : ''}
        ${c.items.length ? c.items.map(i => `<label class="ck ${S.arm.fuera[i.id] ? 'fuera' : ''}" id="ck${i.id}"><input type="checkbox" ${S.arm.fuera[i.id] ? '' : 'checked'} onchange="marcarCert('${i.id}',this.checked)"><span class="tx">${esc(i.tipo)}${i.rob ? ' 🤖' : ''} <span class="tag ${i.color}">${esc(i.estado)}</span><small>${i.vencimiento ? 'Vence ' + fF(i.vencimiento) + ' · ' : ''}${i.ref ? 'archivo' : i.link ? 'enlace (se abre con internet)' : 'sin archivo'}${i.entidad ? ' · ' + esc(i.entidad) : ''}</small></span></label>`).join('') : '<p class="muted sm">Sin certificaciones registradas.</p>'}</div>`; }).join('')}
    </div>
    <button class="btn grande" id="rBajar" onclick="descargar()">⬇ Bajar y guardar en el teléfono</button>`);
  contarSel();
}
function marcarCert(id, on) { if (on) delete S.arm.fuera[id]; else S.arm.fuera[id] = 1; const e = $('#ck' + id); if (e) e.classList.toggle('fuera', !on); contarSel(); }
function todosCert(rut, on) { (S.arm.man.certs.find(c => c.rut === rut) || { items: [] }).items.forEach(i => { const e = $('#ck' + i.id); if (e) e.querySelector('input').checked = !!on; marcarCert(i.id, !!on); }); }
function contarSel() { const n = S.arm.man.certs.reduce((a, c) => a + c.items.filter(i => !S.arm.fuera[i.id]).length, 0); const e = $('#rN'); if (e) e.textContent = n + ' elegido(s)'; }

/* ----- bajar y guardar ----- */
function itemsDe(man, fuera) {
  const nom = r => (man.gente.find(g => g.rut === r) || {}).nombre || r, out = [], todos = man.gente.map(g => g.rut);
  man.procs.forEach(p => {
    p.archivos.forEach(a => out.push({ sec: p.id, dir: 1, txt: a.name, sub: a.tipo || 'Procedimiento', req: { k: 'ref', ref: a.ref } }));
    if (!p.archivos.length) out.push({ sec: p.id, dir: 1, aviso: 'Sin documento del procedimiento' });
    p.pruebas.forEach(x => x.sin ? out.push({ sec: p.id, dir: 2, rut: x.rut, aviso: nom(x.rut) + ' — sin prueba' })
      : out.push({ sec: p.id, dir: 2, rut: x.rut, txt: 'Prueba · ' + nom(x.rut), sub: (x.aprobado === 'SI' ? 'Aprobada' : x.aprobado === 'NO' ? 'Reprobada' : 'Por corregir') + (x.nota !== '' && x.nota != null ? ' · ' + x.nota + '%' : '') + ' · ' + fF(x.fecha), est: x.aprobado === 'SI' ? 'verde' : x.aprobado === 'NO' ? 'rojo' : 'amar', req: { k: 'res', id: x.id } }));
    p.difs.forEach(d => d.formato ? out.push({ sec: p.id, dir: 3, txt: 'Registro de difusión ' + fF(d.fecha), sub: 'Relator ' + (d.relator || '—') + ' · ' + d.ruts.map(nom).map(corto).join(', '), req: { k: 'dif', procId: p.id, difId: d.difId, ruts: todos } })
      : out.push({ sec: p.id, dir: 3, aviso: 'Difusión del ' + fF(d.fecha) + ' sin formato Word del registro' }));
    if (p.sinDif.length) out.push({ sec: p.id, dir: 3, aviso: 'Sin difusión: ' + p.sinDif.map(nom).join(', ') });
  });
  man.certs.forEach(c => {
    const sel = c.items.filter(i => !fuera[i.id]);
    if (!sel.length) out.push({ sec: 'cert', rut: c.rut, aviso: c.items.length ? 'Certificados descartados para esta carpeta' : 'Sin certificaciones registradas' });
    sel.forEach(i => out.push({ sec: 'cert', rut: c.rut, txt: i.tipo, sub: i.estado + (i.vencimiento ? ' · vence ' + fF(i.vencimiento) : ''), est: i.color, rob: i.rob, req: i.ref ? { k: 'ref', ref: i.ref } : null, link: !i.ref && i.link ? i.link : '', aviso: !i.ref && !i.link ? i.tipo + ' · ' + i.estado + ' (sin archivo)' : '' }));
  });
  return out.map((x, n) => Object.assign({ n: n }, x));
}
async function descargar(carpetaVieja) {
  const y = S.ses.yo, man = S.arm.man, cap = y.grupo === 'CAPATAZ', d = new Date();
  const c = { id: carpetaVieja ? carpetaVieja.id : 'K' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), owner: y.rut,
    creado: hoy() + ' ' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'),
    titulo: cap ? 'Cuadrilla · ' + man.gente.length + ' persona(s)' : 'Carpeta de ' + corto(y.nombre), procsTxt: man.procs.map(p => p.codigo || p.nombre).join(', '),
    gente: man.gente, procs: man.procs.map(p => ({ id: p.id, codigo: p.codigo, nombre: p.nombre, revision: p.revision })), sel: { ruts: S.arm.ruts.slice(), procs: S.arm.procs.slice(), fuera: Object.assign({}, S.arm.fuera), quitados: Object.assign({}, S.arm.quitados || {}) },
    items: itemsDe(man, S.arm.fuera), tam: 0 };
  /* al actualizar: cada archivo que ya estaba en el teléfono se sigue viendo (versión anterior) hasta que llegue el nuevo.
     Así, si se corta la señal a la mitad, no se pierde lo que ya se podía ver sin conexión. */
  if (carpetaVieja) {
    /* se empareja primero el mismo archivo exacto; si en la central hay una versión nueva, el que ocupa el mismo lugar
       (mismo procedimiento y carpeta, misma persona, mismo certificado) */
    const lugar = i => [i.sec, i.dir || '', i.rut || '', i.dir === 1 ? (i.sub || '') : i.sec === 'cert' ? (i.txt || '') : ''].join('|');
    const viejos = carpetaVieja.items.filter(i => i.arch), tomados = new Set(), poner = (i, v) => { tomados.add(v); i.arch = v.arch; i.name = v.name; i.tam = v.tam; i.viejo = 1; };
    c.items.forEach(i => { if (!i.req) return; const k = JSON.stringify(i.req), v = viejos.find(x => !tomados.has(x) && x.req && JSON.stringify(x.req) === k); if (v) poner(i, v); });
    c.items.forEach(i => { if (!i.req || i.arch) return; const k = lugar(i), v = viejos.find(x => !tomados.has(x) && lugar(x) === k); if (v) poner(i, v); });
    c.tam = c.items.reduce((a, i) => a + (i.arch ? i.tam || 0 : 0), 0);
  }
  try { await dbPut('carpetas', c); } catch (e) { return toast(sinEspacio(e) ? 'No queda espacio en el teléfono para guardar la carpeta.' : 'No se pudo guardar en el teléfono: ' + (e.message || e), true); }
  (S.enlTry = S.enlTry || {})[c.id] = Date.now();   /* recién bajada: no hace falta revisar los enlaces ahora */
  await bajarFaltantes(c);
}
/* Baja lo que falta de una carpeta (o lo que quedó con la versión anterior), de a 3 archivos a la vez. */
async function bajarFaltantes(c) {
  const pend = c.items.filter(i => i.req && (!i.arch || i.viejo)), tanda = Date.now().toString(36), fila = pend.slice();
  modal(`<h3 style="margin-top:0">Bajando la carpeta</h3><p class="sm" id="dMsg">0 de ${pend.length} archivos…</p><div class="barra"><i id="dBar"></i></div><p class="muted sm">No cierres la app hasta que termine. Si se corta la señal, lo que falte se puede bajar después.</p>`);
  let n = 0, corte = '';
  const avance = () => { if ($('#dMsg')) { $('#dMsg').textContent = n + ' de ' + pend.length + ' archivos…'; $('#dBar').style.width = Math.round(n * 100 / Math.max(1, pend.length)) + '%'; } };
  const uno = async () => {
    while (fila.length) {
      const it = fila.shift();
      if (corte) { if (!it.viejo) it.error = corte; n++; continue; }
      try {
        const f = await api('app_archivo', it.req, 180000);
        const bytes = bytesDeB64(f.b64), mime = f.mime || (/\.pdf$/i.test(f.name) ? 'application/pdf' : 'application/octet-stream');
        const id = c.id + '-' + tanda + '-' + it.n;
        await dbPut('archivos', { id: id, carpeta: c.id, owner: c.owner, name: f.name, mime: mime, blob: new Blob([bytes], { type: mime }) });
        it.arch = id; it.name = f.name; it.tam = bytes.length; it.error = ''; delete it.viejo;
      } catch (e) {
        const msg = sinEspacio(e) ? 'No queda espacio en el teléfono' : e.central ? 'La página central no responde' : e.red ? 'Sin señal' : (e.message || String(e));
        if (e.red || sinEspacio(e)) corte = msg;
        if (!it.viejo) it.error = msg;          /* si tenía versión anterior, se sigue viendo esa */
      }
      n++; c.tam = c.items.reduce((a, i) => a + (i.arch ? i.tam || 0 : 0), 0);
      await dbPut('carpetas', c).catch(() => { }); avance();
    }
  };
  await Promise.all([uno(), uno(), uno()]);
  await dbPut('carpetas', c).catch(() => { });
  /* se borran del teléfono los archivos que ya no usa esta carpeta (versiones reemplazadas) */
  try { const usados = new Set(c.items.map(i => i.arch).filter(Boolean)); for (const a of await dbIndex('archivos', 'carpeta', c.id)) if (!usados.has(a.id)) await dbDel('archivos', a.id); } catch (e) { }
  cerrarModal();
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => { });
  const err = c.items.filter(i => i.error).length, vj = c.items.filter(i => i.viejo).length;
  toast(err ? 'Carpeta guardada, pero ' + err + ' archivo(s) no se bajaron' + (corte ? ' (' + corte.toLowerCase() + ').' : '.') : vj ? vj + ' archivo(s) no se pudieron actualizar: se conserva la versión anterior.' : 'Carpeta guardada en el teléfono ✓', !!(err || vj));
  S.arm = null; vVerCarpeta(c.id);
}

/* ----- ver una carpeta guardada ----- */
async function vVerCarpeta(id) {
  const c = await dbGet('carpetas', id); if (!c || c.owner !== S.ses.yo.rut) return vCarpeta();
  const nom = r => (c.gente.find(g => g.rut === r) || {}).nombre || r, err = c.items.filter(i => i.error), vj = c.items.filter(i => i.viejo), enl = c.items.filter(i => i.sec === 'cert' && !i.arch && !i.req && enlaceOk(i.link));
  const fila = i => i.aviso && !i.txt ? `<div class="arch no"><span>⚠</span><span class="tx">${esc(i.aviso)}</span></div>`
    : `<div class="arch ${i.arch || enlaceOk(i.link) ? '' : 'no'}"><span>${i.arch ? (/pdf/i.test(i.name) ? '📕' : /\.(jpe?g|png)$/i.test(i.name || '') ? '🖼' : '📄') : enlaceOk(i.link) ? '🔗' : '⚠'}</span><span class="tx">${esc(i.txt)}${i.est ? ' <span class="tag ' + i.est + '">' + esc(String(i.sub || '').split(' · ')[0]) + '</span>' : ''}<small>${esc(i.est ? String(i.sub || '').split(' · ').slice(1).join(' · ') : i.sub || '')}${i.arch ? ' · ' + tam(i.tam) : i.error ? ' · no se bajó: ' + esc(i.error) : ''}${i.viejo ? ' · <span style="color:var(--warn)">versión anterior (falta actualizar)</span>' : ''}</small></span>
      ${i.arch ? `<button class="btn sec chico" onclick="verItem('${c.id}',${i.n})">Ver</button><button class="btn sec chico" aria-label="Quitar" onclick="quitarItem('${c.id}',${i.n})">🗑</button>` : enlaceOk(i.link) ? `<a class="btn sec chico" href="${esc(i.link)}" target="_blank" rel="noopener noreferrer">Abrir</a><button class="btn sec chico" aria-label="Quitar" onclick="quitarItem('${c.id}',${i.n})">🗑</button>` : ''}</div>`;
  const D = ['', '1. Procedimiento', '2. Pruebas', '3. Difusión'];
  main(`<div class="fila"><button class="btn sec chico" onclick="vCarpeta()">← Carpetas</button><span class="sp"></span><button class="btn sec chico" onclick="compartirZip('${c.id}')">📤 Compartir</button></div>
    <h2 style="margin-bottom:2px" data-carpeta="${c.id}">📂 ${esc(c.titulo)}</h2><p class="muted sm" style="margin:0 0 10px">Bajada el ${fF(c.creado)} a las ${esc(String(c.creado).slice(11, 16))} · ${c.items.filter(i => i.arch).length} archivo(s) · ${tam(c.tam)}</p>
    <div class="box sm" style="padding:10px 12px">👥 ${c.gente.map(g => esc(g.nombre)).join(' · ')}</div>
    ${err.length || vj.length ? `<div class="aviso">⚠ ${err.length ? err.length + ' archivo(s) no se bajaron. ' : ''}${vj.length ? vj.length + ' archivo(s) no se pudieron actualizar: se ve la versión anterior. ' : ''}<button class="btn sec chico" onclick="reintentarCarpeta('${c.id}')">Bajar lo que falta</button></div>` : ''}
    ${enl.length ? `<div class="aviso">🔗 ${enl.length} certificado(s) están guardados solo como enlace. <button class="btn sec chico" onclick="enlacesAArchivos('${c.id}')">Guardarlos en el teléfono</button></div>` : ''}
    ${c.procs.map(p => `<div class="pro"><div class="pt">📁 ${esc(p.codigo)} · ${esc(p.nombre)}${p.revision ? ' (Rev. ' + esc(p.revision) + ')' : ''}</div>
      ${[1, 2, 3].map(d => { const its = c.items.filter(i => i.sec === p.id && i.dir === d); return `<div class="dir"><b>📁 ${D[d]}</b>${its.map(fila).join('') || '<div class="arch no"><span class="tx muted">Vacío</span></div>'}</div>`; }).join('')}</div>`).join('')}
    <div class="pro"><div class="pt">📁 Certificados del personal</div>${c.gente.map(g => { const its = c.items.filter(i => i.sec === 'cert' && i.rut === g.rut); return `<div class="dir"><b>👤 ${esc(g.nombre)}</b>${its.map(fila).join('')}</div>`; }).join('')}</div>
    <div class="fila" style="margin:14px 0"><button class="btn sec" onclick="actualizarCarpeta('${c.id}')">🔄 Actualizar</button><span class="sp"></span><button class="btn peligro" onclick="pedirBorrarCarpeta('${c.id}')">🗑 Eliminar carpeta</button></div>
    <p class="muted sm">«Actualizar» vuelve a bajar todo con las mismas personas, procedimientos y certificados elegidos (necesita señal).</p>`);
  /* certificados que se guardaron como enlace y que ya están como PDF en la página central: se bajan solos una vez */
  S.enlTry = S.enlTry || {};
  if (enl.length && navigator.onLine && Date.now() - (S.enlTry[c.id] || 0) > 600000) { S.enlTry[c.id] = Date.now(); setTimeout(() => enlacesAArchivos(c.id, true), 400); }
}
/* cambia los certificados guardados como enlace por el PDF, sin volver a bajar el resto de la carpeta */
async function enlacesAArchivos(cid, auto) {
  if (!navigator.onLine) { if (!auto) toast('Necesitas señal para bajar los certificados.', true); return; }
  const c = await dbGet('carpetas', cid); if (!c || c.owner !== S.ses.yo.rut) return;
  const pend = c.items.filter(i => i.sec === 'cert' && !i.arch && !i.req && enlaceOk(i.link)); if (!pend.length) return;
  let man;
  try { man = await api('app_carpeta', { ruts: c.sel.ruts, procs: [] }, 120000); }
  catch (e) { if (!auto) toast(e.message || String(e), true); return; }
  const porLink = {}; man.certs.forEach(x => x.items.forEach(i => { if (i.ref && i.link) porLink[x.rut + '|' + i.link] = i.ref; }));
  let n = 0; pend.forEach(it => { const ref = porLink[it.rut + '|' + it.link]; if (ref) { it.req = { k: 'ref', ref: ref }; it.error = ''; n++; } });
  if (!n) { if (!auto) toast('Esos certificados todavía no están como PDF en la página central.', true); return; }
  if (auto && !document.querySelector('[data-carpeta="' + cid + '"]')) {   /* ya se fue a otra pantalla: queda para «Bajar lo que falta» */
    pend.forEach(it => { if (it.req) it.error = 'pendiente de bajar'; }); await dbPut('carpetas', c); return;
  }
  await dbPut('carpetas', c);
  await bajarFaltantes(c);
}
async function verItem(cid, n) {
  const c = await dbGet('carpetas', cid), it = c && c.items.find(i => i.n === n); if (!it || !it.arch) return;
  const a = await dbGet('archivos', it.arch); if (!a) return toast('El archivo ya no está en el teléfono.', true);
  visor(a.blob, a.name, it.txt);
}
async function quitarItem(cid, n) {
  const c = await dbGet('carpetas', cid), it = c && c.items.find(i => i.n === n); if (!it) return;
  if (!confirm('¿Quitar «' + it.txt + '» de esta carpeta?' + (it.arch ? ' Se borra del teléfono.' : ''))) return;
  if (it.arch) await dbDel('archivos', it.arch);
  c.items = c.items.filter(i => i.n !== n);
  if (it.sec === 'cert' && !c.items.some(i => i.sec === 'cert' && i.rut === it.rut)) c.items.push({ n: Math.max(0, ...c.items.map(i => i.n)) + 1, sec: 'cert', rut: it.rut, aviso: 'Certificados descartados para esta carpeta' });
  if (it.sec === 'cert') (c.sel.quitados = c.sel.quitados || {})[it.rut + '|' + it.txt] = 1;   /* al actualizar, sigue fuera */
  c.tam = c.items.reduce((a, i) => a + (i.arch ? i.tam || 0 : 0), 0);
  await dbPut('carpetas', c); toast('Quitado del teléfono'); vVerCarpeta(cid);
}
async function reintentarCarpeta(cid) {
  if (!navigator.onLine) return toast('Necesitas señal para bajar lo que falta.', true);
  const c = await dbGet('carpetas', cid); if (!c || c.owner !== S.ses.yo.rut) return;
  c.items.forEach(i => { if (i.error) i.error = ''; }); await bajarFaltantes(c);
}
async function actualizarCarpeta(cid) {
  if (!navigator.onLine) return toast('Necesitas señal para actualizar.', true);
  const c = await dbGet('carpetas', cid); if (!c || c.owner !== S.ses.yo.rut) return;
  if (!confirm('¿Volver a bajar esta carpeta? Se reemplazan los archivos por la versión actual de la página central.')) return;
  const man = await cargando(null, () => api('app_carpeta', { ruts: c.sel.ruts, procs: c.sel.procs }, 120000)); if (!man) return;
  /* los certificados que se habían descartado o quitado siguen fuera; los nuevos entran */
  const q = c.sel.quitados || {}, fuera = Object.assign({}, c.sel.fuera);
  man.certs.forEach(x => x.items.forEach(i => { if (q[x.rut + '|' + i.tipo]) fuera[i.id] = 1; }));
  S.arm = { ruts: c.sel.ruts, procs: c.sel.procs, man: man, fuera: fuera, quitados: q };
  await descargar(c);
}
async function borrarArchivos(cid) { for (const a of await dbIndex('archivos', 'carpeta', cid)) await dbDel('archivos', a.id); }
async function borrarCarpetaDB(c) { await borrarArchivos(c.id); await dbDel('carpetas', c.id); }
async function pedirBorrarCarpeta(cid) {
  const c = await dbGet('carpetas', cid); if (!c) return vCarpeta();
  modal(`<h3 style="margin-top:0">¿Eliminar la carpeta?</h3><p class="sm">Se borran del teléfono los ${c.items.filter(i => i.arch).length} archivos de «${esc(c.titulo)}» (${tam(c.tam)}). En la página central no se borra nada.</p>
    <div class="fila" style="margin-top:14px"><button class="btn sec" onclick="cerrarModal()">Cancelar</button><span class="sp"></span><button class="btn peligro" onclick="borrarCarpeta('${cid}')">Eliminar</button></div>`);
}
async function borrarCarpeta(cid) { const c = await dbGet('carpetas', cid); if (c && c.owner === S.ses.yo.rut) await borrarCarpetaDB(c); cerrarModal(); toast('Carpeta eliminada del teléfono'); vCarpeta(); }

/* ----- compartir ----- */
async function compartir(blob, nombre) {
  const f = new File([blob], nombre, { type: blob.type || 'application/octet-stream' });
  if (navigator.canShare && navigator.canShare({ files: [f] })) { try { await navigator.share({ files: [f], title: nombre }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = nombre; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}
function cargarJs(src) { return new Promise((res, rej) => { if (document.querySelector('script[src="' + src + '"]')) return res(); const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => rej(new Error('No se pudo cargar ' + src)); document.head.appendChild(s); }); }
async function compartirZip(cid) {
  const c = await dbGet('carpetas', cid); if (!c) return;
  await cargarJs('vendor/jszip.min.js');
  modal('<h3 style="margin-top:0">Preparando el .zip…</h3><div class="barra"><i id="zBar"></i></div>');
  const zip = new JSZip(), raiz = limpioN('Carpeta ' + c.titulo + ' ' + fF(c.creado)), R = zip.folder(raiz), nom = r => (c.gente.find(g => g.rut === r) || {}).nombre || r;
  const D = ['', '1 Procedimiento', '2 Pruebas', '3 Difusion'], its = c.items.filter(i => i.arch || enlaceOk(i.link)); let k = 0;
  /* dos archivos con el mismo nombre en la misma carpeta: el segundo queda como «nombre (2)» en vez de pisar al primero */
  const vistos = {}, unico = (dir, n, ext) => { let r = dir + '/' + n + ext, q = 1; while (vistos[r.toLowerCase()]) r = dir + '/' + n + ' (' + (++q) + ')' + ext; vistos[r.toLowerCase()] = 1; return r; };
  for (const i of its) {
    const pi = c.procs.findIndex(p => p.id === i.sec), p = c.procs[pi];
    const dir = p ? limpioN(String(pi + 1).padStart(2, '0') + ' ' + p.codigo + ' ' + p.nombre) + '/' + D[i.dir] : String(c.procs.length + 1).padStart(2, '0') + ' Certificados/' + limpioN(nom(i.rut));
    if (i.arch) { const a = await dbGet('archivos', i.arch); if (a) { let n = limpioN(i.dir === 2 ? i.txt + ' ' + (i.sub || '').split(' · ').pop() : i.sec === 'cert' ? i.txt : a.name.replace(/\.[a-z0-9]{2,5}$/i, '')); R.file(unico(dir, n, (a.name.match(/\.[a-z0-9]{2,5}$/i) || [''])[0]), a.blob); } }
    else R.file(unico(dir, limpioN(i.txt), '.url'), '[InternetShortcut]\r\nURL=' + i.link + '\r\n');
    k++; if ($('#zBar')) $('#zBar').style.width = Math.round(k * 80 / its.length) + '%';
  }
  const avisos = c.items.filter(i => i.aviso && !i.txt).map(i => '- ' + (c.procs.find(p => p.id === i.sec) || { codigo: 'Certificados' }).codigo + ': ' + i.aviso);
  R.file('Leeme.txt', 'Carpeta: ' + c.titulo + '\r\nBajada: ' + fF(c.creado) + ' ' + String(c.creado).slice(11) + '\r\nPersonal: ' + c.gente.map(g => g.nombre + ' (' + fmtRut(g.rut) + ')').join(', ') + '\r\nProcedimientos: ' + c.procsTxt + (avisos.length ? '\r\n\r\nPendientes:\r\n' + avisos.join('\r\n') : '') + '\r\n');
  const blob = await zip.generateAsync({ type: 'blob' }); cerrarModal();
  compartir(blob, raiz + '.zip');
}

/* ----- visor dentro de la app ----- */
let visorUrl = null, visorDoc = null, visorObs = null;
function cerrarVisor(desdeAtras) {
  const v = $('#visor'); if (!v) return;
  if (visorObs) { visorObs.disconnect(); visorObs = null; }
  v.querySelectorAll('canvas').forEach(c => { c.width = 0; c.height = 0; });        /* libera la memoria de las páginas dibujadas */
  if (visorDoc) { try { visorDoc.destroy(); } catch (e) { } visorDoc = null; }
  v.remove(); if (visorUrl) { URL.revokeObjectURL(visorUrl); visorUrl = null; }
  if (!desdeAtras && history.state && history.state.visor) history.back();
}
/* PDF: se dibujan solo las páginas que se están viendo (y las vecinas); las lejanas se sueltan. Un procedimiento de
 * 60 páginas ya no ocupa cientos de MB de memoria ni cierra la app en teléfonos con poca memoria. */
async function visorPdf(C, blob) {
  await cargarJs('vendor/pdf.min.js'); pdfjsLib.GlobalWorkerOptions.workerSrc = 'vendor/pdf.worker.min.js';
  const doc = await pdfjsLib.getDocument({ data: new Uint8Array(await blob.arrayBuffer()) }).promise;
  if (!C.isConnected) { try { doc.destroy(); } catch (e) { } return; }
  visorDoc = doc; C.innerHTML = '';
  const dpr = Math.min(window.devicePixelRatio || 1, 2), anchoCss = Math.max(200, Math.min(C.clientWidth - 20, 1000));
  const v1 = (await doc.getPage(1)).getViewport({ scale: 1 }), altoCss = anchoCss * v1.height / v1.width;
  const MAXV = Math.max(5, Math.ceil((C.clientHeight + 1600) / altoCss) + 2), vivos = [];
  const hueco = d => { d.innerHTML = '<span class="muted sm">Página ' + d.dataset.p + '</span>'; d._ok = 0; };
  const dibujar = async d => {
    if (d._ok || d._busy) return; d._busy = 1;
    try {
      const pg = await doc.getPage(Number(d.dataset.p)), vp0 = pg.getViewport({ scale: 1 }), vp = pg.getViewport({ scale: anchoCss * dpr / vp0.width });
      const cv = document.createElement('canvas'); cv.width = Math.round(vp.width); cv.height = Math.round(vp.height);
      await pg.render({ canvasContext: cv.getContext('2d'), viewport: vp }).promise;
      if (!d.isConnected || visorDoc !== doc) { cv.width = 0; return; }
      d.style.aspectRatio = cv.width + ' / ' + cv.height; d.innerHTML = ''; d.appendChild(cv); d._ok = 1; vivos.push(d);
      /* se sueltan las páginas más lejanas de lo que se está viendo ahora */
      const rc = C.getBoundingClientRect(), medio = rc.top + rc.height / 2, lejos = x => { const r = x.getBoundingClientRect(); return Math.abs(r.top + r.height / 2 - medio); };
      while (vivos.length > MAXV) {
        let k = 0, dk = -1; vivos.forEach((x, i) => { const q = lejos(x); if (q > dk) { dk = q; k = i; } });
        const x = vivos.splice(k, 1)[0], c0 = x.querySelector('canvas'); if (c0) { c0.width = 0; c0.height = 0; } hueco(x);
      }
    } catch (e) { } finally { d._busy = 0; }
  };
  const marcos = [];
  for (let i = 1; i <= doc.numPages; i++) { const d = document.createElement('div'); d.className = 'vpag'; d.dataset.p = i; d.style.aspectRatio = v1.width + ' / ' + v1.height; hueco(d); C.appendChild(d); marcos.push(d); }
  if ('IntersectionObserver' in window) {
    visorObs = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) dibujar(e.target); }), { root: C, rootMargin: '800px 0px' });
    marcos.forEach(d => visorObs.observe(d));
  } else for (const d of marcos.slice(0, MAXV)) await dibujar(d);
}
window.addEventListener('popstate', () => { if ($('#visor')) cerrarVisor(true); });
async function visor(blob, nombre, titulo) {
  cerrarVisor(true);
  const v = document.createElement('div'); v.className = 'vis'; v.id = 'visor';
  v.innerHTML = `<div class="vh"><button class="btn sec chico" id="vCerrar">← Cerrar</button><b>${esc(titulo || nombre)}</b><button class="btn sec chico" id="vComp">📤</button></div><div class="vc" id="vC"><div class="vacio"><span class="carg"></span> Abriendo…</div></div>`;
  document.body.appendChild(v); history.pushState({ visor: 1 }, '');
  $('#vCerrar').onclick = () => cerrarVisor(); $('#vComp').onclick = () => compartir(blob, nombre);
  const C = $('#vC'), mime = blob.type || '';
  try {
    if (/pdf/i.test(mime) || /\.pdf$/i.test(nombre)) {
      await visorPdf(C, blob);
    } else if (/^image\x2f/.test(mime) || /\.(jpe?g|png|webp)$/i.test(nombre)) {
      visorUrl = URL.createObjectURL(blob); C.innerHTML = `<img src="${visorUrl}" alt="">`;
    } else if (/word|officedocument/i.test(mime) || /\.docx$/i.test(nombre)) {
      await cargarJs('vendor/jszip.min.js'); await cargarJs('vendor/docx-preview.min.js');
      const zip = await JSZip.loadAsync(await blob.arrayBuffer()); await arreglarVista(zip);
      const b2 = await zip.generateAsync({ type: 'blob' });
      C.innerHTML = '<div class="dxw" id="vDx"></div>';
      await docx.renderAsync(b2, $('#vDx'), null, { inWrapper: true, ignoreLastRenderedPageBreak: true, breakPages: true, useBase64URL: true });
      encajar();
    } else C.innerHTML = '<div class="vacio">Este archivo no se puede mostrar aquí. Usa 📤 para abrirlo con otra app.</div>';
  } catch (e) { C.innerHTML = `<div class="aviso">No se pudo mostrar: ${esc(e.message || e)}</div><p class="muted sm">Usa 📤 para abrirlo con otra app.</p>`; }
}
/* la hoja del Word se achica para que quepa en el ancho del teléfono */
function encajar() {
  const w = $('#vDx'), C = $('#vC'); if (!w || !C) return;
  const pag = w.querySelector('section.docx') || w.firstElementChild; if (!pag) return;
  const ancho = pag.offsetWidth + 24, k = Math.min(1, (C.clientWidth - 4) / ancho);
  w.style.transform = 'scale(' + k + ')'; w.style.width = ancho + 'px'; w.style.height = (w.scrollHeight * k) + 'px';
  w.parentElement.style.height = 'auto';
}
window.addEventListener('resize', () => { if ($('#vDx')) { const w = $('#vDx'); w.style.transform = ''; w.style.height = ''; encajar(); } });
/* el visor de Word no aplica la sangría de las tablas (w:tblInd): sin esto se ven corridas y cortadas */
async function arreglarVista(zip) {
  for (const n of Object.keys(zip.files).filter(n => /^word\/(document|header\d*|footer\d*)\.xml$/.test(n))) {
    const x = await zip.file(n).async('string');
    const y = x.replace(/<w:tblInd\b[^>]*\/>/g, m => { if (/w:left=/.test(m) || /w:type="(pct|nil|auto)"/.test(m)) return m; const k = m.match(/w:w="(-?\d+)"/); return k ? m.replace(/\/>$/, ' w:left="' + k[1] + '"/>') : m; });
    if (y !== x) zip.file(n, y);
  }
  return zip;
}

/* =================== PAPELES DIARIOS =================== */
async function vDiarios() {
  S.dia = S.dia || { tipo: '', fecha: hoy(), detalle: '', files: [], unir: true };
  const D = S.dia;
  main(`<h2>📁 Papeles diarios</h2><div id="dEstado"></div>
    <div class="box"><b>Subir papeles</b>
      <label class="l">Tipo de documento</label><div class="tipos">${TIPOS.map(t => `<button type="button" class="tipo ${D.tipo === t[0] ? 'on' : ''}" onclick="S.dia.tipo='${t[0]}';document.querySelectorAll('.tipo').forEach(b=>b.classList.toggle('on',b.textContent==='${t[1]}'))">${t[1]}</button>`).join('')}</div>
      <div class="dos"><div><label class="l">Fecha</label><input type="date" id="dFe" value="${esc(D.fecha)}" max="${hoy()}" onchange="S.dia.fecha=this.value"></div><div><label class="l">Detalle (opcional)</label><input id="dDe" maxlength="80" value="${esc(D.detalle)}" placeholder="Ej: camión aljibe" oninput="S.dia.detalle=this.value"></div></div>
      <div class="dos" style="margin-top:10px"><label class="btn sec" style="text-align:center">📷 Tomar foto<input type="file" accept="image/*" capture="environment" hidden onchange="agregarArch(this.files);this.value=''"></label><label class="btn sec" style="text-align:center">🖼 Fotos o PDF<input type="file" accept="application/pdf,image/*" multiple hidden onchange="agregarArch(this.files);this.value=''"></label></div>
      <div id="dSel"></div>
      <button class="btn grande" id="dGuardar" style="margin-top:10px" onclick="guardarPapeles()">Guardar y enviar</button>
      <p class="muted sm" style="margin:8px 0 0">Si no hay señal, queda guardado en el teléfono y se envía solo cuando vuelva la conexión.</p></div>
    <div id="dCola"></div>
    <h3>Enviados (últimos 45 días)</h3><div id="dMios"><div class="vacio"><span class="carg"></span></div></div>`);
  pintarSel(); pintarCola(); pintarMios(); refrescarMios();
}
const esFoto = f => /^image\x2f/.test(f.type) || /\.(jpe?g|png|heic|webp)$/i.test(f.name);
function agregarArch(files) {
  Array.from(files || []).forEach(f => {
    if (!esFoto(f) && !/pdf/i.test(f.type) && !/\.pdf$/i.test(f.name)) return toast(f.name + ': solo PDF o fotos.', true);
    if (f.size > 25 * 1024 * 1024) return toast(f.name + ' supera los 25 MB.', true);
    S.dia.files.push({ f: f, url: esFoto(f) ? URL.createObjectURL(f) : '' });
  });
  pintarSel();
}
function pintarSel() {
  const el = $('#dSel'); if (!el) return;
  const F = S.dia.files, n = F.filter(x => esFoto(x.f)).length;
  el.innerHTML = F.length ? `<div class="fotos">${F.map((x, i) => `<div class="foto">${x.url ? `<img src="${x.url}" alt="">` : '<span class="pdf">PDF</span>'}<small>${esc(x.f.name)}</small><button class="x" aria-label="Quitar" onclick="S.dia.files.splice(${i},1);pintarSel()">✕</button></div>`).join('')}</div>
    ${n > 1 ? `<label class="ck"><input type="checkbox" ${S.dia.unir ? 'checked' : ''} onchange="S.dia.unir=this.checked"><span class="tx">Unir las ${n} fotos en un solo PDF<small>Un documento de varias páginas, por ejemplo un check list de varias hojas.</small></span></label>` : ''}` : '';
}
async function lienzo(f, max) {
  let img;
  try { img = await createImageBitmap(f, { imageOrientation: 'from-image' }); }
  catch (e) { img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('No se pudo leer la foto ' + f.name)); i.src = URL.createObjectURL(f); }); }
  const k = Math.min(1, max / Math.max(img.width, img.height)), cv = document.createElement('canvas');
  cv.width = Math.round(img.width * k); cv.height = Math.round(img.height * k);
  const g = cv.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, cv.width, cv.height); g.drawImage(img, 0, 0, cv.width, cv.height);
  if (img.close) img.close(); else if (img.src && /^blob:/.test(img.src)) URL.revokeObjectURL(img.src);
  return cv;
}
const aBlob = (cv, q) => new Promise(res => cv.toBlob(res, 'image/jpeg', q));
async function pdfDeFotos(fotos) {
  await cargarJs('vendor/jspdf.umd.min.js');
  let pdf = null;
  for (const f of fotos) {
    const cv = await lienzo(f, 2000), ap = cv.width > cv.height, pw = ap ? 841.89 : 595.28, ph = ap ? 595.28 : 841.89;
    const k = Math.min((pw - 24) / cv.width, (ph - 24) / cv.height), w = cv.width * k, h = cv.height * k;
    if (!pdf) pdf = new window.jspdf.jsPDF({ unit: 'pt', format: 'a4', orientation: ap ? 'l' : 'p', compress: true }); else pdf.addPage('a4', ap ? 'l' : 'p');
    pdf.addImage(cv.toDataURL('image/jpeg', 0.85), 'JPEG', (pw - w) / 2, (ph - h) / 2, w, h);
  }
  return pdf.output('blob');
}
const nuevoUid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + '-' + Math.random().toString(36).slice(2));
async function guardarPapeles() {
  if (S.guardando) return;                 /* un segundo toque mientras se preparan las fotos no debe crear otro documento */
  const D = S.dia, y = S.ses.yo;
  D.fecha = $('#dFe').value || hoy(); D.detalle = $('#dDe').value.trim();
  if (!D.tipo) return toast('Elige el tipo: ART, RIT, Check list u Otros.', true);
  if (!D.files.length) return toast('Toma una foto o elige un archivo.', true);
  if (D.fecha > hoy()) return toast('La fecha no puede ser futura.', true);
  S.guardando = true;
  const btn = $('#dGuardar'), txt = btn ? btn.innerHTML : ''; if (btn) { btn.disabled = true; btn.innerHTML = '<span class="carg"></span> Preparando…'; }
  const fotos = D.files.filter(x => esFoto(x.f)).map(x => x.f), pdfs = D.files.filter(x => !esFoto(x.f)).map(x => x.f), docs = [], puestos = [];
  try {
    for (const f of pdfs) docs.push({ name: f.name, mime: 'application/pdf', blob: f });
    if (fotos.length > 1 && D.unir) docs.push({ name: 'fotos.pdf', mime: 'application/pdf', blob: await pdfDeFotos(fotos) });
    else for (const f of fotos) docs.push({ name: f.name.replace(/\.\w+$/, '') + '.jpg', mime: 'image/jpeg', blob: await aBlob(await lienzo(f, 2000), 0.85) });
    const t0 = Date.now();
    for (let i = 0; i < docs.length; i++) {
      const d = docs[i], uid = nuevoUid();
      if (!d.blob) throw new Error('No se pudo preparar ' + d.name + '.');
      await dbPut('cola', { uid: uid, owner: y.rut, t: S.ses.t, tipo: D.tipo, fecha: D.fecha, detalle: D.detalle, name: d.name, mime: d.mime, blob: new Blob([d.blob], { type: d.mime }), creado: t0 + i, estado: 'espera' });
      puestos.push(uid);
    }
  } catch (e) {
    /* o quedan todos los documentos de este guardado, o ninguno (así no hay envíos a medias ni repetidos al reintentar) */
    for (const u of puestos) await dbDel('cola', u).catch(() => { });
    S.guardando = false; if (btn && btn.isConnected) { btn.disabled = false; btn.innerHTML = txt; }
    return toast(sinEspacio(e) ? 'No queda espacio en el teléfono para guardar. Borra carpetas que ya no uses y vuelve a intentar.' : (e.message || String(e)), true);
  }
  S.guardando = false;
  D.files.forEach(x => { if (x.url) URL.revokeObjectURL(x.url); });
  S.dia = { tipo: D.tipo, fecha: D.fecha, detalle: '', files: [], unir: true };
  if (S.tab === 'diarios') vDiarios(); else contarPendientes();
  toast(docs.length + ' documento(s) guardado(s)' + (navigator.onLine ? '. Enviando…' : '. Se enviarán cuando vuelva la señal.'));
  registrarSync(); enviar(false, true);
}
function registrarSync() { if ('serviceWorker' in navigator) navigator.serviceWorker.ready.then(r => r.sync && r.sync.register('prev-envio')).catch(() => { }); }
async function contarPendientes() {
  if (!S.ses) return 0;
  const n = (await dbIndex('cola', 'owner', S.ses.yo.rut).catch(() => [])).length, b = $('#nPend');
  if (b) { b.hidden = !n; b.textContent = n; }
  return n;
}
async function pintarCola() {
  const el = $('#dCola'); if (!el || !S.ses) return;
  const L = (await dbIndex('cola', 'owner', S.ses.yo.rut).catch(() => [])).sort((a, b) => a.creado - b.creado), est = $('#dEstado');
  const err = L.filter(x => x.bloqueado).length;
  const cen = S.red === 'central', sinRed = !navigator.onLine || S.red === false;
  if (est) est.innerHTML = !L.length ? '<div class="okmsg">✓ Todo enviado a la página central.</div>'
    : `<div class="aviso">${L.length} documento(s) por enviar${err ? ' (' + err + ' con problema)' : ''}. ${S.enviando ? 'Enviando…' : cen ? 'La página central no responde (puede estar cerrada): quedan guardados en el teléfono y se envían solos cuando vuelva.' : sinRed ? 'Se enviarán solos cuando vuelva la señal.' : err === L.length ? 'Revisa los que tienen problema.' : 'Se envían solos en un momento.'}${!S.enviando && err < L.length && navigator.onLine ? ' <button class="btn sec chico" onclick="enviar(false,true)">Enviar ahora</button>' : ''}</div>`;
  el.innerHTML = L.length ? `<h3>Por enviar</h3><div class="lista">${L.map(x => `<div class="it cola ${x.bloqueado ? 'err' : ''}" style="cursor:default"><span class="ic">${/pdf/.test(x.mime) ? '📕' : '🖼'}</span><span class="tx"><b><i class="tag ${x.tipo}">${tipoTxt(x.tipo)}</i> ${fF(x.fecha)} ${esc(x.detalle)}</b>
      <small>${tam(x.blob.size)} · ${x.bloqueado ? '⚠ ' + esc(x.error) : x.estado === 'enviando' && S.enviando ? '⬆ Enviando…' : cen ? '⏳ Esperando a la página central' : sinRed ? '⏳ Esperando señal' : '⏳ En fila para enviar'}</small></span>
      ${x.bloqueado ? `<button class="btn sec chico" onclick="reintentar('${x.uid}')">Reintentar</button>` : ''}<button class="x" aria-label="Quitar" onclick="quitarCola('${x.uid}')">✕</button></div>`).join('')}</div>` : '';
  contarPendientes();
}
async function reintentar(uid) { const x = await dbGet('cola', uid); if (!x) return; x.bloqueado = 0; x.error = ''; x.estado = 'espera'; if (S.ses && x.owner === S.ses.yo.rut) x.t = S.ses.t; x.sesion = 0; x.intentos = 0; await dbPut('cola', x); pintarCola(); enviar(false, true); }
async function quitarCola(uid) { if (!confirm('¿Quitar este documento sin enviarlo?')) return; await dbDel('cola', uid); pintarCola(); }
/* silencio: sin aviso si no se está mirando la pestaña · forzar: lo pidió la persona (se salta la pausa entre intentos) */
async function enviar(silencio, forzar) {
  if (S.enviando || !navigator.onLine) { if (!navigator.onLine) marcarRed(false); if (S.tab === 'diarios') pintarCola(); return; }
  S.enviando = true;
  try {
    const r = await prevEnviarCola(() => { if (S.tab === 'diarios') pintarCola(); }, forzar);
    if (r.enPausa || r.ocupado) { /* sin novedad: no se tocó la red */ }
    else if (r.red) { marcarRed(r.central ? 'central' : false); if (forzar && !silencio) toast(r.central ? CENTRAL_TXT + ' Tus papeles se envían solos cuando vuelva.' : 'Sin conexión: tus papeles quedan guardados y se envían solos cuando vuelva la señal.', true); }
    else if (r.enviados) marcarRed(true);
    if (r.enviados) { if (!silencio || S.tab === 'diarios') toast(r.enviados + ' documento(s) enviado(s) a la página central ✓'); if (S.tab === 'diarios') { pintarMios(); refrescarMios(); } }
  } catch (e) { } finally { S.enviando = false; if (S.tab === 'diarios') pintarCola(); else contarPendientes(); }
}
async function pintarMios() {
  const el = $('#dMios'); if (!el || !S.ses) return;
  const m = await dbGet('kv', 'mios:' + S.ses.yo.rut).catch(() => null), L = (m && m.lista) || [];
  if (!L.length) { el.innerHTML = m ? '<div class="vacio">Todavía no has enviado papeles.</div>' : (navigator.onLine ? '<div class="vacio"><span class="carg"></span></div>' : '<div class="vacio">Sin señal: la lista se verá cuando haya conexión.</div>'); return; }
  const fechas = [...new Set(L.map(x => x.fecha))].sort().reverse();
  el.innerHTML = fechas.map(f => `<div class="box" style="padding:10px 12px"><b class="sm">${fF(f)}</b>${L.filter(x => x.fecha === f).map(x => {
    const hoyMismo = !x.creado || String(x.creado).slice(0, 10) === hoy();
    return `<div class="arch"><span>${/pdf/.test(x.mime) ? '📕' : '🖼'}</span><span class="tx"><i class="tag ${x.tipo}">${tipoTxt(x.tipo)}</i> ${esc(x.detalle || '')}<small>${tam(Number(x.tam))}${x.creado ? ' · subido ' + fF(x.creado) + ' ' + esc(String(x.creado).slice(11, 16)) : ' · recién enviado'}</small></span>
      <button class="btn sec chico" onclick="verMio('${x.id}')">Ver</button>${hoyMismo ? `<button class="btn sec chico" aria-label="Quitar" onclick="quitarMio('${x.id}')">🗑</button>` : ''}</div>`;
  }).join('')}</div>`).join('');
}
async function refrescarMios() {
  if (!navigator.onLine || !S.ses) return;
  try { const L = await api('app_diario_mios', {}); await dbPut('kv', { lista: L, t: Date.now() }, 'mios:' + S.ses.yo.rut); pintarMios(); } catch (e) { }
}
async function verMio(id) {
  const f = await cargando(null, () => api('app_archivo', { k: 'diario', id: id })); if (!f) return;
  const bytes = Uint8Array.from(atob(f.b64), c => c.charCodeAt(0));
  visor(new Blob([bytes], { type: f.mime }), f.name, f.name);
}
async function quitarMio(id) {
  if (!confirm('¿Quitar este documento de la página central? Solo se puede el mismo día en que se subió.')) return;
  const r = await cargando(null, () => api('app_diario_quitar', { id: id })); if (!r) return;
  const k = 'mios:' + S.ses.yo.rut, m = await dbGet('kv', k); if (m) { m.lista = m.lista.filter(x => x.id !== id); await dbPut('kv', m, k); }
  toast('Documento quitado'); pintarMios();
}

/* =================== instalar la app (ícono propio, separada del Bloc de notas) =================== */
let DIP = null;
const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); DIP = e; pintarInstalar(); });
window.addEventListener('appinstalled', () => { DIP = null; try { localStorage.setItem('prev.instalada', String(Date.now())); } catch (e) { } pintarInstalar(); toast('Listo: ábrela desde su ícono «Prevención».'); });
if (standalone()) try { localStorage.setItem('prev.instalada', String(Date.now())); } catch (e) { }   /* el Bloc de notas ya no pregunta: cada app tiene su ícono */
function htmlInstalar() {
  if (standalone()) return '';
  let no = false; try { no = localStorage.getItem('prev.inst-no') === '1'; } catch (e) { }
  if (no && !DIP) return '';
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent) && !/crios|fxios/i.test(navigator.userAgent);
  return `<div class="info"><b>📲 Instala Prevención en este teléfono</b><div class="sm" style="margin:2px 0 8px">${DIP ? 'Queda con su propio ícono, separada del Bloc de notas, y abre sin señal.' : ios ? 'En Safari toca Compartir ⬆️ y luego «Agregar a inicio».' : 'En Chrome abre el menú ⋮ y elige «Instalar aplicación» (o «Agregar a pantalla principal»).'}</div>
    <div class="fila">${DIP ? '<button class="btn chico" onclick="instalar()">Instalar</button>' : ''}<button class="btn sec chico" onclick="noInstalar()">Ahora no</button></div></div>`;
}
function pintarInstalar() { document.querySelectorAll('.slotInst').forEach(e => { e.innerHTML = htmlInstalar(); }); }
async function instalar() { const p = DIP; DIP = null; if (!p) return; p.prompt(); try { await p.userChoice; } catch (e) { } pintarInstalar(); }
function noInstalar() { try { localStorage.setItem('prev.inst-no', '1'); } catch (e) { } pintarInstalar(); }

/* =================== arranque =================== */
window.addEventListener('online', () => { marcarRed(true); const t = $('#cRedTxt'); if (t) t.hidden = true; if (S.ses) { enviar(true, true); if (S.tab === 'diarios') refrescarMios(); } });
window.addEventListener('offline', () => { marcarRed(false); const t = $('#cRedTxt'); if (t) t.hidden = false; if (S.tab === 'diarios') pintarCola(); });
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && S.ses) enviar(true, true); });
setInterval(() => { if (S.ses && navigator.onLine) contarPendientes().then(n => { if (n) enviar(true); }); }, 45000);
if ('serviceWorker' in navigator) {
  /* Esta página ya es Prevención: se deja la marca 'prev-marca' ANTES de registrar el service worker, para que la primera
     vez no recargue la página mientras la persona escribe. (La recarga de sw.js sigue sirviendo para el caso en que el
     Bloc de notas antiguo abrió esta dirección por error: esa página no deja la marca.) */
  const registrar = () => navigator.serviceWorker.register('sw.js').catch(() => { });
  if (window.caches && caches.open) caches.open('prev-marca').then(registrar, registrar); else registrar();
  navigator.serviceWorker.addEventListener('message', e => { if (e.data && e.data.tipo === 'cola' && S.ses) { if (S.tab === 'diarios') { pintarCola(); pintarMios(); refrescarMios(); } else contarPendientes(); } });
}
S.ses = leerSesion();
if (S.ses && S.ses.t && S.ses.yo) inicio(); else vEntrar();
