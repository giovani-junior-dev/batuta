---
description: Mostra o estado das demandas do agy-sdlc no projeto (estágio, tentativa, bloqueios) e, com slug, o pipeline completo.
argument-hint: "[slug]"
allowed-tools: Bash(node *agy-hub.mjs status*), Bash(node *agy-hub.mjs cronograma*), Read
---

Siga `${CLAUDE_PLUGIN_ROOT}/procedimentos/status.md` com os argumentos `$ARGUMENTS`. Neste harness, `HUB` = `node "${CLAUDE_PLUGIN_ROOT}/hub/agy-hub.mjs"` e `<raiz-do-plugin>` = `${CLAUDE_PLUGIN_ROOT}`.
