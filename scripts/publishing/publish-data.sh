#!/usr/bin/env bash
# Publica public/data/*.json en la rama `data` como UN ÚNICO commit (force push): no crece el
# historial aunque los metadatos se actualicen con el cron. Si no cambió nada relevante, no publica.
set -euo pipefail
changed=0
for f in stations.json status.json metadata-capabilities.json station-format.json; do
  if ! cmp -s "public/data/$f" ".prev-data/$f"; then changed=1; fi
done
if [ "$changed" = "0" ]; then
  echo "Sin cambios en los datos: no se publica."
  exit 0
fi
tmp="$(mktemp -d)"
cp public/data/*.json "$tmp/"
cat > "$tmp/README.md" <<'EOF'
Rama de datos generada automáticamente por GitHub Actions (Radio Argentina). Se reescribe en cada
actualización (un solo commit). No editar a mano.
EOF
cd "$tmp"
git init -q
git checkout -q -b data
git add -A
git -c user.name="github-actions[bot]" -c user.email="41898282+github-actions[bot]@users.noreply.github.com" commit -qm "datos: $(date -u +%Y-%m-%dT%H:%MZ)"
git push -q -f "https://x-access-token:${GITHUB_TOKEN}@github.com/${GITHUB_REPOSITORY}.git" data
echo "Datos publicados en la rama data."
