---
description: Estágio 2 — transforma o intent aprovado em plano HTML, SPEC e tarefas usando planf3 e o hub. Gate humano — aprovação da SPEC.
argument-hint: "<slug>"
allowed-tools: Read, Write, Edit, Glob, Grep, Bash(git ls-files*), Bash(git log*), Bash(node *agy-hub.mjs visao*), Bash(node *agy-hub.mjs plano gerar*), Bash(node *agy-hub.mjs plano conferir*), Bash(node *agy-hub.mjs plano stories*), Bash(node *agy-hub.mjs ausente --status*)
---

Siga `${CLAUDE_PLUGIN_ROOT}/procedimentos/plan.md` com os argumentos `$ARGUMENTS` (slug). Neste harness, `HUB` = `node "${CLAUDE_PLUGIN_ROOT}/hub/agy-hub.mjs"` e `<raiz-do-plugin>` = `${CLAUDE_PLUGIN_ROOT}`; `agy-sdlc:planf3` é a skill do plugin (`${CLAUDE_PLUGIN_ROOT}/skills/planf3/SKILL.md`).
