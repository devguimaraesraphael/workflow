#!/usr/bin/env bash
# Dispara uma reação em tempo real no corpo do Brian (servidor precisa estar rodando).
# Uso: ./react.sh <tipo> ["label opcional"]
# Tipos: padrao, empolgado, feliz, pensando, concordando, carinho
set -euo pipefail

TYPE="${1:-padrao}"
LABEL="${2:-}"
PORT="${PORT:-4141}"

BODY="$(python3 -c "import json,sys; print(json.dumps({'type': sys.argv[1], 'label': sys.argv[2] or None}))" "$TYPE" "$LABEL")"

curl -s -X POST "http://localhost:${PORT}/react" \
  -H 'Content-Type: application/json' \
  -d "$BODY" \
  -o /dev/null -w "reação '${TYPE}' -> HTTP %{http_code}\n"
