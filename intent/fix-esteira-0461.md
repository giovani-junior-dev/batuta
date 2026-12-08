# Intent: correções da esteira vistas na F0 (0.46.1)

Status: approved
Slug: fix-esteira-0461
Data: 2026-12-05

## Problema
Ao construir a F0 pelo Estúdio, a esteira gastou tentativas e rodadas com ambiente, não com código: testes que sorteiam porta caem em faixa reservada do Windows; o verify herda variáveis do Estúdio; o gap de verify chega ao dev só como "verify da integração falhou"; a F0 foi a "esgotado" com a checklist K1–K8 sem chegar aos devs; a orientacao.md não chega ao tester, ao reviewer nem ao document; o tester tenta curl e desiste; a entrega volta ao build inteiro por teste instável; emenda de SPEC feita durante a demanda não entra na branch.

## Resultado esperado
- D-04: todo servidor de teste escuta na porta 0 e lê a porta real de `server.address()` (iniciarEstudio, iniciarPortal e os testes que usam portaLivre). Teste que ocupa uma porta antes e o servidor sobe mesmo assim.
- D-06: gap e motivo do verify trazem até 5 `not ok N - <nome>` com a primeira linha de erro de cada; o thrash compara esses nomes.
- D-07: verify e run (app do e2e) rodam sem as variáveis do Estúdio (lista explícita, com teste).
- D-08: tentativa perdida por ambiente não conta para max_tentativas_build: verify cujas falhas passam isoladas, repetições de infra que o hub já marca (infra_repeticao, sem_resultado) e permissão negada pela política. Revisão reprovada na rodada 1 sempre volta aos devs ao menos uma vez. Teste: build que falha por ambiente 3 vezes e ainda manda a checklist ao dev.
- D-09: prompt do tester diz que curl/wget são negados, que o hub já conferiu o health, que use o MCP playwright e que uma negação não é bloqueio.
- D-11: orientacao.md entra nos prompts do tester, do reviewer e do document.
- D-12: na entrega, verify da base falhou → roda de novo, isolados, só os arquivos de teste que falharam; passaram → segue a entrega e registra "instável" no evento; só volta ao build com falha reproduzida.
- D-13: approve leva SPEC, tarefas e orientacao.md atuais do checkout principal para o commit da integração.
- D-01: adopt põe `.agy-sdlc/team-origem.json` e `.agy-sdlc/autonomia.json` no ignore.
- D-05: planejar-spec ganha a linha "SPEC que muda o contrato de saída de um comando/função lista os consumidores (grep) com dono", com teste de texto.

## Fora do escopo
- F1 em diante da etapa 3.
- D-10 (URL com token para o tester): fica para a F7.
- CHANGELOG, README, versão e site.
- Apps de e2e dos testes com `run.port` fixo (18xxx, fora das faixas reservadas).

## Restrições
- No máximo 2 devs, donos disjuntos.
- Comportamento novo com padrão seguro; módulo novo e gancho mínimo nos arquivos quentes (stages.mjs, pipeline.mjs, agy-hub.mjs).
- verify = npm test (25–30 min), teto 3600 s.

## Critério de pronto
- npm test passa; testes novos cobrem D-04 a D-13, D-01 e D-05.
- Rodando a suíte inteira com `AGY_SDLC_DENTRO_ESTUDIO=1` no ambiente, `hooks.test.mjs` continua passando pelo verify do hub.
- Nenhum teste chama portaLivre para subir servidor de teste.
