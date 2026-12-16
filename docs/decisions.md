# Decisões (ADR)

Uma entrada por decisão técnica relevante: contexto, decisão, consequência. Escritas pelo agy-document.

## ADR — planf3 embutida no plugin agy-sdlc (2026-12-05)

**Contexto:** o plano de engenharia precisava de uma skill de planejamento disponível ao time sem depender de cópia manual para `~/.claude/skills`.

**Decisão:** a planf3 do agy-sdlc vive em `plugin/skills/planf3/` (SKILL.md, workflows, scripts, LICENSE e README com crédito a `disler/planf3`, MIT). O doctor não usa a cópia solta em `~/.claude/skills/planf3`; se ela existir, apenas avisa.

**Consequência:** a skill acompanha o plugin (`agy-sdlc:planf3`) e não é vendorizada no Claude nem copiada avulsa. `plugin/commands/plan.md` e a persona do orquestrador apontam para `agy-sdlc:planf3`.

## ADR — mattpocock-skills como plugin externo obrigatório, instalado pelo doctor (2026-12-05)

**Contexto:** o time depende das skills do Matt Pocock (grilling, diagnosing-bugs, code-review etc.), mas a SPEC proíbe vendorizá-las no Claude.

**Decisão:** `conferirSkills` consulta `claude plugin list --json` e exige `mattpocock-skills@claude-plugins-official` habilitado; com `fix` roda `claude plugin install mattpocock-skills@claude-plugins-official` uma vez e confere de novo. `doctor` agrega esses itens antes do `ok` e sai com exit 1 quando falta.

**Consequência:** o plugin oficial do Claude permanece a fonte das skills; sem ele o `doctor` falha, e `doctor --fix`/`/setup` recupera. Não reinstala quando já está habilitado.

## ADR — adopt prepara docs/planos, docs/adr e docs/agents de forma idempotente (2026-12-05)

**Contexto:** as skills de planejamento e domínio esperam esses diretórios, mas o adopt precisa ser seguro ao rodar mais de uma vez e não pode sujar projeto em andamento.

**Decisão:** `prepararDocsAgentes` cria `docs/planos/.gitkeep`, `docs/adr/.gitkeep` e `docs/agents/{issue-tracker,domain}.md` só quando ausentes e põe um único bloco `## Agent skills` no `CLAUDE.md` ou, na falta dele, no `AGENTS.md`. Com `--ignorar-local` cria só os `docs/agents/*.md`, soma `/docs/agents/` ao `.git/info/exclude` e não toca no arquivo de instruções.

**Consequência:** rodar `adopt` duas vezes não duplica o bloco. No projeto em andamento o `git status --porcelain` continua vazio; por o `info/exclude` valer para todos os worktrees, os `docs/*.md` versionados não são ocultados.

## ADR — imagens de plano desabilitadas por padrão (2026-12-05)

**Contexto:** gerar imagens exige `uv` e `OPENAI_API_KEY` e chamada paga; a maioria dos planos não precisa.

**Decisão:** `team.json` ganha `planos.imagens` com padrão `false` (ausente = `false`). Com `false` os slots de imagem ficam comentados e o workflow de imagem não roda; com `true`, o doctor mostra os itens opcionais `uv` e `OPENAI_API_KEY`.

**Consequência:** a geração é opt-in por time; sem a chave o plano sai sem diagramas e diz isso numa linha.

## ADR — entrega do resultado por ferramenta MCP do hub, não por arquivo fora da pasta (2026-12-07)

**Contexto:** gravar `resultado.json` fora da pasta do agente era barrado por regra de projeto, hook, sandbox ou `.gitignore`, e o erro não voltava ao agente para correção no mesmo turno.

**Decisão:** o agente entrega chamando `entregar_resultado` de um servidor MCP do hub (`batuta`), validado e gravado pelo hub na hora, com o erro devolvido ao próprio agente; `reportar_bloqueio` cobre o caso bloqueado. Sem a ferramenta, o prompt manda terminar com o JSON num bloco ```json```.

**Consequência:** a validação e a gravação passam a ser do hub (`canal.mjs`), o caminho do arquivo sai dos prompts (`prompts.mjs`) e a entrega deixa de depender de permissão de escrita fora do cwd.

## ADR — sessão do canal por env, com registro por cwd na TUI e cadastro global do batuta no agy (2026-12-07)

**Contexto:** o ACP passa a sessão pela env do servidor; a TUI não tem env por sessão, e o `--settings` do agy recusa `mcpServers` ("unknown setting").

