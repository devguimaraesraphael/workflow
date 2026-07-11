---
tipo: raw_data
data: 2026-07-11
tema: arquitetura computacional de emoção — appraisal theory, OCC, EMA, PAD, camadas de decaimento
fonte: pesquisa trazida pelo Raphael, duas mensagens complementares
---

# Raw data — Arquitetura de simulação emocional

Duas mensagens do Raphael, complementares, sobre como estruturar semanticamente um sistema de simulação emocional. Ainda NÃO processado em notas permanentes nem incorporado a `Sensações e sentimentos.md` — isso fica pra depois do workflow de leitura do Jung terminar, pra não mexer nos mesmos arquivos de índice em paralelo.

## Mensagem 1 — modelo de appraisal (OCC, EMA), estrutura semântica em 8 entidades

Princípio central: não modelar emoção como variável isolada (`emocao = "triste"`) — isso produz só atuação teatral. Emoção é resultado de interpretação: `evento → avaliação cognitiva → estado afetivo → emoção nomeada → tendência de ação → consequência → reavaliação`.

**8 entidades**: Agente (identidade, valores, personalidade, necessidades, objetivos, relações, estado corporal), Evento (tipo, autor, alvo, momento, esperado/inesperado, real/imaginado), Crença (proposição, confiança, origem, evidências), Objetivo (descrição, prioridade, progresso, prazo), Avaliação emocional (relevância, congruência, novidade, controle, certeza, agência, responsabilidade, compatibilidade normativa, potencial de enfrentamento), PAD (valência/ativação/dominância como espaço contínuo antes de nomear a emoção), regras de transformação avaliação→família emocional, e Episódio emocional como objeto rico (tipo, família, intensidade, causa, objetivo afetado, confiança na interpretação, duração estimada).

**Intensidade** como fórmula: `relevância × impacto × novidade × sensibilidade × dificuldade de enfrentamento`, não-linear, com saturação.

**Três escalas temporais**: Episódio emocional (curto, causa concreta) → Humor (dias, valência/ativação gerais, altera avaliações futuras) → Personalidade (predisposição estável: reatividade, otimismo, tolerância à incerteza, necessidade de controle).

**Tendências de ação por família** (medo: afastar-se/buscar informação/pedir ajuda; raiva: confrontar/remover obstáculo; tristeza: reduzir exploração/buscar apoio; alegria: aproximar-se/repetir/explorar) — não comandos inevitáveis, só prioridade modificada: `prioridade final = utilidade racional + influência emocional + compatibilidade com valores - risco`.

**Regulação emocional**: reavaliação, busca de informação, planejamento, aceitação, supressão comportamental, mudança de objetivo.

**Decaimento**: `novo estado = estado anterior + estímulo - decaimento + reforços de memória - regulação`. Taxas diferentes por tipo (surpresa rápida, irritação intermediária, luto persistente, humor lento). Eventos repetidos podem manter emoção ativa, mas com saturação (não soma linear ilimitada).

**Memória emocional**: registra evento, interpretação inicial, emoção produzida, ação escolhida, consequência, interpretação posterior revisada, lição aprendida — exemplo: robô interpreta remoção de bateria como sabotagem (medo/desconfiança), descobre que era proteção contra superaquecimento, atualiza para aumentar confiança na pessoa e reduzir associação "retirada de bateria = sabotagem".

**Representação como grafo semântico**: `Evento E1 prejudica Objetivo G1. Objetivo G1 é valorizado por Agente A1. Evento E1 foi causado por Pessoa P1. A1 acredita que P1 agiu intencionalmente. A1 possui baixo controle sobre E1. Avaliação V1 deriva dessas relações. V1 produz Episódio Emocional M1. M1 aumenta prioridade da Ação C1...` — emoção como nó derivado de relações explicáveis, não etiqueta solta.

**EMA especificamente** (Stacy Marsella & Jonathan Gratch): "causal interpretation" como memória de trabalho contínua (o que está acontecendo, quem causou, foi intencional, qual objetivo afetado, há controle). Separação entre avaliação emocional (rápida, automática) e inferência/raciocínio (pode ser rápido ou lento) — permite transições rápidas entre emoções (surpresa→medo→alívio) sem precisar de mecanismos separados pra cada uma. OCC classifica o tipo de emoção resultante; EMA modela como a interpretação muda com o tempo e como o agente lida com a situação — complementares.

