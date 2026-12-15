# Contrato do agy-sdlc

Fonte única dos formatos que ligam as peças: o orquestrador (Claude), o hub (Node), os agy e o painel. Se mudar aqui, muda no código e nos testes.

## Papéis

| Papel | Quem | Persona agy | Onde trabalha | Escreve |
|---|---|---|---|---|
| orquestrador | Claude | — | checkout principal (só `specs/`, `intent/`, `docs/` de plano) | intent, SPEC, tarefas, aprovação |
| dev | agy | `sdlc-dev` | `.agy-sdlc/wt/<slug>/dev-<n>` (branch `feat/<slug>--dev-<n>`) | código + testes da sua tarefa; resultado via `entregar_resultado` |
| reviewer | agy | `sdlc-reviewer` | `.agy-sdlc/wt/<slug>/integracao` (branch `feat/<slug>`), só leitura | resultado via `entregar_resultado`. No enxame, um agente `reviewer-<lente>` por lente, no mesmo papel |
| tester | agy | `sdlc-tester` + MCP playwright (`--caps devtools`) | mesma integração, app rodando | resultado via `entregar_resultado`; vídeo (`.webm`) e `trace.zip` em `runs/e2e-N/tester/playwright-mcp/`, abertos pelo card do tester no Estúdio (aba Resultado) |
| document | agy | `sdlc-document` | mesma integração | `docs/progress.md`, `docs/decisions.md`, `docs/bugs.md`; resultado via `entregar_resultado` |
| gerente | qualquer motor | `sdlc-gerente` | `.agy-sdlc/wt/<mae>--<fase>/integracao` (branch `feat/<mae>--<fase>`) de UMA fase do enxame | só leitura, e edita a integração da fase nos modos conflito, correção e destravar; comandos do hub só `gerente <mae> <fase> status\|cutucar dev-N\|relancar dev-N` da própria fase; resultado via `entregar_resultado` (veredito na revisão) |
| produto | qualquer motor | `sdlc-produto` | checkout do projeto, só nos caminhos do `escreve:` da persona | `docs/fundacao/visao-proposta.md` (Objetivos, Usuários, Fora do escopo), stories e aceite em `specs/<slug>/stories/`; nunca a visão oficial nem código; resultado via `entregar_resultado` |
| arquiteto | qualquer motor | `sdlc-arquiteto` | idem | Princípios e Arquitetura da visão proposta, `docs/arquitetura/arquitetura.json`, `docs/adr/`; nunca código nem critério de aceite; resultado via `entregar_resultado` |
| qualidade | qualquer motor | `sdlc-qualidade` | idem | Barra de qualidade da visão proposta e a suíte de aceite (`tests/aceite/`); nunca código do produto nem arquitetura; resultado via `entregar_resultado` |
| batedor | agy | `sdlc-batedor` (política do reviewer: só lê) | cópia solta da base em `<wt>/_batedor/base`, apagada no fim da rodada | `resultado.json` com `achados` (o hub cria os intents) |

produto, arquiteto e qualidade (etapa 5, T2) existem no hub e abrem por ACP, mas ainda não entram em estágio de ADW (T4 a T7). A lista de papéis tem uma fonte só, `plugin/hub/lib/papeis.mjs`: motores, MCPs, worker, doctor, painel Time e Estúdio leem dela. O Estúdio recebe a lista do servidor (`papeis`, `papeisMcp`).

O hub, e não os agentes, faz: worktrees, commits, merges, verify, subir o app e o cronograma.

**Identidade por papel (etapa 5, T1).** Cada persona (`plugin/agy-plugin/agents/sdlc-*.md` e `plugin/agents/orquestrador.md`) abre com seis seções fixas, nesta ordem, antes do fluxo: Profissão e finalidade, Artefato, Decide e veta, Limite, Régua, Passagem. O Limite escrito tem par no frontmatter: `escreve: [globs]` (o que o papel pode alterar) e `nunca: [globs]` (negados; `nunca` vence). Os globs são relativos à pasta de trabalho do agente (`**` atravessa pastas, `*` e `?` ficam num nome, sem diferença de caixa). `hub/lib/limite-papel.mjs` lê os dois campos uma vez por papel (cache) e `policy.mjs` nega a escrita (kind `edit`/`move`) dentro da pasta de trabalho que o `escreve:` não cobre ou que o `nunca:` cobre, com a regra `limite-do-papel`. Soma-se aos freios que já existem (área de escrita do papel, plano protegido, regras do gerente); nunca os afrouxa. Caminho fora da pasta de trabalho (a pasta do run, onde o reviewer e o tester gravam o resultado) segue só a área do papel. Papel sem persona ou sem os campos fica só com os freios antigos. A negação é evento `permissao` como as outras e a negação explicada (`aviso-negacao.mjs`) cita o limite do papel. Teste de formato: `tests/identidade-papel.test.mjs`. O orquestrador só conduz: fronteira de módulo, domínio e ADR deixam de ser dele e passam ao arquiteto (papel novo da T2). Escrita por shell (`>`, `tee`) segue nas regras de shell que já existem.

## Arquivos de uma demanda

```
specs/<slug>/
  SPEC.md              orquestrador: contrato, donos, critérios A1..An, verify
  tarefas/dev-<n>.md   orquestrador: uma tarefa por dev (arquivos que ele pode tocar)
  orientacao.md        orquestrador (opcional): instrução extra para a próxima tentativa
  pipeline.json        hub (único escritor)
  sugestoes.json       hub: sugestões da revisão que não bloqueiam (fora de commit automático)
  revisao.json         hub: rodadas de revisão e checklist K1..Kn (fora de commit automático)
  rubrica-revisao.md   hub: rubrica de entrega da revisão (critérios, checklist, sugestões); vai no corpo da PR
  runs/<estagio>-<tentativa>/<papel>[-<n>]/
    prompt.md          hub: o que foi mandado ao agy
    resultado.json     agy: o resultado (formato abaixo)
    eventos.jsonl      hub: tudo o que o agy fez (passos, permissões)
    sessao.json        hub: { sessionId, pid, inicio, fim, permissoes }
  aprovacao.md         orquestrador: rubrica do gate final
.agy-sdlc/
  team.json            configuração do projeto
  eventos.jsonl        hub: linha por transição de pipeline (todas as demandas)
  wt/                  worktrees (no .gitignore)
docs/cronograma.md     hub: gerado de .agy-sdlc/eventos.jsonl
```

## `team.json`

```json
{
  "versao": 1,
  "pr_base": "main",
  "verify": { "cmd": "npm test", "timeout_s": 600 },
  "run": { "cmd": "npx http-server -p {port} .", "health": "http://127.0.0.1:{port}/", "port": 8765, "timeout_s": 60 },
  "max_paralelo": 3,
  "max_tentativas_build": 3,
  "max_repeticoes_infra": 2,
  "watchdog": { "sem_evento_min": 8, "cutucadas": 2, "relancamentos": 2 },
  "mcp": { "tester": ["playwright"], "dev": [], "reviewer": [], "document": [], "produto": [], "arquiteto": [], "qualidade": [] },
  "rede_permitida": ["127.0.0.1", "localhost"],
  "modelos": { "padrao": "gemini-4-hydrogen-medium", "dev": null, "reviewer": null, "tester": null, "document": null, "produto": null, "arquiteto": null, "qualidade": null, "reservas": ["gemini-4-hydrogen-high", "gemini-3.8-flash-high"] },
  "esforco": { "padrao": null, "reviewer": "high" },
  "licoes": { "ativo": true, "max": 20 },
  "revisao": { "cruzada": true, "enxame": "auto", "lentes": ["arquitetura", "testes", "seguranca"], "limite_linhas": 400, "limite_arquivos": 15, "max_rodadas": 3, "janela_serie_h": 24 }
}
```

`verify`: `cmd` e `timeout_s` (padrão 600). Chaves opcionais:
- `trava` (padrão ligada): um verify do hub por vez na máquina (`<tmp>/agy-sdlc-verify.lock`), em todo caminho: dev, integração, fase, mãe do enxame, aprovação, entrega. A espera não conta no `timeout_s`. `espera_s`: quanto esperar cada dono da trava antes de rodar sem ela; sem a chave, o maior entre 900 s e `timeout_s + 60` (ninguém roda junto de um verify pesado). A trava grava o teto do dono: quem tem `timeout_s` menor não a toma por presa.
  - Comandos dos agentes (política, `teste-pesado.mjs`): com a trava viva, o shell do agente nega comando de teste/typecheck pesado (`vitest`, `jest`, `npm test`, `npm run test:*`, `playwright test`, `node --test`, `tsc --noEmit`, `verify-*.sh`, em posição de comando, inclusive em laço) com a regra `teste-pesado-trava-ocupada`. A negação explicada diz que há um verify rodando, os minutos estimados (resto do teto do dono) e a saída: esperar ou rodar o arquivo com `--maxWorkers=1`. Leve, e por isso liberado: qualquer comando com `--maxWorkers`/`--max-workers` 1 ou 2, `--poolOptions`, `--no-file-parallelism`, `--runInBand`; git, ls, cat, grep etc. e texto entre aspas nunca contam. Trava livre, `AGY_SDLC_VERIFY_COM_TRAVA=1` ou dono morto: nada muda. O verify do hub não passa pela política (é o dono da trava).
