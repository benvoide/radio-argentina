# Radio Argentina — Explorador inteligente de radios argentinas

PWA (React + TypeScript + Vite + Tailwind + IndexedDB) para explorar y escuchar radios argentinas, filtrando por lo que **probablemente** están transmitiendo ahora (música / programa / desconocido) según los metadatos públicos de sus streams. No usa IA, no analiza audio, no usa mapas ni servicios pagos ni proxies de terceros.

> Versión 1 (local). **No está publicada**: no hay repositorio ni deploy hecho todavía.

## Cómo correrla localmente

Requisitos: Node.js ≥ 22.18 (probado con Node 24) y npm.

```bash
npm install
npm run dev          # servidor de desarrollo en http://localhost:5173
```

### Abrir la versión compilada (`dist/`)

`dist/` **no funciona abriendo `index.html` con doble clic** (`file://`): el navegador bloquea `fetch` de los JSON, el service worker y los módulos. Usá:

```bash
npm run build        # regenera dist/ (opcional, ya viene compilado)
npm run preview      # sirve dist/ en http://localhost:4173
```

### Calidad

```bash
npm run lint
npm run typecheck
npm test             # vitest (104 tests)
npm run test:e2e -- http://localhost:4173/ ./capturas     # Chrome/Chromium headless (playwright-core)
npm run test:playback                                     # prueba real de reproducción en una muestra
```

Los scripts de validación buscan Chrome del sistema (variable `CHROME_PATH` para indicar otro).

## Actualizar los datos

Los datos viven en `public/data/`:

| Archivo | Contenido |
|---|---|
| `stations.json` | Catálogo normalizado y deduplicado |
| `status.json` | Estado actual por emisora (música / programa / desconocido, confianza, texto, vencimiento) |
| `metadata-capabilities.json` | Qué método de metadatos sirve para cada emisora/servidor y cuándo volver a consultar |
| `manifest.json` | Versiones y hashes; la app solo descarga lo que cambió |

```bash
npm run collect          # junta fuentes y deduplica
npm run verify-streams   # prueba cada stream (ICY, CORS, HTTPS, tipo de servidor)
npm run metadata         # pasada de metadatos + clasificación (adaptativa; FORCE=1 consulta todo)
npm run poc              # regenera docs/POC.md con las mediciones de research/
```

Variables útiles: `APP_ORIGIN` (Origin usado para medir CORS), `FORCE=1`, `METADATA_MAX`, `SOURCES_DISABLE=radio-browser,...`.

## Deploy

Publicada en **GitHub Pages**: https://benvoide.github.io/radio-argentina/

- `ci.yml`: lint, typecheck, tests, build y deploy a Pages en cada push a `main`. El build usa `PAGES_BASE=/radio-argentina/` y lee datos de la rama `data` (`VITE_DATA_URL`). En local, `npm run preview` sigue sirviendo en `http://localhost:4173/` (base relativa).
- `catalog.yml`: recolecta el catálogo una vez por día.
- `verify-streams.yml`: verifica streams una vez por día.
- `metadata.yml`: pasada de metadatos cada 30 minutos.

Los datos se publican en una rama `data` como un único commit que se reescribe (el historial no crece). La app los lee desde `raw.githubusercontent.com`, con respaldo en los JSON empaquetados y en IndexedDB. Todos los workflows de datos comparten el grupo de concurrencia `radio-data`.

## Arquitectura (resumen)

Ver `docs/ARQUITECTURA.md`.

