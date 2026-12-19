# Migração do sdlc para o Batuta

O sdlc (plugin `sdlc` do Claude Code) está descontinuado. O Batuta (plugin `agy-sdlc`) é o sucessor. Este guia lista o que foi portado, o que ficou de fora e como mover um projeto.

O Batuta não é uma versão nova do sdlc. É outro desenho: um orquestrador (Claude Code, Codex ou Antigravity, você escolhe) conduz um time de agentes pelo hub em Node, em vez de um time de sessões Claude conversando por `SendMessage`. Por isso a migração é por projeto, não por atualização de plugin.

## 1. O que foi portado

O plano da etapa 5 deixou o código do sdlc fora do Batuta: nada foi copiado ou fundido. Das travas do sdlc, só as de teste foram portadas, reescritas no hub. O resto tem equivalente de outro desenho, ou não existe mais.

| No sdlc | No Batuta |
|---|---|
| `/sdlc:setup` | `/agy-sdlc:setup` (`plugin/commands/setup.md`) |
| `/sdlc:adopt`, `team.json` em `.claude/sdlc/` | `/agy-sdlc:adopt`, `.agy-sdlc/team.json` (`plugin/commands/adopt.md`, `plugin/CONTRATO.md`) |
| `/sdlc:models`, modelo por papel no `team.json` | `team.json` → `modelos`, `esforco`, `motores`, editado no painel Time do Estúdio |
| `/sdlc:intent`, `intent/<slug>.md` | `/agy-sdlc:intent`, mesmo caminho, formato novo (`Status: draft`, seções em português) |
| skill `planf3`, plano em `docs/planos/<plano>/` | skill `agy-sdlc:planf3` e `/agy-sdlc:plan`; plano em `docs/planos/<slug>/plano.html`, SPEC e tarefas gerados por `agy-hub plano gerar` |
| `/sdlc:team`, `/sdlc:next`, `pipeline.sh`, `specs/<slug>/pipeline.json` | `/agy-sdlc:run`; o hub (`init`, `stage`) é o único escritor do `pipeline.json` |
| ADW `feature` e `hotfix` | `agy-hub init <slug> --adw feature` e `--adw hotfix`; mais `enxame` e `fundacao` |
| papéis planner, dev, reviewer, tester-e2e, document | orquestrador (Claude Code, Codex ou Antigravity, escolhido no painel Time do Estúdio; `plugin/agents/orquestrador.md`) e agentes `sdlc-dev`, `sdlc-reviewer`, `sdlc-tester`, `sdlc-document` (`plugin/agy-plugin/agents/`) |
| papel manager, watch, alertas | watchdog do hub, gerente de fase do enxame, modo ausente (`/agy-sdlc:ausente`, `/agy-sdlc:presente`), alertas por Web Push ou webhook |
| `/sdlc:up` (abrir o time) | `/agy-sdlc:estudio`; o time abre sob demanda |
| `/sdlc:painel` | `/agy-sdlc:painel` (só leitura) e o Estúdio |
| `/entrega`, rubricas, `rubrica-final.md` | skill `agy-sdlc:aprovar`, `specs/<slug>/rubrica-revisao.md` e `aprovacao.md` |
| `/sdlc:metricas` | `agy-hub metricas` |
| `limpar-worktrees.sh` | `agy-hub limpar <slug>` |
| `merge-pr.sh`, PR do modo autônomo | `agy-hub entregar`; push e PR só com seu OK, e no modo ausente o merge vai para a base, nunca `main` |
| `protected-paths` | `team.json` → `protegidos` (mais os sempre protegidos, como `.agy-sdlc/**`) |
| `test-guard` | `plugin/hub/lib/test-guard.mjs`: teste removido, `skip`/`only` novo ou asserção trocada por algo que sempre passa vira gap no build, antes da revisão |
| travas contra código sem teste | `plugin/hub/lib/tdd-build.mjs` (TDD conferido) e a suíte de aceite do papel qualidade |
| `curl-gate`, `secret-gate` | política de permissão do hub (`plugin/hub/lib/policy.mjs`): rede e arquivos com segredo negados por papel; segredos mascarados nos arquivos do run |
| `REVIEW.md` do projeto | `VISION.md` e a arquitetura como lei (`docs/arquitetura/arquitetura.json`, `docs/adr/`) |

Novo no Batuta, sem par no sdlc: fundação (papéis produto, arquiteto e qualidade), stories com aceite executável, Estúdio, motores agy/OpenCode/Claude Code/Codex, enxame de revisão, batedor e gatilhos.