- `afetados` (padrão `true`) e `isolado` (`"node --test {arquivos}"`): o verify do dev roda só os testes afetados.
- `pastas` (enxame): `{ "apps/agent/": "cd apps/agent && npm test", "apps/crm/": "cd apps/crm && npm test" }`. A integração de uma fase que só mudou arquivos dentro dessas pastas (fora a SPEC e as tarefas dela) roda só o comando delas; um arquivo fora de todas, ou sem `pastas`, roda `cmd` inteiro (o log do verify diz o motivo). A suíte inteira roda sempre no verify da mãe, quando a fase entra nela. O verify afetado não vira `verify_ok`.
- Falha com sinais de carga (timeout de teste, `[vitest-worker]: Timeout calling ...`, worker sem memória, timeout assíncrono da Testing Library: `Timed out in waitFor`, `exceeded timeout`, `Unable to find an element` com `findBy*`/`waitFor`; `getBy*` sem espera segue como falha real) só em arquivos que os devs não tocaram roda o verify de novo, sozinho; de novo assim, é erro de infra (o hub espera e retoma), sem gap para o dev. O gap de verify reprovado leva o caminho do `verify.log`, os arquivos e as linhas de falha (vitest, jest, tsc, eslint, TAP) antes da saída.

`infra.carga_max` (padrão 1, carga por núcleo): a sonda de ambiente fora do e2e/review/enxame só conta com a máquina livre; com a trava de verify ocupada ou a carga acima disso, espera a próxima vez sem contar.

`modelos`: o hub fixa o modelo de cada sessão com `session/set_model`. Sem isso, o ACP usa o padrão dele, que muda sozinho e às vezes responde `NOT_FOUND (code 404)`. Papel `null` usa o `padrao`. Em erro de API, o hub troca para a próxima reserva antes de esperar e tentar de novo. IDs válidos aparecem no `session/new` (`models.availableModels`) ou em `agy models`. No modo TUI (cards do Estúdio), o hub abre cada sessão com `--model` do papel; como o modelo vai explícito em cada sessão, mudar o padrão global do agy (por exemplo com `/model`) não altera os papéis do time.

`esforco`: nível de raciocínio por papel, para os dois motores.
- Valores: `none|minimal|low|medium|high|xhigh|max`, ou `null`. Papel sem valor usa o `padrao`; sem nenhum, cada modelo usa o seu (no agy, o nível que já vem no fim do id).
- Cada modelo aceita um conjunto de níveis. O hub usa o mais próximo do pedido e, no empate, o menor (`medium` num modelo com `low|high|max` vira `low`), e grava o evento `esforco-ajustado`. A sessão nunca falha por esforço.
- **agy, ACP:** o nível entra no id (`gemini-4-hydrogen` + `high` → `session/set_model gemini-4-hydrogen-high`), conferido contra `models.availableModels`. As reservas também recebem o nível.
- **agy, TUI:** `--model <base> --effort <nível>`. O agy recusa um id com sufixo junto de `--effort`.
- **OpenCode, ACP:** depois do `set_model`, `session/set_config_option { configId: "effort" }` com um dos níveis que a opção `effort` oferece para aquele modelo. Modelo sem a opção roda sem esforço.
- **Claude Code, TUI:** `--model <modelo> --effort <nível>` (níveis `low|medium|high|xhigh|max`). **Codex, TUI:** `-m <modelo> -c model_reasoning_effort=<nível>` (`minimal|low|medium|high|xhigh|max|ultra`).
- A sessão grava `sessao.json → esforco` (o aplicado) e o evento `{ tipo: "esforco", pedido, aplicado, niveis }`.

`execucao`: como cada motor roda. Texto (`auto|tui|acp`) vale para todos; objeto `{ "padrao": "auto", "agy": "tui", "claude": "acp", "codex": "auto" }` escolhe por motor (o painel Time grava o objeto). Sem nada, `auto` = terminal real no card quando o Estúdio está no ar, senão ACP. `tui` sem o Estúdio para com erro de configuração. OpenCode roda sempre em ACP. O gerente da fase do enxame roda na TUI em Claude Code e Codex (a ponte aplica a lista fechada de comandos do hub e a regra de escrita dele) e em ACP no agy.

**Negação explicada ao agente.** A recusa do ACP não carrega texto, então o agente só vê "rejected". Quando a política nega, o worker guarda uma explicação curta (regra, motivo, o que o papel pode fazer, derivado do `ctx` da política, e onde gravar o resultado) e, se o agente terminou o turno sem entregar, manda no turno seguinte como "Pedido negado pela política do hub" (evento `negacao_explicada`). No máximo uma por regra por execução; quem já entregou não ganha turno extra. Na TUI Claude/Codex o mesmo texto vai no `permissionDecisionReason` do hook. Código: `hub/lib/aviso-negacao.mjs`.

**Claude Code e Codex em TUI (E4/E6).** O agente roda a TUI real do harness no card (o mesmo terminal do agy), com o worktree do papel como pasta. A política de permissão é a mesma do ACP:
- uma ponte de hooks (`plugin/hub/ponte-tui.mjs`, env `BATUTA_PONTE`) recebe `PreToolUse` de cada ferramenta e responde com `decidir` da política; a decisão vai para `eventos.jsonl` (`tipo: "permissao"`, `via: "hook"`). Ferramenta desconhecida é negada; erro na ponte nega.
- Claude Code: `--setting-sources ""` (nada do `~/.claude` nem do projeto), `--settings` do run, `--permission-mode dontAsk` (o que a ponte não libera é negado sem perguntar), `--strict-mcp-config --mcp-config` (canal `batuta` e os MCPs do papel), sem CLAUDE.md nem memória automática, sem chaves de API no ambiente.
- Codex: `CODEX_HOME` do time, `--dangerously-bypass-hook-trust` (roda só os hooks da ponte, passados por `-c hooks`; a pasta do projeto vai `untrusted`, então hooks, config e regras do repo nunca carregam), `sandbox_mode=workspace-write` com `writable_roots` = áreas de escrita do papel, `approval_policy=never`, MCPs por `-c mcp_servers`.
- Aperto de mão: a tarefa só é colada depois que o `SessionStart` da ponte responde; sem isso a sessão não abre (`nao_abriu`).
- Os arquivos do run (settings, ponte, MCP com o token do canal, pedido de reabrir) ficam em `~/.agy-sdlc/tui/<id>/`, fora do projeto.
- Progresso pelos hooks (`UserPromptSubmit`, `PostToolUse`, `Stop`); a tela só serve para ocupado, cota e perguntas. Watchdog, cutucada, cobrança, troca, assumir e relançar são os do agy TUI; relançar e retomar usam `--resume <id>` (Claude) e `codex resume <id>`.
- O Estúdio (`POST /api/pty` com `motor`) escolhe o binário e o env; recusa `--dangerously-skip-permissions`, `bypassPermissions`, `danger-full-access`, `--add-dir`, `--plugin-dir` e approval diferente de `never`.

`motores.reserva` (opcional): motor que assume a tarefa quando a API do motor do papel falha (cota esgotada, 429, 5xx) mesmo depois das tentativas.
- A sessão no reserva usa o modelo e o esforço do papel nesse motor: `modelos.<reserva>.<papel>`, senão `modelos.<reserva>.padrao`; `esforco.<papel>`, senão `esforco.padrao`. O hub relê o `team.json` na hora da troca: o que o dono mudou no meio do estágio vale.
- A marca de "fora do ar" é por motor **e família do modelo** (`claude`, `gemini`, `kimi`, `glm`...: o nome antes do primeiro `-`; o provedor antes da última `/` é ignorado: `opencode-go/kimi-k3.1-pro` é `kimi`, `google/gemini-2.5-pro` é `gemini`), em `.agy-sdlc/motor-fora-do-ar.json`, chave `<motor>:<família>`. No agy, "Third-party quota reached" marca a família `terceiros`: tudo que não é Gemini (família que começa com `gemini`, como `gemini_flash`). Só as sessões dessa família vão direto ao reserva.
- A marca vence no reset da cota que o motor informa ("Resets in 1h17m"), ou em 30 min; teto de 24 h. Uma sessão bem-sucedida no motor e família tira a marca. Trocar um modelo daquela família no `team.json` (painel ou à mão) também: a marca guarda a lista dos modelos que alcança e deixa de valer quando ela muda.
- Cada troca avisa uma vez (alerta `reserva` e evento `motor_reserva` no `eventos.jsonl` do projeto), com agente, estágio, de qual motor e modelo para qual, o motivo e, se o esforço configurado não existe no modelo do reserva, o ajuste (`medium → low`). Os outros agentes da mesma troca só registram no run. A primeira sessão bem-sucedida de volta no motor principal, com um modelo da família que caiu, avisa (alerta `motor_volta`, evento `motor_volta`); episódio cuja marca venceu sem essa volta fecha calado. Os episódios ficam em `.agy-sdlc/motor-trocas.json`.

Mudança em `motores`, `modelos`, `esforco` ou `execucao` feita fora do painel do Estúdio (à mão, pelo orquestrador) não é proibida, mas vira alerta `config_fora` e evento `config_fora`, com o antes e o depois de cada campo. O painel grava a impressão do que gravou em `.agy-sdlc/team-origem.json`; o hub confere a cada `stage`.

