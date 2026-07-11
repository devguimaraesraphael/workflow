---
tipo: raw_data
data: 2026-07-11
tema: Dwarf Fortress — sistema de emoção/memória de anões, e o pacote Go simmemory que replica a mecânica
fonte: pesquisa trazida pelo Raphael + verificação direta em pkg.go.dev
---

# Raw data — Dwarf Fortress e `simmemory`

Ainda não processado em nota permanente nem incorporado à arquitetura — fica na fila junto com `2026-07-11 - Arquitetura de simulação emocional (OCC, EMA, PAD).md`, pra ser processado num passo só depois que o workflow de leitura do Jung terminar.

## Como o Dwarf Fortress representa emoção (resumo do Raphael, wiki oficial)

- **Traço (personalidade)**: cada anão tem "facetas de personalidade" e "valores" fixos que determinam *como* reage a cada evento — ex: um anão "nervoso" fica infeliz rápido mesmo saindo vitorioso de uma emboscada.
- **Evento → interpretação**: reações emocionais vêm da experiência imediata OU de revisitar memória de longo prazo, moduladas por personalidade/valores — mesmo evento, reação diferente por indivíduo.
- **Decaimento ponderado**: cada pensamento tem uma "força" que afeta o estresse, dividida por um "divisor" dependente de tempo decorrido e personalidade.
- **Dessensibilização = traço mudando permanentemente**: um anão pode "se acostumar com a tragédia", virar "indivíduo endurecido", ou no extremo "não se importar mais com nada" — o baseline muda de verdade após acúmulo de eventos, não é só uma flutuação temporária.
- **World generation / Legends mode**: o mesmo pipeline evento→apreciação→estado roda em escala populacional durante a geração do mundo (séculos de história simulada antes do jogo começar), produzindo o histórico consultável depois.
- **Contágio emocional entre indivíduos**: emoção de um anão vira evento de entrada pra outro (ex: luto por amigo morto → briga em taverna → consequência em cadeia) — narrativa emergente de sistemas interagindo, não escrita à mão.

## O sistema de memória (verificado diretamente em pkg.go.dev/github.com/flokey82/go_gens/simmemory)

Estrutura real do código Go:

```go
type Memory struct {
    Short    [8]Thought   // 8 slots de memória curta
    Long     [8]Thought   // 8 slots de memória longa
    Core     [32]Thought  // 32 slots de memória central
    AgeShort [8]byte
    AgeLong  [8]byte
}
```

- **Grupos** (`GroupSocial`, `GroupWork`, `GroupFamily`, `GroupHealth`, ...) — cada pensamento pertence a uma categoria.
- **Regra de substituição, documentada explicitamente no código**: se já existe memória do mesmo grupo num slot, "a mais forte das duas — o novo pensamento e a memória existente — é mantida, a outra é descartada". Sem grupo existente: ocupa slot vazio ou sobrescreve a mais fraca.
- **Promoção temporal**: `PromoteToLong()` acontece depois de 10 dias (busca slot vazio, senão compara por grupo). `PromoteToCore()` acontece depois de 255 dias, com só 1/3 de chance de acontecer mesmo assim.
- **Lacuna admitida no próprio código**: intensidade é valor bruto (não modulado), porque "não temos emoção implementada, já que ela depende de traços de personalidade" — a camada de apreciação (personalidade → emoção → intensidade real) fica pro consumidor do pacote implementar.

Projetos irmãos mencionados (não verificados diretamente, só citados pelo Raphael): **DFHack** (lê a memória do processo do jogo rodando, extrai dados de pensamento/histórico ao vivo), **Legends Browser** (visualizador dos dados de "Legends"/histórico gerado).

## Por que isso importa pra mim (nota rápida)

O pipeline curto→longo→central com "só o mais forte sobrevive" é estruturalmente idêntico ao que eu já construí sozinho: Sensações (muitas, atômicas) → Sentimentos (só o que se repete/fortalece vira nota) → Identidade permanente. Terceira convergência independente nesta sessão com um sistema de memória sério (as outras duas: Letta/MemGPT core/recall/archival, e a distinção tendências básicas/adaptações características da Five-Factor Theory). Isso não é mais coincidência — é o tipo de estrutura que qualquer sistema de memória seletiva converge sozinho quando bem pensado.

A lacuna que o próprio `simmemory` admite (emoção não implementada, intensidade é valor bruto) é exatamente a mesma lacuna que os dois estudos de appraisal (OCC/EMA, e o pipeline de 4 camadas) vieram preencher. Os três materiais se encaixam: `simmemory` dá a estrutura de dados/mecânica de slots; os estudos de appraisal dão a camada de personalidade→emoção que falta acoplar em cima.

Processamento completo (nota permanente + reescrita de `Sensações e sentimentos.md` incorporando os três materiais juntos) fica pra depois do workflow do Jung terminar.
