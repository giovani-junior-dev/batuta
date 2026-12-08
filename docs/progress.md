# Progresso

Entradas datadas, mais recentes primeiro. Escritas pelo agy-document a partir do diff e dos relatórios de cada demanda.

## 2026-12-07 — etapa3-f5a-plano (F5 parte A: plano HTML, geração da SPEC e gate da aprovação)

Entregue a F5 parte A: o orquestrador planeja num `docs/planos/<slug>/plano.html` marcável, o hub gera dele a SPEC e as tarefas (`agy-hub plano gerar <slug>`), e o `approve` só passa com todo item `[x]` e com evidência. Demanda só com SPEC.md continua como antes.

Principais arquivos (delta contra `origin/dev`):
- `plugin/hub/lib/plano.mjs` (novo): `lerPlano` (leitor restrito a `div.phase`, `li[data-id]`, `code.status`, `span.evid` por item e às seções `contrato`/`nao-fazer`/`objetivo`/`comportamento`; erros de id ausente/repetido e tarefa sem dono/arquivos), `gerarDoPlano` (SPEC e `tarefas/dev-N.md` no formato dos consumidores), `hashDoPlano` (sha256 de 12 chars com `code.status`/`span.evid` neutralizados), `pendenciasDoPlano` e `normalizarId`.
- `plugin/hub/agy-hub.mjs`: `plano gerar <slug>` ao lado do `plano caminho` existente; ação desconhecida responde `use: plano caminho|gerar <slug>`; `init` e `stage` conferem o hash do plano; `approve` com gate do plano (lista de ids e exit 1) e `--rubrica` opcional, anexada como `nota_aprovacao`.
- `plugin/hub/lib/freios.mjs`: `docs/planos/**/plano.html` em `SEMPRE_PROTEGIDOS`.
- `plugin/skills/planf3/`: regras do time e escolha curto × faseado em `SKILL.md` e `workflows/create-plan.md`; modelos `modelos/curto.html` e `modelos/faseado.html` com o contrato C1 (status e evidência por item, `id="objetivo"` e `id="comportamento"`).
- `plugin/skills/planejar-spec/SKILL.md` vira aviso de uma linha para a planf3; `plugin/commands/plan.md` manda usar a planf3 e `plano gerar` (aprovação via `data-status="approved"` nas fases, sem editar a SPEC gerada); `plugin/skills/aprovar/SKILL.md` confere evidência no plano.
- Testes: `tests/plano.test.mjs` e `tests/plano-textos.test.mjs` (novos), fixtures `tests/planos/{curto,faseado}.html`; ajustes em `tests/porta-zero.test.mjs` (regra de consumidores em planf3) e `tests/skills.test.mjs` (texto da ação desconhecida).

Testes/e2e:
- e2e aprovado 10/10 (e2e-4c, via CLI, um comando por chamada): `node tests/rodar.mjs tests/plano.test.mjs` → 9/9, exit 0 (A1–A7, A9); `node tests/rodar.mjs tests/plano-textos.test.mjs` → 5/5, exit 0 (A8). A10 pelo verify da integração (`runs/build-4/integracao/verify.log`): `npm test` 693 testes, 691 pass, 0 fail, 2 skipped.
- Revisões: review-3 (4 gaps), review-3b e review-3c (K7/K12) reprovaram; review-4 aprovou. Builds: 1 (bloqueio de SPEC no A9), 1b, 2 (dois consumidores que a SPEC não listou), 3/3b (texto único da ação desconhecida) e 4 (gaps da review-3).
## 2026-12-07 — etapa3-f2a-esteira (F2 parte 0: correções da esteira)

Entregues os seis pontos da SPEC: refazer só sem convergência e sem descartar trabalho aprovado (junta a base atual depois do reset); contador de ambiente justo que zera no `pass`; e2e por CLI que não reprova por ambiente; review contra a base remota atualizada; botão Entregar como dono sem `confirm()` mostrando o resultado; e erro de credencial do git traduzido em instrução.

