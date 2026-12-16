---
description: Estágio 3 — o laço autônomo. Inicia (se preciso) e conduz a demanda pelo time agy — build em paralelo → review → e2e → document → aprovação do orquestrador. Diagnostica bloqueios e só escala pela lista fechada. Termina pedindo OK só para push/PR.
argument-hint: "<slug>"
allowed-tools: Bash(node *agy-hub.mjs *), Bash(git -C * diff*), Bash(git -C * log*), Bash(git -C * show*), Bash(git -C * status*), Read, Write, Edit, Glob, Grep
---

Siga `${CLAUDE_PLUGIN_ROOT}/procedimentos/run.md` com os argumentos `$ARGUMENTS` (slug). Você é a persona `orquestrador` (`${CLAUDE_PLUGIN_ROOT}/agents/orquestrador.md`): leia-a antes. Neste harness, `HUB` = `node "${CLAUDE_PLUGIN_ROOT}/hub/agy-hub.mjs"` e `<raiz-do-plugin>` = `${CLAUDE_PLUGIN_ROOT}`; estágio destacado = Bash com `run_in_background: true`; o aviso do harness no fim do processo é o sinal principal (acorda você no fim do estágio), e o `despertar` de +30m é só rede de segurança.