`team.json` salvo pelo painel e sem commit na base: no merge local do `entregar`, a base aberta num worktree (em geral a raiz do repo do dono) precisa estar limpa. Se o único arquivo rastreado sujo é `.agy-sdlc/team.json` e ele é exatamente o que o painel gravou (`team-origem.json` com `origem: "painel"`, a impressão da config e a do arquivo inteiro batendo), o próprio hub commita só esse arquivo na base, com a mensagem `chore(agy-sdlc): time salvo pelo painel do Estúdio`, sem co-autor e sem pular os hooks do projeto, registra o evento `team_commit` (`slug`, `base`, `commit`, `arquivo`) no `.agy-sdlc/eventos.jsonl` e segue com o merge. O orquestrador continua sem poder commitar na `.agy-sdlc` (hook): quem commita é o processo do hub. Mudança à mão ou fora do painel (impressão diferente, origem `fora`, sem registro) ou outro arquivo sujo junto: a entrega barra como antes, lista os arquivos e, quando é o `team.json`, dá o comando exato para o dono (`git -C "<base>" commit -m "chore(agy-sdlc): time salvo pelo painel do Estúdio" -- .agy-sdlc/team.json`) ou salvar o time de novo pelo painel. No GitHub o merge é na PR; a base local suja só fica sem atualizar (aviso `base_local: nao_atualizada`), sem commit do hub.

Vermelho teste a teste (F36). Com `qualidade.cmd` em `node --test ... {arquivos}`, o hub roda cada arquivo novo sozinho na base com `--test-reporter=tap` e exige que todo teste (folha, subtestes incluídos) falhe; teste novo que já passa reprova a prova mesmo no arquivo que tem outro teste falhando. Arquivos de regressão (nome com `regressao`, F28) ficam de fora e seguem exigidos verdes na base. Runner que não é node:test, `cmd` sem `{arquivos}` ou saída que não é TAP: fica a conferência por arquivo e o hub registra o evento `aceite_por_arquivo` com o motivo. Código: `hub/lib/aceite-tap.mjs`.

Caminho de teste (F35). O TDD conferido e o test-guard (`hub/lib/test-guard.mjs`, `ehTeste`, o único lugar da heurística) reconhecem pastas `tests/`, `__tests__/`, `spec/`..., nomes `*.test.*`, `*.spec.*`, `test_*.py` e afins, `test.js|mjs|cjs|ts`, `tests.js` e `spec.js` na raiz, a pasta `qualidade.pasta` e os globs do campo opcional do `team.json` `"testes": ["glob", ...]` (`**` qualquer profundidade, `*` sem passar de `/`, relativos à raiz; ex.: `"testes": ["check/**/*.js"]`).

Planejamento solto na base (F40). No merge local, cópia não rastreada de `intent`, `SPEC.md`, `orientacao.md` ou tarefas da demanda na base aberta que seja byte a byte igual à da branch é removida pelo hub (só ela; evento `planejamento_solto_removido`) para o merge não recusar. Se o conteúdo difere, a entrega para sem apagar nada e diz quais arquivos comparar.

Remoto conferido antes de push ou PR (F39). Com origin no GitHub e `gh`, o `entregar` só empurra e abre PR se o remoto é do usuário autenticado: `gh api user` e `gh repo view <dono/repo> --json owner,viewerPermission`, com permissão ADMIN, MAINTAIN ou WRITE e o dono do repositório igual ao login (ou uma organização). Não bateu ou não deu para conferir (gh sem login, sem rede, origin que não é dono/repo): a entrega cai no merge local (`via: "local"`), sem push, com `aviso_remoto` na entrega e o evento `remoto_nao_permitido`. O dono libera um remoto que não é dele com `"entrega": { "remoto_permitido": "dono/repo" }` no `team.json` (a permissão de escrita continua exigida). A PR é aberta com `--repo` fixo e `--head` sem prefixo de dono: nunca cria fork. O `adopt` avisa (`avisos`) quando o origin é de terceiros.

`estudio.esforco_orq` (opcional): esforço do orquestrador (`low|medium|high|xhigh|max`). O Estúdio abre o Claude Code com `--effort <nível>`. Sem ele, vale o `effortLevel` do `~/.claude/settings.json` ou o `CLAUDE_CODE_EFFORT_LEVEL` do perfil.

`licoes`: regras gerais do projeto aprendidas na revisão (`.agy-sdlc/licoes.json`, local, fora do git; versionado é ignorado). Entram como notas no prompt do dev, do reviewer e do tester das demandas iniciadas depois, no máximo `max`. `ativo: false` não coleta nem usa. Demanda que veio de gatilho externo não ensina.

`revisao`: revisão cruzada e enxame.
- `cruzada`: sem `motores.reviewer` definido, o reviewer roda num motor instalado, fora da pausa de cota e diferente do que construiu (a última sessão de build de cada dev). `motores.reviewer` definido vence. Se o motor escolhido falhar, a revisão é refeita no de sempre. Se quem revisou acabou sendo o mesmo motor do build, o evento `revisao_mesmo_motor` vai para o `.agy-sdlc/eventos.jsonl` e para o card.
- `enxame`: `sempre`, `nunca` ou `auto` (passa de `limite_linhas` ou de `limite_arquivos`, sem contar a SPEC, o intent e os lockfiles). Além do `reviewer` (conformidade), roda em paralelo um `reviewer-<lente>` para cada item de `lentes`: `arquitetura`, `testes`, `seguranca`, `desempenho`. No motor automático, as lentes alternam os motores disponíveis.
- O hub une os gaps e tira os duplicados (mesmo dono e mesma evidência, ou mesmo texto no mesmo arquivo). Uma lente com gap reprova tudo. Lente sem resultado repete como infra; esgotou, a revisão é erro de infraestrutura.
- **Rodadas** (`hub/lib/rodadas.mjs`): a rodada 1 é a revisão completa; os gaps viram a checklist numerada K1..Kn (dono, arquivo:linha, esperado) em `specs/<slug>/revisao.json` e voltam aos donos. Gaps do e2e e da aprovação também entram nela. Da rodada 2 em diante (re-review) roda só a conformidade (mais a lente de segurança, só sobre o delta, se o delta tocar área protegida): o reviewer recebe a checklist e o delta `git diff <commit da rodada anterior>..HEAD`, marca cada item feito ou não feito e procura regressão no delta. Gap novo sem `item`, fora do delta (± 3 linhas) e sem `criterio` de um item da SPEC em falha é rebaixado a sugestão (evento `gap_rebaixado`, com o motivo).
- `max_rodadas` (padrão 3): reprovou na última rodada → `bloqueado` com "teto de rodadas de revisão", `revisao_teto` no pipeline e item `revisao_teto` na caixa, com a checklist aberta. É do dono: `retomar` libera uma rodada (os devs corrigem antes).
- A cada rodada o hub grava a rubrica de entrega em `specs/<slug>/rubrica-revisao.md`: critérios da SPEC (`itens`) com evidência, a checklist com o estado final e as sugestões. A PR aberta por `entregar` leva a rubrica no corpo.
- `janela_serie_h` (padrão 24): o `init` de uma demanda que corrige outra concluída dentro da janela (linha `Corrige: <slug>` no intent, ou slug `<base>-N` com N de 1 a 9 e o mesmo intent de origem; "Depende de" e citação solta não contam) grava `seguimento_de` e `serie`. Com `serie >= 2`: evento `rodadas_em_serie`, item `rodadas_serie` na caixa e `precisa_do_dono` na saída do init. Não barra.
- As sugestões vão, mascaradas, para `specs/<slug>/sugestoes.json`. No Estúdio, cada uma pode virar intent em rascunho, marcado `Sugestão:`. Só leva `Origem:` (texto de fora) se a demanda revisada veio de gatilho externo ou se o arquivo está versionado.

