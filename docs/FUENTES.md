# Fuentes investigadas

Investigación realizada el 28/11/2026. Criterio: integrar solo fuentes con API pública, dataset abierto o
licencia que permita la reutilización; no evadir restricciones (robots.txt, términos de uso, APIs privadas).
Cada fuente es un recolector independiente en `scripts/collectors/` y se habilita/deshabilita en
`scripts/collectors/index.ts` (o con la variable `SOURCES_DISABLE=id1,id2`).

## Integradas

| Fuente | Mecanismo | Licencia / condiciones | Qué aporta |
|---|---|---|---|
| **Radio Browser** (`radio-browser`) | API JSON pública `GET /json/stations/bycountrycodeexact/AR` (mirrors de1, de2, fi1, all) con User-Agent descriptivo | Base comunitaria abierta, API documentada y gratuita, sin clave | Nombre, stream resuelto, logo, sitio web, tags (géneros/temáticas habituales), provincia (texto libre, se normaliza), códec, bitrate, HLS |
| **Gist "Radios Argentinas"** de Carlos Mammoli (`mammoli-gist`) | API pública de Gists de GitHub (`/gists/21ce6e3ba07486bcd16a28cda967f0d9`), archivos TSV `radios_argentinas_mammoli.txt` y `radios_nacionales.txt` | Listado público de URLs; el proyecto original es MIT (github.com/camammoli/radio). Se mantiene la atribución | URL, nombre, provincia/sección; listado clásico de AM/FM nacionales con frecuencia |

Notas:
- **mammoli.ar/radio cerró el 11/11/2026** (lo informa su página de proyecto); su API `stations.json` ya no se usa. El gist sigue publicado y es estático.
- Del gist se excluyen secciones de otros países (Uruguay, etc.) y escáneres aeronáuticos (Broadcastify), que no son emisoras.
- De Radio Browser se excluyen entradas de TV/video (códec H.264/FLV), podcasts y canales de YouTube.

## Investigadas y NO integradas (adaptadores deshabilitados, documentados)

| Fuente | Motivo |
|---|---|
| Radio Garden | Sin API pública documentada; `robots.txt` bloquea `/api/ara/content/listen/` y `/api/search`. Se usa solo como referencia conceptual (sin mapa). |
| Radios.com.ar | No respondió durante la investigación; sin API ni licencia de datos. |
| Radios Argentinas (radios-argentinas.ar) | Sitio comercial sin API ni licencia de reutilización; extraer HTML no está autorizado explícitamente. |
| Radios Argentinas Online (radios-argentinas.org) | `robots.txt` con varios `Disallow: /`. |
| Online Radio Box | Directorio comercial sin API pública; términos no autorizan extracción. |
| Streema | Sin API abierta; `robots.txt` bloquea `/player`. |
| MyRadioEnVivo | `robots.txt` bloquea `/radio-api`. |
| myTuner | `robots.txt` bloquea la mayor parte del sitio; API solo para socios. |
| TuneIn | API para socios; `robots.txt` bloquea `/api*` y `/tuner*`. |
| Radios IM | Sin API ni licencia de datos. |
| ENACOM | No hay dataset abierto vigente de emisoras (el CSV de licenciatarios publicado es de servicios TIC, no de radios). La tabla HTML de permisos FM tiene nombre/frecuencia/localidad pero no streams: útil a futuro para enriquecer frecuencia y localidad, no para el catálogo reproducible. |
| Otros repos/M3U públicos | El gist de Mammoli ya consolida el gist histórico de pisculichi. No se encontraron otros datasets argentinos con licencia clara y mantenidos. |

## Metadatos en vivo

| Mecanismo | Implementado | Detalle |
|---|---|---|
| ICY `StreamTitle` | Sí | Socket propio: lee solo hasta el primer bloque (`icy-metaint` + 1 + n·16 bytes) y cierra. Acepta respuestas `ICY 200 OK`. |
| Icecast `status-json.xsl` | Sí | Una petición por servidor sirve a todas sus emisoras; ETag/If-Modified-Since; si tiene CORS abierto, el navegador también lo consulta. |
| SHOUTcast v2 `/stats?sid=1&json=1` y v1 `/7.html` | Sí | Solo cuando el stream está en la raíz del servidor (una emisora). |
| HLS `#EXTINF` | Sí (liviano) | Lee la media playlist (texto) y toma el título si existe. No se leen segmentos ni ID3 (sería descargar audio). |
| ID3 en HLS | No | Requiere descargar segmentos de audio: excluido por diseño. |
| APIs "now playing" oficiales de emisoras | No en v1 | Cada emisora tiene la suya (sin estándar). La arquitectura permite agregar adaptadores en `scripts/update-metadata.ts`. |
| Grillas de programación | No en v1 | Por especificación no confirman lo que suena; quedarían como información complementaria. |
