## Arquivos e donos
| Arquivo | Dono | Conteúdo |
|---|---|---|
| plugin/hub/lib/afetados.mjs (novo) | dev-1 | `mapaDeTestes(raiz)`, `testesAfetados(raiz, mudados, opts)`, `GATILHOS_SUITE`, `MARCA_LENTO` |
| plugin/hub/lib/stages.mjs | dev-1 | build: verify por dev com os afetados (`rodarVerify` recebe `arquivos`); a integração grava `verify_ok`; evento `verify` com duração |
| plugin/hub/lib/pipeline.mjs | dev-1 | `TEAM_PADRAO.verify.afetados = true`; `transicionar` grava `p.verify_ok` vindo do build |
| tests/afetados.test.mjs (novo) | dev-1 | A1–A5 |
| plugin/hub/lib/verify-reuso.mjs (novo) | dev-2 | `podeReaproveitar(wt, p)`, `verifyComReuso(...)` |
| plugin/hub/agy-hub.mjs | dev-2 | comando novo `verify <slug>` (aprovação); o `entregar` passa `verifyComReuso` ao `atualizarComBase` e ao `verificarBase` |
| plugin/hub/lib/entrega.mjs | dev-2 | `atualizarComBase`: base sem mudança (já ancestral da ponta) e ponta = `verify_ok.commit` → não roda verify |
| plugin/hub/lib/freios.mjs | dev-2 | `verificarBase`: base depois do merge com a mesma árvore do `verify_ok` (fast-forward) → reaproveita |
| plugin/hub/lib/metricas.mjs | dev-2 | `verify_por_estagio` (soma e média dos `duracao_s` dos eventos `verify`) |
| plugin/skills/aprovar/SKILL.md | dev-2 | o item 3 passa a "Rode `HUB verify <slug>` (reaproveita o verify do build quando o commit é o mesmo)" |
| tests/verify-reuso.test.mjs (novo) | dev-2 | A6–A10 |
| testes do Estúdio real (lista em C4) | dev-2 | só o nome do teste ganha o sufixo ` [estúdio real]` |

### Consumidores (reconferir no init)
- K1 `rodarVerify(cwd, verify, log)` (stages.mjs:76): chamadores em stages.mjs (por dev e integração), agy-hub.mjs `entregar` (verify-entrega, verify-base) e `reverificarIsolado`. A assinatura ganha um 4º parâmetro opcional `{ arquivos, pularLentos }`; sem ele, nada muda.
- K2 `atualizarComBase(wt, base, verificar, copia, esperado)` (entrega.mjs:192) e `verificarBase(repo, { slug, base, team, verificar })` (freios.mjs:519): `verificar` continua sendo a função; o reaproveitamento entra pelo `verifyComReuso` que o agy-hub passa.
- K3 testes com o nome mudado (C4): `falhasDoLog` usa o nome só para exibir. Os dev-2 conferem com `git grep -n "<nome antigo>"` que nenhum outro arquivo cita o nome.
- K4 skill aprovar: tests de texto de skills (`ls tests | grep -i skill`); o dev-2 ajusta só o que esta SPEC muda.