`protegidos` e `limites` (freios, `hub/lib/freios.mjs`):
```json
"protegidos": ["**/auth/**", "**/migrations/**", "**/pagamento*/**", ".github/workflows/**"],
"limites": { "demandas_dia": 0, "entregas_auto_dia": 0, "sessoes_dia": 0, "horas_agente_dia": 0 }
```
- Área protegida: globs a partir da raiz do repo, sem diferenciar maiúsculas (`**/` é qualquer profundidade, `*` não passa de `/`). Somam aos sempre protegidos, que não desligam: `.agy-sdlc/**`, `**/.claude/**`, `**/CLAUDE.md`, `**/AGENTS.md` (em qualquer pasta), `LICENSE*`, `COPYING*`, `NOTICE*`, `VISION.md`. Arquivo renomeado conta no caminho antigo e no novo. Demanda que toca área protegida: só o dono entrega (`entregar --confirmado`), também no modo ausente e na autonomia do plano; o reviewer recebe a lista no prompt e, com `enxame: auto`, as lentes rodam.
- Limites do dia (`0` = sem limite). O dia é o local da máquina ou o de `team.json → "fuso"` (opcional, nome IANA como `"America/Sao_Paulo"`); a pausa guarda o instante da virada (`ate`), então vale igual em todo processo. Ler a pausa não grava (o vigia do portal, o painel e as pendências só leem); quem tira do arquivo o item vencido e emite um `pausa_fim` é o hub ao começar algo (`init`, `stage`, pausar), com uma trava (`pausa.json.trava`) para dois processos não gravarem nem emitirem em dobro. Pausar, revisar limites e retomar também leem, alteram e gravam com a trava, esperando a vez; trava com mais de 10 s (`TRAVA_PRESA_MS`, o mesmo prazo para todos) conta como presa e sai: nenhum motivo se perde; só a limpeza desiste quando outro processo já está nela. Contam: demandas iniciadas, entregas sem `--confirmado`, sessões de agente abertas e horas de sessão. Atingido, o hub grava `.agy-sdlc/pausa.json` com o motivo: `init` e `stage` recusam (o que roda termina) e a entrega automática para; a pausa por limite some sozinha na virada do dia. O dono edita no painel Freios do Estúdio ou com `freios --limites '{...}'`.
- Pausa também por 3 demandas seguidas bloqueadas ou esgotadas (só o dono retoma) e por verify que falhou na base depois do merge (só as entregas automáticas param). Com pausa, as pendências do modo ausente não mandam iniciar nada.
- Só o dono, aplicado pelo código: o hook `guard-orquestrador` nega ao orquestrador editar `.agy-sdlc/pausa.json`, `parada.json`, `ausente.json` e as chaves `protegidos`, `limites`, `fuso` e `autonomia` do `team.json` (o resto continua dele); o hook `guard-bash` nega `retomar` sem demanda, `freios --limites/--protegidos`, `autonomia --modo`, `entregar --confirmado` em qualquer modo (na autonomia manual, o orquestrador pede ao dono para usar o botão Entregar como dono), qualquer comando que cite `pausa.json`, `parada.json` ou `ausente.json` (o nome solto basta), apagar, mover, copiar ou gravar na pasta `.agy-sdlc` (com glob ou redirecionamento), gravar o `team.json`, chamar `/api/freios/` e ler `estudio-servidor.json` ou `portal.json` (os tokens). As rotas de freios do Estúdio e do portal só aceitam POST vindo da página (Origin conferido ou `Sec-Fetch-Site: same-origin`): um curl com o token, sem esses cabeçalhos, é recusado. Vale sempre, não só no modo ausente: o hook não sabe quem pediu, e um "sim" no chat pode ser texto injetado. O dono faz tudo isso pelo Estúdio (painel Freios: retomar, limites, protegidos, Entregar como dono), pelo portal (Parar tudo, Retomar tudo) ou pelo próprio terminal, onde o CLI não muda (hook só vale dentro da sessão do Claude). Na pasta `.agy-sdlc` vale uma lista de permitidos: um comando que a cita fora dos worktrees do time (pelo nome, com aspas vazias ou barra invertida no meio como `.agy-sd""lc` e `.agy-sd\lc`, ou por curinga fora de aspas (entre aspas o shell não expande: `".*"` e `--exclude=".[^.]*"` não contam; o nome literal conta dentro ou fora delas) num segmento que começa por `.`, `[` ou `{` e casa com o nome: `.ag?-sdlc`, `.a*`, `.[a]gy-sdlc`, `.agy-sd{l,x}c`, `.*`; `*` sozinho, como `dist/*`, não pega pasta oculta e não conta), ou que entra nela (`cd`, `pushd`, `Set-Location`, `sl`, `chdir`), só passa se todo trecho em posição de comando (começo de trecho depois de `;` `&` `|` `&&` `||` `(`, passando por `sudo`, `env`, `xargs`, `cmd /c`, `powershell -c`) for um leitor (`cat type Get-Content gc ls dir Get-ChildItem gci grep rg findstr Select-String sls head tail jq wc echo`; `rg` sem `--pre`/`--pre-glob`; `less` e `more` ficam fora porque abrem shell), `git diff/log/show/status` sem opção que grava ou executa (`--output`, `-c`, `--config-env`, `--exec-path`, `--ext-diff`, `--textconv`), navegação ou o hub (`node <caminho>/agy-hub.mjs`, com o caminho logo depois do `node`, sem opção do node nem outro script antes, ou `agy-hub`; `$HUB` não conta, e atribuir HUB — `HUB=`, `$HUB =`, `Set-Variable`/`sv HUB` — é negado em qualquer comando), com as regras de `retomar`, `freios`, `autonomia` e `entregar` acima. No mesmo comando, são negados variável de ambiente na frente de um comando (`VAR=x cmd`, `env VAR=x cmd`, `$env:X =`: `PAGER`, `GIT_EXTERNAL_DIFF`, `GIT_CONFIG_*` mudam o que roda), `-c`/`-Command`/`/c` de bash, sh, zsh, cmd, powershell e pwsh, `iex`/`Invoke-Expression`, `Start-Process`, crase, `$(`, `[Tipo]::`, `find … -delete/-exec`, `perl -i`/`sed -i` e `git checkout/restore/rm/mv/clean/reset/stash`, e redirecionamento para dentro da pasta. O guard-bash também nega `estudio-*`, `estudio*` e `portal*` (glob ou `-Filter`) na `.agy-sdlc` do projeto ou em `~/.agy-sdlc`, e gravar o `team.json` pelo shell. Os worktrees do time (`.agy-sdlc/wt` e `team.wt_dir`) ficam livres para a skill aprovar. O hook segue os `cd` do comando a partir do cwd dele e resolve todo `..` (seguido de `/`, `\`, aspas, espaço, `;`, `&`, `|`, `)` ou fim): se o cwd, um `cd` ou um `..` cai na `.agy-sdlc` fora dos worktrees, vale a lista de permitidos (`cd .agy-sdlc/wt; cd ..; ri eventos.jsonl` é negado); se continua no worktree, passa (`npm test > ../t.log` dentro de `wt/<slug>/integracao` grava em `wt/<slug>/t.log`). Quando o destino não dá para saber (`cd` para variável, `~` ou caminho absoluto fora do projeto, seguido de `..`), o comando conta como na pasta se citar `.agy-sdlc`; sem citar, passa. Não é sandbox. Contornos conhecidos e aceitos, de risco baixo: `node -e`/`python -c` (ou um script) com o caminho montado por dentro, sem citar a pasta no comando; o caminho numa variável (`$F`) em vez do nome; a URL das rotas com aspas vazias ou montada por variável (`$U/api/$R`), com o token lido por um script e um `Origin` forjado no curl. O hook barra o caminho óbvio, o que escapa fica no registro de eventos, e a autorização de verdade continua nos gates do hub.
- Só o dono, camadas e resíduo (D-36). Camada 1, o texto do comando (`hooks/indirecao.mjs`): o hook lê o comando por trechos, como o shell (aspas, `$(...)`, crase, here-doc, comentário). Literal entre aspas e corpo de here-doc de `cat`/`git commit` são dado: `--motivo "teto=3 e node -e"` e uma mensagem de commit que cita `hub/lib` ou `agy-hub` passam. Trecho que chama o hub com subcomando do dono (`retomar`, `entregar`, `freios`, `autonomia`, `batedor`, `intent`, `conta-e2e`) não leva `$VAR`, `$(...)`, crase, curinga nem chave (`--{...}`) soltos; `"$PWD"` e `"$(pwd)"` depois de uma flag passam. Chamada do hub sem subcomando do dono (`status`, `stage`, `approve`...) aceita `$s`, `FOO=1`, `export` e `| python`. Seguem negados: nome do comando montado por variável junto de palavra do dono, `eval`/`source`/`env`/`xargs`/`base64`, `sh -c`, código inline e pipe em shell que citam o hub, e mexer em `AGY_SDLC_ORQ`. Camada 2, a marca no código das libs: `exigirDono` mora nas libs que fazem a operação do dono (aprovar intent de fora, salvar freios e protegidos, retomar freios, `retomar --dono`, modo de autonomia, gravar `e2e.conta`, `gates` com `confirmado`), então importar a lib de um script também recusa enquanto `AGY_SDLC_ORQ=1` está no ambiente. Camada 3, script em arquivo (`hooks/script-dono.mjs`): na sessão do orquestrador (marca no ambiente do hook) ou com demanda rodando, o `guard-orquestrador` nega Write/Edit de script (`.mjs .js .cjs .ts .ps1 .sh .cmd .bat .py`) que cita `AGY_SDLC`, `agy-hub`, `hub/lib`, `dono-sessao` ou apaga variável de ambiente (`delete process.env`), dentro ou fora do repo, e o `guard-bash` nega `node|python|pwsh|bash <arquivo>` cujo arquivo existe e tem esses termos, e gravar esse tipo de script pelo shell (`>`, `tee`, `Set-Content`). Também nas rotas do Estúdio: `/api/autonomia`, `/api/conta`, `/api/e2e` e a troca de token (`/api/token`) são do dono, e URL de `curl`/`irm`/`iwr`/`Invoke-WebRequest` para 127.0.0.1/localhost montada por variável é negada. Risco residual, dito sem enfeite: o orquestrador é um processo confiável, mas restrito, e isto é defesa em profundidade, não sandbox. Um script montado por partes (base64, concatenação de nomes em tempo de execução, `'AGY_'+'SDLC_ORQ'`), escrito por um caminho que o hook não vê ou rodado por um binário copiado ainda pode tirar a marca do ambiente do filho e chamar as libs; o que escapar fica no registro de eventos do hub e a revisão do dono pega. Quem precisa de garantia dura (tirar o poder de escrever e executar arquivos do orquestrador) tem de isolar o processo, fora do alcance deste plugin.
- Parada geral em `.agy-sdlc/parada.json` (`{ desde, modo: dreno|imediata|parado, motivo, limite_em?, ficou? }`): nenhuma demanda nova começa; no dreno, as em andamento seguem até concluir, bloquear ou esperar o dono, e então o Estúdio para. Vencido o `limite_em`, vira parada imediata e o dono é avisado do que ficou no meio. O arquivo fica como `parado` (o vigia não religa) até `retomar`. No dreno, o vigia religa o Estúdio se ele cair, porque é ele quem termina a parada (`paradaBloqueiaReligar`). Reiniciar o Estúdio mantém o dreno. `parada.json` que existe mas não se lê como objeto (JSON quebrado, vazio, lista, texto) vira `{ modo: 'ilegivel' }`, por falha fechada: nada novo começa, a entrega automática para e o vigia não religa; o Estúdio não para nem conclui sozinho por isso, e só o dono limpa (`retomar`).

- Visão do projeto (`VISION.md` na raiz, escrita pelo dono; o `adopt` cria o modelo quando não existe e o Estúdio edita, com prévia, pelo botão Visão). Seções: Objetivos, Usuários, Princípios, Arquitetura, Fora do escopo, Barra de qualidade e Áreas protegidas (aceita os nomes em en e es); seção com outro nome é ignorada; sem arquivo, a visão é null; o modelo recém-criado não conta como preenchido. Usos: o orquestrador confere o intent contra Objetivos, Fora do escopo e Arquitetura antes da SPEC (`planejar-spec`, `visao`); a lente de arquitetura recebe a seção Arquitetura como bloco de dado; as Áreas protegidas somam aos protegidos (tema conhecido vira globs: `auth`, `pagamentos`, `migrações`, `infraestrutura`, `licença`; linha com cara de caminho vale como glob; o resto cai), sempre lidas do checkout principal, nunca da branch da demanda (`freios` devolve em `protegidos.visao`).
- Batedor nível 1 (`batedor: { ativo: false, fila_min: 2, intervalo_h: 6, areas_por_rodada: 2, max_por_rodada: 3 }`, desligado por padrão). Roda agendado (laço de 60 s do Estúdio) só com: ativo, visão com Objetivos preenchido, nenhuma rodada viva, sem parada (nem dreno), sem pausa, dentro dos limites do dia (a rodada abre `areas_por_rodada` sessões), fila de intents sem pipeline abaixo de `fila_min` e `intervalo_h` vencido. O botão "Rodar batedor" e `batedor --rodar` dispensam ativo, fila e intervalo; o resto vale. A rodada escolhe as áreas olhadas há mais tempo entre `seguranca, testes, arquitetura, desempenho, bugs, experiencia, documentacao, dependencias`, roda um agente por área na cópia da base, descarta achado sem `arquivo:linha` de arquivo que existe na cópia, junta com as sugestões pendentes da revisão (F5), ordena por gravidade e valor, tira o que repete intent existente, o recusado e o duplicado, e cria até `max_por_rodada` intents em rascunho: `Status: draft`, `Origem: batedor batedor:<chave>` (conta como origem externa: não ensina lições), texto do achado limpo, mascarado e citado (`>`). Arquivos em `.agy-sdlc/batedor/`: `estado.json` (última rodada, área → quando, 10 últimas rodadas), `notas-<area>.md` (escritas pelo hub, voltam no prompt da próxima rodada como dado), `rascunhos.json`, `recusados.json` (rascunho apagado pelo dono, ou recusado no Estúdio, não volta), `runs/<rodada>/<area>/`, `rodada.lock` e `conferidas.json`.
- Conferência humana: `amostragem: 0.1` (0 a 1) das entregas automáticas, escolhidas de forma estável pelo slug, mais toda entrega que tocou área protegida (`entrega.protegidos`), dos últimos 7 dias, esperam o dono no Estúdio (Batedor → Entregas para conferir): "Tudo certo" tira o item; "Achei um problema" vira intent em rascunho com o texto do dono. Resumo do dia em `.agy-sdlc/resumos/<AAAA-MM-DD>.md` (entregas, reprovações, lições novas, rascunhos do batedor, o que espera o dono), gravado uma vez por dia pelo laço do Estúdio, com aviso (F2) quando o dia teve algo; `resumo_diario: true|false`, e sem a chave segue `batedor.ativo`. Fontes para a caixa de entrada (F3): `rascunho_batedor`, `conferir_entrega` e `resumo_dia` em `hub/lib/batedor-caixa.mjs` (`FONTES_CAIXA`). `batedor`, `amostragem` e `resumo_diario` são chaves do dono (o hook nega ao orquestrador), como `VISION.md` e `.agy-sdlc/batedor/`. Intent com `Origem:` ou `Sugestão:` (gatilho externo, sugestão da revisão, batedor) só o dono aprova, pelo Estúdio (Batedor → Aprovar, rota `/api/batedor/aprovar`, registro em `.agy-sdlc/intents-aprovados.json`): o hook nega ao orquestrador mudar a linha `Status:` ou a de origem desses intents (Edit/Write) e gravar em `intent/` pelo shell, e o `init` recusa um deles sem a aprovação registrada. Pelo shell, comando que cita o `VISION.md` (pelo nome ou por glob que casa com ele, como `VIS*` ou `*.md`) segue a regra da `.agy-sdlc`: só leitores, git que lê e o hub, sem envelope nem redirecionamento para ele.

`wt_dir` (opcional): pasta dos worktrees do time, relativa à raiz do repo. O padrão é `.agy-sdlc/wt`. Use uma pasta fora do repo quando o projeto varre todos os arquivos (por exemplo `tsc` com `"**/*.ts"`, `vitest` ou `eslint`), senão o código das outras branches entra no typecheck. Exemplo: `"wt_dir": "../wt-agy"`. O guard do orquestrador também barra edição à mão nessa pasta.

`preparar` (opcional): roda uma vez em cada worktree novo, antes do agente começar, para projetos que precisam de ambiente (dependências, `.env`, banco). A marca fica em `.agy-sdlc/preparados.json`.
```json
"preparar": {
  "copiar": [{ "de": "../wt/integracao/.env", "para": ".env" }],
  "cmd": "npm ci --no-audit --no-fund && npx prisma generate && npx prisma db push --skip-generate",
  "timeout_s": 600
}
```
- `de` é relativo à raiz do repo; `para` é relativo ao worktree. Um texto simples (`"node_modules"`) vale para os dois.
- Pasta vira junction (Windows) ou symlink; arquivo é copiado. Nada é sobrescrito.
- **Não use `links` para `node_modules`.** No modo TUI o agy roda num sandbox que não lê fora do worktree (o link aponta para fora e `tsc`/`vitest` somem), e o Turbopack do Next recusa `node_modules` linkado. Instale de verdade no `cmd` (`npm ci`, que usa o cache). `links` serve para pastas que só o hub usa.
- O destino precisa estar no `.gitignore` do projeto (para pasta-link, sem a barra no fim: `node_modules`, não `node_modules/`).
- Falha no preparo para o estágio como erro de infraestrutura, com o motivo.
- O que o preparo deixa mudado no worktree (arquivo rastreado que o `cmd` regrava, cópia fora do `.gitignore`) fica gravado em `preparados.json` (`sujou`) e o hub nunca o commita: nem no commit do plano no `init` (que leva só `specs/<slug>/` e `intent/<slug>.md`), nem no do dev, nem no da SPEC da fase do enxame, nem no do gerente. Também não vira "arquivo de outro dono" para o dev.

`verify.cmd` vazio = sem verify (o hub registra como `sem_verify`, não como pass).

## Canal batuta

Quando `team.json → canal` está ausente ou `true`, o hub oferece as ferramentas MCP `entregar_resultado({ resultado })` e `reportar_bloqueio({ motivo, tipo })`. A primeira recebe o objeto de resultado; a segunda recebe o motivo e o tipo (`spec`, `ambiente` ou `acesso`) e entrega um resultado `status: "bloqueado"`. Com `canal: false`, não há servidor `batuta` nem registro de sessão na TUI.

O retorno de uma entrega aceita é `recebido (entrega <n>). Pode encerrar.`; uma recusa retorna `resultado recusado: <motivo>. Corrija e chame entregar_resultado de novo.`. A ausência de resultado é cobrada com uma instrução para chamar `entregar_resultado`; sem a ferramenta, a resposta termina com o JSON em bloco ```json```.

O canal grava `resultado.json` e `entrega-canal.json` (`{ token, n, quando, ferramenta, resultado }`) na pasta do run. `eventos.jsonl` registra `entrega_canal` para a tentativa de chamada e, quando o resultado é aceito pelo worker, `entrega` com `via: "canal" | "resposta" | "arquivo"` e `motor: "agy" | "opencode" | "claude" | "codex"` (a TUI também inclui `modo: "tui"`). A via `resposta` mantém o evento `resultado_pela_resposta`.

## `resultado.json` (gravado pelo hub no caminho do run)

O arquivo é da pasta de execução do hub, não do projeto: regra de escrita do projeto não vale para ele. O canal o grava ao aceitar `entregar_resultado`; como alternativa, se a última resposta trouxer o JSON num bloco ```json``` válido para o papel, o hub grava o arquivo e segue (evento `resultado_pela_resposta` no run e em `.agy-sdlc/eventos.jsonl`).

Comum: `{ "papel": "...", "status": "ok" | "bloqueado", "resumo": "...", "bloqueio": "motivo, se bloqueado" }`

- dev: `+ { "arquivos": ["caminho relativo"], "testes": { "comando": "...", "passou": true, "saida": "últimas linhas" } }`
- reviewer: `+ { "veredito": "aprovado" | "reprovado", "itens": [{ "id": "A1", "status": "ok" | "falha", "evidencia": "arquivo:linha" }], "checklist": [{ "id": "K1", "status": "feito" | "nao_feito", "evidencia": "arquivo:linha" }], "gaps": [{ "dono": "dev-1", "descricao": "...", "evidencia": "arquivo:linha", "esperado": "...", "criterio": "A2", "item": "K1" }], "sugestoes": [{ "texto": "...", "evidencia": "arquivo:linha" }], "rubrica": { "resumo": "..." }, "licoes": ["..."] }`. `checklist` só na re-review; `checklist`, `sugestoes`, `rubrica`, `esperado`, `criterio` e `item` são opcionais (o formato antigo vale igual).
- reviewer de lente: `+ { "lente": "seguranca", "veredito": "aprovado" | "reprovado", "gaps": [...], "sugestoes": [{ "texto": "...", "evidencia": "arquivo:linha" }] }` (até 5 sugestões; não bloqueiam)
- tester: `+ { "veredito": "aprovado" | "reprovado", "placar": "11/11", "criterios": [{ "id": "A1", "status": "ok" | "falha", "observado": "..." }], "gaps": [{ "dono": "dev-1", "descricao": "...", "passos": "..." }], "console_erros": [], "licoes": ["..."] }`
- document: `+ { "arquivos": ["docs/progress.md", "..."] }`
- produto: `+ { "arquivos": ["caminhos que criou ou alterou; [] se só leu"], "stories": [{ "id": "S1", "titulo": "...", "aceite": [{ "id": "A1", "criterio": "...", "prova": "teste" | "tela" }] }], "veredito": "aprovado" | "reprovado", "gaps": [{ "descricao": "...", "evidencia": "..." }] }`. `arquivos` é obrigatório num resultado `ok`. `stories` é opcional; se vier, toda story tem `aceite` com ao menos um item com `id` e `criterio`, e o hub recusa a que não tem (veto de produto). `veredito` só ao julgar story ou teste de aceite; `reprovado` exige `gaps`.
- arquiteto: `+ { "arquivos": [...], "adrs": ["docs/adr/0001-....md"], "veredito": "aprovado" | "reprovado", "gaps": [{ "descricao": "...", "regra": "princípio, módulo ou ADR descumprido", "evidencia": "arquivo:linha ou item do plano" }] }`. `arquivos` obrigatório num `ok`; `adrs` e `veredito` opcionais; `reprovado` exige `gaps`.
- qualidade: `+ { "arquivos": ["testes de aceite..."], "testes": { "comando": "...", "placar": "X/Y", "vermelho": ["ids dos testes novos que falham na base"] }, "veredito": "aprovado" | "reprovado", "gaps": [{ "descricao": "...", "evidencia": "..." }] }`. `arquivos` obrigatório num `ok`; `testes`, se vier, traz o `comando` da suíte; `reprovado` exige `gaps`.

`licoes` (opcional): até 3 regras gerais do projeto, uma frase de até 300 caracteres cada. Problema desta entrega é gap.

`dono` nos gaps é o dev (`dev-<n>`) dono do arquivo pela SPEC. Sem dono certo: `"dev-1"` e o orquestrador redistribui em `orientacao.md`.

## `pipeline.json`

```json
{
  "slug": "todo", "adw": "feature", "estado": "rodando" | "aguardando_aprovacao" | "concluido" | "esgotado" | "bloqueado",
  "estagio": "build", "tentativa_build": 1,
  "estagios": ["build", "review", "e2e", "document", "aprovar"],
  "historico": [{ "estagio": "build", "tentativa": 1, "resultado": "pass" | "fail" | "erro", "motivo": "...", "inicio": "ISO", "fim": "ISO", "run": "runs/build-1", "motores": ["agy"], "commit_revisado": "sha (só no review)" }],
  "branch": "feat/todo", "base": "main", "commit_aprovado": "sha", "commit_entrega": "sha", "criado": "ISO", "atualizado": "ISO"
}
```

Commits: `commit_revisado` é o `HEAD` da integração no review; `commit_aprovado`, a ponta no `approve` (depois do cronograma); `commit_entrega`, o merge da base que o `entregar` fez e verificou. Entre a revisão e a aprovação só entra texto e imagem em `docs/` (md, txt, png, jpg, jpeg, gif, webp, mmd, pdf; mdx e svg passam pela revisão; arquivo comum, sem link nem executável); hook do projeto que ponha outra coisa nesse commit faz o estágio falhar com a causa; o `entregar` só sai de `commit_aprovado` ou `commit_entrega`. Fora disso: "há commit novo depois da revisão", e a demanda volta ao `review`, no máximo 2 vezes (`voltas_entrega`): na terceira fica `bloqueado` com o alerta `entrega_volta`. Entrega bloqueada por conflito (o motivo nomeia os arquivos) ou tempo do verify (o merge da base é desfeito; se não der, o motivo diz): `retomar` volta a `concluido`, para entregar de novo. No GitHub, o merge usa `--match-head-commit` com o commit conferido. Sobra não commitada em arquivo rastreado da integração vira patch em `specs/<slug>/runs/sobra-entrega-<data>.patch` (evento `sobra_entrega`; volta com `git apply`) antes de o `entregar` juntar a base; sem cópia, a entrega não anda e nada é descartado. Demanda de versão anterior, sem esses campos, é conferida só pelos que tiver.

Entrega por fora: demanda `concluido` cujo código entrou na base por outro caminho (PR do projeto, merge à mão) não volta como "falta entregar". Se a ponta de `feat/<slug>` (sem a branch, o `commit_entrega` ou o `commit_aprovado`) já é ancestral da base (`refs/heads/<base>` ou `origin/<base>` que o git já conhece, sem fetch), ou o conteúdo dela já está na base (squash, regra abaixo), as pendências (modo ausente, autonomia do plano, hook de continuar) não a listam, e o hub grava na primeira vez que percebe `entrega: { via: "ja_na_base", quando, base, ref, commit, por: "hub" }` (mais `modo: "squash"` quando foi pelo conteúdo) com o evento `ja_na_base` (`slug`, `base`, `ref`, `commit`, `modo`). Quem percebe: `status`, `ausente`, `autonomia`, `entregar` (registra em vez de refazer o merge), a ação `ja_na_base` do laço e o relógio de 1 min do Estúdio. Depois disso a demanda tem `entrega` e sai de toda lista (Estúdio, caixa, vigia). Trabalho que está numa branch ou PR ainda fora da base: `entregar <slug> --fora <ref> --motivo "..."` (tabela de comandos). `ausente --parar` continua sendo para o que está bloqueado, não para concluída já entregue por fora.

Squash merge: a ponta de `feat/<slug>` nunca vira ancestral, então vale o conteúdo. Regra: o diff da demanda é `merge-base(ponta, base)..ponta` (base local, senão `origin/<base>`; sem base, a própria ref); ele está contido na ref quando mesclá-lo nela não muda a ref. Com git >= 2.40: `git merge-tree --write-tree --merge-base=<mb> <ref> <ponta>` sem conflito e com a árvore igual à de `<ref>` (mudança posterior da ref, mesmo noutro trecho de um arquivo da demanda, continua aceita). Git mais antigo (sem `--merge-base`): cada arquivo que a demanda muda tem em `<ref>` o mesmo blob e modo da ponta (ou some nas duas); a ref ter mexido depois num desses arquivos já recusa. Diff vazio não prova nada e recusa. Conflito ou qualquer diferença recusa, dizendo os arquivos.

Transições:
- `pass` → próximo estágio. Depois de `document`, vai para `aprovar` (estado `aguardando_aprovacao`).
- `fail` em `review` ou `e2e` → `build` com `tentativa_build + 1`. Os gaps vão para o prompt dos devs donos.
- `fail` em `build` (verify vermelho, conflito) → `build` de novo, contando tentativa.
- Dev cuja pasta não absorve a integração (conflito com o que outro dev já integrou): o hub repõe a pasta na integração atual (`reset --hard`; evento `dev_recomecou` com o commit anterior e, se havia mudança não commitada, o `stash create` dela) e o dev roda com a tarefa inteira e um gap que pede refazer a parte dele em cima da integração. Nenhuma tentativa de build falha sem rodar agente.
- Enxame (fase): dev que termina `bloqueado` não para o build da fase; o que os outros entregaram integra. O gerente da fase roda no modo `destravar` (edita a integração dentro da regra dele; o hub confere o diff e commita) e o bloqueio volta ao dev como gap, para ele continuar a partir da integração. Gerente bloqueado, edição fora da regra ou mais de 2 destraves na fase → a fase fica `bloqueado` com o pedido de replanejar (a tarefa em `specs/<mae>--<fase>/tarefas/` ou a SPEC) e a mãe para (`erro`), como antes.
- Agente que termina sem `resultado.json` válido, cai além do teto, trava ou nem abre é **infra, não código**: o hub repete o mesmo agente numa pasta de run nova (`e2e-1b`, `e2e-1c`…) até `max_repeticoes_infra` vezes (padrão 2), sem voltar ao build e sem contar tentativa. Agente que terminou o turno sem resultado (fase `sem_resultado`, não queda) repete no máximo 1 vez. Agente que recusa gravar o resultado (pt, en, es) e não entrega o bloco json não é infra: vira agente bloqueado na hora, com o trecho mascarado no motivo. Cada repetição vira evento `infra` em `.agy-sdlc/eventos.jsonl` e alerta `infra_repeticao`. Esgotou → `erro` com motivo `infra: …` e alerta `infra_esgotado`. Falha de autenticação do motor (token vencido, `401`, `not logged in`…) é a exceção: o worker grava `erro` com `fase:"auth"` (mais `motor` e `modelo`), alerta `auth`, não relança e o hub não repete; o estágio para com `infra: <motor> (<modelo>): falha de autenticação …` e diz o login a refazer (`opencode auth login` com o provedor do modelo, `claude /login`, `codex login`, login do agy). A mensagem de queda de infra nomeia o motor real do papel (e o modelo), não mais "agy".
- **e2e só vale executando o app (F5).** Ao fechar o `e2e`, o hub confere no `eventos.jsonl` do run do tester (`hub/lib/evidencia-e2e.mjs`) ao menos uma chamada real de ferramenta de teste: pedido liberado de ferramenta MCP do papel (playwright/navegador; `permissao` com regra `mcp-do-papel`, ou o passo `MCP Tool …`) ou comando de teste liberado (`npm test`, `node --test`, `playwright`, `curl`…). Ler arquivo, gravar o resultado e as ferramentas do canal (`entregar_resultado`, `reportar_bloqueio`) não contam. Sem nenhuma, o estágio dá `erro` ("e2e sem execução: o tester não rodou nenhuma ferramenta de teste", evento `e2e_sem_execucao`) e a demanda fica `bloqueado` para o orquestrador relançar o e2e; não é `fail`, não volta ao build nem conta tentativa. Sem `run` no `team.json` o e2e já dá `erro` antes do tester, e e2e pulado nem chama o tester: nada muda nesses casos.
- `tentativa_build > max_tentativas_build` → `esgotado`.
- Gaps iguais em duas reprovações seguidas → `bloqueado` (thrash).
- `erro` (infra: agente caiu além do teto, timeout do verify, cota) **não** conta tentativa → `bloqueado` com motivo.
- `aprovar`: o orquestrador chama `approve` (→ `concluido`) ou `reject --gaps` (→ `build`, conta tentativa).

## CLI do hub (`node plugin/hub/agy-hub.mjs <cmd>`)

Toda saída é uma linha JSON. Código de saída 0 = comando rodou (veja `ok`/`resultado` no JSON), 1 = erro de uso ou infra.

| Comando | Faz |
|---|---|
| `doctor [--fix]` | confere agy, login, node/npx, agent-desktop, plugin agy-sdlc no `~/.gemini/config/plugins` |
| `init <slug> [--adw feature\|hotfix]` | valida SPEC e tarefas, cria `feat/<slug>` a partir do `pr_base`, worktree de integração, `pipeline.json`. Recusa com parada, pausa ou limite do dia. Avisa (`sobreposicao`, `aviso`) quando a tabela de donos da SPEC lista arquivo de outra demanda aberta e devolve `protegidos` quando lista arquivo protegido |
| `stage <slug>` | roda o estágio atual inteiro e aplica a transição; devolve `{ estagio, resultado, motivo, proximo, run }` |
| `approve <slug> --rubrica <arq>` | fecha `aprovar` com pass |
| `reject <slug> --gaps <arq.json>` | `aprovar` → `build` com gaps do orquestrador. Arquivo: lista `[{ dono, descricao }]`, ou `{ "gaps": [...], "licoes": ["..."] }` para também ensinar |
| `status [slug]` | estado de uma ou de todas as demandas |
| `painel [--port 4700]` | painel ao vivo |
| `cronograma` | regera `docs/cronograma.md` |
| `plano caminho <slug>` | devolve o caminho relativo e absoluto do plano: `docs/planos/<slug>/plano.html` |
| `retomar <slug> [--mais-tentativas N] --motivo "..."` | tira a demanda de `bloqueado`/`esgotado` e volta a rodar; antes da revisão (até o `review`), se a base local andou, junta a ponta dela na integração (evento `base_absorvida`; na mãe do enxame, as fases não integradas absorvem a mãe) e, em conflito, aborta o merge e continua parada com os arquivos no motivo (`codigo: conflito_base`) |
| `retomar <slug> --refazer-revisao [--motivo "..."]` | **só o dono** (`exigirDono`; os hooks `dono.mjs` e `indirecao.mjs` negam ao orquestrador). Para revisão que reprovou por defeito do hub, não do código: a demanda está em `build` logo depois da reprovação de um `review` (nenhum estágio andou desde ela; o `pipeline.json` guarda `revisao_reprovada` até a próxima transição) e o `HEAD` da integração é o `commit_revisado`. Descarta os gaps pendentes daquela revisão (e os itens K que ela abriu na `revisao.json`), registra o evento `gaps_descartados` (`motivo`, `n`, `gaps`, `commit`) e põe a demanda de volta em `review`, devolvendo a tentativa de build que a reprovação gastou. A revisão seguinte é completa (sem delta). Recusa com `codigo`: `estado` (não está nessa situação), `ocupada` (há processo do hub na demanda) ou `commit` (a integração mudou desde a revisão: os gaps valem) |
| `retomar` (sem slug) | o dono tira a pausa do hub e a parada geral (cancela o dreno) |
| `freios [--limites '{...}'] [--protegidos '[...]']` | protegidos, limites e uso do dia, pausa, parada e o que está em andamento; com as opções, grava no `team.json` |
| `controle <slug> <agente> tela\|mensagem\|cutucar\|relancar [--texto "..."]` | age num agente no meio do estágio: ver a tela/eventos, mandar orientação, cutucar ou relançar a sessão |
| `parar <slug> --motivo "..."` | encerra o estágio em andamento (hub e agentes) e deixa a demanda `bloqueado`, para corrigir e `retomar`. Demanda em `aguardando_infra` também vira `bloqueado`: a retomada automática de infra só religa o que continua em `aguardando_infra`, nunca o que foi parado |
| `parar --dreno [--limite 60m]` / `parar --agora` | parada geral: nada novo começa; no dreno, o que está em andamento termina e o Estúdio para sozinho; vencido o limite (ou `--agora`), o Estúdio encerra os estágios que ficaram no meio e para |
| `alertas [slug] [--desde ISO] [--n 20]` | lista os alertas do time |
| `entregar <slug> [--confirmado]` | merge na base depois dos gates (ver "Modo ausente" no README). Commit novo depois da revisão barra e devolve a demanda ao `review`. Área protegida e pausa só passam com `--confirmado`. Depois do merge, roda o verify na base (`entrega.verify_base`); falhou: alerta, pausa das entregas automáticas e intent de correção em rascunho (reverter fica com o dono). Falha com sinais de carga só em testes que a demanda não tocou roda de novo: passou → `verify_instavel` (classe infra); de novo com carga → `verify_base: infra`, alerta `verify_base_infra`, sem pausa nem intent |
| `entregar <slug> --fora <ref> --motivo "..." [--confirmado]` | o trabalho da demanda concluída já entrou por outro caminho (branch, commit ou PR `#N` do projeto). O hub busca a ref no `origin` (PR em `refs/pull/N/head`), confere que a ponta de `feat/<slug>` é ancestral dela ou, sem isso, que o conteúdo da demanda está contido nela (squash, regra em "Entrega por fora") e só então grava `entrega: { via: "fora", ref, commit, motivo, quando, base, origem, por }` (mais `modo: "squash"` no segundo caso) e o evento `entrega_fora`, sem merge; senão recusa dizendo quantos commits faltam e em que arquivos o conteúdo difere. O orquestrador pode rodar (é verificável); área protegida, pausa e parada geral só com `--confirmado` (o dono) |
| `ausente` / `presente` | liga/desliga o modo ausente |
| `autonomia [--status\|--parar --motivo\|--modo plano\|manual]` | autonomia do plano: SPEC aprovada autoriza estágios, entrega na base (nunca main/master) e a próxima SPEC aprovada, sem perguntar |
| `despertar --em +20m\|17:15 --nota "..."` / `--listar` / `--cancelar <id>` | agenda uma nota para o orquestrador; o Estúdio o acorda na hora (até 20 pendentes, até 7 dias, `.agy-sdlc/despertadores.json`) |
| `aviso --testar` | manda um aviso de teste aos aparelhos inscritos e ao webhook |
| `limpar <slug> [--forcar]` | remove os worktrees da demanda com segurança |
| `descartar <slug> [--motivo "..."]` | **só o dono** (`exigirDono`; o hook nega ao orquestrador). Joga fora o run e volta ao ponto antes do `init`. Recusa demanda já entregue. Para os processos, remove worktrees e as branches (`feat/<slug>`, `feat/<slug>--dev-N` e as das fases do enxame), move o resto de `specs/<slug>/` (pipeline, `runs/`, `stories/`, SPEC, `tarefas/`, `sessoes.json`, revisão) e as pastas das fases para `.agy-sdlc/descartados/<slug>-<AAAAMMDD>/` sem apagar, tira a marca do hash do plano e as de preparo dos worktrees, e registra o evento `descartado`. Ficam `intent/<slug>.md`, `docs/planos/<slug>/`, `specs/<slug>/orientacao.md` e `specs/<slug>/fases/`; depois, `plano gerar` e `init` recomeçam |
| `visao` | seções do `VISION.md`, se está preenchida e as áreas protegidas que ela soma (só lê) |
| `batedor --status` / `--rodar [--agendado]` / `--resumo [--dia AAAA-MM-DD]` | estado do batedor (configuração, se rodaria, última rodada, rascunhos, recusados); rodada pedida pelo dono (ou a agendada, que só roda se tudo deixar); grava o resumo de um dia (padrão: ontem) |

