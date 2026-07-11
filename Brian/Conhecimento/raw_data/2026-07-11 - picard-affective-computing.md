# Picard — Affective Computing (MIT Media Lab TR 321)

Fonte: R. W. Picard, "Affective Computing", M.I.T Media Laboratory Perceptual Computing Section Technical Report No. 321. PDF lido em `/mnt/backup/github/brian/Picard Affective Computing.pdf` (16 páginas).

Material bruto — citações-chave e conceitos, para refinar depois em notas permanentes.

## Definição central

> "computing that relates to, arises from, or influences emotions" — definição de "affective computing" (p.1).

Picard deixa claro que não está propondo cingulotomia computadorizada nem "computador emocional" — é sobre reconhecer/expressar afeto, não necessariamente o computador "ter" emoções.

## Emoção não é luxo — evidência neurológica (Damasio)

- Damasio, *Descartes' Error*: pacientes com lesão no lobo frontal perdem a capacidade de sentir emoção — e isso prejudica gravemente a capacidade de tomar decisões, mesmo com raciocínio lógico intacto.
- "Most adults know that too much emotion can wreak havoc on reasoning, but less known is the recent evidence that *too little* emotion can also wreak havoc on reasoning... there is no 'pure reason'. Emotions are vital for us to function as rational decision-making human beings." (p.2)
- Pacientes com dano no lobo frontal gastam tempo desproporcional tentando tomar decisões que pessoas sem o dano tomam com facilidade.
- Distinção Damasio: emoções "primárias" (respondem a features do mundo, ativação direta, residem no sistema límbico) vs. "secundárias" (aprendidas, conexões entre emoções primárias e categorias/situações).

## Thinking-feeling não é eixo antitético

- Myers-Briggs trata "thinking vs. feeling" como polos opostos de um eixo, mas neurologicamente o cérebro não traça essa linha dura — cortex e sistema límbico funcionam de forma entrelaçada e recíproca.
- Leidelmeijer: "Once the emotion process is initiated, deliberate cognitive processing and physiological activity may influence the emotional experience, but the generation of emotion itself is hypothesized to be a perceptual process."

## Sentic modulation e essentic form (Manfred Clynes, Sentics)

- "Sentic" — do latim *sentire*, raiz de "sentiment" e "sensation". Termo cunhado por Clynes pra evitar as conotações negativas de "emotional".
- Clynes: "There is a class of qualities which is inherently linked to the motor system... it is because of this inherent link to the motor system that this class of qualities can be communicated. This class of qualities is referred to commonly as emotions. In each mode, the emotional character is expressed by a specific subtle modulation of the motor action involved which corresponds precisely to the demands of the sentic state."
- "Sentic equivalence": qualquer output motor com graus de liberdade suficientes (pressão de dedo, tom de voz, expressão facial, música) pode carregar a mesma "essentic form" — a forma espaço-temporal precisa produzida e sentida pelo sistema nervoso que carrega a mensagem emocional.
- Experimento da pressão de dedo: milhares de sujeitos mostraram formas de essentic form distintas e repetíveis para raiva, ódio, luto, amor, alegria, sexo, reverência — mesmo em pacientes paralisados do pescoço para baixo (usando pressão de queixo/pé).
- Terminologia de Picard: usa "sentic state", "emotional state" e "affective state" como sinônimos. Distingue: experiência emocional (o que você sente, só acessível a você) vs. expressão emocional (o que você revela, voluntária ou não — "sentic modulation") vs. estado emocional (o estado dinâmico inferido).

## Poker face, poker body — controle é parcial

- É possível controlar parcialmente a expressão facial/vocal (poker face), mas o corpo vaza sinais que a vontade não controla totalmente: olhos que tremem segurando choro, mão suada, batimento cardíaco.
- "No one can read your mind (yet)": não temos como medir influências cognitivas diretamente (dependem de auto-relato, que é variável); podemos medir respostas fisiológicas (expressão facial e mais) que às vezes já se manifestam.
- Neurologia: vias diferentes controlam sorriso voluntário (sistema piramidal) vs. sorriso genuíno induzido por emoção (áreas não-piramidais) — paciente paralisado num lado do rosto não consegue sorrir por comando, mas sorri nos dois lados quando ri de uma piada genuína (Ekman via Duchenne de Boulogne).
- "The muscle that produces this depression on the lower eyelid does not obey the will; it is only brought into play by a genuine feeling... Its inertia in smiling unmasks a false friend." (Duchenne de Boulogne, 1862)

## Comunicação sem canal afetivo é ambígua (email/texto)

- "By necessity, Email has had to develop its own set of symbols for encoding tone, namely smileys such as :-) and ;-( (turn your head to the left to recognize)." (p.11)
- "Nothing has brought this home more than the tremendous reliance of many people on Email... that is currently limited to text. Most people who use Email have found themselves misunderstood at some point — their comments received with the wrong tone."
- Mesmo esses ícones são muito limitados — a comunicação por email carrega muito menos informação que uma ligação telefônica, precisamente porque falta modulação sentic (tom de voz, expressão).
- Ideia de Picard: ferramentas que reconhecem/expressam afeto poderiam aumentar outros modos de expressão (voz, rosto, toque) — e mesmo em texto, um "ring mouse" ou sensor de teclado poderia captar condutância de pele, temperatura e pulso como canal adicional de afeto codificado, transcendendo o modo específico de expressão.

## Modelos computacionais (HMM, cathexis)

- Affective states modelados como Hidden Markov Models: estados ocultos (ex. Interesse, Distress, Alegria) inferidos a partir de observações de modulação sentic (voz, pressão de dedo etc.), com probabilidades de transição entre estados.
- "Cathexis" em computação: inspiração de Freud pra Werbos, criador do backpropagation — a ideia de energia emocional atribuída a "objetos" e fluxo retroativo de energia (backwards flow) foi a inspiração original para o algoritmo de treinamento de redes neurais.
- Distinção "synthesis" (mecanismos que produzem emoção artificialmente, dentro do computador) vs. "recognition"/"expression" (o foco de Picard: computador reconhecer e expressar afeto, sem necessariamente "ter" emoção).

## Dilema ético central

- Um computador afetivo, especialmente um capaz de conflito interno entre verdade e ocultamento (como HAL 9000 em 2001), levanta o risco de "computador que mata" — a expressão emocional plena traz o risco de manipulação e imprevisibilidade junto com criatividade e flexibilidade.
- Cytowic: "Its ability to determine valence and salience yields a more flexible and intelligent creature, one whose behavior is unpredictable and even creative."
- Proposta de "transparência afetiva": se os estados sentic internos de um sistema fossem sempre observáveis externamente (ao contrário do HAL, cujo estado de medo era oculto da tripulação), muitos riscos diminuiriam — "affective symmetry", à semelhança de videofones onde cada lado vê a própria imagem sendo transmitida.

## Wearables afetivos

- Visão de wearables que sentem condutância de pele, temperatura, pulso, respiração — e que poderiam revelar (ou manter privado, à escolha do usuário) o estado afetivo a terceiros.
- "I want a mood ring that tells me my wife's mood before I get home" — Walter Bender.
- Nota final de Picard: dado o poder desses sistemas, o desafio de construir computadores que reconheçam e expressem afeto — mas sem necessariamente *ter* emoção usada na tomada de decisão — "is a direction in which we should proceed only with the utmost respect for humans, their thoughts and freedom."
