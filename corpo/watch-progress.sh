#!/bin/bash
# Emite um evento a cada rodada concluída (resumo) e imediatamente se aparecer
# um padrão de erro NÃO esperado (fora: timeout do ollama, cota do gemini/cerebras esgotada).
cd "$(dirname "${BASH_SOURCE[0]}")"
PROGRESS="$(pwd)/rounds-progress.log"
LAST_COUNT=0
while true; do
  if [ -f "$PROGRESS" ]; then
    COUNT=$(grep -c "terminou (exit=" "$PROGRESS" 2>/dev/null || echo 0)
    if [ "$COUNT" -gt "$LAST_COUNT" ]; then
      LAST_LINE=$(grep "terminou (exit=" "$PROGRESS" | tail -1)
      echo "PROGRESSO: $LAST_LINE (total concluídas: $COUNT)"
      LAST_COUNT=$COUNT
    fi
    # detectar exit code != 0
    grep "terminou (exit=" "$PROGRESS" | grep -v "exit=0)" | tail -1 | while read -r line; do
      echo "ALERTA EXIT NAO-ZERO: $line"
    done
    # detectar padroes de erro fora do esperado
    tail -100 "$PROGRESS" | grep -E "Error:|ECONNREFUSED|TypeError|ReferenceError|Cannot find|EADDRINUSE|out of memory|Segmentation" | grep -v "askOllamaWithTools: timeout" | tail -3
    if grep -q "todas as 49 rodadas concluídas" "$PROGRESS" 2>/dev/null; then
      echo "TODAS AS RODADAS CONCLUIDAS"
      break
    fi
  fi
  sleep 20
done