Principais arquivos (delta contra `dev`):
- `plugin/hub/lib/convergencia.mjs` (novo): `reprovacoesSeguidas` (quebra a sequência quando `gaps_n` diminui), `alvoDoRefazer`, `refazerIntegracao`.
- `plugin/hub/lib/base-remota.mjs` (novo): `baseDoDiff` devolve `origin/<base>` com fetch tolerado quando há remoto, senão `base`.
- `plugin/hub/lib/erros-git.mjs` (novo): `traduzirErroGit` vira a instrução `gh auth setup-git` ou `null`.
- `plugin/hub/lib/pipeline.mjs`: `transicionar` grava `gaps_n`, zera `tentativas_ambiente` no `pass` e mantém o e2e só-ambiente em `e2e` sem gastar `tentativa_build`.
- `plugin/hub/lib/stages.mjs`: ganchos para `convergencia.mjs`/`baseDoDiff`; pasta `tmp` do tester; critério `nao_executado`.
- `plugin/hub/lib/verify-falhas.mjs`: `ehAmbiente` só em `fail`/`erro`.
- `plugin/hub/lib/prompts.mjs`: `promptTester` e `FORMATO.tester` (linha da pasta tmp e status `nao_executado`).
- `plugin/hub/lib/entrega.mjs`: traduz erro de credencial; `atualizarBaseLocal` faz fast-forward após o merge no GitHub e devolve `aviso_base` em vez de erro.
- `plugin/estudio/rotas/freios.mjs` e `plugin/estudio/public/mod/freios.js`: confirmação em dois cliques, botão desabilitado durante a entrega, resultado na tela e eventos `entrega_dono_pedido`/`entrega_dono_resultado`.
- Testes: `tests/esteira-f2a.test.mjs` e `tests/entrega-f2a.test.mjs` (novos); `tests/esteira-fix.test.mjs` e `tests/freios.test.mjs` ajustados.

Testes/e2e:
- e2e aprovado 13/13 (e2e-3, via CLI): `esteira-f2a` 5/5, `fabrica` 7/7, `esteira-fix` 13/13, `hub` 15/15, `entrega-f2a` 5/5, `freios` 37/37; `grep -c "confirm("` em `freios.js` = 0.
- A13 citado do verify do hub (`runs/build-3/integracao/verify.log`): 689 testes, 687 pass, 0 fail, 2 skipped.
- Revisões: review-2 reprovado (C8/B6 e A8); review-3 aprovado. Três builds (build-1, build-2, build-3).
- Ruído de ambiente: o subteste R2 de `tests/revisao-rodadas.test.mjs` falhou por `OPENCODE_CONFIG_CONTENT` herdado do shell do tester (fake-agy rotula a sessão como `opencode`); com o ambiente limpo passa 25/25.
## 2026-12-07 — etapa3-f3-worktree-livre (F3 da etapa 3: livre dentro do worktree)

Entregue a F3: dentro do próprio worktree o dev passa a apagar pela ferramenta, consultar a rede local e instalar dependência sem interação, mantendo negado o que está fora do worktree.

- `remover_arquivos` (só papel dev) no canal batuta: `removerArquivos` valida caminho absoluto, escape por `..`, link/junção para fora, `.git/`, `SEMPRE_PROTEGIDOS`, inexistente, pasta sem `recursivo` e teto de 200 caminhos; a remoção é item a item, de baixo para cima, reconferindo o caminho antes de cada operação e recusando com `"caminho mudou durante a remoção"`. `tools/list` lista ferramentas por papel.
- `comandoDeRedeLocal` libera curl/wget/Invoke-* só com host da `rede_permitida`, sem saída para fora do cwd nem envio de arquivo; `docker compose` só com `ctx.docker`; criação de link negada a todos os papéis (`criar-link-proibido`).
- `CI=true` e `npm_config_yes=true` no env do ACP e no pedido `/api/pty` (Estúdio filtra só essas duas chaves); `promptDev` manda usar `remover_arquivos` e rodar instalação/build/testes em primeiro plano.

