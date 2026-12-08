## Arquivos e donos
| Arquivo | Dono | Conteúdo |
|---|---|---|
| plugin/hub/lib/vagas.mjs (novo) | dev-1 | `proximaVaga`, `agentesEmUso`, `PRIORIDADE` |
| plugin/hub/lib/laco.mjs | dev-1 | `passo` respeita `max_agentes` e `max_demandas` (abre demanda nova só com sobreposição vazia) |
| plugin/hub/lib/pipeline.mjs | dev-1 | `TEAM_PADRAO.max_agentes = 3`, `max_demandas = 1` |
| tests/vagas.test.mjs (novo) | dev-1 | A1–A5 |
| plugin/estudio/public/estudio.js, plugin/estudio/public/i18n.js, plugin/estudio/modelo.mjs | dev-2 | as demandas em voo lado a lado (lista das que estão em `rodando`, `aguardando_infra` e `aguardando_aprovacao`, com estágio e agentes) |
| tests/vagas-estudio.test.mjs (novo) | dev-2 | A6 |

### Consumidores (reconferir no init)
- K1 `passo` (F8): passa a filtrar por vaga. Com `max_demandas: 1` e `max_agentes` ≥ o que hoje roda, o resultado é igual ao da F8 (A5).
- K2 `sobreposicao` (freios.mjs:166): reusada para decidir se a demanda seguinte pode abrir.
- K3 entrega: ordem de chegada à aprovação; `atualizarComBase` já junta a base antes do verify (entrega.mjs). Não muda.
- K4 modelo do Estúdio (`plugin/estudio/modelo.mjs`) e as rotas que já listam demandas: o dev-2 localiza com `grep -n "demandas(" plugin/estudio`.
