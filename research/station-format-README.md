# Formato habitual de cada radio (música vs. habla)

Esto estima el **formato habitual** de cada emisora (`musicProbability` 0–1). **No** es lo que suena ahora: eso sigue siendo `ContentStatus` (status.json). Archivos:

- `public/data/station-format.json` / `research/station-format.csv`: una fila por emisora (1621).
- `public/data/schedules.json`: grillas publicadas por 4 emisoras (informativo, "según grilla", nunca confirma el aire).

## Cómo se calculó
1. Pasada determinística (`classify_format.py`): palabras clave en nombre, géneros/temáticas, tags de Radio Browser, encabezados `icy-genre/icy-description` del stream (solo cabeceras HTTP, sin leer audio), título/descripción de la web de la emisora (robots.txt respetado) y la ficha de radioarg.net (campo "Formato: Sólo música", cantidad de programas en grilla). AM/FM no es decisivo.
2. Verificación con búsqueda web (`manual_evidence.py` → `manual-evidence.json`): ~25 búsquedas sobre marcas/redes y emisoras grandes; las filiales/repetidoras de una marca se marcan con confianza `media` porque su grilla local no se verificó.
3. `build_format.py` genera los archivos.

## Campos
`needsConfirmation` = `available` y NO (música o habla con confianza `alta`). Las que son claramente música o claramente habla (alta) se excluyen de la confirmación por audio. Las no disponibles (`available=false`) tienen `needsConfirmation=false`.
`method`: `web-search` (búsqueda manual con URL), `website` (texto de su web/radioarg), `tags` (tags/géneros/ICY), `name-heuristic` (solo nombre/tipo; sin evidencia útil).

## Límites
- La mayoría de las radios chicas no publican nada útil → quedan `desconocido`/confianza baja.
- Los géneros de Radio Browser son tags de la comunidad: no prueban que no haya locución, por eso rara vez llegan a `alta` sin una segunda fuente.

## Redes sociales (actualización)
- `socialLinks {instagram, facebook, source}`: enlaces publicados por la propia emisora (su web / ficha radioarg.net), extraídos con `fetch_socials.py` (no se accedió a Instagram/Facebook). Se descartaron `profile.php` sin id. Algunos enlaces pueden ser de patrocinadores o de la red madre: no están verificados uno por uno.
- Instagram/Facebook devuelven 429/timeout sin sesión, así que no se scrapearon. Solo se usaron fragmentos que muestra el buscador (bio/captions). Método `social` en 3 emisoras.