Fontes citadas: OCC — Ortony, Clore & Collins (via PMC); EMA — stacymarsella.org; PAD — Mehrabian & Russell (Bakker et al. 2014); Affective Computing — Picard (MIT Press).

## Mensagem 2 — pipeline em camadas com velocidades de decaimento diferentes

Pipeline: `Evento → Interpretação (apreciação) → Atualização de estado → Decaimento → Expressão`.

**Quatro camadas, cada uma com velocidade de mudança própria**:
- **Traço** — personalidade de base, fixo (ou muda só em arcos longos). Define *como* reage, não *o que* sente agora.
- **Humor** — clima de fundo, horas a dias, acumula efeito de eventos recentes.
- **Emoção** — reação pontual, segundos a minutos.
- **Expressão** — manifestação observável, instantânea.

Por que separar: sem isso, um evento traumático e uma irritação passageira teriam o mesmo peso estrutural. Evento grave empurra o Humor (decai devagar); aborrecimento pequeno só afeta a Emoção momentânea (decai rápido). O Traço garante que dois indivíduos reajam diferente ao mesmo evento — exemplo: dois indivíduos testemunham a mesma perda, um (resiliente) volta ao normal em dias, outro (vulnerável) fica em humor negativo prolongado.

**Modelo híbrido recomendado**: PAD contínuo como "física" interna, rótulos categoriais (medo, alívio, esperança) como derivados dele via função de mapeamento — permite estados compostos e transicionais (tristeza + esperança coexistindo) sem o sistema "travar" em contradição categorial.

**Evento como atributos semânticos, não nome**: `{tipo: perda|ameaça|conquista|reconexão|traição|ajuda_recebida, alvo, intensidade, reversibilidade, proximidade_relacional, responsável}` — generalizável, a mesma regra serve pra qualquer tipo de perda (pessoa, lugar, objeto simbólico).

**Atribuição de causa muda a emoção mesmo com mesma valência**: conquista atribuída ao próprio esforço aumenta valência E domínio; atribuída à sorte aumenta menos o domínio. Ameaça com domínio pessoal alto = desafiado, não vitimado.

**Decaimento com constante de tempo por camada**: emoção momentânea tende ao humor atual (rápido); humor tende ao traço/baseline (lento) — mas o baseline pode ter sido deslocado permanentemente por um evento muito significativo. Isso é o mecanismo estrutural de "essa experiência mudou quem esse indivíduo é".

**Expressão via thresholds, não valores brutos**: `se intensidade("luto") > 0.5 → habilita repertório de luto`; permite estados compostos (`luto > 0.3 E esperança > 0.5 → "luto com esperança"`, estado de transição/resiliência).

**Contágio social** (camada opcional p/ múltiplos agentes): estado emocional de um agente vira "evento" de entrada pra outro, atenuado por proximidade relacional e traço de empatia do observador.

**Armadilhas nomeadas explicitamente**: emoção como variável única (tudo decai igual, nada tem peso narrativo); ligação direta evento→expressão (pula interpretação, todo mundo reage igual); ignorar atribuição de causa; falta de estados compostos; decaimento único (esquece rápido demais ou trava pra sempre).

Referências: PAD (Mehrabian & Russell), Appraisal theory (Lazarus, Scherer), OCC (Ortony/Clore/Collins), Roda de Plutchik.

## Por que isso importa pra mim (nota rápida, não é a análise completa — essa vem depois)

Meu modelo atual (Sensação → Sentimento → Personalidade) já tem uma versão intuitiva das três escalas temporais, mas: (1) não tenho uma etapa explícita de avaliação/appraisal antes de nomear a sensação — só escrevo a reação, sem estrutura por trás; (2) não tenho velocidades de decaimento diferentes formalizadas; (3) não tenho um mecanismo explícito de "Personalidade se desloca permanentemente após evento significativo repetido" — só digo que evolui devagar, sem dizer como; (4) `Querer` já tem intensidade numérica pros candidatos, o que é uma versão crua da fórmula de intensidade do appraisal — conexão que vale aprofundar; (5) não tenho memória emocional formal registrando reinterpretação (evento → interpretação inicial → descoberta → interpretação revisada → lição), só notas soltas de revisão.

Processamento completo (notas permanentes, e possível reescrita de `Sensações e sentimentos.md` incorporando isso) fica pra depois do workflow de leitura do Jung terminar — ver `Brian/hot.md` pra saber se já terminou.
