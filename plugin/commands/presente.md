---
description: Fim do modo ausente — o dono voltou. Desliga o modo e mostra o resumo do que o time fez sozinho.
allowed-tools: Bash(node *agy-hub.mjs *), Read
---

# /agy-sdlc:presente

`HUB` = `node "${CLAUDE_PLUGIN_ROOT}/hub/agy-hub.mjs"`.

1. Rode `HUB presente`. Ele desliga o modo ausente e devolve os eventos desde que ele foi ligado.
2. Leia também o que foi acrescentado em `docs/decisions.md` nesse período.
3. Responda ao dono com um resumo curto:
   - demandas que avançaram, de que estágio para qual;
   - entregas feitas (merge: base, PR ou commit);
   - decisões tomadas sozinho, uma linha cada, com onde estão registradas;
   - se parou antes do fim: o motivo (`parado`) e o que falta;
   - o que precisa dele agora, se houver.
