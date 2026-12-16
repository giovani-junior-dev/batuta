# Batuta

[English](README.md) · **Português**

Plugin do Claude Code em que **o Claude é o orquestrador autônomo** e **um time de agentes Antigravity CLI (`agy`, Gemini) executa** o SDLC com a conta Google do usuário.

```
Claude Code ─ plugin agy-sdlc (orquestrador, comandos, skills, hooks)
  └─ hub (Node, sem dependências) ─ `agy acp` por papel · política de permissão · watchdog · eventos · painel
       └─ agy acp --agent sdlc-dev | sdlc-reviewer | sdlc-tester (+ MCP playwright) | sdlc-document
```

## Guia rápido de uso

### 1. Uma vez por máquina
1. Instale o Antigravity CLI (`agy`) e faça login com a conta Google.
2. Instale o plugin:
   ```
   claude plugin marketplace add giovani-junior-dev/batuta
   claude plugin install agy-sdlc@agy-sdlc
   ```
3. Numa sessão do Claude Code, rode `/agy-sdlc:setup`. Ele confere e instala o resto: personas do lado agy, MCP do Playwright, status line do agy e agent-desktop.

Em servidor (VPS Linux, Estúdio pelo navegador atrás do Cloudflare Access): siga `docs/instalacao-vps.md`.

Vindo do plugin sdlc antigo: siga `docs/migracao-do-sdlc.md` (o que foi portado e como migrar um projeto).

### 2. Uma vez por projeto (novo ou já em andamento)
1. Abra o Claude Code na pasta do projeto, que precisa ser um repositório git. No PowerShell, caminho com espaço vai entre aspas: `cd "C:\...\Meus Projetos\projeto"`.
2. Rode `/agy-sdlc:adopt`. Primeiro ele simula e mostra o que detectou no projeto, com a evidência de cada escolha, e só pergunta a branch base. Depois grava `.agy-sdlc/team.json` com:
   - `pr_base`: a branch onde as entregas entram (por exemplo `dev`, ou a de integração; nunca a `main` no modo ausente);
   - `verify`: o comando que prova que o código está ok (testes, typecheck);
   - `run`: como subir o app para o e2e (comando, porta e URL de health).
3. Projeto já em andamento: ele detecta sozinho a branch de integração, se os worktrees precisam ficar fora do repo (`wt_dir`) e o preparo de cada worktree (`preparar`: dependências, `.env`, banco), e não mexe em nenhum arquivo versionado (`--ignorar-local`). Para só ver a proposta: `agy-hub adopt --simular`.
4. Feche e abra o Claude de novo, ou rode `/agy-sdlc:estudio`. O Estúdio sobe e você recebe o link.
5. Quer usar o OpenCode? No Estúdio, botão **Time**: escolha o motor de cada papel (por exemplo o reviewer no OpenCode) e, se quiser, o **motor reserva** para quando a cota do Gemini acabar. Antes, rode `agy-hub doctor` para conferir a instalação e o login do OpenCode (`opencode providers login`).

### 3. No dia a dia (projeto já adotado)
1. Abra o Claude Code na pasta do projeto. O Estúdio sobe sozinho e o link vem na primeira resposta.
2. No Estúdio, clique em "Start orchestrator" e peça a demanda em linguagem normal. O orquestrador escreve o intent e a SPEC, monta o time de agy e conduz até a aprovação.
3. Vai sair da tela? Ligue o "Away mode" na barra de topo. O time segue sozinho e faz o merge na base depois dos gates.
4. Na volta, desligue o "Away mode" ou rode `/agy-sdlc:presente` para ver o resumo do que foi feito.
5. Depois de uma queda (PC desligou, terminal fechou), abra o Claude na pasta de novo e clique em "Start orchestrator": a mesma conversa volta e continua de onde parou.

### 4. Atualizar o plugin
```
claude plugin marketplace update agy-sdlc
claude plugin update agy-sdlc@agy-sdlc
```
Depois, rode `/agy-sdlc:setup` numa sessão. As novidades de cada versão estão nas releases do GitHub e no `CHANGELOG.md`.

