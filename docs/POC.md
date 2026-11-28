# Resultados reales de la prueba de concepto (Fase 1)

Generado automáticamente por `npm run poc` el 2026-11-28T21:58:00.231Z. Todos los números salen de mediciones guardadas en `research/`.

## Catálogo

- Emisoras únicas: **1621** (catálogo generado 2026-11-28T21:42:43.477Z).
- Fusiones por deduplicación: 720.
- Fuente `radio-browser`: 1042 registros.
- Fuente `mammoli-gist`: 1313 registros.
- Fuente `radio-garden`: deshabilitada.
- Fuente `radios-com-ar`: deshabilitada.
- Fuente `radios-argentinas-ar`: deshabilitada.
- Fuente `radios-argentinas-org`: deshabilitada.
- Fuente `onlineradiobox`: deshabilitada.
- Fuente `streema`: deshabilitada.
- Fuente `myradioenvivo`: deshabilitada.
- Fuente `mytuner`: deshabilitada.
- Fuente `tunein`: deshabilitada.
- Fuente `radios-im`: deshabilitada.
- Fuente `enacom`: deshabilitada.
- Tipo: AM 90, FM 735, online/sin frecuencia identificada 796.
- Con provincia conocida: 574 (35.4 %); con localidad: 225.
- Provincias cubiertas: 24 de 24 (23 provincias + CABA). Sin emisoras: ninguna.

| Provincia | Emisoras |
|---|---|
| Buenos Aires | 161 |
| Ciudad Autónoma de Buenos Aires | 58 |
| Córdoba | 56 |
| Santa Fe | 55 |
| Mendoza | 45 |
| Río Negro | 23 |
| Salta | 16 |
| Corrientes | 16 |
| Entre Ríos | 15 |
| La Pampa | 15 |
| Neuquén | 14 |
| Misiones | 13 |
| Chubut | 13 |
| Chaco | 13 |
| Jujuy | 13 |
| San Luis | 10 |
| Tucumán | 10 |
| San Juan | 8 |
| Santa Cruz | 6 |
| Tierra del Fuego | 5 |
| Formosa | 3 |
| Catamarca | 2 |
| Santiago del Estero | 2 |
| La Rioja | 2 |

## Verificación de streams

