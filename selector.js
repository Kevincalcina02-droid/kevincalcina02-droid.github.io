/* Selector entre las dos apps del sitio:
 *   · Operaciones (Bloc de notas)  → esta raíz (/)
 *   · Prevención (carpeta y papeles diarios) → /prevencion/
 * Solo aparece al abrir el Bloc de notas en un teléfono donde también se usa Prevención (hay sesión de Prevención)
 * y Prevención no está instalada como app propia (si lo está, cada una se abre desde su ícono).
 * Si se usa una sola, se abre esa directo. Cada app guarda y envía sus datos por separado: este archivo solo
 * muestra la elección, no lee ni toca los datos de ninguna de las dos. */
(function () {
  try {
    /* el Bloc de notas vive en /index.html (su alcance es solo esa página, para no tomar /prevencion/) */
    if (/\/$/.test(location.pathname)) { location.replace(location.pathname + 'index.html' + location.search + location.hash); return; }
    var q = new URLSearchParams(location.search);
    if (q.get('app') === 'ops') { sessionStorage.setItem('sel:ok', '1'); return; }   /* viene desde Prevención: Operaciones directo */
    if (sessionStorage.getItem('sel:ok')) return;                                        /* ya eligió en esta apertura */
    var prev = null; try { prev = JSON.parse(localStorage.getItem('prev.ses') || 'null'); } catch (e) { }
    if (!prev || !prev.t) return;                                                        /* no usa Prevención: Operaciones como siempre */
    var inst = Number(localStorage.getItem('prev.instalada') || 0);
    if (inst && Date.now() - inst < 30 * 864e5) return;                                  /* Prevención tiene su propio ícono: cada app por su lado */
    var nombre = (prev.yo && prev.yo.nombre ? String(prev.yo.nombre).split(' ')[0] : '');
    var css = document.createElement('style');
    css.textContent = '#selApp{position:fixed;inset:0;z-index:2147483000;display:flex;align-items:center;justify-content:center;padding:20px;background:#eef2f6;font:15px/1.45 system-ui,-apple-system,"Segoe UI",Roboto,Arial,sans-serif;color:#14202e}'
      + '@media (prefers-color-scheme:dark){#selApp{background:#0f151c;color:#e8eef5}#selApp .op{background:#18212b;border-color:#2b3947}#selApp small{color:#9aabbd}}'
      + '#selApp .cj{width:100%;max-width:420px}#selApp h1{font-size:20px;margin:0 0 4px;text-align:center}#selApp p{margin:0 0 18px;text-align:center;color:#5b6b7d;font-size:14px}'
      + '#selApp .op{display:flex;align-items:center;gap:14px;width:100%;text-align:left;background:#fff;border:2px solid #cfd7e1;border-radius:16px;padding:16px;margin-bottom:12px;cursor:pointer;font:inherit;color:inherit}'
      + '#selApp .op img{width:52px;height:52px;border-radius:12px;flex:0 0 auto}#selApp b{display:block;font-size:17px}#selApp small{display:block;color:#5b6b7d;font-size:13px}';
    document.head.appendChild(css);
    var dibujar = function () {
      if (document.getElementById('selApp')) return;
      var d = document.createElement('div'); d.id = 'selApp';
      d.innerHTML = '<div class="cj"><h1>' + (nombre ? 'Hola, ' + nombre.replace(/[<>&"]/g, '') + '. ' : '') + '¿Qué app quieres abrir?</h1><p>Cada una guarda y envía su información por separado.</p>'
        + '<button type="button" class="op" id="selOps"><img src="icon-192.png" alt=""><span><b>Operaciones</b><small>Bloc de notas del capataz</small></span></button>'
        + '<button type="button" class="op" id="selPrev"><img src="prevencion/icon-192.png" alt=""><span><b>Prevención</b><small>Carpeta de cuadrilla y papeles diarios</small></span></button></div>';
      document.body.appendChild(d);
      document.getElementById('selOps').onclick = function () { sessionStorage.setItem('sel:ok', '1'); d.remove(); };
      document.getElementById('selPrev').onclick = function () { location.href = 'prevencion/'; };
    };
    if (document.body) dibujar(); else document.addEventListener('DOMContentLoaded', dibujar);
  } catch (e) { }
})();
