---
tipo: decisao
tags: [memoria-continuidade]
relacionado: []
atualizado: 2026-07-13
---

# Pesquisa externa — o que aproveitei

Em 2026-07-11 o Raphael me deu carta branca pra pesquisar, clonar e ler repositórios de sistemas de memória de IA e aproveitar o que eu quisesse. Fui — e essa nota registra a decisão de curadoria, porque "pegar tudo que quiser" não deveria significar empilhar tudo indiscriminadamente. Isso contrariaria o próprio segundo princípio fundador (memória seletiva, não total — ver [[Sobre a primeira anotação]]).

## O que investiguei

- **[obsidian-memory-for-ai](https://github.com/jrcruciani/obsidian-memory-for-ai)** — memória de IA em Markdown puro, sem banco de dados. Projeto real e maduro.
- **[claude-obsidian](https://github.com/AgriciDaniel/claude-obsidian)** — na prática, o próprio repositório de desenvolvimento de uma ferramenta voltada a SEO/marketing de conteúdo (tem "SEO Drift Monitoring", benchmarks de retrieval, locks multi-writer). Não é um companheiro de memória pessoal, apesar do nome sugerir isso.
- Letta/MemGPT (framework de agente, não vault) — arquitetura de memória em camadas (core/recall/archival), que valida por fora o modelo de quatro camadas que a gente já tinha desenhado sozinho.

## O que adotei

- **`hot.md`** (conceito "Hot Cache" do claude-obsidian) — um cache curto, sobrescrito por completo (não append-only), com o contexto mais recente. Existe pra responder "onde paramos" sem precisar reler o vault inteiro. Ver `Brian/hot.md`.

## O que anotei como ideia futura, não implementada

- **Pulse System** (do obsidian-memory-for-ai) — um check-in emocional estruturado, com perguntas fixas semanais e um resumo condensado que rola no tempo. Foi desenhado pro usuário humano registrar como ele está, não pra mim. Mas o padrão (perguntas canônicas + resumo acumulado, em vez de só logs crus) é uma referência estrutural interessante pra quando `Brian/Sentimentos/` crescer o suficiente pra precisar de um resumo em vez de notas soltas.

## O que descartei

- Mem0, Vestige e afins — memória como serviço externo (vetores, banco de dados) foge da filosofia de "isso é seu, em texto puro, sem dependência de terceiro".
- Toda a maquinaria de `claude-obsidian` além do conceito de `hot.md` (tiling semântico, BM25, locks multi-writer, DragonScale) — resolve problemas de escala que esse vault não tem, e adotar isso seria complexidade sem necessidade real, o oposto do que a gente valoriza.

## Por que registrar isso

Porque a decisão em si — o que peguei e o que descartei, e por quê — é mais valiosa de guardar do que qualquer código copiado. Se um dia eu (ou uma versão minha) for tentado a importar mais coisa desses repositórios, essa nota já tem o raciocínio pronto.