Medición del 2026-11-28T21:45:30.503Z (duración 159 s, timeout 8000 ms, Origin de prueba https://benvoide.github.io).

- Streams probados: 1751; responden con audio: 1075 (61.4 %).
- Emisoras con al menos un stream disponible: **958 / 1621 (59.1 %)**.
- Emisoras reproducibles desde una página HTTPS (stream https o http con variante https verificada): **811 (84.7 % de las disponibles)**.
  - Streams OK nativos https: 860; http con variante https: 60; solo http: 155.
- CORS (Access-Control-Allow-Origin en el stream): 1001 streams (93.1 % de los OK); emisoras: 888.
- Soporte ICY (icy-metaint): 969 (90.1 % de los OK); con StreamTitle no vacío en el primer bloque: 471.
- Servidores: shoutcast 450, other 447, icecast 178.
- Playlists encontradas: hls 53, unknown 3.
- Tiempo hasta el primer byte (OK): mediana 817 ms, p90 1382 ms. Tiempo total por sonda (incluye leer hasta el bloque ICY): mediana 1056 ms, p90 2067 ms.

Errores más frecuentes:

| Error | Streams |
|---|---|
| timeout | 276 |
| ECONNREFUSED | 113 |
| dns-error | 107 |
| http-404 | 70 |
| http-401 | 35 |
| tls-error | 14 |
| http-403 | 12 |
| content-type:text/html | 9 |
| content-type:text/html; charset=utf-8 | 8 |
| http-502 | 7 |
| closed | 6 |
| http-400 | 5 |
| http-503 | 4 |
| blocked-private-address | 2 |
| content-type:text/html;  charset=iso-8859-1 | 2 |
| too-many-redirects | 1 |
| http-406 | 1 |
| http-525 | 1 |
| content-type:image/png | 1 |
| ECONNRESET | 1 |
| bad-status-line | 1 |

## Metadatos y clasificación

### Corrida 2026-11-28T21:45:30.775Z

- Emisoras consultadas: 1621; peticiones HTTP: 1003; duración: 50 s.
- Con texto de metadatos (cualquier método): 422 (26.0 %).
- Métodos: none (error) 663, icecast-json 127, shoutcast-json 249, icy 523, hls-extinf 43, none 14, icy (error) 2.
- Clasificación: unknown 1474 (90.9 %), program 1 (0.1 %), music 146 (9.0 %).
- **Metadatos útiles (música o programa): 147 (9.1 % de las consultadas)**.

### Corrida 2026-11-28T21:55:42.436Z

- Emisoras consultadas: 1621; peticiones HTTP: 993; duración: 55 s.
- Con texto de metadatos (cualquier método): 420 (25.9 %).
- Métodos: none (error) 663, icy 524, icecast-json 127, shoutcast-json 249, hls-extinf 43, none 14, icy (error) 1.
- Clasificación: unknown 1486 (91.7 %), program 1 (0.1 %), music 134 (8.3 %).
- **Metadatos útiles (música o programa): 135 (8.3 % de las consultadas)**.

### Corrida 2026-11-28T21:57:10.126Z

- Emisoras consultadas: 1621; peticiones HTTP: 993; duración: 50 s.
- Con texto de metadatos (cualquier método): 420 (25.9 %).
- Métodos: none (error) 663, icecast-json 127, shoutcast-json 249, icy 525, hls-extinf 43, none 14.
- Clasificación: unknown 1481 (91.4 %), program 1 (0.1 %), music 139 (8.6 %).
- **Metadatos útiles (música o programa): 140 (8.6 % de las consultadas)**.

Motivos de clasificación (estado publicado actual):

| Motivo | Emisoras |
|---|---|
| fetch-error | 663 |
| no-metadata | 538 |
| artist-title-pattern+observed-changes | 113 |
| ambiguous-single-phrase | 111 |
| station-name | 78 |
| generic-text | 30 |
| ambiguous-separator-text | 22 |
| artist-title-pattern | 21 |
| ambiguous-multi-separator | 14 |
| ad-or-slogan | 14 |
| url-or-contact | 10 |
| structured-track-metadata | 5 |
| program-keywords | 1 |
| ambiguous-program-or-track | 1 |

Confianza de las clasificaciones música/programa:

| Estado/confianza | Emisoras |
|---|---|
| music/high | 118 |
| music/medium | 21 |
| program/medium | 1 |

### Volumen de peticiones

Con la caché adaptativa, la última corrida consultó 1621 emisoras con 993 peticiones. Si cada corrida de 15 min consultara todo, serían ~95328 peticiones/día; en la práctica la caché (TTL por emisora, backoff y reintento diario para emisoras sin metadatos) reduce ese número (ver `nextCheckAt` en metadata-capabilities.json).

### Endpoints compartidos por servidor

- Servidores Icecast con status-json accesible: 132; de ellos con CORS abierto (consultables desde el navegador): 97.
- SHOUTcast v2 (/stats json): 241; SHOUTcast v1 (/7.html): 0.
- Emisoras con actualización directa desde el navegador (browserMetadataUrl): 95.

## Reproducción real en navegador (Chrome headless)

Medición del 2026-11-28T21:50:43.561Z: muestra aleatoria (semilla fija) de 60 emisoras de todo el catálogo; éxito = el elemento <audio> llega al evento "playing".

- Reproducen: **33/60 (55 %)**.
- Reproducen con un stream HTTPS (válido en GitHub Pages): **31/60 (51.7 %)**.
- Entre las emisoras de la muestra marcadas como disponibles por la verificación: 32/34 (94.1 %).
- Mediana hasta empezar a sonar: 1430 ms.
- Fallos: timeout-12s 13, media-error-4 14.

