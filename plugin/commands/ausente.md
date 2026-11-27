---
description: Modo ausente — o dono vai sair da tela. O orquestrador segue sozinho, sem perguntar, e faz o merge na base quando a demanda passar em todos os gates (nunca em main/master).
argument-hint: "[--sem-merge] [--permitir-main]"
allowed-tools: Bash(node *agy-hub.mjs *), PushNotification
---

# /agy-sdlc:ausente

Argumentos: `$ARGUMENTS`. `HUB` = `node "${CLAUDE_PLUGIN_ROOT}/hub/agy-hub.mjs"`.

1. Rode `HUB ausente $ARGUMENTS`. Isso grava `.agy-sdlc/ausente.json`, que é a autorização escrita do dono.
2. Responda em até 4 linhas:
   - o modo está ligado desde quando;
   - merge automático: ligado ou desligado, e em qual base (a do `pipeline.json` de cada demanda, ou o `pr_base` do `team.json`). `main`/`master` só com `--permitir-main`;
   - as pendências que o hub listou, uma por linha.
3. Se houver pendência e você estiver no card Orquestrador do Estúdio (`AGY_SDLC_DENTRO_ESTUDIO=1`), comece agora pela primeira, seguindo `/agy-sdlc:run <slug>`. Fora do Estúdio, mande com `HUB orquestrar <slug>`.

Enquanto o modo estiver ligado, os hooks do plugin:
- não deixam o orquestrador parar com trabalho pendente (devolvem a próxima ação);
- negam perguntas ao dono (decida pelo caminho seguro e registre em `docs/decisions.md`);
- tratam intent aprovado sem pipeline como pendência: o orquestrador escreve ou revisa a SPEC, aprova ele mesmo, roda `init` e conduz a demanda, uma por vez.

Para voltar: `/agy-sdlc:presente`.
