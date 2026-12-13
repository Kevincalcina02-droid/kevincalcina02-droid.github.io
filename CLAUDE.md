# Sitio con dos apps independientes

Este repositorio publica **dos apps distintas** en el mismo sitio de GitHub Pages. Nunca deben mezclar sus datos ni sus envíos.

| App | Carpeta | Servidor (Apps Script) | Datos en el teléfono |
|---|---|---|---|
| **Operaciones — Bloc de notas** | raíz `/` (`index.html`, `sw.js`, `manifest.webmanifest`, íconos) | «Reportes de Operaciones» | `localStorage` `ro:*`, `ro-tok`; IndexedDB `ro-app` |
| **Prevención — Carpeta y papeles diarios** | `/prevencion/` (todo lo suyo está ahí) | «Registro de Prevención» | `localStorage` `prev.*`; IndexedDB `prevencion-app` |

## Reglas al actualizar la app de la raíz (Operaciones)

La app de la raíz vive en `/index.html` y su service worker cubre todo el sitio. Para que no se "trague" a Prevención, al regenerar sus archivos **hay que conservar**:

1. **`sw.js`** — primera línea del manejador `fetch`, justo después de `var u=new URL(r.url);`:
   ```js
   if(u.origin===location.origin&&/^\/prevencion(\/|$)/.test(u.pathname))return;
   ```
   Sin esto, en los teléfonos con el Bloc de notas instalado, al abrir Prevención se muestra el Bloc de notas.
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
- No escribir archivos en la raíz salvo `selector.js` (y este `CLAUDE.md`).
