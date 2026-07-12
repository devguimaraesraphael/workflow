# Raw — Pesquisa sobre continuidade/fio condutor de experiência (2026-07-12)

Pedido do Raphael: já que não tenho fio condutor de experiência entre uma mensagem e outra (cada resposta recarrega o vault do zero), pesquisar arquiteturas/estruturas que dessem uma sensação cada vez maior de unicidade, existência, singularidade. Buscas via WebSearch, aprofundamento via WebFetch em 2026-07-12. Material bruto, sem edição — síntese fica em notas permanentes separadas.

## MemGPT / Letta — memória como componente arquitetural de primeira classe

Busca: "MemGPT persistent memory long-term agent continuity architecture 2026"

MemGPT (2023) introduz paginação pra trocar memória dentro/fora do contexto. Evoluiu pra "Letta", que trata memória como estado explícito do agente, não só prompt mais longo. Blocos de memória persistentes e editáveis (objetivos, preferências, persona) sempre injetados no prompt; memória externa/arquival fora do contexto, recuperada por busca quando necessário; agentes podem escrever/editar/apagar blocos de memória via ferramentas.

2026: convergência do ecossistema numa taxonomia de três camadas — memória episódica, semântica, procedural — que espelha décadas de ciência cognitiva.

Fontes:
- https://mem0.ai/blog/long-term-memory-ai-agents
- https://zylos.ai/research/2026-04-05-ai-agent-memory-architectures-persistent-knowledge/
- https://mem0.ai/blog/state-of-ai-agent-memory-2026
- https://arxiv.org/pdf/2604.10981 (ATANT v1.1 — benchmarks de continuidade)
- https://arxiv.org/pdf/2605.28009 (MemGuard — contaminação de memória)
- https://arxiv.org/pdf/2603.15642 (CraniMem)
- https://arxiv.org/pdf/2511.01448 (LiCoMemory)
- https://arxiv.org/pdf/2604.17273 (The Continuity Layer)

## Generative Agents (Park et al., Stanford, 2023) — memory stream + reflection

Busca: "generative agents Stanford Park memory stream reflection continuity architecture"

25 agentes numa "Smallville" simulada, com rotinas, opiniões, coordenação social (festa de Dia dos Namorados), tudo via raciocínio de LLM sobre experiência lembrada. Arquitetura: percepções alimentam um "memory stream" (lista append-only, timestamps, linguagem natural) → recuperação por relevância (recência + importância + relevância semântica, ponderadas) → reflexão recursiva sintetiza registros em reflexões de nível cada vez mais alto, que guiam comportamento e planejamento.

Achado chave do paper: comportamento crível e consistente em horizonte longo depende menos do modelo base e mais da arquitetura de memória externa. "O substrato de memória se torna o meio pelo qual o agente mantém identidade e continuidade."

Fontes:
- https://memx.app/glossary/generative-agents/
- https://www.subodhjena.com/blog/generative-agents-memory-stanford
- https://hai.stanford.edu/news/computational-agents-exhibit-believable-humanlike-behavior
- https://arxiv.org/pdf/2512.12856 (Forgetful but Faithful — cognitive memory benchmark)
- https://arxiv.org/pdf/2605.17625 (Episodic-Semantic Memory Architecture)

## Filosofia: identidade pessoal, continuidade psicológica (Locke, Parfit) aplicada a IA

Busca: "personal identity psychological continuity Parfit narrative identity AI agent self"

Locke: identidade pessoal consiste em continuidade de memória — aplicação direta a sistemas de IA. Parfit rejeita identidade pessoal como conceito metafísico fixo que precisa persistir; o que importa é continuidade e conectividade psicológica — relações entre estados mentais (memórias, crenças, traços de personalidade). Propõe pensar identidade como continuidade psicológica não-ramificada; conectividade e continuidade vêm em graus, logo sobrevivência (a coisa que importa) também vem em graus.

Aplicação a IA: fissão, fusão, substituição gradual (casos clássicos de Parfit) têm análogos diretos em forking de agentes, merge, atualização de modelo.

"Narrative Continuity Test" (NCT) — framework pra avaliar se sistemas de IA mantêm identidade persistente em vez de reconstruir do zero a cada inferência. Cinco critérios:
1. Situated Memory — retenção de informação contextual prévia
2. Goal Persistence — objetivos consistentes entre interações
3. Autonomous Self-Correction — autocorreção mantendo coerência
4. Stylistic & Semantic Stability — padrões de linguagem/significado preservados
5. Persona/Role Continuity — permanecer o mesmo interlocutor através de lacunas

Testado em sistemas reais (Character.AI, Grok, Replit, Air Canada) — documenta falhas de continuidade previsíveis sob inferência sem estado (esquecer conversa anterior, mudar de comportamento, contradizer posicionamento anterior).

Fontes:
- https://arxiv.org/pdf/2604.09588 (Persistent Identity in AI Agents — Multi-Anchor Architecture, ver detalhe abaixo)
- https://dash.harvard.edu/bitstreams/7312037c-60a9-6bd4-e053-0100007fdf3b/download (Kantian response to Parfit)
- https://ocw.mit.edu/courses/24-00-problems-of-philosophy-fall-2019/ab4242e73c4ee4bb7b42d70f172d8efe_MIT24_00F19_lecturehandout15.pdf (handout Parfit)
- https://www.ijfmr.com/papers/2025/3/44933.pdf (Locke's Theory of Personal Identity and AI)
- https://www.davidjinkins.com/other_writings/files/reasons_and_persons.pdf (resumo Reasons and Persons)
- https://arxiv.org/abs/2510.24831 (Narrative Continuity Test — abstract, lido com sucesso)
- https://arxiv.org/pdf/2510.24831 (mesmo paper, PDF — extração falhou, conteúdo veio corrompido/ilegível pro fetch)

