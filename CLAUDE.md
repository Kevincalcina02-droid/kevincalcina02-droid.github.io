# Sitio con dos apps independientes

Este repositorio publica **dos apps distintas** en el mismo sitio de GitHub Pages. Nunca deben mezclar sus datos ni sus envíos.

| App | Carpeta | Servidor (Apps Script) | Datos en el teléfono |
|---|---|---|---|
| **Operaciones — Bloc de notas** | raíz `/` (`index.html`, `sw.js`, `manifest.webmanifest`, íconos) | «Reportes de Operaciones» | `localStorage` `ro:*`, `ro-tok`; IndexedDB `ro-app`, `ro-app-fotos` (fotos de las notas) |
| **Prevención — Carpeta y papeles diarios** | `/prevencion/` (todo lo suyo está ahí) | «Registro de Prevención» | `localStorage` `prev.*`; IndexedDB `prevencion-app` |
| **Hidrojet — App Operador** | `/hidrojet-operador/` | «Informes Hidrojet - Contrato 4600031622» | `localStorage` `mi_hj_*`; IndexedDB `mi_hj_srv` |
| **Hidrojet — App Supervisor** | `/hidrojet-supervisor/` | «Informes Hidrojet - Contrato 4600031622» | `localStorage` `mi_hj_*`; IndexedDB `mi_hj_srv` |
| **Entrega de EPP — app sin señal** | `/entrega-epp/` | «Entrega de EPP - datos» (implementación aparte «App sin señal», función `doPost`) | `localStorage` `epp*`; IndexedDB `epp-app-kv`, `epp-app-cache` |

## Reglas al actualizar la app de la raíz (Operaciones)

La app de la raíz vive en `/index.html` y su service worker cubre todo el sitio. Para que no se "trague" a Prevención, al regenerar sus archivos **hay que conservar**:

La herramienta que la regenera (`pwa.py`) ya conserva `prevencion/`, `selector.js`, `CLAUDE.md` y `.nojekyll`, y escribe las tres cosas de abajo; si se regenera con otra herramienta, revisar que sigan.

1. **`sw.js`** — primera línea del manejador `fetch`, justo después de `var u=new URL(r.url);`:
   ```js
   if(u.origin===location.origin&&/^\/prevencion(\/|$)/.test(u.pathname))return;
   ```
   Sin esto, en los teléfonos con el Bloc de notas instalado, al abrir Prevención se muestra el Bloc de notas.
   Justo después va la misma exclusión para las apps Hidrojet:
   ```js
   if(u.origin===location.origin&&/^\/hidrojet-(operador|supervisor)(\/|$)/.test(u.pathname))return;
   ```
   Y después, la de la app Entrega de EPP:
   ```js
   if(u.origin===location.origin&&/^\/entrega-epp(\/|$)/.test(u.pathname))return;
   ```
2. **`index.html`** — en el `<head>`, después de los `<link rel="icon">`:
   ```html
   <script src="selector.js"></script>
   ```
   `selector.js` muestra «¿Qué app quieres abrir?» solo si en ese teléfono también hay sesión de Prevención y Prevención no está instalada con su propio ícono. No lee ni toca los datos de ninguna app.

3. **`manifest.webmanifest`** — el alcance del Bloc de notas es solo su página, con el mismo `id` de siempre:
   ```json
   "id": "./", "start_url": "./index.html", "scope": "./index.html",
   ```
   Si vuelve a `"scope": "./"`, Android considera que Prevención es parte del Bloc de notas y **no deja instalarla** como app propia (solo ofrece «Abrir en Bloc de notas»). `selector.js` lleva `/` a `/index.html`.

## Reglas para Prevención

- Todo vive dentro de `/prevencion/`; su service worker tiene alcance `/prevencion/`.
- **`prevencion/sw.js`** — en `activate`, la **primera vez** en cada teléfono (no existe la caché `prev-marca`) recarga una vez las ventanas de Prevención y crea esa marca. Así, si el Bloc de notas antiguo de la raíz abrió por error la dirección de Prevención, se corrige solo en un segundo. No quitarlo ni borrar la caché `prev-marca`; las actualizaciones normales de Prevención no recargan nada.
- **`prevencion/app.js`** — la página de Prevención crea ella misma la caché `prev-marca` **antes** de registrar su service worker. Así la primera vez no se recarga mientras la persona escribe su nombre o su RUT (antes se le borraba lo escrito). La recarga de `sw.js` sigue funcionando para el caso del Bloc de notas antiguo, porque esa página no ejecuta `app.js` y no deja la marca.
- **`prevencion/sw.js`** — solo guarda como app una respuesta buena y de este mismo sitio (ni errores 5xx ni la página de un portal wifi); si la red responde mal, muestra la app guardada.
- `app.js` y `cola.js` se publican juntos (misma versión): `app.js` usa funciones de `cola.js` (`prevEnviarCola`, `prevHayInternet`, `prevCentralViva`).
- No escribir archivos en la raíz salvo `selector.js` (y este `CLAUDE.md`).

## Reglas para las apps Hidrojet

- Cada una vive dentro de su carpeta (`/hidrojet-operador/`, `/hidrojet-supervisor/`) con su propio `sw.js` (alcance = su carpeta) y `manifest.webmanifest` con `id` propio.
- Los archivos se generan con `build.py` del proyecto Informes Hidrojet (el servidor de Apps Script debe estar en la misma versión o una posterior: se publica primero el servidor); no editarlos a mano.
- Su `sw.js` solo borra las copias propias (`hidrojet-operador-*` / `hidrojet-supervisor-*`), nunca las de las otras apps del sitio. Los envíos pendientes se hacen bajo el candado `hj-flush` (página y envío en segundo plano no se pisan).
- Cada app guarda su sesión aparte (`mi_hj_sess_op` / `mi_hj_sess_sup`); la cola de envíos y los borradores están en IndexedDB `mi_hj_srv`.
- No llevan la dotación (nombres/RUT): la descargan del servidor de Apps Script.

## Reglas para la app Entrega de EPP

- Vive dentro de `/entrega-epp/` con su propio `sw.js` (alcance = su carpeta; cachés `epp-app-*` y la marca `eppmarca`) y `manifest.webmanifest` con `id` propio.
- Se genera con `mkapp.py` del proyecto «Entrega de EPP» a partir de la página central; no editar a mano.
- Solo tiene «Entregar EPP» y «Registros»; el servidor (doPost) solo le permite esas funciones y los datos de EPP.
- No lleva la dotación ni otros datos personales: los descarga del servidor después de que el administrador aprueba el teléfono.
- La primera vez en cada teléfono, su `sw.js` recarga una vez la página si no es la app de EPP (corrige el caso del Bloc de notas antiguo).
