## Arquivos e donos
| Arquivo | Dono | Conteúdo |
|---|---|---|
| plugin/hub/lib/convergencia.mjs (novo) | dev-1 | `reprovacoesSeguidas(p)` com convergência; `alvoDoRefazer(p)`; `refazerIntegracao(wt, p, base)` |
| plugin/hub/lib/base-remota.mjs (novo) | dev-1 | `baseDoDiff(wt, base)` |
| plugin/hub/lib/pipeline.mjs | dev-1 | `transicionar`: `gaps_n` no histórico, contador de ambiente (C3), e2e só-ambiente fica no e2e (C4) |
| plugin/hub/lib/stages.mjs | dev-1 | ganchos: refazer pelo convergencia.mjs; base do review/document por `baseDoDiff`; pasta tmp do tester; critério `nao_executado` |
| plugin/hub/lib/verify-falhas.mjs | dev-1 | `ehAmbiente` (C3) |
| plugin/hub/lib/prompts.mjs | dev-1 | só `promptTester` e `FORMATO.tester` (C5) |
| tests/fabrica.test.mjs, tests/esteira-fix.test.mjs | dev-1 | ajuste das asserções que mudam (K1) |
| tests/esteira-f2a.test.mjs (novo) | dev-1 | A1–A8 |
| plugin/hub/lib/erros-git.mjs (novo) | dev-2 | `traduzirErroGit(msg)` |
| plugin/hub/lib/entrega.mjs | dev-2 | fast-forward da base local depois do merge no GitHub; erro de credencial traduzido |
| plugin/estudio/rotas/freios.mjs | dev-2 | eventos e resposta do Entregar como dono |
| plugin/estudio/public/mod/freios.js | dev-2 | botão sem `confirm()`: confirmação em dois cliques, botão desabilitado enquanto roda, resultado na tela |
| tests/freios.test.mjs | dev-2 | só os testes da rota `/api/freios/entregar` (715-731) que mudarem |
| tests/entrega-f2a.test.mjs (novo) | dev-2 | A9–A12 |

Colisão com a demanda paralela etapa3-f3-worktree-livre: ela muda em prompts.mjs só `promptDev`, e em stages.mjs só a linha do `permBase` (~178, chave `docker`). Não toque nesses trechos. Do lado dela, a F3 não toca em `promptTester`, `FORMATO` nem no resto de stages.mjs.

### Consumidores dos contratos que mudam (grep do orquestrador, 2026-12-07)
- K1 `reprovacoesSeguidas`, `refeito_em`, `commit_inicial`:
  - tests/fabrica.test.mjs:58-83 e :138 (dev-1): asserções com 1 e 2 reprovações seguidas e o init gravando `commit_inicial`. O init continua gravando; a contagem passa a seguir C1.
  - tests/hub.test.mjs:93-107 e tests/esteira-fix.test.mjs:38-47: thrash. Não mudam.
  - plugin/hub/lib/metricas.mjs:78 (`refeito`). Não muda.
  - plugin/agents/orquestrador.md:103. Não muda.
- K2 `tentativas_ambiente` e `ehAmbiente`: tests/esteira-fix.test.mjs:30-31, 49-55, 58-71 e 81-88 (dev-1). Asserções a ajustar para C3. É o único consumidor no código (pipeline.mjs:79,106,111).
- K3 base do diff: stages.mjs:404, 407 e 411 e o `base` passado a promptReviewer/lentes/document (stages.mjs:424-425,570; prompts.mjs:113,137,178,216). Os prompts recebem o ref devolvido por `baseDoDiff`; o texto não muda.
- K4 resposta de `/api/freios/entregar`: tests/freios.test.mjs:715-731 e plugin/estudio/public/mod/freios.js (dev-2).
- K5 erro de `mergear`: agy-hub.mjs:918 (handler global) mostra `e.message`. Não muda; a mensagem traduzida chega por ele.