### Problemas comuns
- **"SessionStart hook failed … run-hook.cmd"** ao abrir o Claude: vem de outro plugin, não do agy-sdlc.
- **O link do Estúdio não veio:** rode `/agy-sdlc:estudio`. Na primeira sessão depois de instalar ou atualizar, ele instala as dependências do Estúdio (cerca de 1 min).
- **Limpar os worktrees de uma demanda entregue:** `agy-hub limpar <slug>`. Não apague as pastas à mão: elas podem ter links para o `node_modules` de outra pasta, e apagar o link à força pode apagar o destino.

## Comandos

Rode numa sessão do Claude Code dentro do projeto. No Estúdio, você também pode só pedir ao orquestrador em linguagem normal.

| Comando | O que faz | Quando | Argumentos |
|---|---|---|---|
| `/agy-sdlc:setup` | Confere e instala o agy e o login, Node, git, npx, agent-desktop, as personas dos agentes e o MCP do Playwright. | Antes do primeiro uso, depois de atualizar, quando o hub falhar. | nenhum |
| `/agy-sdlc:adopt` | Detecta verify, run (e2e), a branch base e o preparo de cada worktree. Cria `.agy-sdlc/team.json`, `intent/TEMPLATE.md` e `docs/`. Não mexe no seu código. | Uma vez por projeto. | `--base <branch>`; `--ignorar-local` para projeto em andamento (arquivos do plugin ignorados pelo `.git/info/exclude`) |
| `/agy-sdlc:intent` | Entrevista você e grava `intent/<slug>.md`. Você aprova. | Para começar uma demanda. | `<slug> [descrição]` |
| `/agy-sdlc:plan` | Grava `specs/<slug>/SPEC.md` e uma tarefa por dev. Você aprova. | Depois do intent aprovado. | `<slug>` |
| `/agy-sdlc:run` | Build em paralelo, review, e2e, documentação e aprovação; termina pedindo seu OK para push/PR. | Depois da SPEC aprovada. | `<slug>` |
| `/agy-sdlc:status` | Estágio, tentativa e bloqueios de cada demanda; com slug, o pipeline completo. | A qualquer momento. | `[slug]` |
| `/agy-sdlc:estudio` | Abre o Estúdio do projeto e entrega o link. Ele também sobe sozinho a cada sessão. | Quando o link não veio, ou para parar. | `--abrir` abre o navegador; `--parar` encerra o Estúdio inteiro (servidor, orquestrador, agentes, apps); `--atalho` cria atalho na Área de Trabalho do Windows; `--port N` |
| `/agy-sdlc:painel` | Painel ao vivo só de leitura: estágio, um cartão por agente e o cronograma. | Para acompanhar sem o Estúdio. | `--port 4700` |
| `/agy-sdlc:ausente` | Modo ausente: o orquestrador segue sem perguntar e faz merge na base depois de todos os gates, nunca na `main`. O mesmo que o botão "Away mode" do Estúdio. | Quando você sai da tela. | `--sem-merge`; `--permitir-main` |
| `/agy-sdlc:presente` | Desliga o modo ausente e resume o que o time fez. | Quando você volta. | nenhum |

### Encerrar um projeto sem deixar sessão aberta

1. `/agy-sdlc:presente`, se o modo ausente estiver ligado. Se não, o orquestrador volta a trabalhar sozinho na próxima vez que o Estúdio subir.
2. `/agy-sdlc:estudio --parar`, ou Parar no card do projeto no portal. Encerra o servidor, o Claude do orquestrador, os agentes e os apps. Rode numa sessão fora do Estúdio para ver a confirmação; de dentro do card do orquestrador também funciona, mas o card congela em "Running…", porque o comando encerra essa sessão junto. Feche a aba.
3. Abrir o Claude Code na pasta do projeto sobe o Estúdio de novo, na mesma conversa. Para só subir quando você pedir: `"estudio": { "auto": false }` no `.agy-sdlc/team.json`.

O portal também para um Estúdio ocioso há 60 minutos (sem página aberta, nada rodando ou aguardando aprovação, sem modo ausente). Para apagar os worktrees de uma demanda entregue: `agy-hub limpar <slug>`.

## Fluxo de uma demanda

`/agy-sdlc:intent` → `/agy-sdlc:plan` → `/agy-sdlc:run`

