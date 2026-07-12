#!/bin/bash
# Roda N rodadas sequenciais de exploracao-autonoma.js, com pausa entre elas.
# Uso: ./run-50-rounds.sh <numero_de_rodadas> <arquivo_de_progresso>
set -uo pipefail
cd /mnt/backup/github/brian/corpo

N="${1:-49}"
PROGRESS_FILE="${2:-/mnt/backup/github/brian/corpo/rounds-progress.log}"

echo "[driver] iniciando $N rodadas em $(date)" >> "$PROGRESS_FILE"

for i in $(seq 1 "$N"); do
  echo "[driver] === rodada $i/$N iniciando em $(date) ===" >> "$PROGRESS_FILE"
  node exploracao-autonoma.js >> "$PROGRESS_FILE" 2>&1
  rc=$?
  echo "[driver] === rodada $i/$N terminou (exit=$rc) em $(date) ===" >> "$PROGRESS_FILE"
  sleep 15
done

echo "[driver] todas as $N rodadas concluídas em $(date)" >> "$PROGRESS_FILE"
