# Contrato do agy-sdlc

Fonte única dos formatos que ligam as peças: o orquestrador (Claude), o hub (Node), os agy e o painel. Se mudar aqui, muda no código e nos testes.

## Papéis

| Papel | Quem | Persona agy | Onde trabalha | Escreve |
|---|---|---|---|---|
| orquestrador | Claude | — | checkout principal (só `specs/`, `intent/`, `docs/` de plano) | intent, SPEC, tarefas, aprovação |
| dev | agy | `sdlc-dev` | `.agy-sdlc/wt/<slug>/dev-<n>` (branch `feat/<slug>--dev-<n>`) | código + testes da sua tarefa, `resultado.json` |
| reviewer | agy | `sdlc-reviewer` | `.agy-sdlc/wt/<slug>/integracao` (branch `feat/<slug>`), só leitura | `resultado.json`. No enxame, um agente `reviewer-<lente>` por lente, no mesmo papel |
| tester | agy | `sdlc-tester` + MCP playwright (`--caps devtools`) | mesma integração, app rodando | `resultado.json`; vídeo (`.webm`) e `trace.zip` em `runs/e2e-N/tester/playwright-mcp/`, abertos pelo card do tester no Estúdio (aba Resultado) |
| document | agy | `sdlc-document` | mesma integração | `docs/progress.md`, `docs/decisions.md`, `docs/bugs.md`, `resultado.json` |

O hub, e não os agentes, faz: worktrees, commits, merges, verify, subir o app e o cronograma.

## Arquivos de uma demanda

```
specs/<slug>/
  SPEC.md              orquestrador: contrato, donos, critérios A1..An, verify
  tarefas/dev-<n>.md   orquestrador: uma tarefa por dev (arquivos que ele pode tocar)
  orientacao.md        orquestrador (opcional): instrução extra para a próxima tentativa
  pipeline.json        hub (único escritor)
  sugestoes.json       hub: sugestões da revisão que não bloqueiam (fora de commit automático)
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
  "mcp": { "tester": ["playwright"], "dev": [], "reviewer": [], "document": [] },
  "rede_permitida": ["127.0.0.1", "localhost"],
  "modelos": { "padrao": "gemini-4-hydrogen-medium", "dev": null, "reviewer": null, "tester": null, "document": null, "reservas": ["gemini-4-hydrogen-high", "gemini-3.8-flash-high"] },
  "esforco": { "padrao": null, "reviewer": "high" },
  "licoes": { "ativo": true, "max": 20 },
  "revisao": { "cruzada": true, "enxame": "auto", "lentes": ["arquitetura", "testes", "seguranca"], "limite_linhas": 400, "limite_arquivos": 15 }
}
```

`modelos`: o hub fixa o modelo de cada sessão com `session/set_model`. Sem isso, o ACP usa o padrão dele, que muda sozinho e às vezes responde `NOT_FOUND (code 404)`. Papel `null` usa o `padrao`. Em erro de API, o hub troca para a próxima reserva antes de esperar e tentar de novo. IDs válidos aparecem no `session/new` (`models.availableModels`) ou em `agy models`. No modo TUI (cards do Estúdio), o hub abre cada sessão com `--model` do papel; como o modelo vai explícito em cada sessão, mudar o padrão global do agy (por exemplo com `/model`) não altera os papéis do time.

`esforco`: nível de raciocínio por papel, para os dois motores.
- Valores: `none|minimal|low|medium|high|xhigh|max`, ou `null`. Papel sem valor usa o `padrao`; sem nenhum, cada modelo usa o seu (no agy, o nível que já vem no fim do id).
- Cada modelo aceita um conjunto de níveis. O hub usa o mais próximo do pedido e, no empate, o menor (`medium` num modelo com `low|high|max` vira `low`), e grava o evento `esforco-ajustado`. A sessão nunca falha por esforço.
- **agy, ACP:** o nível entra no id (`gemini-4-hydrogen` + `high` → `session/set_model gemini-4-hydrogen-high`), conferido contra `models.availableModels`. As reservas também recebem o nível.
- **agy, TUI:** `--model <base> --effort <nível>`. O agy recusa um id com sufixo junto de `--effort`.
- **OpenCode, ACP:** depois do `set_model`, `session/set_config_option { configId: "effort" }` com um dos níveis que a opção `effort` oferece para aquele modelo. Modelo sem a opção roda sem esforço.
- A sessão grava `sessao.json → esforco` (o aplicado) e o evento `{ tipo: "esforco", pedido, aplicado, niveis }`.

