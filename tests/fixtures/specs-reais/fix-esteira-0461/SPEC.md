## Arquivos e donos
| Arquivo | Dono | Conteúdo |
|---|---|---|
| plugin/hub/lib/verify-falhas.mjs (novo) | dev-1 | C1: falhasDoLog, envSemEstudio, VARS_DO_ESTUDIO, comandoIsolado, reverificarIsolado, ehAmbiente |
| plugin/hub/lib/stages.mjs | dev-1 | gancho: env do verify e do app do e2e; verify da integração (D-06/D-08); `ambiente` nos resultados de erro; orientacao para tester/reviewer/document |
| plugin/hub/lib/pipeline.mjs | dev-1 | `assinatura` por `falhas`; `transicionar` (D-08) |
| plugin/hub/lib/prompts.mjs | dev-1 | `orientacao` em promptTester, promptReviewer (e re-review), promptDocument; texto D-09 |
| plugin/hub/agy-hub.mjs | dev-1 | entregar (D-12), approve (D-13), adopt (D-01) |
| plugin/hub/lib/git.mjs | dev-1 | `commitar()`: no commit do approve aceita exatamente `specs/<slug>/SPEC.md`, `specs/<slug>/tarefas/*.md` e `specs/<slug>/orientacao.md`, mantendo `NUNCA_COMMITAR` e a validação pós-commit (emenda do build 3) |
| plugin/hub/lib/entrega.mjs | dev-1 | gate: no commit do approve aceita só `specs/<slug>/SPEC.md`, `specs/<slug>/tarefas/*.md` e `specs/<slug>/orientacao.md` da própria demanda, além de `docs/` (emenda do build 2) |
| tests/esteira-fix.test.mjs (novo) | dev-1 | D-06, D-07, D-08, D-09, D-11, D-12, D-13, D-01 |
| tests/hub.test.mjs, tests/ausente.test.mjs, tests/passagem.test.mjs, tests/resultado.test.mjs, tests/revisao-teto-dono.test.mjs, tests/fabrica3d.test.mjs | dev-1 | só se quebrarem pelas mudanças acima: ajuste mínimo, sem enfraquecer asserção |
| plugin/estudio/server.mjs | dev-2 | `iniciarEstudio`: porta real de `srv.address().port` (url, registro e retorno) |
| plugin/estudio/portal.mjs | dev-2 | `iniciarPortal`: idem |
| tests/alertas.test.mjs, tests/caixa.test.mjs, tests/confiados.test.mjs, tests/estudio.test.mjs, tests/fabrica3d-palco.test.mjs, tests/freios.test.mjs, tests/fundacao.test.mjs, tests/licoes.test.mjs, tests/painel-orq.test.mjs, tests/perfis.test.mjs, tests/portal.test.mjs, tests/revisao.test.mjs, tests/seguranca.test.mjs, tests/vigia.test.mjs | dev-2 | trocar `portaLivre(...)` de servidor de teste por porta 0 (D-04) |
| plugin/skills/planejar-spec/SKILL.md | dev-2 | regra D-05 |
| tests/porta-zero.test.mjs (novo) | dev-2 | D-04 (porta ocupada antes) e texto D-05 |
