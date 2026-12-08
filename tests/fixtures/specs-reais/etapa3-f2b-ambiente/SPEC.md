## Arquivos e donos
| Arquivo | Dono | Conteúdo |
|---|---|---|
| plugin/hub/lib/ambiente.mjs (novo) | dev-1 | `tipoDaFalha`, `CASOS_FALHA`, `sentinelaDoApp`, `criterioDeAmbiente` |
| plugin/hub/lib/pipeline.mjs | dev-1 | `transicionar`: infra/ambiente → `aguardando_infra` com `p.infra`; chave `infra` no TEAM_PADRAO |
| plugin/hub/lib/stages.mjs | dev-1 | e2e: log do app, sentinela, app que cai e volta, critério de ambiente; bloqueio "ambiente" do reviewer/tester |
| plugin/hub/lib/prompts.mjs | dev-1 | `promptTester`: comando `agy-hub saude <slug>` e `reportar_bloqueio` tipo ambiente |
| tests/ambiente.test.mjs (novo) | dev-1 | A1–A6 |
| plugin/hub/lib/retomar-infra.mjs (novo) | dev-2 | `retomarInfra(repo, slug, opts)`, `saudeDe(repo, slug)` |
| plugin/hub/agy-hub.mjs | dev-2 | comandos novos `saude <slug>` e `retomar-infra [<slug>]`, em funções novas |
| plugin/estudio/server.mjs | dev-2 | laço de 60 s (`server.mjs:634-643`) chama `retomar-infra` |
| plugin/hub/lib/vigia.mjs, plugin/hub/lib/caixa.mjs, plugin/hub/lib/ausente.mjs, plugin/hub/lib/resumo-estado.mjs, plugin/hooks/guard-orquestrador.mjs, plugin/estudio/modelo.mjs, plugin/estudio/public/estudio.js, plugin/estudio/public/i18n.js, plugin/hub/painel/index.html | dev-2 | estado novo `aguardando_infra` nos consumidores (K1) |
| tests/retomar-infra.test.mjs (novo) | dev-2 | A7–A10, A12 |
| .gitattributes (novo) | dev-2 | D-28: `docs/progress.md merge=union`, `docs/decisions.md merge=union`, `docs/cronograma.md merge=union` e `docs/bugs.md merge=union`, para que demandas em paralelo não conflitem nos docs append-only |

### Consumidores do contrato que muda (K1: valor novo de `p.estado`, mapeado em 2026-12-07)
Cada um ganha `aguardando_infra`, todos com o dono dev-2 salvo indicação:
- vigia.mjs:90,95,107,117,125: conta como viva, sem aviso V4.
- caixa.mjs:107-108,122,154: não é "parada"; item próprio só quando esgota, e aí o estado já é bloqueado.
- ausente.mjs:120-128: pendência "o hub repete sozinho às <proxima>; não aja".
- resumo-estado.mjs:49,64,77.
- guard-orquestrador.mjs:76: demanda ativa.
- estudio/modelo.mjs:148-153,170-171,219,246.
- estudio.js: CHIP (:1086), VIVOS (:1793-1797), notificações (:1747).
- i18n.js `estado.aguardando_infra` em pt/en/es: "aguardando ambiente" / "waiting for environment" / "esperando el entorno".
- painel/index.html: mapa `ESTADO` e CSS `b-aguardando_infra`.
- Sem mudança:
  - freios.mjs:420-432: `bloqueiosSeguidos` só conta bloqueado/esgotado, então aguardando_infra não pausa (A5 prova);
  - agy-hub.mjs:179: `stage` só roda com `rodando`, e o retomar-infra põe `rodando` antes;
  - retomar.mjs:19: o `retomar` manual não retoma aguardando_infra, a mensagem de erro já diz o estado.
- Fora da tabela:
  - metricas.mjs, serie.mjs, cronograma.mjs, entrega.mjs: tratam estados desconhecidos como "em andamento"; o dev-2 confere com grep e cita no resumo;
  - Fábrica (`public/fabrica/cena.js`) e portal.html: não mudam nesta demanda; o estado aparece com o rótulo cru.