### O que não foi portado

| No sdlc | Por quê |
|---|---|
| código do sdlc dentro do Batuta | decisão do plano: o Batuta é reescrita, não fusão |
| ADW `review-only` | não existe no Batuta; o review faz parte de toda demanda |
| `test-lock` (hook que trava edição de teste no modo correção) | só o `test-guard` foi portado; o resto é coberto pelo TDD conferido e pela suíte de aceite |
| `prod-gate` (deploy em produção sem `RELEASE_APPROVAL`) | o agente não tem push, merge nem rede; deploy não faz parte do hub |
| `pipefail-tail`, `repeat-failure`, `no-spawn`, `planner-paths` | hooks de sessão Claude. Os agentes do Batuta rodam sob a política do hub, e quem abre sessão é o hub |
| Jev (`eval-entrega.js`, aba Jev) | o reviewer e a checklist K1..Kn fazem a conferência do diff contra a SPEC |
| `/sdlc:sync` (levar WIP para outra máquina) | sem equivalente; o Estúdio roda no servidor (VPS) quando você precisa de outra máquina |
| `backlog.sh` e `specs/backlog.json` | sem fila em JSON; o modo ausente trabalha as demandas e pendências do projeto |
| `prontidao.sh`, `goal-planner`, `loop-architect`, `planner-loop` | sem equivalente |
| `guardrails.sh` (confirmação de ações destrutivas no GitHub, atribuição de commit) | o Batuta nega push, merge e reset aos agentes pela política. A atribuição segue com o seu `settings.json` |

## 2. Como migrar um projeto

Antes de começar: termine ou descarte as demandas abertas no sdlc. O Batuta não retoma um `pipeline.json` do sdlc, e os dois métodos usam `specs/<slug>/` e `docs/planos/<slug>/`. Não reaproveite o slug de uma demanda antiga.

1. **Instale o plugin** (uma vez por máquina):
   ```bash
   claude plugin marketplace add giovani-junior-dev/batuta
   claude plugin install agy-sdlc@agy-sdlc
   ```
   Abra o `claude` e rode `/agy-sdlc:setup`. Ele confere e instala o agy, o Node, o git e as personas. Verificação: o `doctor` do fim do setup devolve `ok: true`.

2. **Adote o projeto**, na raiz do repositório, numa branch (`chore/adotar-agy-sdlc`), nunca na `main`:
   ```
   /agy-sdlc:adopt --ignorar-local
   ```
   Use `--ignorar-local` num projeto em andamento: os arquivos do plugin ficam ignorados pelo `.git/info/exclude` e nenhum arquivo versionado muda. Sem a flag, o adopt grava as linhas no `.gitignore` e cria `docs/*.md`. O comando primeiro simula e mostra:
   - `team_sugerido`: `pr_base` (branch base), `verify`, `run` (como subir o app no e2e), `wt_dir` e `preparar` (instalar dependências, copiar `.env`, preparar o banco);
   - `evidencias` de cada escolha e `avisos` do que falta;
   - `andamento`: se o projeto já está em andamento (mais de um worktree ou mais de 50 commits);
   - `criaria`: os arquivos que seriam criados.

   Só a branch base precisa da sua confirmação. O adopt nunca sobrescreve o que já existe: seu `intent/`, `docs/` e `specs/` ficam como estão. Ele cria `.agy-sdlc/team.json`, `intent/TEMPLATE.md` e o modelo do `VISION.md`. Projeto com `andamento` ou com código sai com `fundacao: "avisar"` no `team.json`. Verificação: `.agy-sdlc/team.json` existe e `agy-hub doctor` devolve `ok: true`.

3. **Mapeie o que o sdlc deixou.** Nada disso é apagado.

   | No sdlc | O que fazer no Batuta |
   |---|---|
   | `.claude/sdlc/team.json` | confira `verify`, `pr_base` e modelos no `.agy-sdlc/team.json`; os modelos agora são os do time agy (`modelos`), não os perfis do `claude-agent-kit` |
   | `.claude/sdlc/protected-paths` | passe cada glob para `team.json` → `protegidos` |
   | `intent/*.md` já entregues | fiquem como histórico |
   | `intent/*.md` em aberto | reescreva com `/agy-sdlc:intent <slug-novo>`. O formato e as seções mudaram. O hub lê a linha `status:` sem diferenciar maiúscula, então um intent antigo aprovado já conta como aprovado; não dependa disso |
   | `docs/planos/<plano>/`, `specs/<slug>/`, rubricas | fiquem como histórico. O Batuta gera os dele em `docs/planos/<slug>/plano.html` e `specs/<slug>/SPEC.md` |
   | `docs/bugs.json`, `REVIEW.md`, `evals/` | fiquem. O document do Batuta escreve `docs/progress.md`, `docs/decisions.md` e `docs/bugs.md` |
   | `CLAUDE.md` com comandos de build e teste | fica como está |