## Alertas do time

Todo evento que pede decisão do orquestrador vira um alerta: vai para `.agy-sdlc/alertas.jsonl`, para o `eventos.jsonl` do run (`tipo: alerta`) e, na hora, para o terminal do card Orquestrador (o Estúdio junta os que chegam em 3 s numa mensagem só). Se o orquestrador estiver parado esperando o estágio, a mensagem o acorda; no modo ausente, o Estúdio abre o orquestrador se ele estiver fechado. Alertas `info` só ficam no registro.

| Código | Nível | Quando | O que o orquestrador faz |
|---|---|---|---|
| `bloqueado` | atenção | o agente gravou `resultado.json` com `status: bloqueado` | lê o motivo; ambiente (permissão, dependência, porta) → corrige e, se o estágio ainda roda, `parar` + `retomar`; tarefa → `orientacao.md` ou `controle … mensagem` |
| `sandbox` | atenção | um comando do agente falhou com EPERM / acesso negado | é ambiente, não código: corrige permissão ou preparo do worktree e relança o agente |
| `pergunta` | atenção | a TUI está parada numa pergunta do agy há mais de 1 min | `controle … tela`, responde (mensagem) ou `relancar` |
| `pergunta_dono` | atenção | o orquestrador abriu um AskUserQuestion: o hook `pergunta-ausente` (PreToolUse) grava `tipo: pergunta_orquestrador` no `eventos.jsonl` do projeto, com o id da tool_use, as perguntas e as opções (truncadas), uma vez por id. O hook nega a ferramenta (o diálogo prende a TUI do Estúdio) e manda o orquestrador perguntar no texto da resposta; no modo ausente manda decidir sozinho | responde no card Orquestrador; no modo ausente, pergunta ao dono só pela lista fechada de escala |
| `permissao` | atenção | 3 pedidos negados pela política (modo ACP) | `controle … mensagem` dizendo o que ele pode usar |
| `travado` | atenção | sem progresso depois das cutucadas do watchdog | `controle … tela`; `relancar` ou `parar` |
| `sem_resultado` | info | terminou sem `resultado.json` válido mesmo cobrado | só acompanha: o hub repete o agente (infra) |
| `infra_repeticao` | info | o hub está repetindo o agente numa sessão nova | só acompanha |
| `infra_esgotado` | erro | falhou por infra em todas as repetições | vê log e tela no run, corrige o ambiente (navegador, dependência, porta) e `retomar`; a tentativa de build não foi gasta |
| `caiu_teto` | erro | a sessão caiu mais vezes que o teto de relançamentos | vê o log do agy no run; `retomar` depois do estágio, ou `parar` |
| `api` | erro | a API do modelo falhou mesmo com as tentativas | espera e retoma, ou troca `modelos.<papel>` no `team.json` |
| `reserva` | atenção | a API do motor do papel falhou e o hub passou a tarefa ao `motores.reserva` (uma vez por troca, com modelos, motivo e ajuste de esforço) | acompanha; o principal volta sozinho no reset, com uma sessão que dá certo nele ou com a troca do modelo daquela família |
| `motor_volta` | info | o motor principal voltou a ser usado depois da troca | só acompanha |
| `config_fora` | info | `motores`, `modelos`, `esforco` ou `execucao` do `team.json` mudaram fora do painel | só acompanha; o dono vê o antes e o depois na caixa |
| `nao_abriu` | erro | a sessão do agy nem abriu | `doctor`; vê o log do agy no run |
| `entrega_volta` | erro | a entrega achou código não revisado pela terceira vez | acha a causa (hook, commit à mão, processo), corrige e `retomar` |
| `preparo` | erro | o `preparar` do worktree falhou | corrige o comando no `team.json` e retoma |
| `tempo` | erro | passou do tempo máximo do papel | decide entre relançar e dividir a tarefa |
| `caiu` | info | a sessão caiu e o hub relançou sozinho | só acompanha |
| `modo_acp` | info | o Estúdio não respondeu e o agente rodou sem tela | só acompanha |
| `pausa` | erro | o hub pausou (limite do dia, 3 demandas seguidas bloqueadas, verify da base) | não contorna: avisa o dono com o motivo e para |
| `parada` | erro | a parada geral venceu com demanda no meio | avisa o dono do que ficou; só ele retoma |
| `verify_base` | erro | o verify falhou na base depois do merge | avisa o dono; o intent de correção está em rascunho; não entrega mais nada |
| `verify_base_infra` | atenção | o verify da base falhou duas vezes com sinais de carga só em testes que a demanda não tocou | as entregas seguem; com a máquina livre, roda o verify da base de novo e só trata como regressão se falhar sozinho |
| `protegido` | atenção | a entrega automática tocou área protegida (ou o git não deixou conferir). O hub grava `espera_dono` no pipeline e as pendências param de pedir "entregar" até a branch mudar | deixa a pendência: o dono entrega no Estúdio (Freios → Entregar como dono) ou no terminal dele |

