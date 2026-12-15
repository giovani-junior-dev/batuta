---
description: Fundação do projeto (uma vez por projeto) — o dono descreve o produto; produto, arquiteto e qualidade debatem em duas rodadas; o dono decide só as divergências e aprova a visão proposta, a arquitetura e as ADRs. Só o dono grava o VISION.md.
argument-hint: "[descrição do produto | --status]"
allowed-tools: Bash(node *agy-hub.mjs fundacao*), Read, Glob
---

# /agy-sdlc:fundacao

Argumentos: `$ARGUMENTS`. `HUB` = `node "${CLAUDE_PLUGIN_ROOT}/hub/agy-hub.mjs"`. Estágios do ADW `fundacao`: `debate → visao → arquitetura → qualidade → aprovar`. Um por projeto.

1. **Estado.** `HUB fundacao --status`. Se `aprovada`, diga ao dono e pare. Se já existe e não está aprovada, siga do estágio em que está (passo 4 ou 5).
2. **Produto.** Sem fundação iniciada, pegue a descrição do produto com o dono (o que é, para quem, o que precisa fazer, o que fica fora). Se `$ARGUMENTS` já traz, use. Pergunte só o que falta, em uma rodada curta. Projeto que já tem código (`existente: true` no status): diga ao dono que o arquiteto vai desenhar a arquitetura que existe e listar os desvios como backlog, sem refatorar nada.
3. **Inicie e rode.** `HUB fundacao --iniciar "<descrição>"` e depois `HUB fundacao --rodar`. O hub roda o debate (rodada 1: cada papel escreve a posição sem ler a dos outros; rodada 2: cada um lê as outras e escreve objeções; o hub não abre a terceira), junta o que convergiu e para quando precisa do dono.
4. **Divergências.** Com `estado: aguardando_dono`, leve ao dono cada pergunta de `perguntas` no texto da resposta, nunca por AskUserQuestion (o diálogo prende a TUI do Estúdio): as opções numeradas são as `opcoes`, cada uma com `papeis` (quem recomenda), e a sua recomendação. Diga a recomendação de cada papel; não escolha por ele; avise que opções que se completam podem ser marcadas juntas. As respostas gravam-se pelo dono: Estúdio → Fundação (marca uma ou mais opções), ou no terminal dele `HUB fundacao --responder Q1=O2,Q2=O1+O2`. Você não roda `--responder` nem `--aprovar` (o hub e o hook negam). Respondidas, rode `HUB fundacao --rodar` de novo.
5. **Aprovação.** Com `estado: aguardando_aprovacao`, mande o dono ao Estúdio → Fundação: lá ele lê `docs/fundacao/visao-proposta.md` (as sete seções, cada uma do papel dono), `docs/arquitetura/arquitetura.json`, as ADRs em `docs/adr/` (e `docs/fundacao/backlog-desvios.md` em projeto existente), edita e aprova. Aprovar copia a proposta para o `VISION.md` e registra a fundação (`fundacao_aprovada` em `.agy-sdlc/eventos.jsonl`). Agente nunca grava o `VISION.md`.
6. **Gate.** `team.json → fundacao`: `exigir` (o `adopt` grava em projeto novo) recusa o `init` de demanda `feature` ou `enxame` sem a fundação aprovada; `avisar` (projeto que já tem código) deixa seguir e o `init` mostra o aviso. Hotfix, bug e docs não esperam a fundação.

Falha de um estágio (agente sem resultado, `arquitetura.json` inválido, decisão estrutural sem ADR) repete até 3 vezes; depois a fundação fica `bloqueada` com o motivo: mostre-o ao dono. Nada nesta etapa altera código do produto.
