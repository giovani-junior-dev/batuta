## Arquivos e donos
| Arquivo | Dono | Conteúdo |
|---|---|---|
| plugin/hub/lib/reproducao.mjs (novo) | dev-1 | `provarReproducao`, `provarCorrecao`, `soDocs` |
| plugin/hub/lib/canal.mjs, plugin/hub/mcp-batuta.mjs | dev-1 | ferramenta `reportar_reproducao` (só o dev em demanda bug) |
| plugin/hub/lib/stages.mjs | dev-1 | estágio `reproduzir` (função nova); fim do build de bug chama `provarCorrecao`; build de docs chama `soDocs` |
| tests/reproducao.test.mjs (novo) | dev-1 | A1–A6 |
| plugin/hub/lib/pipeline.mjs | dev-2 | `ADW.bug`, `ADW.docs`; `adwDoIntent(intent)` |
| plugin/hub/agy-hub.mjs | dev-2 | `init` escolhe o ADW por `Tipo:`/`Tela:` do intent (`--adw` continua valendo e vence) |
| plugin/hub/lib/prompts.mjs | dev-2 | `promptReproduzir`; reviewer de bug com a pergunta da causa |
| plugin/hub/lib/policy.mjs | dev-2 | regex do canal ganha `reportar_reproducao` |
| intent/TEMPLATE.md, plugin/skills/planf3/modelos/curto.html, plugin/skills/planf3/modelos/faseado.html | dev-2 | campos `Tipo:` e `Tela:` |
| tests/tipos.test.mjs (novo) | dev-2 | A7–A10 |

### Consumidores (reconferir no init)
- K1 `ADW`:
  - pipeline.mjs:6-9; `criarPipeline`; `agy-hub init --adw`;
  - `p.estagios` (vigia, caixa, modelo do Estúdio e Fábrica mostram o nome do estágio: `reproduzir` aparece cru se faltar rótulo, o dev-2 acrescenta o rótulo i18n se houver mapa de estágios em i18n.js, com `grep -n "estagio\." plugin/estudio/public/i18n.js`).
- K2 `proximoEstagio` (F6): trata estágio desconhecido seguindo a lista. `reproduzir` vem antes do build e não é destino de volta.
- K3 `FERRAMENTAS`/`ferramentasDoPapel` (F3): `reportar_reproducao` entra só para `dev` quando a demanda é bug: o canal lê o `adw` de `specs/<slug>/pipeline.json`, achado subindo de `runDir` (sem mudar acp.mjs).
- K4 marca V do plano (F5b): `provarReproducao`/`provarCorrecao` chamam `marcar` com os ids `V-REPRODUZ` e `V-CORRIGIDO`, quando o plano os tiver.
