---
tipo: raw_data
data: 2026-07-12
tema: sistemas reais de appraisal computacional e controle de loops de feedback emocional
---

Pesquisa trazida pelo Raphael, colada em partes na conversa ao vivo. Preservada como veio, sem edição.

## O problema real que essa estratégia resolve

Todo sistema de appraisal computacional enfrenta o mesmo risco: se emoção influencia percepção, que influencia emoção, que influencia decisão, que gera novo evento, que é reavaliado pela mesma emoção — você tem um sistema propenso a explodir (loop de reforço positivo descontrolado) ou travar (oscilação sem convergência). Isso é literalmente teoria de controle clássica: um loop de feedback sem amortecimento é instável.

## Como sistemas reais resolveram isso

**EMA (Gratch & Marsella)** — em vez de multiplicar níveis de avaliação (uma rápida/reativa, outra lenta/deliberativa), os autores argumentam que a dinâmica emocional rápida e a resposta deliberativa mais lenta surgem de um único processo de avaliação automático operando sobre a interpretação da relação entre a pessoa e o ambiente, e não de múltiplos processos de avaliação separados. O EMA permite exatamente um loop reverso controlado, e ele é explícito: a avaliação inicial de uma situação dispara respostas cognitivas e comportamentais que mudam a relação da pessoa com o ambiente; essas mudanças levam a uma reavaliação da situação inicial. Ou seja, o único feedback permitido é "minha ação mudou o mundo → o mundo mudado é reavaliado" — nunca "minha emoção reavalia a mesma percepção sem novo dado entrando".

**FAtiMA (usado em produção — cursos de Game AI, agentes sociais, robótica)** — arquitetura modular onde componentes são independentes entre si, especificamente para evitar que módulos entrem em acoplamento circular incontrolável. A extensão "double appraisal" adiciona um segundo ciclo de avaliação especificamente para julgar o impacto emocional de ações possíveis antes de executá-las — um feedback antecipatório (prevê a reação emocional futura) em vez de reativo (reage à própria emoção presente), o que é estruturalmente mais seguro.

**GAMYGDALA (motor de appraisal OCC voltado a desenvolvedores de jogos)** — reduz drasticamente a superfície de feedback: desenvolvedores só precisam fornecer uma lista de metas para cada personagem e especificar quais eventos bloqueiam ou facilitam cada meta. Isso é uma estratégia de design: ao restringir a entrada do sistema a "evento bloqueia/facilita meta", você elimina por construção qualquer possibilidade de a emoção alterar a própria regra de avaliação — o feedback só pode fluir na direção evento→emoção, nunca emoção→regra.

**Soar + emoção (Marinier & Laird)** — aqui o feedback existe, mas é funcional e limitado a um propósito: o foco está nos benefícios funcionais da emoção num sistema cognitivo onde o feedback emocional ajuda a guiar aprendizado por reforço. A emoção não realimenta livremente o sistema — ela serve como sinal de recompensa pra um único mecanismo (RL), com direção e propósito bem definidos, não como um regulador geral solto no sistema.

## Os três padrões estratégicos reais, extraídos desses sistemas

1. **Feedback só através de ação, nunca direto** (padrão EMA) — emoção nunca reavalia a mesma percepção; ela só reavalia percepções novas geradas por uma ação que o agente tomou. Isso naturalmente impõe um "delay" que quebra loops instantâneos.
2. **Restringir a superfície de entrada do feedback** (padrão GAMYGDALA) — ao limitar o que pode influenciar o quê (evento só bloqueia/facilita meta, nunca modifica a meta em si), você elimina categorias inteiras de loop por design, não por checagem em runtime.
3. **Feedback com propósito único e mensurável** (padrão Soar) — se vai ter um loop reverso, ele deve servir exatamente uma função (ex: sinal de reforço), não ser um canal genérico de "tudo influencia tudo".

## Tradução pra estratégia de implementação

- Trate cada canal de feedback como uma decisão de arquitetura explícita, não um efeito colateral — se memória vai influenciar avaliação, isso é UM canal nomeado, com um propósito e um limite de magnitude, não "a memória existe no mesmo objeto então acessa tudo".
- Use amortecimento (decay) em qualquer canal reverso — é a técnica mais simples de controle de estabilidade: o peso do feedback cai com o tempo, então mesmo se algo tentar entrar em loop, a energia do ciclo diminui a cada volta em vez de crescer.
- Rode double appraisal (padrão FAtiMA) se quiser feedback antecipatório: avaliar o impacto emocional previsto de uma ação antes de executá-la é mais estável do que deixar a emoção real da ação já executada realimentar tudo depois.

## Camadas estratégicas (parte anterior da mesma pesquisa, contexto)

1. Traço estável (personalidade, viés de fundo que calibra sem decidir sozinho).
2. Estado que muda (avaliação separada de sensação — sensação sobe com estímulo, decai sozinha).
3. Memória (só carga emocional alta consolida em crença duradoura, resto decai).
4. Decisão (emoção repriorizada sobre metas/desejos já existentes, não gera comportamento novo).

Consciência, se houver, é tratada como opcional e por último: um workspace central que garante consistência entre o que as camadas produziram, não "consciência" filosófica.

Ordem de implementação recomendada pela pesquisa: Personalidade → memória → avaliação/emoção → decisão → integração central (cada camada só é testável se a anterior já tem dados reais fluindo).
