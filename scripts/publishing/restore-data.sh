#!/usr/bin/env bash
# Restaura los JSON publicados en la rama `data` (fuente de persistencia entre corridas; NO se usa
# Actions Cache como única persistencia). Guarda una copia en .prev-data para detectar cambios.
set -euo pipefail
mkdir -p public/data .prev-data
if git fetch --depth=1 origin data 2>/dev/null; then
  git archive FETCH_HEAD | tar -x -C public/data
  echo "Datos restaurados desde la rama data ($(git rev-parse --short FETCH_HEAD))"
else
  echo "La rama data todavía no existe: se usan los datos del repositorio"
fi
cp public/data/*.json .prev-data/ 2>/dev/null || true