1. **intent** (Claude + dono): problema, resultado, fora do escopo. Gate: o dono aprova.
2. **plan** (Claude): `SPEC.md` com contrato exato, um dono por arquivo e critérios de aceite, mais `tarefas/dev-N.md`. Gate: o dono aprova.
3. **run** (autônomo). Nada sai sem revisão.
   - **build:** N devs agy em paralelo, um git worktree cada. O hub commita, roda o verify e integra em `feat/<slug>`.
   - **review:** o agy-reviewer confere a conformidade com a SPEC, com evidência arquivo:linha. Se reprova, só os devs donos refazem.
   - **e2e:** o hub sobe o app e o agy-tester executa os critérios pelo Playwright. Se reprova, volta ao build.
   - **document:** o agy-document atualiza `docs/progress.md`, `docs/decisions.md` e `docs/bugs.md`. O hub gera `docs/cronograma.md`.
   - **aprovar:** o Claude lê o diff, roda o verify, testa um caso a mais e aprova ou devolve.
   - **push/PR:** só com o OK do dono.

## Por que ACP e não TUI

O hub controla cada agy pelo modo servidor (`agy acp`, JSON-RPC por stdio), sem teclado nem foco de janela. Dá para rodar com você usando o PC.

O hub também:
- responde sozinho cada pedido de permissão, por papel e caminho (`plugin/hub/lib/policy.mjs`);
- cutuca a sessão que trava;
- relança e retoma a conversa (`session/load`) quando o processo cai;
- cobra o `resultado.json` quando ele falta.

