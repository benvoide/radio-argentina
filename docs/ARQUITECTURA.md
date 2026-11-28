# Arquitectura

```
                     GitHub Actions (cron, sin servidor propio)
 ┌────────────────────────────┬──────────────────────────┬───────────────────────────────┐
 │ catalog.yml (24 h)         │ verify-streams.yml (24 h)│ metadata.yml (30 min)         │
 │ collect.ts                 │ verify-streams.ts        │ update-metadata.ts            │
 │  recolectores → normalizar │  playlists/redirecciones │  caché vencida → agrupar por  │
 │  → deduplicar              │  formato/HTTPS/CORS/ICY  │  servidor → status-json/stats │
 │                            │  → dedupe post-resolución│  /ICY mínimo → clasificador   │
 └─────────────┬──────────────┴────────────┬─────────────┴───────────────┬───────────────┘
               ▼                           ▼                             ▼
         rama `data` (un único commit, force-push): stations.json, status.json,
         metadata-capabilities.json, station-format.json, manifest.json  ──► raw.githubusercontent.com (CORS *)
                                                                │
 ci.yml: lint + typecheck + tests + build → GitHub Pages (app estática + instantánea de datos)
                                                                │
                               Navegador (React + IndexedDB + service worker)
          manifest.json → descarga solo archivos con hash distinto → IndexedDB → listado virtualizado
          + refresco bajo demanda (solo endpoints con CORS) de visibles/favoritas/seleccionada
```

## Decisiones

- **Sin backend**: todo es JSON estático. El frontend nunca depende de un proxy.
- **Datos dinámicos fuera del deploy**: los metadatos se actualizan cada 30 min; en vez de redeplegar Pages, se publica la
  rama `data` como un único commit (sin historial que crezca) y la app la lee desde raw.githubusercontent.com.
  Si esa URL falla, la app usa la instantánea incluida en el deploy y, sin conexión, la copia en IndexedDB.
- **Persistencia entre corridas**: la rama `data` (no Actions Cache). Cada workflow restaura los JSON publicados,
  trabaja y publica solo si algo relevante cambió. Un único grupo de concurrencia `radio-data` evita que
  catálogo y estados se desincronicen.
- **Código compartido** (`shared/`): tipos, normalización, categorías, parsers, clasificador, caché y deduplicación se
  usan tanto en Node (scripts) como en el navegador. Node 22.18+ ejecuta TypeScript directamente (type stripping),
  sin paso de compilación para los scripts.

## Modelo de datos

- `stations.json`: catálogo (id estable, nombre, logo, frecuencia, tipo, localidad, provincia, sitio, géneros y temáticas
  **habituales**, streams con códec/bitrate/https/cors/ok/httpsUpgrade/icy/server, fuentes, ids externos, disponibilidad,
  fecha de verificación).
- `status.json`: estado actual por emisora (`music | program | unknown`), metadatos originales (`raw`) y parseados,
  géneros/temáticas **del contenido actual** (separados de los habituales), fuente, confianza, motivo,
  `checkedAt` (consulta), `observedChangeAt` (primera vez que se vio ese título = cambio real), `sourceUpdatedAt`,
  `expiresAt`, `online`.
- `metadata-capabilities.json`: por emisora (métodos, endpoints, ICY/Icecast/SHOUTcast, CORS, URL consultable desde el
  navegador, último éxito, errores y vacíos consecutivos, próxima consulta, intervalo recomendado, historial de título)
  y por servidor (status-json/stats disponibles, CORS, ETag/Last-Modified).
- `manifest.json`: versiones (hash) de catálogo y estados, fecha, cantidad de emisoras y sha256/bytes de cada archivo.

## Clasificador (`shared/classifier/`)

Reglas determinísticas en orden; ante la duda, `unknown`:

1. Fuera de línea → unknown.
2. Metadatos estructurados (artista + título separados, p. ej. Icecast) → music (alta).
3. Programa estructurado → program (alta).
4. Sin texto / placeholders ("Unknown", "En vivo", "AutoDJ", "Hi-Fi Internet Stream", "-") → unknown.
5. Mismo texto > 6 h sin cambios observados → unknown (`static-metadata`).
6. URLs, teléfonos, WhatsApp, publicidad, slogans, separadores → unknown.
7. Nombre (o variante) de la emisora → unknown.
8. "Equipo vs Equipo" → program (deportes, fútbol).
9. Palabras clave de contenido hablado (noticiero, informativo, programa, entrevista, "en vivo con", relato…) en la
   primera parte del texto → program. Si la palabra aparece solo en el posible título de una canción → unknown (ambiguo).
10. "Artista - Título" que pasa las exclusiones (horarios, días, nombre de emisora, "Varios", números) → music;
    confianza **media** en la primera observación y **alta** si ya se observaron cambios de título recientes.
11. Todo lo demás → unknown.

Nunca se usa AM/FM, el género habitual ni la descripción de la emisora para decidir el estado actual.
Expiración: música 20 min, programa 60 min, desconocido 15 min (configurable en `shared/classifier/config.ts`).
Vencido ⇒ la UI muestra "Desconocido" y, si hay, el último dato como histórico.

## Caché adaptativa (`shared/schedule.ts`)

Cada emisora tiene su `nextCheckAt`: 15 min si sus metadatos cambian, 30 min si aún no se vieron cambios, 3 h+ con
backoff si devuelve vacío repetidamente, 24 h si no soporta metadatos, backoff exponencial (desde 30 min, tope 24 h)
si está caída. Límites: concurrencia global, máximo 2 conexiones y 300 ms entre peticiones por servidor, timeouts,
tope de bytes por respuesta y redirecciones validadas.

## Seguridad

- Anti-SSRF en scripts: se resuelve DNS y se bloquean IPs privadas, loopback, link-local, CGNAT y multicast; también en
  cada redirección. Solo http/https, sin credenciales en URLs.
- Metadatos sanitizados (caracteres de control, longitud) y renderizados como texto (React escapa): sin `innerHTML`.
- CSP estricta en el build, `referrer` deshabilitado, enlaces externos con `noopener noreferrer`.
- Sin cuentas, tracking, publicidad ni secretos en el frontend. Los JSON publicados no contienen datos personales.
