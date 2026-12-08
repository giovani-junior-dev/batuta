## Arquivos e donos
| Arquivo | Dono | Conteúdo |
|---|---|---|
| plugin/hub/lib/plano.mjs (novo) | dev-1 | `lerPlano`, `gerarDoPlano`, `hashDoPlano`, `pendenciasDoPlano`, `normalizarId` |
| plugin/hub/agy-hub.mjs | dev-1 | comando `plano gerar <slug>`; `init` e `stage` conferem o hash; `approve` com gate do plano (`--rubrica` opcional) |
| plugin/hub/lib/freios.mjs | dev-1 | `SEMPRE_PROTEGIDOS` ganha `docs/planos/**/plano.html` |
| tests/planos/curto.html, tests/planos/faseado.html (novos) | dev-1 | planos de exemplo |
| tests/plano.test.mjs (novo) | dev-1 | A1–A7 |
| plugin/skills/planf3/SKILL.md, plugin/skills/planf3/workflows/create-plan.md | dev-2 | formato do time (regras de ouro), escolha curto × faseado |
| plugin/skills/planf3/modelos/curto.html, plugin/skills/planf3/modelos/faseado.html (novos) | dev-2 | modelos com o contrato C1 |
| plugin/skills/planejar-spec/SKILL.md | dev-2 | aviso de uma linha apontando para a planf3 (o resto do texto sai) |
| plugin/commands/plan.md | dev-2 | manda usar a planf3 e `plano gerar` |
| plugin/skills/aprovar/SKILL.md | dev-2 | item 1 vira "conferir no plano.html que cada [x] tem evidência que se sustenta" |
| tests/plano-textos.test.mjs (novo) | dev-2 | A8–A9 |

### Consumidores (grep do orquestrador, 0.47.0; reconferir no init)
- K1 `SEMPRE_PROTEGIDOS`:
  - freios.mjs:21, `protegidosDe`;
  - remover.mjs da F3 (lê a lista: o plano.html passa a ser recusado lá sem mudança);
  - tests/freios.test.mjs (dev-1 confere se há asserção do tamanho da lista).
- K2 `approve --rubrica`:
  - skill aprovar (dev-2);
  - plugin/agents/orquestrador.md e commands/run.md citam `--rubrica`; continua válido;
  - tests que chamam `approve` com `--rubrica`: `grep -rn "approve" tests/` (dev-1), que seguem passando porque a rubrica fica aceita.
- K3 leitores de SPEC.md e tarefas: lerTarefas (stages.mjs:39-48), `arquivosDaSpec` (freios.mjs:150), `specAprovada` (ausente.mjs:22). Não mudam: a geração produz o mesmo markdown.
- K5 (emenda do build 2) `agy-hub plano caminho <slug>` (F0; tests/skills.test.mjs:229-245) continua igual; `gerar` entra ao lado. tests/porta-zero.test.mjs:39-40 passa a conferir a regra de consumidores em planf3/SKILL.md (dev-1).
- K4 tests/skills-texto.test.mjs e tests/skills.test.mjs (se existirem) conferem textos de skills: dev-2 roda e ajusta só o que esta SPEC muda.