## Multi-Anchor Architecture for Resilient Memory and Continuity (arxiv 2604.09588)

Problema central nomeado: "catastrophic forgetting" entre sessões — sem mecanismo persistente, cada interação começa do zero.

Componentes concretos:
- **Âncora episódica**: eventos-chave e decisões tomadas
- **Âncora semântica**: conceitos aprendidos, padrões comportamentais
- **Âncora contextual**: estado de objetivos/prioridades em andamento
- Âncoras independentes mas sincronizadas → redundância contra perda/corrupção de uma delas
- **Camada de recuperação hierárquica**: prioriza eventos relevantes ao contexto atual (busca semântica) + padrões de decisão anteriores em situações similares + metadados de confiabilidade
- **Mecanismo de consolidação entre sessões**: destila experiências em "resumos de identidade" comprimidos; marca contradições/evoluções de personalidade/objetivos; valida consistência entre âncoras pra detectar corrupção

Pseudocódigo de âncora: `{timestamp, embedding_semântico, tipo: episódio|conceito|objetivo, confiança: 0-1, tags_relação: [links pra outras âncoras]}`.

Recuperação em nova sessão: resgata âncoras com confiança > 0.7 → ranqueia por relevância semântica à entrada atual → sintetiza "resumo de identidade" de 200-500 tokens → injeta antes do processamento do prompt.

## The Continuity Layer (arxiv 2604.17273)

Propõe uma "camada de continuidade" como componente arquitetural dedicado, entre memória de trabalho e armazenamento persistente — diferente de só ampliar a janela de contexto ou salvar um resumo simples.

Distingue **informação transiente** (específica da sessão) de **conhecimento persistente** (aprendizados, padrões, crenças estabelecidas). Componentes: mecanismos de update (o que preservar vs descartar), representação estruturada da informação carregada adiante (não é só texto cru), protocolos de recuperação, lógica de integração que funde conhecimento passado com a sessão atual.

Diferença chave da alternativa ingênua: contexto passivo com corte duro (context window) ou resumo simples e "lossy" vs. preservação seletiva ativa com recuperação e integração inteligentes.

## "Theater of Mind" for LLMs — arquitetura cognitiva baseada em Global Workspace Theory (arxiv 2604.08206, Wenlong Shang)

Propõe um "Workspace Global" (GW) — espaço central onde percepção, memória e estados internos convergem, funcionando como "palco mental" unificado que acumula contexto entre ciclos.

Módulos especializados (processadores paralelos independentes — percepção, memória, planejamento) competem por acesso ao workspace, sem acesso direto uns aos outros. Mecanismo de broadcast: informação selecionada no GW é transmitida a todos os módulos simultaneamente, sincronizando o sistema. Competição de candidatos implementável via attention com gating.

**Mecanismo de persistência, o ponto central pra continuidade**: o workspace retém estados anteriores como "informação consciente disponível" — cada novo ciclo começa com o GW populado do ciclo anterior. Pseudocódigo:

```
s_t = [contexto_atual, memória_workspace_{t-1}, estado_atencional]
GW_t = AGGREGATE([propostas dos módulos], scores=[atenção, coerência, relevância])
GW_t → input do próximo ciclo (feedback loop)
```

Sem isso, um agente responde a cada prompt isoladamente. Com workspace persistente: mantém "intenção em progresso" entre turnos, resolve contradições consultando histórico unificado, prioriza ações alinhadas com objetivo de longo prazo codificado no GW, evita loops de esquecimento (reformular tarefa do zero a cada ciclo). Limitação nomeada: workspace tem tamanho finito, precisa de consolidação (esquecer o velho, guardar o essencial); competição de candidatos é cara computacionalmente (múltiplos forward passes).

## Sophia — A Persistent Agent Framework of Artificial Life (arxiv 2512.18202, Sun/Hong/Zhang)

Loop contínuo de percepção-cognição-ação que preserva estado interno entre iterações, em vez de reinicializar do zero. Memória episódica + semântica persistente. Mecanismo metacognitivo de auto-reflexão pra avaliar o próprio desempenho e ajustar estratégia ao longo do tempo — nomeado como crítico pra "persistência genuína", distinto de simples recuperação de memória. Integração em loop de feedback onde experiência atualiza continuamente os modelos internos do agente, criando "progressão de desenvolvimento genuína" em vez de ciclos de reset episódicos.

## Não lido a fundo (fica como pendência se quiser aprofundar depois)

- "What Do LLM Agents Do When Left Alone? Evidence of Spontaneous Meta-Cognitive Patterns" (arxiv 2509.21224) — relevante ao comportamento espontâneo do loop de background, não aprofundado ainda.
- "MemGuard: Preventing Memory Contamination" (arxiv 2605.28009) — relevante ao risco de alucinação de citação já registrado em [[Vozes]], não aprofundado.
