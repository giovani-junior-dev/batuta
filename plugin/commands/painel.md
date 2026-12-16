---
description: Abre o painel ao vivo do agy-sdlc (http://127.0.0.1:4700) — estágio de cada demanda, um cartão por agente agy com passos, permissões e últimas falas, e o cronograma.
argument-hint: "[--port 4700]"
allowed-tools: Bash(node *agy-hub.mjs painel*)
---

Siga `${CLAUDE_PLUGIN_ROOT}/procedimentos/painel.md` com os argumentos `$ARGUMENTS`. Neste harness, `HUB` = `node "${CLAUDE_PLUGIN_ROOT}/hub/agy-hub.mjs"` e `<raiz-do-plugin>` = `${CLAUDE_PLUGIN_ROOT}`; rode o painel com Bash em segundo plano (`run_in_background: true`).