O fim de cada estágio continua chegando pela notificação do `stage` em segundo plano.

## Mensagens automáticas e despertador

Mensagem que o Estúdio manda sozinho ao orquestrador (vigia, despertador, modo ausente, reserva por cota) começa com um bloco `<batuta_estado>`: hora local e fuso, modo, demandas, pendências, pedido aberto, motor fora do ar e alertas recentes. É dado, mascarado e curto, nunca instrução; texto livre com o nome da tag é neutralizado.

Em vez de ficar esperando (build, cota, horário), o orquestrador agenda `despertar --em <hora> --nota "..."` e encerra o turno. O despertador vencido espera se o terminal estiver ocupado ou se o dono estiver digitando, e não reabre um orquestrador que o dono fechou.

## Vigia da esteira

O portal olha cada projeto a cada 2 min, sem modelo e sem cota (`hub/lib/vigia.mjs`). Cada achado age até 3 vezes com espera crescente (2, 5 e 15 min) e depois só avisa, de novo a cada 4 h. Com o dono presente e sem autonomia, só avisa. Estúdio de versão antiga também só recebe aviso.

| Código | Situação | Ação |
|---|---|---|
| V1 | projeto marcado como ligado e Estúdio fora do ar | religa |
| V2 | orquestrador fechado com trabalho autorizado | inicia e manda o resumo |
| V3 | trabalho autorizado, nenhum estágio vivo, orquestrador parado há 10 min | acorda com o resumo |
| V4 | algo espera o dono há 15 min (navegador, demanda bloqueada ou esgotada, intent ou SPEC por aprovar, entrega pendente, pergunta) | avisa |
| V5 | modo ausente esgotou as 6 acordadas | avisa |
| V6 | o portal subiu e havia projetos ligados | religa todos |
| V7 | o hub está pausado pelos freios (`pausa.json`: limite do dia, 3 demandas seguidas bloqueadas, verify da base) | avisa na hora; de novo a cada 4 h ou quando muda o motivo |

