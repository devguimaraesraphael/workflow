#!/usr/bin/env bash
# Reabre a sessão viva mais recente do Claude Code neste repositório — mas em
# vez de carregar o histórico bruto inteiro (`claude --continue`), condensa a
# sessão anterior num resumo curto (decisões, pendências, fatos novos) via
# `corpo/resumir-sessao.js` e abre uma sessão NOVA com só esse resumo como
# contexto inicial. Ver Brian/Identidade/Session-resume — continuidade de
# conversa viva.md pro raciocínio completo (quando usar isto vs. sessão nova
# sem resumo nenhum).
# Uso: ./retomar.sh
set -uo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")"

RESUMO="$(node corpo/resumir-sessao.js 2>/tmp/resumir-sessao.err)"

if [ -z "$RESUMO" ]; then
  echo "Aviso: sem resumo útil da sessão anterior ($(cat /tmp/resumir-sessao.err 2>/dev/null)). Abrindo sessão nova, sem contexto retomado." >&2
  exec claude
fi

exec claude "Retomando a sessão anterior — resumo condensado do que importa (gerado automaticamente, sem o histórico bruto):

$RESUMO

A partir daqui, siga a conversa normalmente como se estivesse continuando — não repita este resumo de volta pro Raphael, só use como contexto."
