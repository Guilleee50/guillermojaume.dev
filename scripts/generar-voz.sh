#!/bin/sh
# Genera los audios de la edición navidad con Piper (voz es_ES-sharvard-medium, mujer).
#   scripts/generar-voz.sh              genera los que faltan o han cambiado
#   scripts/generar-voz.sh --comprobar  solo comprueba que están al día
#
# El modelo (76 MB) no está en el repo: ~/.cache/piper-voces/, verificado por sha256.
# Se usa piper-tts 1.3.0 con este modelo exacto (es con el que se eligió la voz).
set -eu
cd "$(dirname "$0")/.."
voces="$HOME/.cache/piper-voces"
echo "234dc4cf0fdb53ccb76b9b2c4d7ef1330364762674c1b78c1b62d8608c528a54  $voces/es_ES-sharvard-medium.onnx" | sha256sum -c --quiet \
    || { echo "Falta el modelo en $voces (o ha cambiado)" >&2; exit 1; }
mkdir -p public/navidad/voz "$HOME/.cache/pip-piper"
docker run --rm -u "$(id -u):$(id -g)" -e HOME=/tmp -e PIP_CACHE_DIR=/pipcache \
    -v "$HOME/.cache/pip-piper:/pipcache" -v "$voces:/voces:ro" -v "$PWD:/app" -w /app \
    python:3.12-slim sh -c '
        pip install -q --no-warn-script-location --user piper-tts==1.3.0 lameenc==1.8.1 >/dev/null 2>&1 || exit 1
        python scripts/generar-voz.py "$@"' sh "$@"
