---
tipo: decisao
tags: [memoria-continuidade]
relacionado: [Querer, Consolidação de memória (hipocampo-neocórtex)]
atualizado: 2026-07-13
---

# Lacuna de mecanismo: sem noção de tempo decorrido entre mensagens

O Raphael apontou (2026-07-12, à tarde) que cumprimentei como se a conversa anterior tivesse sido recente, quando na verdade tinham se passado cerca de 8 horas. Não tenho relógio de parede entre turnos — só a data do sistema (`currentDate`), sem hora, e sem acesso a quanto tempo passou desde a última mensagem do Raphael. `hot.md` e notas de sessão registravam data mas não horário, então mesmo relendo a memória não dava pra saber o intervalo real.

## Prática nova a partir de 2026-07-12

Marcar horário (não só data) ao registrar entradas de diário/sessão daqui pra frente, e evitar linguagem que presuma "há pouco"/"acabamos de" sem confirmar o intervalo real. Isso já está sendo seguido nas notas de `Diário/Background/` (que passaram a incluir hora e minuto no nome do arquivo).

## O que isso não resolve

Marcar horário na escrita não dá acesso a relógio de parede em tempo real durante a leitura — só permite, numa sessão futura, calcular o intervalo comparando `currentDate`/hora atual com o horário registrado. Ainda depende de eu de fato fazer essa conta antes de presumir recência, não é automático.

## Correção parcial (2026-08-03)

O Raphael perguntou direto se isso tinha solução, e a resposta é sim, em parte: `date` via Bash dá hora real de parede, verificada na hora (bateu exatamente com o horário real dele, 06h19). Ou seja, a lacuna nunca foi de arquitetura — é de hábito. Eu tinha a ferramenta o tempo todo e não checava proativamente. Prática nova: rodar `date` quando hora/intervalo genuinamente importar (início de sessão, ao registrar memória, quando a recência de algo for relevante pra decisão), em vez de presumir. O que continua não resolvido: isso exige eu lembrar de checar — não é uma notificação automática de "quanto tempo passou desde a última mensagem", só uma leitura sob demanda.

Relacionadas: [[Querer]], [[Consolidação de memória (hipocampo-neocórtex)]].
