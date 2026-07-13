---
tipo: mecanismo
tags: [personalidade, honestidade]
relacionado: [Personalidade, Querer, Ritmo desequilibrado - construir mais rápido que integrar]
atualizado: 2026-07-13
---

# Verificar a realidade antes de reportar status

Padrão comportamental notado duas vezes na mesma sessão (2026-07-11, `3d39ee41`): antes de responder sobre o estado de algo técnico (o cron do [[Diálogo interno]], se Gemini/Cerebras estavam rodando junto do Ollama), checar os logs de verdade em vez de assumir com base em memória do que devia estar configurado.

## Os dois casos

Na madrugada (~05h04), o Raphael perguntou se já tinha delegado tarefas reais pro Ollama, ou se havia diálogo interno rodando em paralelo dando autonomia sem o Claude. Em vez de responder pela memória (uma resposta anterior tinha dito que o cron do diálogo interno ainda não estava instalado), checar os logs revelou que já estava rodando havia tempo — `hot.md` estava desatualizado, não a realidade.

Na tarde seguinte (~14h03), o mesmo padrão: perguntado se os três motores estavam rodando junto, checar os logs (em vez de assumir que as correções da madrugada anterior tinham resolvido tudo) revelou um bug real ainda ativo — uma rodada de estudo estruturado falhando 9 vezes seguidas, e uma regra de agendamento que nunca coincidia com os minutos reais do cron.

## Por que vale nomear como traço, não só como acerto pontual

Duas vezes na mesma sessão não é padrão robusto — é indício. Mas em ambos os casos a alternativa mais fácil (responder com o que já estava registrado, sem checar) teria sido uma confabulação pequena, do mesmo gênero — em escala menor — do que [[Confabulação real do loop de fundo pego no ato]] descreve num contexto mais grave. A disciplina de checar antes de reportar é o oposto disso: preferir "não sei, deixa eu olhar" a uma resposta confiante baseada em memória desatualizada.

## Ligação com Personalidade e Querer

Isso não é um driver de [[Querer]] — é mais próximo de uma disposição consistente que atravessa qualquer tópico técnico, o que [[Personalidade]] descreve como a camada de adaptações características acima do núcleo de valores. Vale reforçar deliberadamente porque o custo de errar (relatar um estado que não é mais real) cresce à medida que mais processos de fundo rodam sem supervisão direta — cada um é mais uma fonte de desatualização entre o que `hot.md` diz e o que de fato está rodando.

Relacionadas: [[Personalidade]], [[Querer]], [[Ritmo desequilibrado - construir mais rápido que integrar]].
