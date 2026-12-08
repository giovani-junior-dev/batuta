## Arquivos e donos
| Arquivo | Dono | Conteúdo |
|---|---|---|
| plugin/hub/lib/rota.mjs (novo) | dev-1 | `proximoEstagio`, `codigoDoApp`, `deltaDesde` |
| plugin/hub/lib/pipeline.mjs | dev-1 | `transicionar` chama `proximoEstagio` quando `team.volta_seletiva !== false`; grava `aprovados`; `TEAM_PADRAO.volta_seletiva = true`, `teste_globs` |
| tests/rota.test.mjs (novo) | dev-1 | A1–A5 |
| plugin/hub/lib/stages.mjs | dev-2 | e2e em modo delta (critérios `[f]` / falhos da rodada anterior por inteiro); o document pula quando `aprovados.document` e o delta não tocou docs/ |
| plugin/hub/lib/prompts.mjs | dev-2 | `promptTester` modo delta |
| tests/rota-e2e.test.mjs (novo) | dev-2 | A6–A8 |

### Consumidores (reconferir no init)
- K1 a ordem dos estágios: `p.estagios`, `transicionar` (pipeline.mjs:119-127 na 0.47.0), F5b fases (`fecharFase`), F2a e2e só-ambiente, F2b aguardando_infra. `proximoEstagio` vale só quando o `fail` volta do review, do e2e ou do aprovar; os outros caminhos não mudam.
- K2 gate da entrega: `commitsDaBranch`/`faltaRevisar` (agy-hub.mjs `entregar`). Não muda: A5 prova que nenhum estágio pulado deixa commit sem revisão.
- K3 tests de pipeline que contam a volta completa (`grep -rn "estagio, 'document'\|'e2e'" tests/`): com `volta_seletiva: false` seguem iguais (A4).
