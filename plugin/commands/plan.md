---
description: Estágio 2 — transforma o intent aprovado em plano HTML, SPEC e tarefas usando planf3 e o hub. Gate humano — aprovação da SPEC.
argument-hint: "<slug>"
allowed-tools: Read, Write, Edit, Glob, Grep, Bash(git ls-files*), Bash(git log*), Bash(node *agy-hub.mjs visao*), Bash(node *agy-hub.mjs plano gerar*), Bash(node *agy-hub.mjs plano conferir*), Bash(node *agy-hub.mjs plano stories*), Agent, Skill
---

# /agy-sdlc:plan

Argumentos: `$ARGUMENTS` (slug).

1. Leia `intent/<slug>.md`. Se não estiver `Status: approved`, pare e peça a aprovação ao dono. Intent com `Origem:` ou `Sugestão:` (gatilho, revisão, batedor) só o dono aprova, no Estúdio (Batedor → Aprovar): não troque o Status você mesmo (o hook nega e o `init` recusa).
2. Com `VISION.md` no projeto, leia o arquivo (ou `node "${CLAUDE_PLUGIN_ROOT}/hub/agy-hub.mjs" visao`, que devolve as seções) e confira o intent contra Objetivos, Fora do escopo e Arquitetura antes de planejar. Conflito volta ao dono, sem plano nem SPEC.
2b. **Stories (produto).** Demanda feature ou enxame: peça as stories ao papel produto antes de montar o plano. Rode `node "${CLAUDE_PLUGIN_ROOT}/hub/agy-hub.mjs" plano stories <slug> --rodar`: o hub roda o papel produto (você não roda agente nem escreve stories) e devolve `{ ok, arquivo, resumo }`. Com `ok:false`, leia o `erro`, não escreva as stories você mesmo e rode de novo. Com `ok:true`, leia `specs/<slug>/stories/stories.md`. O comando pode levar vários minutos. O produto só escreve stories e aceites; tarefas, donos de arquivo e verify continuam seus. Cada story vira uma fase do plano, e cada critério vira um item `data-tipo="aceite"` com `data-prova="teste"`, `data-prova="tela"` ou `data-prova="regressao"` (critério de preservação em projeto existente, como "os defaults continuam iguais": já passa na base, então o teste dele fica num arquivo com "regressao" no nome, passa na base e fica verde no build; a story ainda precisa de ao menos um critério que nasça vermelho). Em demanda feature ou enxame toda fase é story e o `plano gerar` exige aceite com `data-prova` em cada uma (`data-story="<título>"` na fase é opcional, só o título). Bug, docs e hotfix não pedem stories.
3. Carregue `agy-sdlc:planf3` para criar o plano HTML conforme o workflow e o modelo escolhido. Gere a SPEC e as tarefas executando `agy-hub plano gerar <slug>`; não as escreva manualmente. O `plano gerar` recusa fase de story sem item de aceite e aceite sem `data-prova` (o erro cita a fase); a SPEC lista por story os critérios e a forma de prova.
   **Estrutura nova** (módulo, camada ou dependência que `docs/arquitetura/arquitetura.json` proíbe): o plano declara a ADR com uma tarefa de `data-dono="arquiteto"` cujos `data-arquivos` listam `docs/adr/NNNN-<tema>.md` e `docs/arquitetura/arquitetura.json`. O `init` abre então o estágio `arquitetura` antes do build; o dev nunca toca esses arquivos (a política nega) e o dono aprova a ADR junto com o plano.
4. Antes de o dono ver o plano, o arquiteto o confere contra a arquitetura: rode `node "${CLAUDE_PLUGIN_ROOT}/hub/agy-hub.mjs" plano conferir <slug> --rodar`. Sem `arquitetura.json` no projeto, o hub pula e diz isso. Com ele, o hub faz a conferência determinística e roda o papel arquiteto (só leitura); você não roda agente. A resposta traz `{ ok, conflitos: [{ item, regra, descricao }] }` com os conflitos do hub e do arquiteto juntos; `ok:false` com `erro` (sem `conflitos` novos) é o arquiteto que não rodou: rode de novo, não aprove por conta própria. Conflito volta a você com o item e a regra descumprida: corrija o plano, rode `plano gerar` de novo e confira outra vez. Só com `aprovado` o plano segue ao dono.
5. Mostre ao dono, de forma resumida:
   - os donos (dev-N → arquivos);
   - os critérios de aceite;
   - o verify;
   - o número de devs em paralelo.

    Peça a aprovação. Aprovado → registre a aprovação no plano definindo `data-status="approved"` em todas as fases, gere novamente a SPEC e as tarefas com `agy-hub plano gerar <slug>` e diga o próximo passo: `/agy-sdlc:run <slug>`. Não edite a SPEC gerada: o plano é a fonte de verdade.

   **Modo ausente ligado** (`.agy-sdlc/ausente.json`; confira com `HUB ausente --status`, o arquivo não se lê pelo shell): não peça. Revise a SPEC contra o intent e, se aprovada, registre `data-status="approved"` em todas as fases do plano; gere novamente a SPEC e as tarefas com `agy-hub plano gerar <slug>`, registre a decisão em `docs/decisions.md` e siga com `/agy-sdlc:run <slug>`. Não edite a SPEC gerada.
