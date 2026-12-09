---
description: Adota o agy-sdlc no projeto git atual, novo ou já em andamento — detecta verify, run (e2e), branch base, se os worktrees precisam ficar fora do repo e o preparo de cada worktree (dependências, .env, banco); cria .agy-sdlc/team.json, intent/TEMPLATE.md, o modelo da visão (VISION.md) e docs/.
argument-hint: "[--base <branch>] [--ignorar-local]"
allowed-tools: Bash(node *agy-hub.mjs adopt*), Bash(node *agy-hub.mjs doctor*), Bash(git status*), Bash(git branch*), Bash(git remote*), Bash(git worktree list*), Read, Edit, Glob
---

# /agy-sdlc:adopt

Argumentos: `$ARGUMENTS`. `HUB` = `node "${CLAUDE_PLUGIN_ROOT}/hub/agy-hub.mjs"`.

1. Confira que está na raiz de um repo git (`git status`). Se não está, pare e diga ao dono. Não rode `git init` sem ele pedir.
2. **Simule primeiro:** `HUB adopt --simular $ARGUMENTS`. Nada é gravado. A saída traz:
   - `team_sugerido`: `pr_base`, `verify`, `run` (e2e), `wt_dir` (worktrees fora do repo, quando o projeto varre tudo) e `preparar` (instalar dependências, copiar `.env`, preparar o banco);
   - `evidencias`: de onde veio cada escolha;
   - `avisos`: o que falta ou precisa de atenção;
   - `andamento`: se o projeto já está em andamento (worktrees abertos, histórico longo);
   - `criaria`: os arquivos que seriam criados.
3. Mostre ao dono a proposta em poucas linhas (base, verify, como sobe o app, onde ficam os worktrees, o preparo), os avisos e `docs_agentes.rascunho`. Confirme **só a branch base** (`pr_base`). O resto é config do time e você decide; ajuste se algo das evidências não fizer sentido para o projeto. Quem preferir outro tracker pode rodar `/setup-matt-pocock-skills` depois.
4. **Adote:** `HUB adopt $ARGUMENTS` (com `--base <branch>` se o dono escolheu outra).
   - Projeto **em andamento**: use `--ignorar-local`. Os arquivos do plugin ficam ignorados pelo `.git/info/exclude`, sem mudar nenhum arquivo versionado do projeto. Os `docs/*.md` não são criados nesse modo: o agente document cria e commita na branch da demanda.
   - O `team.json` novo recebe a detecção. Um `team.json` que já existia nunca é sobrescrito: a sugestão aparece em `sugestao_nao_aplicada` para você comparar.
5. `VISION.md` (visão do projeto) nasce do modelo quando não existe e nunca é sobrescrito. Diga ao dono que ele preenche pelo Estúdio (botão Visão): Objetivos, Fora do escopo, Arquitetura e Áreas protegidas guiam o plano, a revisão de arquitetura, os freios e o batedor. Com `--ignorar-local`, fica fora do git como os outros arquivos do plugin.
5b. **Conta de teste do e2e.** Se o app tem login, pergunte ao dono qual conta de teste o tester usa (ou como o projeto cria uma: comando de seed). Nunca peça nem grave a senha: pergunte o NOME das variáveis (ex.: `E2E_USUARIO`, `E2E_SENHA`) que ele guarda no ambiente ou no `.env` do projeto (prefixo `E2E_` ou `TEST_`). A conta é do dono: o hook barra `conta-e2e` e a chave `e2e.conta` para você. Dê a ele o comando para rodar no terminal dele: `agy-hub conta-e2e --usuario-env E2E_USUARIO --senha-env E2E_SENHA [--url-login /login] [--seed "npm run seed:e2e"]` (ou pelo painel). O team.json guarda só os nomes. Sem conta, o tester que parar no login vira um pedido a você, uma vez (não um bloqueio).
6. Rode `HUB doctor` e mostre o próximo passo: abrir o Estúdio (`/agy-sdlc:estudio`) e pedir a primeira demanda ao orquestrador.

O commit da adoção (team.json, templates, .gitignore), quando houver, é do dono, ou seu com o OK dele. Seguem as regras de git do CLAUDE.md: branch `chore/adotar-agy-sdlc`, nunca direto na main. Com `--ignorar-local`, não há o que commitar.
