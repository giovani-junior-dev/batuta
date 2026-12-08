## Arquivos e donos
| Arquivo | Dono | Conteúdo |
|---|---|---|
| plugin/hub/lib/sessoes.mjs (novo) | dev-1 | `guardar`, `retomavel`, `esquecer`, `lerSessoes` |
| plugin/hub/lib/worker.mjs | dev-1 | `o.retomar = { sessionId }` no ACP: `initialize` + `session/load` (OpenCode só com `agentCapabilities.loadSession`); falha → sessão nova + evento |
| plugin/hub/lib/worker-tui.mjs | dev-1 | `o.retomar` na TUI: `--conversation <sessionId>` (o mesmo de `worker-tui.mjs:188`); falha → sessão nova + evento |
| plugin/hub/lib/acp.mjs | dev-1 | expõe `capacidades` do `initialize` (para `loadSession`) |
| tests/fake-agy.mjs | dev-1 | histórico por sessionId; `session/load` lembra um marcador da rodada 1; cenário `load_falha` |
| tests/sessoes.test.mjs (novo) | dev-1 | A1–A6 |
| plugin/hub/lib/stages.mjs | dev-2 | build: guarda a sessão ao fechar, `tarefas[dev-N].estado = 'aguardando_veredito'`; correção chama worker com `retomar`; refazer chama `esquecer`; review: re-revisão com `retomar` do reviewer anterior |
| plugin/hub/lib/prompts.mjs | dev-2 | `promptCorrecao({ itens, delta })`; reviewer da re-revisão recebe `itens` do dev; `FORMATO.dev` com `itens` opcional |
| plugin/hub/lib/pipeline.mjs | dev-2 | campo `tarefas` no pipeline (estado por dev) e `TEAM_PADRAO.sessoes` |
| tests/correcao.test.mjs (novo) | dev-2 | A7–A10 |

### Consumidores (grep do orquestrador, 0.47.0; reconferir no init)
- K1 `sessao.json` do run, `sessionId` (worker.mjs:47,166; worker-tui.mjs:193): passagem.mjs lê o run anterior; não muda.
- K2 `p.tarefas` é campo novo. A ampulheta do Estúdio (f13) lê se existir, e não há leitor hoje; o dev-2 confere com `grep -rn "tarefas" plugin/estudio` e cita no resumo.
- K3 `promptDev` com gaps (prompts.mjs:70-72): na correção é trocado por `promptCorrecao`; com `sessoes.retomar: false` não muda.
- K4 `validarObjeto` (resultado.mjs:10-20): `itens` é opcional e não é validado além de ser array.
- K5 tests/passagem.test.mjs e tests/reserva.test.mjs: não mudam (A11).
