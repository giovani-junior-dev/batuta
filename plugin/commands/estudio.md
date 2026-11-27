---
description: Abre o Estúdio do time (localhost) — a porta de entrada do agy-sdlc. O card Orquestrador roda um Claude Code real e os agentes agy aparecem como cards arrastáveis com fios ao vivo. Sobe sozinho no início de cada sessão num projeto adotado; este comando reabre, para ou cria um atalho na Área de Trabalho.
argument-hint: "[--abrir] [--parar] [--atalho] [--port N]"
allowed-tools: Bash(node *agy-hub.mjs estudio*), Bash(node *agy-hub.mjs doctor*)
---

# /agy-sdlc:estudio

O Estúdio sobe sozinho: o hook de início de sessão garante um Estúdio por projeto, reaproveitando o que já está no ar, e passa o link a você. A regra é entregar esse link ao dono na primeira resposta.

Com `$ARGUMENTS`:
- **Sem argumento ou `--abrir`:** rode `node "${CLAUDE_PLUGIN_ROOT}/hub/agy-hub.mjs" estudio --detach $ARGUMENTS` e entregue o `url` do JSON. Com `--abrir`, o navegador abre direto.
- **`--parar`:** encerra o Estúdio do projeto, junto com o `claude` que estiver no card do orquestrador.
- **`--atalho`:** cria `Estudio agy - <projeto>.cmd` na Área de Trabalho (Windows). Um duplo clique sobe o Estúdio e abre o navegador, para quem não usa terminal. Depois de atualizar o plugin, rode de novo, porque o atalho aponta para a versão atual.

Se o JSON disser que faltam dependências, rode `doctor --fix`.

O link leva um token de acesso local, porque o terminal do orquestrador é um shell de verdade. Entregue só ao dono, nunca em arquivo, commit ou serviço externo.

Para desligar o início automático num projeto: `team.json` → `"estudio": { "auto": false }`.