Para assistir: `/agy-sdlc:painel` (http://127.0.0.1:4700). Para ver cada agy numa janela do terminal: skill `agy-assistir`.

## Modelo do orquestrador (Claude, GLM, DeepSeek, Qwen…)

O orquestrador é sempre o Claude Code; o que muda é o LLM por trás dele, por perfis de modelo (opcional).

- **Perfis:** lidos de `~/.claude-kit/profiles.json` (endpoint, modelos, variáveis extras) e as chaves de `~/.claude-kit/secrets.env` (`GLM_API_KEY`, `DEEPSEEK_API_KEY`…). Mudou um modelo no claude-kit, o Estúdio já usa. As chaves nunca vão ao navegador.
- **Iniciar:** com o orquestrador parado, o card mostra "Iniciar orquestrador" (o modelo atual) e "com GLM", "com DeepSeek", "com Claude"… Perfil sem chave aparece desabilitado.
- **Trocar:** o botão ■ no topo do card para o orquestrador (pede um segundo clique). Inicie com outro perfil e ele **continua a mesma conversa**. Para começar do zero, marque "começar uma conversa nova".
- **Claude original** sempre abre com o modelo explícito (`team.json` → `estudio.modelo_claude`, senão o `model` do `~/.claude/settings.json`): ao retomar uma conversa que rodou em outro perfil, o Claude Code reaproveitaria o modelo dele.
- **Ambiente limpo:** antes de cada início o Estúdio tira todas as variáveis `ANTHROPIC_*` herdadas; um perfil nunca vaza para outro.
- **Orquestrador reserva** (painel Time): quando a cota do Claude acaba (a mensagem de limite fica na tela com o Claude parado), o Estúdio reinicia o orquestrador no perfil escolhido, na mesma conversa, manda ele continuar e avisa na tela. No máximo uma troca a cada 30 min. Para voltar ao Claude depois, pare e clique "com Claude".
- O perfil e a reserva ficam em `.agy-sdlc/orquestrador.json`.

## Estúdio do time (`/agy-sdlc:estudio`)

É a porta de entrada: quem não tem afinidade com terminal opera tudo por ele.

**Como abrir:**
- **Sozinho:** ao abrir uma sessão do Claude num projeto adotado, o hook sobe o Estúdio do projeto, ou reaproveita o que já está no ar, e o Claude entrega o link na primeira resposta.
- **Atalho:** `estudio --atalho` cria um atalho na Área de Trabalho. O duplo clique abre o Estúdio no navegador, sem terminal.
- **Desligar:** `team.json` → `"estudio": { "auto": false }` desliga o início automático.

**O que tem nele** (porta livre a partir de `http://127.0.0.1:4710`):
- **Card do orquestrador:** um Claude Code de verdade, num terminal embutido (`node-pty` + xterm.js), rodando na pasta do projeto.
- **Cards dos agy:** o terminal de cada sessão (dev-N, reviewer, tester, document) e do hub, ao vivo a partir dos eventos ACP. Você arrasta os cards pela barra de título e o layout fica salvo.
- **Fios:** o caminho do pipeline. Ficam animados quando há mensagem em trânsito (tarefa, gaps de correção, diff, app no ar, aprovação).
- **Fábrica 3D:** o botão **Fluxo | Fábrica** troca os cards por um escritório virtual em 3D: o orquestrador é o mascote do Claude Code, os agentes são pessoas na mesa da etapa deles, com o estado na pose, a ação atual na placa e os últimos passos reais no monitor. Gire a cena com o botão direito do mouse, dois dedos ou as teclas Q/E/R/F. O dev espera na mesa o veredito da revisão e depois vai para a sala de jogos até a demanda sair. Só visualização; o 3D só é baixado por quem escolhe Fábrica.
- **Revisão cruzada e enxame:** o reviewer roda num motor diferente do que construiu e, em demandas grandes, lentes de arquitetura, testes e segurança revisam em paralelo (`team.json` → `revisao`).
- **Lições:** botão que lista as regras do projeto que o reviewer e o tester aprenderam e que entram no prompt das próximas demandas; dá para esquecer uma.
- **Freios:** painel com áreas protegidas (`team.json` → `protegidos`; entrega que toca nelas só sai com você), limites do dia (`limites`, 0 = sem limite), pausa e parada com dreno ("Terminar o que está em andamento e parar"). Só o dono libera: os hooks impedem o orquestrador de mexer nisso.
- **Visão e batedor:** `VISION.md` guarda objetivos e áreas protegidas do projeto, com editor no Estúdio. O **batedor** (`team.json` → `batedor`, desligado por padrão) lê o projeto e propõe trabalho como intents em rascunho; a conferência por amostragem manda parte das entregas automáticas para a sua caixa; e intent que não foi escrito por você só roda depois do seu **Aprovar**.
- **Passagem de bastão:** quando a tarefa recomeça em outra sessão (cota, troca de motor ou falha de infraestrutura), a sessão nova recebe o resumo do que a anterior fez: arquivos alterados, últimos passos e a última fala, com segredos mascarados.
- **Inspetor:** abas terminal, permissões, resultado.json e tarefa (prompt). Dele, você manda uma mensagem à sessão, que entra como orientação no próximo turno, ou cutuca e relança a sessão.
- **Barras laterais:** as duas recolhem.
- **Apps (MCP):** botão no topo com a tabela de cada servidor MCP em cada motor (Claude Code, agy, OpenCode). Adiciona (stdio ou http, com env/headers) e remove nos três de uma vez. Os valores de env e headers vão ao servidor e não voltam à página. **Verificar conexões** testa cada servidor no Claude e no OpenCode e mostra quem precisa de login OAuth, com o passo de cada motor (o token fica no motor). A coluna **Papéis do time** libera o servidor para dev, reviewer, tester ou document (`team.json → mcp`): o hub passa a definição na sessão do agente e a política de permissão segue valendo.
- **Navegador (só na VPS/Linux sem tela):** botão no topo que abre um Chrome do projeto com os logins salvos. O orquestrador opera pelo MCP `navegador` e você assiste ao vivo. Clique em **Assumir** para digitar senha ou 2FA e em **Devolver** para voltar a só ver. A tela ganha borda âmbar enquanto o orquestrador age, o histórico das ações dele fica ao lado, e ele pode pedir o controle (`agy-hub navegador --pedir "<motivo>"`): o Estúdio avisa e ele espera o Devolver. Instalação: `docs/instalacao-vps.md`, seção 1b.

As dependências (`node-pty`, `ws` e `xterm`) ficam só em `plugin/estudio`. O Estúdio instala sozinho na primeira vez; o `doctor --fix` também instala. O servidor só escuta em 127.0.0.1 e exige um token na URL, porque o terminal é um shell de verdade.

## Portal de projetos (`agy-hub portal`)

Um endereço para todos os projetos da máquina. Útil sobretudo na VPS, onde um link só fica atrás do Cloudflare Access.

- `node <plugin>/hub/agy-hub.mjs portal --detach` sobe o portal em `http://127.0.0.1:4700/?t=<token>`. O token do portal é próprio, fica em `~/.agy-sdlc/portal.json` e se mantém entre reinícios; `--novo-token` troca.
- `/` lista os projetos: se o Estúdio está no ar, a demanda mais recente e os botões **Abrir**, **Ligar** e **Parar**. Parar com uma demanda rodando pede confirmação, porque encerra o orquestrador e os agentes daquele projeto.
- `/<nome>/` abre o Estúdio do projeto. O portal encaminha a página, a API, o SSE e o terminal; o token do Estúdio continua valendo. Sem a barra final, redireciona.
- **Nome do projeto:** a pasta em minúsculas, sem acento (`Loja Online` → `loja-online`), ou `team.json → estudio.nome`.
- **Quais projetos aparecem:** todo projeto cujo Estúdio já subiu uma vez (registro em `~/.agy-sdlc/projetos.json`), mais as pastas de `AGY_SDLC_PROJETOS` (pastas-mãe separadas por vírgula, ex.: `/home/agy/projetos`).
- **Novo projeto** (botão no portal): nome e origem.
  - **GitHub:** o portal gera uma chave SSH só deste projeto e mostra a parte pública com o link de *Deploy keys* do repositório. Você cola, marca *Allow write access* e volta. Depois de **Já adicionei, continuar**, o portal lê as branches do repositório e você escolhe a base das demandas. Com `dev`/`develop` no remoto, a sugestão é integrar nela e commitar a adoção. Sem elas, num repositório com histórico, a sugestão é **Projeto em andamento**: adota na branch padrão com `--ignorar-local` e não commita nada (os arquivos do Batuta ficam só na máquina). Repositório vazio nasce com `main` e `dev`. Por fim, abre o Estúdio. Nenhum token do GitHub fica na máquina. Para partir de um repositório default, use antes "Use this template" no GitHub.
  - **Vazio:** repositório novo (`main` + `dev`), adotado e aberto.
  - A pasta é `<AGY_SDLC_PROJETOS>/<nome>` (padrão `~/projetos`). Pelo terminal: `agy-hub novo --nome <nome> --vazio`, ou `agy-hub novo --nome <nome> --continuar --base main --andamento` para um GitHub pendente.
- **De quem é a vez:** o card mostra "aguardando você" quando o orquestrador parou no prompt esperando resposta (OK de push/PR, pergunta, plano). No Estúdio, o botão roxo "Aguardando você" leva ao terminal dele. "Aguardando aprovação" no pipeline é o gate do orquestrador, não o seu.
- **Cota por projeto (Linux com systemd):** cada Estúdio roda na unidade `agy-projeto-<nome>` com teto de memória, CPU e processos (`team.json → estudio.limites { memoria: "16G", cpu: "600%", tarefas: 4096 }`). Parar encerra a unidade inteira. A cada 2 min, o portal encerra órfãos de projetos parados (`AGY_SDLC_ORFAOS=0` desliga).
- **Vigia:** a cada 2 min o portal confere cada projeto: religa o Estúdio que caiu (e os ligados depois de um reinício), acorda o orquestrador parado quando o modo ausente ou a autonomia permitem e avisa o que espera você há mais de 15 min. O card mostra o selo do vigia. Projeto parado por você fica parado.
- **Avisos:** **Ativar avisos neste aparelho** liga o Web Push no celular ou no computador; webhook opcional em `~/.agy-sdlc/avisos.json`. `agy-hub aviso --testar` confere. O aviso nunca leva token.
- **Caixa de entrada:** contador no topo com tudo o que espera você em todos os projetos, inclusive os desligados; **Visto** tira do contador e **Abrir** liga o Estúdio na demanda certa. O Estúdio mostra o mesmo painel, filtrado no projeto.
- **Ociosos:** o portal para o Estúdio de um projeto ocioso há 60 min (sem página aberta, sem demanda rodando ou aguardando aprovação, sem modo ausente, sem saída nos terminais). `AGY_SDLC_OCIOSO_MIN` muda o limite; `0` desliga. O projeto volta pelo Ligar, na mesma conversa.
- Porta do portal: `--port` ou `AGY_SDLC_PORTAL_PORTA`. O Estúdio aceita a origem do portal sozinho.

## Modo ausente (`/agy-sdlc:ausente` ou o botão "Away mode" do Estúdio)

Para quando você sai da tela. Enquanto estiver ligado:
- **O orquestrador não para com trabalho pendente.** Um hook de parada devolve a próxima ação, e ele segue. Se ficar 8 paradas seguidas sem progresso, desiste e registra o motivo.
- **Ele não pergunta.** O hook nega a pergunta e manda decidir pelo caminho seguro, registrando em `docs/decisions.md`.
- **Merge automático na base**, só por `agy-hub entregar <slug>`, que confere os gates: todos os estágios aprovados e revisão aprovada depois do último build. Com GitHub, faz PR e merge; sem remote, merge local. Nunca em `main`/`master`, salvo `--permitir-main`.
- **Depois de uma queda**, o card Orquestrador retoma a mesma sessão do Claude (id fixo por projeto) e o Estúdio manda ele continuar.

Na volta, `/agy-sdlc:presente` desliga e mostra o que foi feito. Só os cards do Estúdio são afetados; outras sessões do Claude no projeto seguem normais.

## Projetos já em andamento

O plugin entra num projeto que já existe sem mexer no código dele: só cria `.agy-sdlc/` e as entradas no `.gitignore`. Para projetos com ambiente (dependências, `.env`, banco), configure no `team.json`:
- `wt_dir`: worktrees do time fora do repo, quando o projeto varre tudo (`tsc`, `vitest`, `eslint`).
- `preparar`: o que cada worktree novo precisa para rodar (links, cópias e um comando). Ver `plugin/CONTRATO.md`.
- `agy-hub limpar <slug>`: depois da entrega, remove os worktrees da demanda com segurança (desfaz os links antes).
- `pr_base`: a branch onde as entregas entram (por exemplo a de integração do projeto, nunca a `main` no modo ausente).

As specs antigas do projeto (em qualquer formato) viram `specs/<slug>/SPEC.md` e as tarefas por dev quando o orquestrador planeja a demanda.

## Motores, modelos e status line

Cada papel (dev, reviewer, tester, document) escolhe um **motor**, o agy (Gemini) ou o OpenCode, e um **modelo**. O padrão é tudo no agy.

**Pelo Estúdio:** botão **Time** na barra de topo. Uma linha por papel, com o motor e o modelo; as listas vêm de `agy models` e `opencode models`, então só aparece o que a sua conta tem. Vale a partir da próxima sessão aberta.

**Pelo `team.json`:**
```json
"motores": { "padrao": "agy", "reviewer": "opencode" },
"modelos": {
  "agy":      { "padrao": "gemini-4-hydrogen-medium", "dev": "gemini-4-hydrogen-high" },
  "opencode": { "padrao": "opencode-go/glm-5.3-flash" }
}
```
- Papel sem modelo próprio usa o `padrao` do motor. O padrão do OpenCode é `opencode-go/glm-5.3-flash`.
- O formato antigo (`"modelos": { "padrao": "...", "dev": "..." }`) continua valendo e é lido como modelos do agy.
- **Esforço de raciocínio:** a coluna Esforço do painel Time mostra só os níveis do modelo escolhido (glm-5.3-flash: low, high, max; gemini-4-hydrogen: low a xhigh). Grava em `esforco.<papel>` e vale nos dois motores. Se o modelo em uso não tiver o nível pedido (por exemplo, o motor reserva assumiu), o hub usa o mais próximo e, no empate, o menor.
- **Esforço do orquestrador:** também no painel Time (`estudio.esforco_orq`). O Claude Code abre com `--effort`; sem ele, vale o do seu settings ou do perfil.

**Só numa sessão:** dentro do card, `/model` (agy) ou `/models` (OpenCode) troca o modelo daquela sessão; a próxima volta ao configurado.

**O OpenCode no time:**
- Roda pelo mesmo protocolo do agy (ACP): mesmos eventos no card, mesmos alertas, retomada da sessão.
- Abre com comando, edição e rede em "perguntar", e quem decide é a política do hub (proibir push, apagar, sair do worktree). Pasta fora do projeto o próprio OpenCode nega.
- A persona do papel vai no começo da tarefa.
- O card mostra a TUI real do OpenCode: o hub sobe a sessão com um servidor local protegido por senha e o card abre `opencode attach` nela. Depois do fim, "Abrir TUI" reabre a conversa.
- **Motor reserva** (`motores.reserva`, ou o painel Time): se a API do motor do papel falhar mesmo depois das tentativas (cota esgotada, 429, 5xx), a mesma tarefa roda de novo no reserva e o orquestrador recebe um alerta. O motor original fica 30 min de fora (`.agy-sdlc/motor-fora-do-ar.json`): as próximas sessões já abrem no reserva.
- O navegador do tester (Playwright MCP) só chega ao app em teste (`--allowed-origins` com a origem do `run`), em qualquer motor.
- Os agentes do OpenCode não herdam as suas instruções pessoais (`~/.claude/CLAUDE.md`, skills externas) nem os seus MCPs globais; o `AGENTS.md` do projeto vale.
- O `doctor` confere a instalação e se os modelos escolhidos aparecem em `opencode models` (provedor logado).

**Status line do agy:**
O `doctor --fix` instala uma status line nas sessões do agy, no formato da do Claude: contexto, modelo · esforço, cota restante (5h e semanal), modo e pasta. Se você já tiver uma status line própria no agy, ela é mantida.

## Instalação

```bash
claude plugin marketplace add giovani-junior-dev/batuta
claude plugin install agy-sdlc@agy-sdlc
```

Depois, numa sessão: `/agy-sdlc:setup`. Ele confere o agy e o login, o Node, o git, o npx e o agent-desktop, e instala as personas do lado agy em `~/.gemini/config/plugins/agy-sdlc`.

## Versões

SemVer, com uma tag `vX.Y.Z` na `main` para cada versão; o que mudou fica no `CHANGELOG.md`.

1. Na branch da entrega: `npm run versao X.Y.Z`. Ele sobe a versão no `package.json` da raiz, nos dois `plugin.json` (Claude e agy) e no `package.json` do Estúdio. O teste `tests/versao.test.mjs` falha se ficarem diferentes.
2. Atualize o `CHANGELOG.md`, faça o commit, a PR e o merge.
3. Crie a tag no commit de merge e suba: `git tag -a vX.Y.Z -m "vX.Y.Z" && git push origin vX.Y.Z`.
4. Publique a release com as notas tiradas do changelog:
   `npm run --silent notas X.Y.Z > notas.md && gh release create vX.Y.Z --title "vX.Y.Z" --notes-file notas.md --latest`
   (o teste de versão falha se a versão atual não tiver seção no `CHANGELOG.md`).

Quem já tem o plugin instalado atualiza com `claude plugin marketplace update agy-sdlc` e `claude plugin update agy-sdlc@agy-sdlc`. Depois, `doctor --fix` atualiza as personas do lado agy.

## Estrutura

| Caminho | O quê |
|---|---|
| `plugin/CONTRATO.md` | formatos entre as peças (resultado.json, pipeline.json, team.json, CLI do hub) |
| `plugin/hub/` | motor: `acp.mjs`, `worker.mjs` (watchdog), `policy.mjs`, `pipeline.mjs`, `stages.mjs`, `git.mjs`, `painel/` |
| `plugin/agy-plugin/` | lado agy: personas `sdlc-*`, `rules/AGENTS.md`, skills `tdd`, `revisar-spec`, `e2e-playwright`, `documentar-historico` |
| `plugin/agents/orquestrador.md` | persona do Claude |
| `plugin/commands/` | setup, adopt, intent, plan, run, status, painel (invólucros finos do Claude Code) |
| `plugin/procedimentos/` | o passo a passo de cada comando, sem ferramenta de harness |
| `plugin/skills/` | `planejar-spec`, `aprovar`, `agy-assistir` (modo TUI) |
| `plugin/hooks/` | regras no início da sessão; guard que impede o orquestrador de escrever código do produto |
| `tests/` | `node --test`, com um agy falso (`fake-agy.mjs`) que fala ACP |

## Testes

`npm test` roda sem cota, com o agy falso. Cobre:
- a política de permissão;
- thrash e esgotamento;
- uma demanda ponta a ponta com reprovação e retrabalho só do dono;
- a queda do agy com retomada;
- a cobrança de resultado ausente;
- os hooks.
