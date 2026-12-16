---
description: Adota o agy-sdlc no projeto git atual, novo ou já em andamento — detecta verify, run (e2e), branch base, se os worktrees precisam ficar fora do repo e o preparo de cada worktree (dependências, .env, banco); cria .agy-sdlc/team.json, intent/TEMPLATE.md, o modelo da visão (VISION.md) e docs/.
argument-hint: "[--base <branch>] [--ignorar-local]"
allowed-tools: Bash(node *agy-hub.mjs adopt*), Bash(node *agy-hub.mjs doctor*), Bash(git status*), Bash(git branch*), Bash(git remote*), Bash(git worktree list*), Read, Edit, Glob
---

Siga `${CLAUDE_PLUGIN_ROOT}/procedimentos/adopt.md` com os argumentos `$ARGUMENTS`. Neste harness, `HUB` = `node "${CLAUDE_PLUGIN_ROOT}/hub/agy-hub.mjs"` e `<raiz-do-plugin>` = `${CLAUDE_PLUGIN_ROOT}`.
