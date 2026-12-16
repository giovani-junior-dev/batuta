# Procedimento: painel

Abre o painel ao vivo do agy-sdlc (`http://127.0.0.1:4700`): estágio de cada demanda, um cartão por agente com passos, permissões e últimas falas, e o cronograma. Convenções em `README.md` desta pasta.

Entrada: `[--port 4700]`. Rode `HUB painel <entrada>` destacado do seu turno (processo separado; ele fica rodando até alguém parar).

Diga ao dono o endereço que o comando imprimir no campo `url` (`http://127.0.0.1:4700/?t=...`, ou a porta passada): sem o token do link o painel não mostra o estado. O painel só lê arquivos (`specs/*/pipeline.json`, `specs/*/runs/**/eventos.jsonl`, `.agy-sdlc/eventos.jsonl`), então não interfere nas demandas.
