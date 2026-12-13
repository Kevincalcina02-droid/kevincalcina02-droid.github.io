# Bloc de notas — app del capataz

App instalable (Android, iPhone y PC) con el **Bloc de notas** de los capataces.

- Abre y funciona **sin señal**; lo anotado queda guardado en el equipo y **se sube solo** a la página central (Google Apps Script) al volver la conexión.
- Cada capataz elige su turno (A o B) y su nombre una vez, y ve **sus** notas hechas en cualquier celular o PC.
- Instalar: abrir el enlace en Chrome → menú ⋮ → «Instalar aplicación» (iPhone: Safari → Compartir → «Agregar a inicio»).

Generado a partir del servidor «Reportes de Operaciones». Versión v27.

---

## Prevención — Carpeta de cuadrilla y papeles diarios (`/prevencion/`)

App instalable para **capataces, operadores y operadores robóticos**, conectada al servidor «Registro de Prevención».

- **Carpeta de cuadrilla:** el capataz elige a su cuadrilla (puede incluir operadores robóticos) y los procedimientos; se bajan el procedimiento, las pruebas, las difusiones y los certificados de cada uno, y quedan guardados en el teléfono (se abren sin señal). Se pueden descartar certificados que no se necesiten y borrar archivos o carpetas. Los operadores y robóticos arman su propia carpeta, sin capataz.
- **Papeles diarios:** ART, RIT, check list y otros, en foto o PDF. Si no hay señal quedan guardados y se envían solos al volver la conexión.
- Cada persona entra con su turno, su nombre y su RUT; la sesión queda abierta hasta que la cierre, y solo ve lo suyo.
- Enlace: https://kevincalcina02-droid.github.io/prevencion/

> **Dos apps, un sitio:** si en un teléfono se usan las dos, al abrir el Bloc de notas aparece «¿Qué app quieres abrir?» (`selector.js`). Cada app guarda y envía sus datos por separado. Reglas para regenerar los archivos de la raíz sin romper esto: ver `CLAUDE.md`.