`estudio.esforco_orq` (opcional): esforço do orquestrador (`low|medium|high|xhigh|max`). O Estúdio abre o Claude Code com `--effort <nível>`. Sem ele, vale o `effortLevel` do `~/.claude/settings.json` ou o `CLAUDE_CODE_EFFORT_LEVEL` do perfil.

`licoes`: regras gerais do projeto aprendidas na revisão (`.agy-sdlc/licoes.json`, local, fora do git; versionado é ignorado). Entram como notas no prompt do dev, do reviewer e do tester das demandas iniciadas depois, no máximo `max`. `ativo: false` não coleta nem usa. Demanda que veio de gatilho externo não ensina.

`revisao`: revisão cruzada e enxame.
- `cruzada`: sem `motores.reviewer` definido, o reviewer roda num motor instalado, fora da pausa de cota e diferente do que construiu (a última sessão de build de cada dev). `motores.reviewer` definido vence. Se o motor escolhido falhar, a revisão é refeita no de sempre. Se quem revisou acabou sendo o mesmo motor do build, o evento `revisao_mesmo_motor` vai para o `.agy-sdlc/eventos.jsonl` e para o card.
- `enxame`: `sempre`, `nunca` ou `auto` (passa de `limite_linhas` ou de `limite_arquivos`, sem contar a SPEC, o intent e os lockfiles). Além do `reviewer` (conformidade), roda em paralelo um `reviewer-<lente>` para cada item de `lentes`: `arquitetura`, `testes`, `seguranca`, `desempenho`. No motor automático, as lentes alternam os motores disponíveis.
- O hub une os gaps e tira os duplicados (mesmo dono e mesma evidência, ou mesmo texto no mesmo arquivo). Uma lente com gap reprova tudo. Lente sem resultado repete como infra; esgotou, a revisão é erro de infraestrutura.
- As sugestões vão, mascaradas, para `specs/<slug>/sugestoes.json`. No Estúdio, cada uma pode virar intent em rascunho, marcado `Sugestão:`. Só leva `Origem:` (texto de fora) se a demanda revisada veio de gatilho externo ou se o arquivo está versionado.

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

`verify.cmd` vazio = sem verify (o hub registra como `sem_verify`, não como pass).

## `resultado.json` (escrito pelo agy no caminho que o prompt manda)

Comum: `{ "papel": "...", "status": "ok" | "bloqueado", "resumo": "...", "bloqueio": "motivo, se bloqueado" }`

- dev: `+ { "arquivos": ["caminho relativo"], "testes": { "comando": "...", "passou": true, "saida": "últimas linhas" } }`
- reviewer: `+ { "veredito": "aprovado" | "reprovado", "itens": [{ "id": "A1", "status": "ok" | "falha", "evidencia": "arquivo:linha" }], "gaps": [{ "dono": "dev-1", "descricao": "...", "evidencia": "arquivo:linha" }], "licoes": ["..."] }`
- reviewer de lente: `+ { "lente": "seguranca", "veredito": "aprovado" | "reprovado", "gaps": [...], "sugestoes": [{ "texto": "...", "evidencia": "arquivo:linha" }] }` (até 5 sugestões; não bloqueiam)
- tester: `+ { "veredito": "aprovado" | "reprovado", "placar": "11/11", "criterios": [{ "id": "A1", "status": "ok" | "falha", "observado": "..." }], "gaps": [{ "dono": "dev-1", "descricao": "...", "passos": "..." }], "console_erros": [], "licoes": ["..."] }`
- document: `+ { "arquivos": ["docs/progress.md", "..."] }`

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