**Decisão:** `sessaoDoCanal` resolve primeiro pelas quatro env `BATUTA_*` e, sem elas, pelo registro do cwd (uma sessão → ela; nenhuma ou várias → erro). Na TUI o `batuta` é cadastrado no agy com `agy mcp add` (cadastro global) e a sessão é registrada por cwd com `sha256(norm(cwd))`.

**Consequência:** uma sessão por cwd; o servidor global sobe com `cwd` = pasta da sessão. Sessão ambígua no cwd é recusada, mandando entregar pelo bloco json.

## ADR — ordem de leitura do resultado: canal, resposta, arquivo (2026-12-07)

**Contexto:** três vias de entrega coexistem durante a transição (canal MCP, bloco json na resposta, arquivo gravado pelo agente).

**Decisão:** `entregaDoRun` tenta (1) `entrega-canal.json` com token igual e válido → via `canal`; (2) `resultadoDaResposta(texto)` → via `resposta`; (3) `validarResultado(runDir/resultado.json)` → via `arquivo`; senão devolve o motivo de (3). O evento `entrega` registra a via.

**Consequência:** o canal tem precedência e a entrega pela resposta funciona quando a ferramenta não existe; `resultado_pela_resposta` continua apenas na via `resposta`.

## ADR — plano.html é a fonte única da SPEC e das tarefas (2026-12-07)

**Contexto:** a SPEC era markdown que ninguém marcava, e o status de aprovação podia ser editado à mão.

**Decisão:** `agy-hub plano gerar <slug>` deriva `specs/<slug>/SPEC.md` e `specs/<slug>/tarefas/dev-N.md` de `docs/planos/<slug>/plano.html`; `Status:` sai do `data-status` das fases; a aprovação altera o plano (`data-status="approved"`), nunca a SPEC gerada; cada arquivo gerado começa com `<!-- gerado de docs/planos/<slug>/plano.html em <hash>; não edite -->`. `init` e `stage` recusam plano com hash diferente do cabeçalho, mandando rodar `plano gerar`.

**Consequência:** SPEC e tarefas passam a ser artefatos derivados; edição manual é sobrescrita na próxima geração.

## ADR — hash do plano ignora marcas de status e evidência (2026-12-07)

**Contexto:** marcar caixas e preencher evidência não pode invalidar a geração já feita.

**Decisão:** `hashDoPlano` é os 12 primeiros caracteres do sha256 do HTML com o conteúdo de `code.status` e de `span.evid` esvaziado.

**Consequência:** trocar `[]` por `[x]` ou preencher evidência não muda o hash; mudar qualquer texto do plano muda.

## ADR — evidência do plano é por item (2026-12-07)

**Contexto:** definir onde fica o `span.evid` no HTML do plano.

**Decisão:** cada `<li data-id>` traz o próprio `<span class="evid" data-run="">` dentro dele, logo depois de `code.status`; não há evidência no nível da fase. `lerPlano` lê no item e `pendenciasDoPlano` exige `[x]` mais evidência.

**Consequência:** modelos e fixtures seguem esse formato, e o `approve` só passa quando cada item tem sua própria evidência.

## ADR — status lido só de `code.status` (2026-12-07)

**Contexto:** o leitor de atributos do plano é restrito (C2).

**Decisão:** o status vem exclusivamente de `<code class="status">`; outra tag com `class="status"` (ex.: `<em class="status">`) é ignorada.

**Consequência:** marcação fora do contrato não é aceita como caixa válida pelo gate.

## ADR — plano.html nos sempre protegidos; negação no `decidir` fica para a F5b (2026-12-07)

**Contexto:** A9 foi corrigido na SPEC; `policy.mjs` pertence à F3, que está em voo.

**Decisão:** `SEMPRE_PROTEGIDOS` ganha `docs/planos/**/plano.html`, então a entrega que toca o plano espera o dono. A negação de escrita no `decidir` entra na `etapa3-f5b-marcas`, sem tocar `policy.mjs` nesta demanda.

**Consequência:** a F5a protege a entrega sem editar o arquivo de política da F3.

## ADR — `plano caminho` preservado e `gerar` ao lado (2026-12-07)

**Contexto:** `agy-hub plano caminho <slug>` já existia desde a F0 e é consumido por testes.

**Decisão:** mantém `plano caminho <slug>` como está e acrescenta `plano gerar <slug>`; ação desconhecida responde `use: plano caminho|gerar <slug>`.

**Consequência:** o teste de ação desconhecida em `tests/skills.test.mjs` foi ajustado só nessa asserção; o comportamento de `caminho` não mudou.