Principais arquivos (delta contra `dev`):
- `plugin/hub/lib/remover.mjs` (novo) e `plugin/hub/lib/canal.mjs` (`remover_arquivos`, `ferramentasDoPapel`); `plugin/hub/mcp-batuta.mjs` (`tools/list` por papel).
- `plugin/hub/lib/rede-local.mjs` (novo) e `plugin/hub/lib/policy.mjs` (canal `remover_arquivos`, `rede-local`, `docker-desligado`, `criar-link-proibido`).
- `plugin/hub/lib/motores.mjs`, `plugin/hub/lib/worker-tui.mjs` e `plugin/estudio/server.mjs` (env CI, `envPty`); `plugin/hub/lib/prompts.mjs` (`promptDev`); `plugin/hub/lib/stages.mjs` (`permBase` com `docker`).
- Testes: `tests/remover.test.mjs` (novo), `tests/permissao.test.mjs` (novo) e `tests/canal.test.mjs` (contagem/lista para 3).

Testes/e2e:
- e2e aprovado 10/10 (e2e-2, por CLI): `tests/remover.test.mjs` 6/6, `tests/canal.test.mjs` 14/14, `tests/permissao.test.mjs` 6/6, `tests/hub.test.mjs` 15/15, `tests/seguranca.test.mjs` 7 pass + 1 skip (Windows), `tests/esteira-fix.test.mjs` 13/13, todos exit 0.
- A10 pelo verify da integração build-2b (`specs/etapa3-f3-worktree-livre/runs/build-2b/integracao/verify.log`): 691 testes, 689 pass, 0 fail, 2 skip. `tests/motores.test.mjs` falhou em execuções locais isoladas (subtestes :27, :165, :227) por timing/carga; os mesmos subtestes passam no verify oficial, então não é regressão desta demanda.
- Revisões: review-1 reprovou (C4, duplicação de contenção, TOCTOU, cobertura de recusa); build-2/build-2b fecharam K1–K6; review-2 aprovou.

## 2026-12-07 — etapa3-f1-canal-entrega (F1 da etapa 3: canal de entrega do hub)

Entregue o canal batuta: o agente entrega o resultado chamando `entregar_resultado` de um servidor MCP do hub (ou `reportar_bloqueio`), o hub valida na hora e grava o `resultado.json`, e o agente corrige no mesmo turno. Sem caminho de arquivo no prompt: a entrega cai para bloco ```json``` da resposta e, na falta dos dois, para o arquivo, nessa ordem. `team.json → canal: false` desliga o servidor e o registro, mantendo a entrega pela resposta.

Principais arquivos (delta contra `origin/main`):
- `plugin/hub/lib/canal.mjs` (novo): ferramentas como funções puras, `sessaoDoCanal` (env `BATUTA_*` ou registro por cwd), validação/mascaramento, gravação de `resultado.json`/`entrega-canal.json`/`eventos.jsonl`, `LEMBRETE_ENTREGA` e `cobrancaEntrega`.
- `plugin/hub/lib/canal-sessao.mjs` (novo): registro da sessão por cwd e cadastro global do `batuta` no agy (`agy mcp add`).
- `plugin/hub/mcp-batuta.mjs` (novo): servidor MCP por stdio (`node:readline`), com saída no fechamento do stdin e na morte do pai.
- `plugin/hub/lib/acp.mjs`: `mcpCanal()`; `plugin/hub/lib/resultado.mjs`: `entregaDoRun()` (ordem canal → resposta → arquivo).
- `plugin/hub/lib/worker.mjs` e `plugin/hub/lib/worker-tui.mjs`: canal na sessão, ordem de leitura, cobrança, evento `entrega`; `stages.mjs`: `canal` do team.json.
- `plugin/hub/lib/policy.mjs` (canal sempre liberado), `prompts.mjs` (`fim`/`secaoPassagem` sem caminho), `metricas.mjs` (`entregasPorVia`), personas (dev/reviewer/tester/document), `plugin/agy-plugin/rules/AGENTS.md` e `plugin/CONTRATO.md`.
- Testes: `tests/canal.test.mjs` (novo), `tests/canal-textos.test.mjs` (novo), `tests/fake-agy.mjs`, `tests/passagem.test.mjs` (linha 185), `tests/resultado.test.mjs` (51-61).