Transições:
- `pass` → próximo estágio. Depois de `document`, vai para `aprovar` (estado `aguardando_aprovacao`).
- `fail` em `review` ou `e2e` → `build` com `tentativa_build + 1`. Os gaps vão para o prompt dos devs donos.
- `fail` em `build` (verify vermelho, conflito) → `build` de novo, contando tentativa.
- Agente que termina sem `resultado.json` válido, cai além do teto, trava ou nem abre é **infra, não código**: o hub repete o mesmo agente numa pasta de run nova (`e2e-1b`, `e2e-1c`…) até `max_repeticoes_infra` vezes (padrão 2), sem voltar ao build e sem contar tentativa. Cada repetição vira evento `infra` em `.agy-sdlc/eventos.jsonl` e alerta `infra_repeticao`. Esgotou → `erro` com motivo `infra: …` e alerta `infra_esgotado`.
- `tentativa_build > max_tentativas_build` → `esgotado`.
- Gaps iguais em duas reprovações seguidas → `bloqueado` (thrash).
- `erro` (infra: agy caiu além do teto, timeout do verify, cota) **não** conta tentativa → `bloqueado` com motivo.
- `aprovar`: o orquestrador chama `approve` (→ `concluido`) ou `reject --gaps` (→ `build`, conta tentativa).

## CLI do hub (`node plugin/hub/agy-hub.mjs <cmd>`)

Toda saída é uma linha JSON. Código de saída 0 = comando rodou (veja `ok`/`resultado` no JSON), 1 = erro de uso ou infra.

| Comando | Faz |
|---|---|
| `doctor [--fix]` | confere agy, login, node/npx, agent-desktop, plugin agy-sdlc no `~/.gemini/config/plugins` |
| `init <slug> [--adw feature\|hotfix]` | valida SPEC e tarefas, cria `feat/<slug>` a partir do `pr_base`, worktree de integração, `pipeline.json` |
| `stage <slug>` | roda o estágio atual inteiro e aplica a transição; devolve `{ estagio, resultado, motivo, proximo, run }` |
| `approve <slug> --rubrica <arq>` | fecha `aprovar` com pass |
| `reject <slug> --gaps <arq.json>` | `aprovar` → `build` com gaps do orquestrador. Arquivo: lista `[{ dono, descricao }]`, ou `{ "gaps": [...], "licoes": ["..."] }` para também ensinar |
| `status [slug]` | estado de uma ou de todas as demandas |
| `painel [--port 4700]` | painel ao vivo |
| `cronograma` | regera `docs/cronograma.md` |
| `retomar <slug> [--mais-tentativas N] --motivo "..."` | tira a demanda de `bloqueado`/`esgotado` e volta a rodar |
| `controle <slug> <agente> tela\|mensagem\|cutucar\|relancar [--texto "..."]` | age num agente no meio do estágio: ver a tela/eventos, mandar orientação, cutucar ou relançar a sessão |
| `parar <slug> --motivo "..."` | encerra o estágio em andamento (hub e agentes) e deixa a demanda `bloqueado`, para corrigir e `retomar` |
| `alertas [slug] [--desde ISO] [--n 20]` | lista os alertas do time |
| `entregar <slug> [--confirmado]` | merge na base depois dos gates (ver "Modo ausente" no README). Commit novo depois da revisão barra e devolve a demanda ao `review` |
| `ausente` / `presente` | liga/desliga o modo ausente |
| `autonomia [--status\|--parar --motivo\|--modo plano\|manual]` | autonomia do plano: SPEC aprovada autoriza estágios, entrega na base (nunca main/master) e a próxima SPEC aprovada, sem perguntar |
| `despertar --em +20m\|17:15 --nota "..."` / `--listar` / `--cancelar <id>` | agenda uma nota para o orquestrador; o Estúdio o acorda na hora (até 20 pendentes, até 7 dias, `.agy-sdlc/despertadores.json`) |
| `aviso --testar` | manda um aviso de teste aos aparelhos inscritos e ao webhook |
| `limpar <slug> [--forcar]` | remove os worktrees da demanda com segurança |

## Alertas do time

Todo evento que pede decisão do orquestrador vira um alerta: vai para `.agy-sdlc/alertas.jsonl`, para o `eventos.jsonl` do run (`tipo: alerta`) e, na hora, para o terminal do card Orquestrador (o Estúdio junta os que chegam em 3 s numa mensagem só). Se o orquestrador estiver parado esperando o estágio, a mensagem o acorda; no modo ausente, o Estúdio abre o orquestrador se ele estiver fechado. Alertas `info` só ficam no registro.

