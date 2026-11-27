---
description: Abre o painel ao vivo do agy-sdlc (http://127.0.0.1:4700) — estágio de cada demanda, um cartão por agente agy com passos, permissões e últimas falas, e o cronograma.
argument-hint: "[--port 4700]"
allowed-tools: Bash(node *agy-hub.mjs painel*)
---

# /agy-sdlc:painel

Suba com Bash `run_in_background: true`: `node "${CLAUDE_PLUGIN_ROOT}/hub/agy-hub.mjs" painel $ARGUMENTS`. Ele fica rodando até a sessão encerrar ou até alguém parar a tarefa.

Diga ao dono o endereço que o comando imprimir no campo `url` (`http://127.0.0.1:4700/?t=...`, ou a porta passada): sem o token do link o painel não mostra o estado. O painel só lê arquivos (`specs/*/pipeline.json`, `specs/*/runs/**/eventos.jsonl`, `.agy-sdlc/eventos.jsonl`), então não interfere nas demandas.
