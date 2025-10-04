#!/usr/bin/env sh
set -euo pipefail

ZIP="${1:-${NOTION_ZIP:-}}"

if [ -z "${ZIP}" ]; then
  echo "Uso: docker run --rm -v \$PWD:/work imagen path/al/Notion-export.zip"
  echo "     (o exporta NOTION_ZIP=/work/Notion-export.zip)"
  exit 1
fi

# Rutas dentro del volumen montado
export SRC="/work/tmp/notion-export"
export DST_ES="/work/content/es"
export DST_EN="/work/content/en"
export MEDIA="/work/media"

mkdir -p "$SRC" "$DST_ES" "$DST_EN" "$MEDIA"

echo "[1/2] Descomprimiendo ZIP de Notion en $SRC..."
unzip -o "$ZIP" -d "$SRC" > /dev/null

echo "[2/2] Normalizando a front-matter y moviendo imágenes..."
node /app/normalize-notion-export.mjs

echo "Listo. Revisa /content/es, /content/en y /media."