| Código | Nível | Quando | O que o orquestrador faz |
|---|---|---|---|
| `bloqueado` | atenção | o agente gravou `resultado.json` com `status: bloqueado` | lê o motivo; ambiente (permissão, dependência, porta) → corrige e, se o estágio ainda roda, `parar` + `retomar`; tarefa → `orientacao.md` ou `controle … mensagem` |
| `sandbox` | atenção | um comando do agente falhou com EPERM / acesso negado | é ambiente, não código: corrige permissão ou preparo do worktree e relança o agente |
| `pergunta` | atenção | a TUI está parada numa pergunta do agy há mais de 1 min | `controle … tela`, responde (mensagem) ou `relancar` |
| `permissao` | atenção | 3 pedidos negados pela política (modo ACP) | `controle … mensagem` dizendo o que ele pode usar |
| `travado` | atenção | sem progresso depois das cutucadas do watchdog | `controle … tela`; `relancar` ou `parar` |
| `sem_resultado` | info | terminou sem `resultado.json` válido mesmo cobrado | só acompanha: o hub repete o agente (infra) |
| `infra_repeticao` | info | o hub está repetindo o agente numa sessão nova | só acompanha |
| `infra_esgotado` | erro | falhou por infra em todas as repetições | vê log e tela no run, corrige o ambiente (navegador, dependência, porta) e `retomar`; a tentativa de build não foi gasta |
| `caiu_teto` | erro | a sessão caiu mais vezes que o teto de relançamentos | vê o log do agy no run; `retomar` depois do estágio, ou `parar` |
| `api` | erro | a API do modelo falhou mesmo com as tentativas | espera e retoma, ou troca `modelos.<papel>` no `team.json` |
| `nao_abriu` | erro | a sessão do agy nem abriu | `doctor`; vê o log do agy no run |
| `entrega_volta` | erro | a entrega achou código não revisado pela terceira vez | acha a causa (hook, commit à mão, processo), corrige e `retomar` |
| `preparo` | erro | o `preparar` do worktree falhou | corrige o comando no `team.json` e retoma |
| `tempo` | erro | passou do tempo máximo do papel | decide entre relançar e dividir a tarefa |
| `caiu` | info | a sessão caiu e o hub relançou sozinho | só acompanha |
| `modo_acp` | info | o Estúdio não respondeu e o agente rodou sem tela | só acompanha |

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

Orquestrador fechado pelo dono: o botão Parar do card, `/exit` ou `/quit` digitados (ou `/exi` e `/qui` confirmados no menu), Ctrl+C duas vezes ou Ctrl+D, com o Claude fechando em até 30 s. O vigia não o reabre até o dono abrir de novo ou ligar o modo ausente. `/exit` puxado do histórico (seta para cima) não é reconhecido, porque o histórico tem mensagens que o Estúdio não vê; esse fechamento conta como queda e, com autorização, o vigia reabre. Para parar de vez, use o botão Parar.

Em `~/.agy-sdlc`: `ligados.json` (`ligado`, `ocioso` ou `pausado`; quem o dono para no portal sai da lista), `vigia.json` (tempos), `vigia-memoria.json`, `vigia.jsonl` (achados, ações e avisos) e `avisos.json` (600: chave VAPID, aparelhos, webhook).

Aviso (contrato fixo, push e webhook): `{ "v": 1, "id", "projeto", "titulo", "texto", "gravidade": "info" | "atencao" | "erro", "url", "quando" }`. Segredo mascarado; a `url` nunca leva token.

## Eventos (`eventos.jsonl` do run)

`{ "t": "ISO", "tipo": "inicio" | "passo" | "texto" | "permissao" | "cutucada" | "relancado" | "fim" | "erro", ... }`
- `passo`: `{ ferramenta, titulo, status }` (de `tool_call` / `tool_call_update`)
- `texto`: `{ trecho }` (agrupado do `agent_message_chunk`)
- `permissao`: `{ ferramenta, alvo, decisao: "permitir" | "negar", regra }`
