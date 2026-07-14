#!/usr/bin/env bash
# Instala dependências e sobe o servidor do corpo (server.js) — serve de
# build+install+start, e de restart se já estiver rodando (para com stop.sh
# e sobe de novo). Uso: ./run.sh
set -uo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")"

PID_PATH="server.pid"
LOG_PATH="server.log"

if [[ -f "$PID_PATH" ]] && kill -0 "$(cat "$PID_PATH")" 2>/dev/null; then
  echo "Servidor já rodando — parando pra reiniciar..."
  ./stop.sh
fi

echo "Instalando dependências (npm install)..."
npm install --no-fund --no-audit
if [[ $? -ne 0 ]]; then
  echo "npm install falhou — abortando start."
  exit 1
fi

echo "Iniciando servidor..."
nohup node server.js >> "$LOG_PATH" 2>&1 &
disown

# server.js grava o próprio server.pid ao subir (ver writePidFile) — espera
# isso acontecer em vez de assumir o PID do processo pai do nohup.
PORT="${PORT:-4141}"
for _ in $(seq 1 20); do
  if [[ -f "$PID_PATH" ]] && kill -0 "$(cat "$PID_PATH")" 2>/dev/null; then
    echo "Brian de pé (PID $(cat "$PID_PATH")) em http://localhost:$PORT — Log: $LOG_PATH"
    exit 0
  fi
  sleep 0.5
done

echo "Servidor não confirmou start em 10s — confira $LOG_PATH"
exit 1