Parada geral (`parada.json`): no dreno o vigia religa, porque é o Estúdio que termina o trabalho em andamento e para na hora certa; V2 (iniciar) e V3 (acordar) só agem por demanda em andamento que precisa do orquestrador para terminar (`rodando` sem estágio vivo ou `aguardando_aprovacao`): demanda nova, bloqueada ou esgotada seria começar trabalho, que o dreno recusa; parada imediata, já feita ou ilegível como objeto: não religa nem age (`paradaBloqueiaReligar`).

Orquestrador fechado pelo dono: o botão Parar do card, `/exit` ou `/quit` digitados (ou `/exi` e `/qui` confirmados no menu), Ctrl+C duas vezes ou Ctrl+D, com o Claude fechando em até 30 s. O vigia não o reabre até o dono abrir de novo ou ligar o modo ausente. `/exit` puxado do histórico (seta para cima) não é reconhecido, porque o histórico tem mensagens que o Estúdio não vê; esse fechamento conta como queda e, com autorização, o vigia reabre. Para parar de vez, use o botão Parar.

Em `~/.agy-sdlc`: `ligados.json` (`ligado`, `ocioso` ou `pausado`; quem o dono para no portal sai da lista), `vigia.json` (tempos), `vigia-memoria.json`, `vigia.jsonl` (achados, ações e avisos) e `avisos.json` (600: chave VAPID, aparelhos, webhook).

Aviso (contrato fixo, push e webhook): `{ "v": 1, "id", "projeto", "titulo", "texto", "gravidade": "info" | "atencao" | "erro", "url", "quando" }`. Segredo mascarado; a `url` nunca leva token.

## Eventos (`eventos.jsonl` do run)

`{ "t": "ISO", "tipo": "inicio" | "passo" | "texto" | "permissao" | "cutucada" | "relancado" | "fim" | "erro" | "entrega" | "entrega_canal", ... }`
- `passo`: `{ ferramenta, titulo, status }` (de `tool_call` / `tool_call_update`)
- `texto`: `{ trecho }` (agrupado do `agent_message_chunk`)
- `permissao`: `{ ferramenta, alvo, decisao: "permitir" | "negar", regra }`
- `entrega`: `{ via: "canal" | "resposta" | "arquivo", motor: "agy" | "opencode" | "claude" | "codex" }` (a TUI inclui `modo: "tui"`)
- `ponte`: `{ sessionId }` — o `SessionStart` da ponte de hooks respondeu (TUI de Claude Code e Codex)
- `entrega_canal`: `{ ferramenta, n?, ok, motivo? }`, tentativa de chamada de uma ferramenta do canal
