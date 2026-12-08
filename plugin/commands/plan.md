---
description: Estágio 2 — transforma o intent aprovado em plano HTML, SPEC e tarefas usando planf3 e o hub. Gate humano — aprovação da SPEC.
argument-hint: "<slug>"
allowed-tools: Read, Write, Edit, Glob, Grep, Bash(git ls-files*), Bash(git log*), Bash(node *agy-hub.mjs visao*), Bash(node *agy-hub.mjs plano gerar*), Skill
---

# /agy-sdlc:plan

Argumentos: `$ARGUMENTS` (slug).

1. Leia `intent/<slug>.md`. Se não estiver `Status: approved`, pare e peça a aprovação ao dono. Intent com `Origem:` ou `Sugestão:` (gatilho, revisão, batedor) só o dono aprova, no Estúdio (Batedor → Aprovar): não troque o Status você mesmo (o hook nega e o `init` recusa).
2. Com `VISION.md` no projeto, leia o arquivo (ou `node "${CLAUDE_PLUGIN_ROOT}/hub/agy-hub.mjs" visao`, que devolve as seções) e confira o intent contra Objetivos, Fora do escopo e Arquitetura antes de planejar. Conflito volta ao dono, sem plano nem SPEC.
3. Carregue `agy-sdlc:planf3` para criar o plano HTML conforme o workflow e o modelo escolhido. Gere a SPEC e as tarefas executando `agy-hub plano gerar <slug>`; não as escreva manualmente.
4. Mostre ao dono, de forma resumida:
   - os donos (dev-N → arquivos);
   - os critérios de aceite;
   - o verify;
   - o número de devs em paralelo.

    Peça a aprovação. Aprovado → registre a aprovação no plano definindo `data-status="approved"` em todas as fases, gere novamente a SPEC e as tarefas com `agy-hub plano gerar <slug>` e diga o próximo passo: `/agy-sdlc:run <slug>`. Não edite a SPEC gerada: o plano é a fonte de verdade.

   **Modo ausente ligado** (`.agy-sdlc/ausente.json`; confira com `HUB ausente --status`, o arquivo não se lê pelo shell): não peça. Revise a SPEC contra o intent e, se aprovada, registre `data-status="approved"` em todas as fases do plano; gere novamente a SPEC e as tarefas com `agy-hub plano gerar <slug>`, registre a decisão em `docs/decisions.md` e siga com `/agy-sdlc:run <slug>`. Não edite a SPEC gerada.
