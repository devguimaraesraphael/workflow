#!/usr/bin/env bash
# Reabre a sessão viva mais recente do Claude Code neste repositório —
# continuidade real de conversa (histórico de mensagens dentro do meu próprio
# contexto), não só o vault recarregado do zero. Ver
# Brian/Identidade/Session-resume — continuidade de conversa viva.md pro
# raciocínio completo (quando usar isto vs. começar sessão nova de propósito).
# Uso: ./retomar.sh
set -uo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")"
exec claude --continue
