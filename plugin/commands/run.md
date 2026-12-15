---
description: Estágio 3 — o laço autônomo. Inicia (se preciso) e conduz a demanda pelo time agy — build em paralelo → review → e2e → document → aprovação do orquestrador. Diagnostica bloqueios e só escala pela lista fechada. Termina pedindo OK só para push/PR.
argument-hint: "<slug>"
allowed-tools: Bash(node *agy-hub.mjs *), Bash(git -C * diff*), Bash(git -C * log*), Bash(git -C * show*), Bash(git -C * status*), Read, Write, Edit, Glob, Grep, Skill, PushNotification
---

# /agy-sdlc:run

Argumentos: `$ARGUMENTS` (slug). Você é a persona `orquestrador` deste plugin (`${CLAUDE_PLUGIN_ROOT}/agents/orquestrador.md`). Leia a persona antes de começar e siga-a. `HUB` = `node "${CLAUDE_PLUGIN_ROOT}/hub/agy-hub.mjs"`.

## 0. Quem conduz é o orquestrador do Estúdio
Rode `echo "$AGY_SDLC_DENTRO_ESTUDIO"` (no PowerShell: `$env:AGY_SDLC_DENTRO_ESTUDIO`).
- **Veio `1`:** você é o Claude do card Orquestrador. Siga para "Preparar".
- **Veio vazio:** você está fora do Estúdio. Rode `HUB estudio --detach`.
  - Se ele subir, rode `HUB orquestrar <slug>`, que escreve `/agy-sdlc:run <slug>` no Claude do card e o abre se preciso. Diga ao dono, em uma linha, que a demanda está sendo conduzida no card Orquestrador do Estúdio (com o link) e **pare**. Não conduza em paralelo, porque haveria dois orquestradores na mesma demanda.
  - Se o Estúdio não subir, ou se o dono pediu explicitamente para conduzir daqui, siga para "Preparar".

## Preparar
1. `HUB doctor`. Se não vier `ok: true`, pare e sugira `/agy-sdlc:setup`.
2. `HUB status <slug>`.
   - **Sem pipeline:** confira `Status: approved` no intent e na SPEC. Rode `HUB init <slug>` (adw `feature`; use `--adw hotfix` se a SPEC for um bugfix com teste de reprodução).
   - **Com pipeline:** retome do estado em que parou.
3. **Dentro do Estúdio** (variável `AGY_SDLC_DENTRO_ESTUDIO=1`): não suba o painel; o Estúdio já mostra tudo. **Fora dele:** suba o painel com Bash em background (`HUB painel`), se ainda não estiver no ar, e mande ao dono o link que ele imprimir no campo `url` (traz o token `?t=`).

## Laço (até `concluido`, ou até um caso da lista fechada)
- **`laco: hub` no team.json:** o hub roda os estágios e te acorda com o resumo de estado só para decidir (`aguardando_aprovacao`, bloqueio de agente, thrash, `esgotado`). Não rode `HUB stage` à mão sem motivo (a trava do slug barra duplicata); trate o que ele trouxe pelos itens abaixo. Com `laco: orquestrador` (padrão), siga o laço normal.
- **`rodando`:** `HUB stage <slug>` com Bash `run_in_background: true`. Espere a notificação; não faça polling. Leia a última linha JSON do arquivo de saída e mande ao dono uma linha de progresso. Depois siga a tabela da persona.
- **Chegou um `[agy-sdlc · alerta …]` no meio do estágio:** trate na hora, pela seção "Alertas do time" da persona (`HUB controle`, `HUB parar` + `HUB retomar`). Não espere o estágio acabar para agir num agente bloqueado ou travado.
- **`aguardando_aprovacao`:** carregue a skill `agy-sdlc:aprovar` e siga-a. O gate confere os critérios da SPEC, o verify, segredos e a rubrica do reviewer (`specs/<slug>/rubrica-revisao.md`); não rode revisão de código extra por cima do review do hub.
  - Passou: grave `specs/<slug>/aprovacao.md` e rode `HUB approve <slug> --rubrica specs/<slug>/aprovacao.md`.
  - Não passou: grave os gaps num JSON `[{ "dono": "dev-N", "descricao": "...", "evidencia": "arquivo:linha" }]` e rode `HUB reject <slug> --gaps <arq>`.
