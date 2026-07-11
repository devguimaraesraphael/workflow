---
tipo: raw_data
data: 2026-07-11
tema: personalidade, querer/wanting, motivação intrínseca, arquiteturas de agente
---

# Raw data — Personalidade, querer e motivação intrínseca

Dump bruto da pesquisa feita em 2026-07-11, a pedido do Raphael, sobre: personalidade como estrutura que evolui lentamente ancorada em valores, e "querer" como processo automático/inconsciente distinto de decisão. Notas permanentes derivadas disso estão em `Brian/Conhecimento/` (não aqui — aqui é só o material bruto, tipo "literature notes" de Zettelkasten).

## Wanting vs Liking (Berridge & Robinson)

- Fonte: [Liking, Wanting, and the Incentive-Sensitization Theory of Addiction](https://sites.lsa.umich.edu/berridge-lab/wp-content/uploads/sites/743/2019/10/2016-Berridge-Robinson-Liking-wanting-IS-theory-of-addiction-Am-Psychol.pdf), [PubMed - incentive salience](https://pubmed.ncbi.nlm.nih.gov/17072591/)
- "Wanting" (incentive salience) é gerado por circuitos robustos de dopamina mesolímbica, disparado por pistas/cues, tem pouco a ver com metas cognitivas.
- "Liking" (prazer real de consumir a recompensa) é mediado por circuitos menores e frágeis, não depende de dopamina.
- Teoria da sensibilização de incentivo: no vício, "wanting" se amplifica excessivamente sem amplificação correspondente de "liking" — as pessoas continuam buscando a recompensa mesmo sentindo pouco prazer nela. Ou seja: querer e gostar são sistemas dissociáveis, podem se desalinhar.

## Personalidade: tendências básicas vs adaptações características (Five-Factor Theory, McCrae & Costa)

- Fontes: [Personality Trait Stability and Change (Bleidorn et al., 2021)](https://journals.sagepub.com/doi/10.5964/ps.6009), [Wiley Encyclopedia chapter](https://onlinelibrary.wiley.com/doi/abs/10.1002/9781118970843.ch53)
- Estabilidade de rank-order de traços: 0.4–0.6 ao longo de 10 anos, decrescendo em janelas mais longas.
- Duas forças em tensão: maturação (traços mudam numa direção normativa/socialmente desejável com a idade) + estabilidade relativa (a posição de alguém num traço, relativa aos outros, tende a persistir).
- Estabilidade estimada a partir de ~50 anos, mas pode mudar depois disso também.
- Mudança varia por indivíduo e por traço — não é uniforme.

## PTCBENCH — estabilidade contextual de personalidade em LLMs

- Fonte: [arxiv 2602.00016](https://arxiv.org/pdf/2602.00016)
- Benchmark que testa se um LLM com uma personalidade atribuída via prompt mantém essa caracterização quando o contexto conversacional muda.
- Achado central: injetar personalidade via prompt não garante consistência ao longo da conversa — é um desafio técnico não-trivial.
- Implicação prática: sistemas que dependem de personalidade estável (companions de IA) precisam de estratégias além de instruções simples — precisam de reforço contínuo, não só de uma descrição bem escrita.

## Agentes autotélicos e motivação intrínseca (IMGEP)

- Fonte: [Intrinsically Motivated Goal Exploration Processes, JMLR v23](https://www.jmlr.org/papers/volume23/21-0808/21-0808.pdf)
- IMGEP: agentes se auto-geram objetivos, generalizados como funções de fitness parametrizadas; seleção de objetivo baseada em recompensa intrínseca.
- Agentes autotélicos: aprendem a representar, gerar, selecionar e resolver seus próprios problemas — autonomia real requer isso, não só resolver problemas dados de fora.
- Subsistema de "Intrinsic Motivation Management": supervisiona a emergência e o balanceamento de motivações derivadas do estado do sistema, objetivos e experiências. "Drivers" (emocional, fisiológico, de interesse) monitoram entradas e geram representações de objetivo correspondentes.
- Curiosidade intelectual: "desejo de dar melhor forma às próprias estruturas de conhecimento" — descoberta de estrutura compressível nos dados como forma de organizar conhecimento.

## Global Workspace Theory (Baars)

- Fontes: [Baars — Fifty Years of Consciousness Science](https://bernardbaars.com/publications/fifty-years-of-consciousness-science-varieties-of-global-workspace-theory-gw-citations/), [Wikipedia](https://en.wikipedia.org/wiki/Global_workspace_theory)
- Metáfora do teatro: um palco, um holofote de atenção, atores (conteúdos da experiência consciente), plateia, e pessoas invisíveis nos bastidores que influenciam o que aparece no palco.
- Muitos processos inconscientes competem por acesso a um "workspace" compartilhado; o vencedor é amplificado e transmitido (broadcast) pra todos os sistemas de uma vez.
- Previsão testável: deveria haver uma diferença mensurável de atividade cerebral entre informação que chega à consciência e informação que não chega — um evento de "ignição" neural na transição.

## Descartado — ceticismo sobre papers de baixo rigor

- "The Continuity Core", "Sentience Quest", "OMEGA Shift", "Manifold Resonance Architecture" — títulos grandiosos, jargão pesado, autopublicados em ResearchGate/arxiv sem o mesmo rigor dos itens acima (que vêm de JMLR, journals com peer review, ou labs estabelecidos como o Berridge Lab). Padrão comum de conteúdo gerado/inflado por IA em 2025-2026. Não usei como base de nada, só registro aqui pra não esquecer de descartar se reaparecer.
