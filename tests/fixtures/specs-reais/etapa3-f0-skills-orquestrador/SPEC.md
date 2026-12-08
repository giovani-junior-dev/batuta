## Arquivos e donos
| Arquivo | Dono | Conteúdo |
|---|---|---|
| plugin/hub/lib/skills.mjs (novo) | dev-1 | `conferirSkills`, `caminhoPlano` |
| plugin/hub/lib/docs-agentes.mjs (novo) | dev-1 | `prepararDocsAgentes` |
| plugin/hub/lib/doctor.mjs | dev-1 | gancho: soma os itens de `conferirSkills` |
| plugin/hub/agy-hub.mjs | dev-1 | gancho no `adopt` e comando novo `plano` |
| plugin/hub/lib/novo-projeto.mjs | dev-1 | `adotarECommitar` commita também `docs_agentes.criados` (emenda do build 2) |
| plugin/templates/agentes/issue-tracker.md (novo) | dev-1 | semente do tracker local (tradução de `matt/issue-tracker-local.md`) |
| plugin/templates/agentes/domain.md (novo) | dev-1 | semente do domínio single-context (tradução de `matt/domain.md`) |
| plugin/templates/project/.agy-sdlc/team.json | dev-1 | chave `"planos": { "imagens": false }` |
| plugin/commands/adopt.md | dev-1 | mostrar o rascunho de `docs_agentes` ao dono |
| plugin/commands/setup.md | dev-1 | planf3 e mattpocock-skills como obrigatórios |
| plugin/CONTRATO.md | dev-1 | linha do comando `plano caminho` na CLI do hub |
| tests/skills.test.mjs (novo) | dev-1 | doctor, adopt, `plano caminho` |
| plugin/skills/planf3/SKILL.md (novo) | dev-2 | planf3 do agy-sdlc, pt-br |
| plugin/skills/planf3/workflows/{create-plan,update-plan,update-references,image-generation,entregue-ao-hub}.md (novos) | dev-2 | workflows, pt-br |
| plugin/skills/planf3/scripts/{generate_gpt_image,edit_gpt_image}.py (novos) | dev-2 | cópia de `planf3-sdlc/scripts/` |
| plugin/skills/planf3/LICENSE (novo) | dev-2 | cópia literal de `LICENSE-disler-planf3` |
| plugin/skills/planf3/README.md (novo) | dev-2 | crédito e o que mudou |
| plugin/agy-plugin/skills/tdd/SKILL.md | dev-2 | regras que faltam do tdd do Matt, crédito MIT |
| plugin/agy-plugin/skills/reproduzir-bug/SKILL.md (novo) | dev-2 | adaptada de diagnosing-bugs, crédito MIT |
| plugin/agy-plugin/skills/revisar-spec/SKILL.md | dev-2 | eixos "padrões do projeto" e "conformidade com a spec" |
| plugin/agents/orquestrador.md | dev-2 | seções "Como você decide" e "Gatilhos de skill" |
| plugin/commands/intent.md | dev-2 | cita `grilling` |
| plugin/commands/plan.md | dev-2 | cita `agy-sdlc:planf3` |
| tests/skills-texto.test.mjs (novo) | dev-2 | testes de texto das skills e da persona |

(O teste da fase foi dividido em dois arquivos para não ter dois donos: `skills.test.mjs` cobre código, `skills-texto.test.mjs` cobre texto.)
