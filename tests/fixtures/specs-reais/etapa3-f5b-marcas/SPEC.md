## Arquivos e donos
| Arquivo | Dono | Conteúdo |
|---|---|---|
| plugin/hub/lib/plano.mjs | dev-1 | `marcar`, `marcasDoBuild`, `marcasDoReview`, `marcasDoE2e`, `marcasDoVerify`, `devolverReprovados` |
| plugin/hub/lib/stages.mjs | dev-1 | chamadas de marca no fim de build, review, e2e e do verify (uma linha cada); filtro de tarefas e critérios pela fase |
| plugin/hub/lib/prompts.mjs | dev-1 | `promptReviewer`: lista dos A do plano e exigência de um item por id |
| plugin/hub/lib/resultado.mjs | dev-1 | `validarObjeto` do reviewer recusa quando falta id do plano (`opts.idsPlano`) |
| plugin/hub/lib/policy.mjs | dev-1 | `decidir` nega escrita de agente em `docs/planos/**/plano.html` (regra `plano-protegido`); veio da emenda A9 da F5a |
| tests/plano-marcas.test.mjs (novo) | dev-1 | A1–A6 e o caso da escrita negada no plano |
| plugin/hub/lib/fases.mjs (novo) | dev-2 | `faseAtual(p, plano)`, `podeAvancarFase(plano, n)`, `fecharFase(p, n)` |
| plugin/hub/lib/pipeline.mjs | dev-2 | `transicionar`: ao fim da fase N (aprovar ok e caixas da fase `[x]`), volta ao build da fase N+1; `fase`, `fases_fechadas`; document só na última |
| plugin/estudio/rotas/plano.mjs (novo) | dev-2 | `GET /api/plano/<slug>`: serve o plano.html com `Content-Security-Policy: default-src 'none'; style-src 'unsafe-inline'` |
| plugin/estudio/public/estudio.js, plugin/estudio/public/i18n.js | dev-2 | botão "Plano" no card da demanda com plano |
| tests/fases.test.mjs (novo) | dev-2 | A7–A10 |

### Consumidores (reconferir no init)
- K1 resultado do reviewer: `validarObjeto` (resultado.mjs) e `rubricaDe` (rodadas.mjs:185) normalizam ids. Com plano, id faltando volta pelo canal (C2 da F1: "resultado recusado").
- K2 `p.estagio`/`p.estagios`: com fases, `estagios` não muda; `fase` é campo novo. vigia, caixa e modelo do Estúdio leem `estagio` (não mudam) e mostram `fase` se existir (só o Estúdio, dev-2).
- K3 eventos.jsonl ganha `marca` (`{ tipo:'marca', slug, id, status, por, run }`). Leitores de eventos ignoram tipo desconhecido; dev-1 confere com `grep -rn "tipo ===" plugin/hub/lib/vigia.mjs plugin/hub/lib/metricas.mjs`.