- `shared/`: código común a Node y navegador (tipos, normalización de texto, provincias/localidades, categorías, parsers ICY/Icecast/SHOUTcast/HLS, clasificador, scheduler adaptativo, deduplicación, validación de URLs).
- `scripts/`: recolectores, verificación de streams, actualización de metadatos, publicación, validación con navegador. Se ejecutan con Node directamente (`node scripts/x.ts`).
- `src/`: la app. Lista virtualizada, filtros (OR dentro de una dimensión, AND entre dimensiones), reproductor con un único `<audio>`, reintentos y streams alternativos, hls.js cargado bajo demanda, favoritas e historial en IndexedDB, configuración, tema claro/oscuro, service worker.
- Seguridad: anti-SSRF (resolución DNS y bloqueo de IPs privadas en cada redirección), límite por host (2 conexiones, 300 ms entre pedidos), solo se lee hasta el primer bloque ICY y se corta (**no se guarda audio**), CSP en el build, sin credenciales en el frontend.
- Clasificador por reglas: ante la duda, **desconocido**. "Artista - Tema" = música (confianza alta si se observan cambios de título en 2 h); palabras clave de programa al inicio = programa; texto fijo > 6 h, nombre de la radio, slogans, URLs o teléfonos = desconocido. Los estados vencen (música 20 min, programa 60 min, desconocido 15 min).
- Frecuencia de consulta adaptativa: 15 min si los metadatos cambian, 30 min si aún no se vieron cambios, 3 h con backoff si siempre vienen vacíos, 24 h si el servidor no soporta metadatos, backoff exponencial (30 min → 24 h) si la radio está caída. Icecast `status-json.xsl` se consulta una vez por servidor (con ETag/If-Modified-Since) y sirve para todas sus emisoras.

## Fuentes

Ver `docs/FUENTES.md`.

**Integradas**
- **Radio Browser** (API pública abierta, datos de dominio público): 1042 emisoras argentinas normalizadas.
- **Lista de radios argentinas de mammoli** (gist público en GitHub, obtenido por la API de GitHub): 1313 registros.

**Deshabilitadas (stubs documentados)**, por no tener un mecanismo autorizado: Radio Garden, Radios.com.ar, radios-argentinas.ar, radios-argentinas.org, Online Radio Box, Streema, MyRadioEnVivo, myTuner, TuneIn, Radios IM (sin API pública o licencia, o con robots.txt / términos que lo bloquean) y ENACOM (no publica un dataset abierto vigente con streams).

## Resultados de la prueba de concepto (mediciones reales, 28/11/2026)

Detalle completo en `docs/POC.md` (se genera desde `research/*.json`).

- **Catálogo:** 1621 emisoras únicas (2355 registros, 720 fusionadas por deduplicación). AM 90, FM 735, online/sin frecuencia 796.
- **Provincias:** las 24 jurisdicciones tienen emisoras, pero solo **574 (35,4 %)** tienen provincia conocida: la mayoría de las fuentes solo dicen "Argentina".
- **Streams:** 958/1621 emisoras (59,1 %) con al menos un stream que responde. De ellas, 811 (84,7 %) reproducibles desde una página HTTPS. CORS abierto en el 93,1 % de los streams OK. ICY en el 90,1 %.
- **Metadatos:** 26 % de las emisoras devuelven algún texto, pero solo el **8,3–9,1 %** tiene metadatos útiles (música o programa) según la corrida. Última corrida: música 139, programa 1, desconocido 1481. Las radios argentinas casi nunca publican el nombre del programa en los metadatos, así que **"Programas" queda casi vacío** y la mayoría de las emisoras quedan como "Desconocido". La categoría *Desconocido* es la esperable, no un error.
- **Reproducción real (Chrome headless):** sobre una muestra aleatoria de 60 emisoras de todo el catálogo, 33 (55 %) sonaron y 31 (51,7 %) por HTTPS. Entre las que la verificación marcó como disponibles, 32/34 (94,1 %). Mediana de 1,4 s hasta empezar a sonar.
- **Duración del pipeline:** verificación de streams 159 s; pasada de metadatos completa ~50 s y ~1000 pedidos HTTP.

## Limitaciones conocidas

- La clasificación depende de lo que cada radio publica. La mayoría no publica nada útil, y "Programas" casi no tiene emisoras (1 en la última corrida).
- Las radios que solo tienen stream `http://` no suenan desde un sitio HTTPS (contenido mixto). Se ofrece abrir el sitio oficial.
- Desde el navegador solo se actualizan en vivo las emisoras Icecast con CORS abierto (95). El resto se actualiza en las corridas del servidor (cada 15 min como mínimo).
- La provincia y la localidad se infieren del nombre o la ciudad cuando la fuente no las trae. Puede haber errores y muchas emisoras quedan sin ubicación.
- Los géneros y temas "habituales" vienen de las etiquetas de las fuentes, que no siempre son precisas.
- Por defecto se ocultan las emisoras sin stream disponible (se pueden mostrar en Configuración).
- Las cifras son de un momento puntual. Las radios cambian de URL con frecuencia y por eso se verifican todos los días.
