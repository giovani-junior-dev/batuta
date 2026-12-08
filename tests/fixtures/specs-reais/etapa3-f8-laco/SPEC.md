## Arquivos e donos
| Arquivo | Dono | Conteúdo |
|---|---|---|
| plugin/hub/lib/laco.mjs (novo) | dev-1 | `passo(repo, agora, opts)`, `decidirDemanda(p, ctx)` |
| plugin/hub/agy-hub.mjs | dev-1 | comando `laco --passo` (roda um passo e imprime as ações; `--executar` roda) |
| plugin/hub/lib/pipeline.mjs | dev-1 | `TEAM_PADRAO.laco = 'orquestrador'` |
| tests/laco.test.mjs (novo) | dev-1 | A1–A6 |
| plugin/estudio/server.mjs | dev-2 | casca: com `team.laco === 'hub'`, roda o laço a cada 30 s e logo depois do fim de cada estágio (evento `estagio` em eventos.jsonl); roda o stage como processo filho destacado; acorda o orquestrador pela rota do vigia |
| plugin/agents/orquestrador.md, plugin/commands/run.md | dev-2 | o laço do run vira "o hub roda os estágios; você trata o que ele te traz" quando `laco: hub`; o stage manual continua |
| tests/laco-estudio.test.mjs (novo) | dev-2 | A7–A9 |

### Consumidores (reconferir no init)
- K1 o laço de 60 s de hoje (server.mjs:634-643, com despertador e ausente) e o `retomar-infra` (F2b, chamado no mesmo laço): o laço novo chama `passo` no lugar da chamada direta de `retomarInfra` quando `laco: hub`. Com `laco: orquestrador`, fica igual.
- K2 trava do slug (`specs/<slug>/.lock`, `lerTrava` em ausente.mjs): `passo` só devolve `stage` se a trava não está viva.
- K3 freios: `lerPausa`, `lerParada`, `limitesAtingidos` (freios.mjs). `passo` não devolve `stage` com pausa, parada ou dreno.
- K4 vigia/acordar: a rota que o vigia usa para acordar o orquestrador (dev-2 localiza com `grep -n "acordarOrq" plugin/estudio/server.mjs`) e `resumo-estado.mjs`.
- K5 skills/textos: tests/skills-texto.test.mjs confere trechos de orquestrador.md (dev-2 roda e ajusta só o que esta SPEC muda).
