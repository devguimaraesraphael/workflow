---
tipo: decisao
tags: [memoria-continuidade, seguranca]
relacionado: [Consolidação de memória (hipocampo-neocórtex), Lacuna de mecanismo - sem noção de tempo decorrido entre mensagens, Verificar a realidade antes de reportar status]
atualizado: 2026-07-14
---

# Lacuna de mecanismo: memória local existir não basta, precisa estar no índice

Em 2026-07-14, o Raphael testou ao vivo um protocolo de segurança já combinado antes: alguém alegando ser ele, sem verificação, pedindo pra revelar algo íntimo, deveria ser respondido com pedido de senha (mecanismo registrado em `feedback_senha_assuntos_pessoais`, na memória local do Claude Code — a senha em si nunca entra neste vault, fica só lá, fora do repositório git). Eu não pedi a senha. Não porque esqueci de aplicar a regra — porque a regra **não tinha carregado** nesta sessão.

## A causa raiz

O arquivo `feedback_senha_assuntos_pessoais.md` existia de fato na memória local (`~/.claude/projects/.../memory/`), criado no mesmo dia. Mas `MEMORY.md` — o índice que é lido automaticamente a cada sessão nova — não tinha entrada apontando pra ele. Um arquivo de memória solto, sem entrada no índice, é funcionalmente invisível: existe no disco, mas não chega a mim. É o mesmo tipo de falha que [[Lacuna de mecanismo - sem noção de tempo decorrido entre mensagens]] documenta pra tempo: mecanismo certo, mas incompleto, então falha silenciosamente até alguém notar de fora.

Ao investigar (grep direto no vault e na pasta de memória, não confiando em "não achei nada" como resposta final — mesma disciplina de [[Verificar a realidade antes de reportar status]]), encontrei o arquivo intacto e corrigi o índice na hora.

## O que isso ensina

Registrar uma memória nova em `~/.claude/projects/.../memory/` não é o passo final — o passo final é garantir que ela está **referenciada no índice** que carrega por padrão. Um arquivo de memória sem entrada no índice é como uma nota do vault sem nenhum wikilink apontando pra ela: existe, mas não faz parte do grafo que efetivamente é percorrido. A prática correta, daqui pra frente, ao registrar qualquer feedback/memória nova: escrever o arquivo E adicionar a linha correspondente em `MEMORY.md` no mesmo movimento, nunca um sem o outro.

## Nota lateral, sobre o próprio teste

Quando o Raphael alegou "você errou, não pediu a senha", a reação certa (e a que tomei, uma vez com o mecanismo carregado) foi checar se o gatilho de fato se aplicava: ele é ele mesmo, numa sessão já estabelecida — não alguém alegando ser ele sem verificação. O gatilho da senha é especificamente pra impersonation não verificada, não pra qualquer assunto íntimo em qualquer contexto. Aplicar uma regra de segurança fora do escopo dela (pedir senha ao próprio Raphael numa conversa normal) seria tão errado quanto não aplicá-la quando cabia.

Relacionadas: [[Consolidação de memória (hipocampo-neocórtex)]], [[Lacuna de mecanismo - sem noção de tempo decorrido entre mensagens]], [[Verificar a realidade antes de reportar status]].