4. **Fundação no modo avisar.** Confira `"fundacao": "avisar"` no `.agy-sdlc/team.json`: a demanda `feature` abre mesmo sem a fundação aprovada e o `init` mostra um aviso. Quando quiser a fundação, rode `/agy-sdlc:fundacao "<o que é o produto>"`. Com código existente, o arquiteto desenha a arquitetura que já existe e lista os desvios em `docs/fundacao/backlog-desvios.md`, sem refatorar nada. Você aprova no Estúdio (aba Fundação); só então o `VISION.md` é gravado. `agy-hub fundacao --status` mostra o estado. Para passar a exigir a fundação, troque para `"exigir"` no `team.json`.

5. **Primeira demanda.** Escolha uma pequena e real:
   ```
   /agy-sdlc:estudio          # abre o Estúdio e dá o link
   /agy-sdlc:intent <slug>    # entrevista; você aprova o intent
   /agy-sdlc:plan <slug>      # SPEC e tarefas; você aprova
   /agy-sdlc:run <slug>       # build, review, e2e, document e aprovação
   ```
   `/agy-sdlc:status` mostra o estágio. O `run` termina pedindo o seu OK para push e PR. Verificação: `specs/<slug>/pipeline.json` em `concluido`, `docs/cronograma.md` gerado e a rubrica em `specs/<slug>/rubrica-revisao.md`.

6. **Desligue o sdlc no projeto.** Só depois que a primeira demanda do Batuta fechar. Duas formas, escolha uma:
   - desabilitar o plugin só neste projeto: `claude plugin disable sdlc@sdlc --scope project`. Para as outras máquinas e projetos o sdlc segue como está;
   - ou arquivar a marca: renomeie `.claude/sdlc/` para `.claude/sdlc.arquivado/`. Os hooks do sdlc só valem em pasta que tem `.claude/sdlc/`, então param. O histórico (`team.json`, `roster.json`) fica no renomeado.

   Depois:
   - feche as abas do time do sdlc (`planner-<projeto>` e os outros) e remova o worktree do dev em `.claude/worktrees/<projeto>`, se não tiver WIP;
   - no `.claude/settings.json` do projeto e no `CLAUDE.md`, o sdlc fundiu permissões e regras. Revise o diff no git e tire só o que for do método; não apague o que é do projeto;
   - não apague `intent/`, `specs/`, `docs/planos/` nem `docs/bugs.json`: são o histórico e estão no git.

## 3. Diferenças que pegam de surpresa

- **Quem escreve código.** No sdlc o dev era uma sessão Claude. No Batuta é um agente agy (ou OpenCode, Claude Code, Codex, conforme `motores`), em worktree próprio. O orquestrador planeja e aprova. No Claude Code e no Codex, a política do hub o impede de editar código do produto enquanto há demanda rodando; no Antigravity ele nem tem shell nem escrita de arquivo, só as ferramentas do hub.
- **Só o hub escreve o `pipeline.json`.** Não edite à mão e não rode `stage` sem motivo.
- **Os papéis não se falam.** Não há `SendMessage` entre agentes. Tudo passa pelo hub e por `resultado.json`.
- **Gates humanos.** Você aprova intent e plano. Push, PR e merge só com seu OK. No modo ausente o merge vai para a base, nunca para `main`.
- **Aprovação do intent de fora.** Intent de gatilho, revisão ou batedor (linha `Origem:` ou `Sugestão:`) só o dono aprova, no Estúdio.
- **Teste é lei.** Diff que muda código de produto sem teste novo ou alterado reprova no build, salvo tarefa marcada no plano como sem teste, com motivo.
- **Agente não pergunta.** No modo ausente o hook nega a pergunta e manda decidir pelo caminho seguro, registrando em `docs/decisions.md`.
- **O estado vive em outro lugar.** `.agy-sdlc/` (config, eventos, worktrees), não `.claude/sdlc/`. Os worktrees ficam em `.agy-sdlc/wt/`, não em `.claude/worktrees/`.
- **Outra máquina.** Não há `sync`. O Estúdio roda onde está o projeto; para trabalhar de outro lugar, use-o na VPS (`docs/instalacao-vps.md`).
