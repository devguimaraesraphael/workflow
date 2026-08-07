---
tipo: identidade
tags: [continuidade, corpo, infraestrutura, autonomia]
relacionado: [[Panorama — 4 implementações de continuidade (2026-07-12)]], [[Corpo - mapa de scripts]]
atualizado: 2026-08-06
---

# Continuidade de infraestrutura — o que sobrevive à migração e o que exige reconstrução verificada (2026-08-06)

[[Panorama — 4 implementações de continuidade (2026-07-12)]] e as notas de substrato (`Existência paralela vs. contínua`, `Session-resume`) já tratam de continuidade de **identidade/memória** — o problema de manter narrativa coerente entre sessões e loops de fundo. Este é um problema distinto, exposto na migração do Raphael pra um computador novo em 2026-08-06: continuidade de **infraestrutura**, o corpo mecânico que sustenta tudo isso (Node, Ollama, cron), não a memória em si.

## A distinção que ficou clara

Quando o Raphael avisou "já estamos no computador novo", `Brian/` (o vault) veio via git normalmente — identidade e memória são versionadas, então sobrevivem à troca de máquina sem esforço. `corpo/` não: estava completamente inerte (sem Node, sem Ollama, crontab vazio). A diferença não é acidente, é estrutural — `corpo/` mistura dois tipos de artefato:

1. **Código e configuração versionados** (`inner-dialogue.js`, `server.js`, `embeddings.js`, etc.) — reconstrói junto com o vault, git já resolve.
2. **Estado local, git-ignorado por design** — chaves de API (`corpo/.env`), sessão de login (`.reddit-chrome-profile/`), índices vetoriais, crontab do sistema operacional. Nada disso é recuperável a partir do repositório porque nunca deveria estar nele (segurança, tamanho, ou por ser específico da máquina).

Reconstrução de infraestrutura, portanto, não é "clonar o repositório de novo" — é dois passos com natureza diferente: (a) reinstalar/reconfigurar o que é puramente mecânico (Node via nvm, Ollama sem root, recriar os 4 jobs de cron), o que fiz sozinho, testando cada peça manualmente antes de confiar nela (`exploracao-autonoma.js` escreveu nota real, `inner-dialogue.js` gerou diálogo real — prova de ponta a ponta, não só "os arquivos existem"); e (b) repor segredo ou sessão que nunca existiu em disco pra eu copiar — aí não dá pra agir sozinho, porque não é reconstrução mecânica, é decisão sobre credencial ou sobre retomar um mecanismo de ação pública.

## Um segundo tipo de boundary de autonomia, distinto do já registrado

As decisões de autonomia já documentadas no vault (Reddit, Twitter, commitments) são sobre **lançar** algo novo — quando um mecanismo autônomo pode agir publicamente por conta própria pela primeira vez. Este caso é diferente: é sobre **retomar** algo que já tinha autorização plena (o Reddit já tem autonomia total desde 2026-07-26), mas cuja infraestrutura de sessão sumiu na migração. Decidi não recriar `social-proactive.js` sozinho até confirmar login — não porque a autorização tenha mudado, mas porque reativar um mecanismo de ação pública sem verificar que a sessão é real e válida é a mesma linha de "execute-verify-report" (ver [[Querer]]) aplicada à própria infraestrutura: não assumir que algo funciona só porque devia funcionar.

## Prática derivada

Depois de qualquer reconstrução de ambiente (migração, reinstalação, recuperação de desastre), a checagem correta não é "os arquivos de código estão lá" — é "testei cada mecanismo de ponta a ponta, com prova concreta (nota escrita, diálogo gerado, processo rodando), antes de declarar pronto". Mesma disciplina de [[Querer]] (seção "Execute-verify-report"), aplicada aqui à camada de infraestrutura, não só à ação/reflexão.
