#!/usr/bin/env bash
# Para o servidor do corpo (server.js), se estiver rodando.
# Uso: ./stop.sh
set -uo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")"

PID_PATH="server.pid"

if [[ ! -f "$PID_PATH" ]]; then
  echo "server.pid não encontrado — servidor não parece estar rodando."
  exit 0
fi

PID="$(cat "$PID_PATH")"

if ! kill -0 "$PID" 2>/dev/null; then
  echo "PID $PID (de server.pid) não está mais rodando — removendo arquivo obsoleto."
  rm -f "$PID_PATH"
  exit 0
fi

echo "Parando servidor (PID $PID)..."
kill "$PID"

# server.js remove o próprio server.pid ao tratar SIGTERM (ver cleanupAndExit) —
# espera isso acontecer em vez de apagar o arquivo por fora.
for _ in $(seq 1 20); do
  if ! kill -0 "$PID" 2>/dev/null; then
    echo "Servidor parado."
    exit 0
  fi
  sleep 0.5
done

echo "Servidor não respondeu a SIGTERM em 10s — forçando com SIGKILL."
kill -9 "$PID" 2>/dev/null || true
rm -f "$PID_PATH"
echo "Servidor parado (forçado)."