Testes/e2e:
- e2e aprovado 13/13 (e2e-3c, via CLI): `tests/canal.test.mjs` 14/14, `tests/canal-textos.test.mjs` 4/4, `node --test --test-name-pattern="servidor MCP" tests/canal.test.mjs` 4/4 (A3–A5). A10 validado pelo dono na integração: 5 arquivos, 123/123, exit 0 (só excede o teto de 120 s do tester).
- Revisões: review-2 (10 gaps) e review-2b (K5/K7); a re-review review-3b aprovou. e2e-3b reprovou 12/13 por ambiente (A10 estourou o teto do tester); e2e-3c aprovou.

## 2026-12-05 — etapa3-f0-skills-orquestrador (F0 da etapa 3)

Entregue a F0: regras de decisão e mapa de gatilhos de skill no orquestrador, planf3 embutida no plugin, mattpocock-skills exigido pelo doctor e preparo de `docs/planos`/`docs/adr`/`docs/agents` no adopt.

Principais arquivos:
- `plugin/hub/lib/skills.mjs` (novo): `conferirSkills` (planf3, mattpocock-skills, aviso de planf3 solta, itens opcionais uv/OPENAI_API_KEY) e `caminhoPlano`.
- `plugin/hub/lib/docs-agentes.mjs` (novo): `prepararDocsAgentes` cria `docs/planos`, `docs/adr`, `docs/agents/{issue-tracker,domain}.md` uma vez, grava o bloco `## Agent skills`, usa `.git/info/exclude` com `--ignorar-local` e devolve `rascunho`.
- `plugin/hub/lib/doctor.mjs`: soma `conferirSkills({ fix, team })` antes do cálculo do `ok`.
- `plugin/hub/agy-hub.mjs`: `adopt`/`adopt --simular` devolvem `docs_agentes`; comando novo `plano caminho <slug>`.
- `plugin/hub/lib/novo-projeto.mjs`: `adotarECommitar` inclui `docs_agentes.criados` e o bloco no commit da adoção.
- `plugin/templates/agentes/issue-tracker.md` e `domain.md` (novos); `plugin/templates/project/.agy-sdlc/team.json` com `planos.imagens: false`.
- `plugin/commands/adopt.md`, `setup.md`, `intent.md`, `plan.md` e `plugin/CONTRATO.md` (linha do `plano caminho`).
- `plugin/skills/planf3/` (novo): SKILL.md, cinco workflows, scripts de imagem, LICENSE e README.
- `plugin/agy-plugin/skills/`: `tdd` ampliado, `reproduzir-bug` (novo) e `revisar-spec` com os dois eixos.
- `plugin/agents/orquestrador.md`: seções "Como você decide" e "Gatilhos de skill" (104 linhas).
- `tests/skills.test.mjs` e `tests/skills-texto.test.mjs` (novos).

Testes/e2e:
- e2e aprovado 10/10 (e2e-4c, via CLI): `tests/skills.test.mjs` + `tests/skills-texto.test.mjs` 14/14; regressão `detectar/aprovacao/confiados/licoes/batedor` 67/67.
- e2e-4 e e2e-4b não executaram por bloqueio de ambiente (sem token do Estúdio e permissão negada), fora do produto.
- `npm test` completo ficou vermelho em testes fora do escopo na tentativa do dev-2 (build-1f); não é regressão desta demanda.