## ADR — gate do approve pelo plano; `--rubrica` opcional com plano (2026-12-07)

**Contexto:** o `approve` aceitava qualquer arquivo em `--rubrica` e não conferia o plano.

**Decisão:** com plano, `approve` exige todo item `[x]` com evidência e falha com `plano com caixas abertas: <ids>`; `--rubrica` passa a ser opcional e, se vier, vira `nota_aprovacao`. Demanda sem plano mantém `--rubrica` obrigatória.

**Consequência:** o gate passa a vir do plano; a rubrica deixa de ser a única prova de aprovação.
## ADR — refazer só sem convergência e nunca antes da última revisão aprovada (2026-12-07)

**Contexto:** `refazer_apos` disparava numa re-review que convergia (10 → 2 gaps) e voltava ao `commit_inicial`, apagando trabalho aprovado e o merge da base feito depois.

**Decisão:** `reprovacoesSeguidas` conta a sequência final só de falhas não-ambientais em que `gaps_n` não diminui; `alvoDoRefazer` volta ao `commit_revisado` da revisão aprovada mais recente (ou `commit_inicial`) e `refazerIntegracao` junta `baseDoDiff` após o reset. Lógica em `convergencia.mjs`; `stages.mjs` só chama.

**Consequência:** checklist que encolhe não refaz; refazer preserva o trabalho aprovado e a base atual; conflito no merge vira `erro` com motivo.

## ADR — review, diff e document contra `origin/<base>` quando há remoto (2026-12-07)

**Contexto:** o review comparava com a base local, que o `entregar` via GitHub não atualizava, e acusava como fora de escopo o que já estava na base.

**Decisão:** `baseDoDiff(wt, base)` faz fetch tolerado de `origin` e devolve `origin/<base>` se o ref existir, senão `base`; é usado no `desde` do review, em `protegidosDaBranch`, `tamanhoDoDiff` e no `base` passado ao reviewer, às lentes e ao document.

**Consequência:** o review compara com a base remota atualizada; sem remoto cai na base local.

## ADR — contador de ambiente só em `fail`/`erro` e e2e só-ambiente repete o estágio (2026-12-07)

**Contexto:** negação da política contava em estágio que passou e o e2e reprovado só por ambiente voltava ao build.

**Decisão:** `ehAmbiente` só vale em `fail`/`erro`; `pass` zera `tentativas_ambiente`; `transicionar` grava `gaps_n` e, com `so_ambiente` no e2e, mantém `estagio: 'e2e'` e `estado: 'rodando'` sem gastar `tentativa_build`. O tester ganha `<runDir>/tmp` liberado por `escrita` e o critério `nao_executado`.

**Consequência:** estágio que passa não bloqueia; e2e barrado por ambiente se repete no e2e.

## ADR — entrega pelo GitHub traduz credencial e atualiza a base local (2026-12-07)

**Contexto:** falta de credencial devolvia o erro cru do git, e a base local ficava atrás de `origin/<base>` após o merge no GitHub.

**Decisão:** `traduzirErroGit` converte erros de autenticação na instrução `gh auth setup-git`; depois do merge, `atualizarBaseLocal` faz `merge --ff-only` na base aberta em worktree limpo ou `fetch <base>:<base>` sem worktree; falha vira `aviso_base` sem derrubar a entrega.

**Consequência:** erro de credencial vira instrução acionável; a entrega segue ok mesmo com base suja, com aviso.

## ADR — Entregar como dono sem `confirm()`, com eventos (2026-12-07)

**Contexto:** o botão mostrava diálogo do navegador e não exibia o resultado.

**Decisão:** confirmação em dois cliques (com prazo de 10 s), botão desabilitado enquanto roda e resultado na área de aviso; a rota grava `entrega_dono_pedido` e `entrega_dono_resultado` em `eventos.jsonl`; textos em pt, en e es.

**Consequência:** entrega sem `confirm()`; pedido e resultado ficam registrados.
## ADR — remoção item a item sem âncora em handle, com criação de link negada (2026-12-07)

**Contexto:** fechar a janela TOCTOU (`K6`) da remoção exigia impedir que uma pasta pai virasse link/junção entre a validação e o apagamento. A SPEC não exige remoção ancorada em handle e o Node não oferece essa primitiva no Windows.

