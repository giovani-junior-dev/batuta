---
description: Mostra o estado das demandas do agy-sdlc no projeto (estágio, tentativa, bloqueios) e, com slug, o pipeline completo.
argument-hint: "[slug]"
allowed-tools: Bash(node *agy-hub.mjs status*), Bash(node *agy-hub.mjs cronograma*), Read
---

# /agy-sdlc:status

Rode `node "${CLAUDE_PLUGIN_ROOT}/hub/agy-hub.mjs" status $ARGUMENTS`.

- **Sem slug:** uma linha por demanda (`slug · estágio · estado · tentativa · motivo`).
- **Com slug:** o histórico de estágios (resultado, duração, motivo). Se estiver `bloqueado` ou `esgotado`, mostre o motivo e o caminho do último run em `specs/<slug>/runs/`.

Não mude nada. Para destravar, é `/agy-sdlc:run <slug>` (o orquestrador diagnostica e retoma).
