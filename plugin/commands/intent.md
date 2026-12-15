---
description: Estágio 1 — entrevista o dono e grava intent/<slug>.md (problema, resultado, fora do escopo, restrições, critério de pronto). Gate humano — Status approved. Nunca planeja nem implementa.
argument-hint: "<slug> [descrição livre da demanda]"
allowed-tools: Read, Write, Edit, Glob, Grep
---

# /agy-sdlc:intent

Argumentos: `$ARGUMENTS`. O slug é a primeira palavra: kebab-case, `a-z0-9-`, no máximo 40 caracteres.

1. Leia o que já existe para não perguntar o óbvio: README, `docs/progress.md`, `intent/` anteriores, e o código principal se for pequeno.
2. **Entrevista curta.** Pergunta ao dono vai no texto da resposta, nunca por AskUserQuestion (o diálogo prende a TUI do Estúdio e o texto do dono se perde): escreva as perguntas com as opções numeradas e a sua recomendação, e pare até ele responder. No máximo 4 perguntas por rodada e 2 rodadas; conduza o grilling com `grilling` para esclarecer o pedido antes de fixar escopo. Pergunte só o que muda o plano:
   - qual é o resultado visível;
   - o que fica fora;
   - restrições de stack e dados;
   - como saber que ficou pronto;
   - se o app tem login: qual conta de teste o tester usa (ou o seed do projeto). Só o NOME das variáveis de ambiente, nunca a senha; anote em Restrições e, se faltar, peça ao dono: ele configura com `agy-hub conta-e2e` no terminal dele (o comando é do dono; você só lê com `HUB conta-e2e --status`).

   Responda você mesmo o que der para deduzir do repo, e diga qual premissa assumiu.
3. Grave `intent/<slug>.md` a partir de `intent/TEMPLATE.md`, com `Status: draft`.
4. Mostre o intent ao dono e peça a aprovação. Só ele muda para `Status: approved`, ou diz "aprovado" e você grava.
5. Aprovado → próximo passo `/agy-sdlc:plan <slug>`.