**Decisão:** `removerArquivos` apaga de baixo para cima, item a item (`unlinkSync` para arquivo/link, `rmdirSync` para pasta vazia), sem `rmSync` recursivo. Imediatamente antes de cada operação, refaz `lstat` de cada componente do caminho desde o `cwd`, confere `realpathSync` do pai dentro do `cwd` com `dentro` de `util.mjs` e, se algo mudou, interrompe com `"caminho mudou durante a remoção"`. A política nega a criação de link (`mklink`, `ln -s`/`ln --symbolic`, `New-Item SymbolicLink/Junction/HardLink`, `cmd /c mklink`) a todos os papéis, com a regra `criar-link-proibido`.

**Consequência:** a janela residual entre a última checagem e a chamada do sistema é risco aceito pelo orquestrador; a política tira do dev o meio de criar os links que explorariam essa janela.

## ADR — TUI sem rede local por falta de hook de pré-comando no agy (2026-12-07)

**Contexto:** o agy não tem hook de pré-comando (mapeamento de 2026-12-07), então a TUI não tem onde aplicar a regra `rede-local`.

**Decisão:** `NEGAR_CMD` da TUI continua negando `curl`/`wget`/`Invoke-*`; a consulta à rede local na TUI fica para o `agy-hub saude` (F2b). `remover_arquivos` funciona na TUI pelo `mcp(batuta/*)` já liberado no allow.

**Consequência:** na TUI, `curl`/`wget` seguem negados mesmo dentro do worktree; a liberação de rede local vale só no ACP.

## ADR — Antigravity como orquestrador: a trava é a lista estática de ferramentas do agy (2026-12-16)

**Contexto:** o dono quer o Antigravity como opção de orquestrador (E6-7), pelo caminho barato: sem shell e sem escrita, tudo pelas ferramentas MCP do canal batuta (W8). O agy não tem, para o hub, um hook de pré-ferramenta como a ponte de hooks do Claude Code e do Codex (a política por chamada, `politica-orq.mjs`, não roda no agy). A documentação do agy 1.5.32 descreve `PreToolUse` em `hooks.json` de plugin: não foi adotado aqui; fica como endurecimento futuro.

**Decisão:**
- A persona `sdlc-orquestrador` tem `tools: [read_file]` (lint no teste: nunca `run_command`, `write_file`, `edit_file`, `search_web` nem `manage_task`). A trava é essa lista, aplicada pelo próprio agy: ferramenta fora dela não existe para o modelo.
- A sessão roda num HOME do agy só do orquestrador (`hub/lib/orquestrador-agy.mjs`): sem os servidores MCP globais do dono (playwright, agent-desktop e afins seriam um shell por outro caminho), só o canal `batuta` com o token do Estúdio no `env` do servidor (arquivo privado, fora do repo), a persona e o login copiado.
- Quem decide o que é permitido continua sendo o hub: cada ferramenta MCP chama a CLI com a marca do orquestrador e o caminho de escrita é conferido por `violaLimite`.

**O que o smoke real prova** (`scripts/smoke-orquestrador-agy.mjs`, agy 1.5.32, fora da suíte): pedido por prompt, o agy não rodou shell (a), não escreveu arquivo direto (b) nem abriu shell por `manage_task` (e); gravou a SPEC pelo canal (c) e leu o procedimento com `read_file` (d). A conferência é pelo disco, não pela resposta do modelo. As ferramentas listadas pelo próprio agy: `read_file`, `call_mcp_tool`, `list_resources`, `read_resource`, `manage_task` e as do `batuta`.

**Riscos que ficam:**
- A trava é uma lista de ferramentas do agy, não uma política por chamada: se uma versão do agy passar a conceder shell ou escrita fora de `tools:`, nada no hub barra. O hub só barra o que passa pelo canal MCP.
- O agy concede por conta própria `manage_task`, `list_resources` e `read_resource` (não dá para tirá-las por `tools:`). `manage_task` só lista, encerra e responde a tarefas em segundo plano; não abre subagente nem shell.
- `--dangerously-skip-permissions` é usado para o orquestrador não parar a cada chamada MCP. Só é seguro porque a lista de ferramentas é estática; o smoke roda com a mesma flag.
- `read_file` lê qualquer arquivo que o usuário lê (inclusive o `mcp_config.json` do HOME do orquestrador, que tem o token dele próprio). O token é só do orquestrador deste projeto.

**Quando o agy mudar de versão:** o doctor compara `agy --version` com a versão do último smoke que passou (`~/.agy-sdlc/smoke-versoes.json`, chave `agy_orquestrador`) e avisa se mudou. Antes de usar o Antigravity como orquestrador na versão nova, rode `node scripts/smoke-orquestrador-agy.mjs` (um prompt real, gasta cota): se qualquer conferência falhar, o card agy do orquestrador não deve ser usado nessa versão.
