---
description: Fundação do projeto (uma vez por projeto) — o dono descreve o produto; produto, arquiteto e qualidade debatem em duas rodadas; o dono decide só as divergências e aprova a visão proposta, a arquitetura e as ADRs. Só o dono grava o VISION.md.
argument-hint: "[descrição do produto | --status]"
allowed-tools: Bash(node *agy-hub.mjs fundacao*), Read, Glob
---

Siga `${CLAUDE_PLUGIN_ROOT}/procedimentos/fundacao.md` com os argumentos `$ARGUMENTS`. Neste harness, `HUB` = `node "${CLAUDE_PLUGIN_ROOT}/hub/agy-hub.mjs"` e `<raiz-do-plugin>` = `${CLAUDE_PLUGIN_ROOT}`.