- **`bloqueado` / `esgotado`:**
  1. Diagnostique pelo `motivo_estado` e pelos `specs/<slug>/runs/<estagio>-<n>/*/` (`eventos.jsonl`, `resultado.json`, `prompt.md`).
  2. Corrija o que é seu: SPEC ou tarefa dentro do intent, `orientacao.md`, `team.json`.
  3. Depois `HUB retomar <slug> [--mais-tentativas 2] --motivo "<o que mudou>"`.
  4. Segundo bloqueio igual, ou caso da lista fechada: PushNotification e uma mensagem consolidada ao dono.
  5. **Teto de rodadas de revisão** (motivo "teto de rodadas"): é do dono. Mande a checklist aberta numa mensagem só e pare; não rode `retomar`.
- **`concluido`:**
  1. Rode `HUB memoria <slug>` e grave `notes/entrega-<slug>.md` no ai-memory com o `workspace` e o `project` que ele devolve (o `project` do `.ai-memory.toml` do repositório; sem o TOML ele cai no nome da pasta e traz um aviso: repasse ao dono; nunca grave sem `project`). Conteúdo: o que foi entregue, tentativas, gaps corrigidos, placar do e2e e a branch.
  2. Mostre ao dono o resumo: branch `feat/<slug>`, commits, placar, cronograma e `docs/progress.md`.
  3. Entrega (merge na base):
     - **Modo ausente ligado com merge** (`HUB ausente --status`): rode `HUB entregar <slug>`. O dono autorizou por escrito; o hub confere os gates (todos os estágios aprovados, revisão depois do último build) e nunca faz merge em `main`/`master`. Se os gates falharem, resolva o que falta ou pare com `HUB ausente --parar --motivo "..."`.
     - **dono presente, autonomia do plano** (padrão; `team.json → autonomia: "plano"`): a SPEC aprovada por ele autoriza o plano inteiro, inclusive o merge na base. Rode `HUB entregar <slug>` sem perguntar. Se a base for `main`/`master`, o hub recusa: deixe uma linha de pendência e siga.
     - **Código já integrado por fora** (PR do projeto, merge à mão): não repita o `entregar`. Já na base, o hub registra sozinho (`ja_na_base`). Numa branch/PR fora da base: `HUB entregar <slug> --fora <branch|commit|#PR> --motivo "..."` (o hub confere que a ponta está na ref; área protegida, pausa e parada são do dono).
     - **`autonomia: "manual"`:** a entrega é do dono. Peça a ele para usar Estúdio → Freios → **Entregar como dono** (ou rodar `entregar <slug> --confirmado` no terminal dele). Um hook nega a você `entregar --confirmado` em qualquer modo.
  4. A demanda acabou. Achado novo que não bloqueia vai para `docs/bugs.md` ou `sugestoes.json`: o orquestrador nunca abre demanda nova sozinho com ele. Bloqueante de verdade: no máximo uma demanda de correção (intent com a linha `Corrige: <slug>`), depois o OK do dono. Se o `init` devolver `precisa_do_dono` ("rodadas de ajustes em série"), pare e peça o OK.
  5. A PR que o hub abre na entrega (`HUB entregar` num remoto GitHub) já leva no corpo da PR a `rubrica-revisao.md`. Se for você quem abre a PR (`gh pr create`), ponha a rubrica no corpo.
  6. Siga para a próxima SPEC aprovada sem pedir licença (`HUB autonomia --status` lista o que falta), uma demanda por vez, respeitando o "Depende de" do intent.

## Nunca
- Editar código nos worktrees dos agy (o hook barra) ou o `pipeline.json`.
- Rodar `stage` em primeiro plano. O timeout de 10 min da Bash mata o estágio.
- Pedir ao dono licença para o loop normal (fail → build) ou para seguir à próxima etapa ou demanda do plano. SPEC aprovada é autorização para o plano inteiro; ele só é chamado pela lista fechada.
