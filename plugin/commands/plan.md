---
description: Estágio 2 — transforma o intent aprovado em specs/<slug>/SPEC.md (contrato exato, dono por arquivo, critérios de aceite numerados, verify) e specs/<slug>/tarefas/dev-N.md, usando a skill planejar-spec. Gate humano — Status approved na SPEC.
argument-hint: "<slug>"
allowed-tools: Read, Write, Edit, Glob, Grep, Bash(git ls-files*), Bash(git log*), Bash(node *agy-hub.mjs visao*), Skill
---

# /agy-sdlc:plan

Argumentos: `$ARGUMENTS` (slug).

1. Leia `intent/<slug>.md`. Se não estiver `Status: approved`, pare e peça a aprovação ao dono. Intent com `Origem:` ou `Sugestão:` (gatilho, revisão, batedor) só o dono aprova, no Estúdio (Batedor → Aprovar): não troque o Status você mesmo (o hook nega e o `init` recusa).
2. Com `VISION.md` no projeto, leia o arquivo (ou `node "${CLAUDE_PLUGIN_ROOT}/hub/agy-hub.mjs" visao`, que devolve as seções) e confira o intent contra Objetivos, Fora do escopo e Arquitetura antes de planejar (regra 7 da skill). Conflito volta ao dono, sem SPEC.
3. Carregue a skill `agy-sdlc:planejar-spec` e siga-a. Ela define o formato da SPEC e das tarefas.
4. Leia o código que a demanda toca. A SPEC cita nomes reais: arquivos, funções, IDs.
5. Grave:
   - `specs/<slug>/SPEC.md` com `Status: draft`;
   - `specs/<slug>/tarefas/dev-1.md` … `dev-N.md`.
6. Mostre ao dono, de forma resumida:
   - os donos (dev-N → arquivos);
   - os critérios de aceite;
   - o verify;
   - o número de devs em paralelo.

   Peça a aprovação. Aprovado → grave `Status: approved` na SPEC e diga o próximo passo: `/agy-sdlc:run <slug>`.

   **Modo ausente ligado** (`.agy-sdlc/ausente.json`; confira com `HUB ausente --status`, o arquivo não se lê pelo shell): não peça. Revise a SPEC contra o intent, grave `Status: approved (modo ausente, orquestrador)`, registre a decisão em `docs/decisions.md` e siga com `/agy-sdlc:run <slug>`.
