---
description: Confere e instala o que o agy-sdlc precisa nesta máquina (agy, login, Node, git, npx, agent-desktop, personas do lado agy, planf3 e mattpocock-skills). Rode antes do primeiro uso e sempre que algo falhar no hub.
allowed-tools: Bash(node *agy-hub.mjs doctor*), Bash(curl -fsSL https://antigravity.google/cli/install.cmd*), Bash(npm install -g agent-desktop*)
---

# /agy-sdlc:setup

1. `planf3` (incluída no plugin agy-sdlc) e `mattpocock-skills` (plugin oficial do Claude Code) são obrigatórios. Rode `node "${CLAUDE_PLUGIN_ROOT}/hub/agy-hub.mjs" doctor --fix`; o `--fix` instala o plugin oficial se estiver ausente ou desabilitado. Ele também instala o `agent-desktop` (npm) e copia as personas `sdlc-*` para `~/.gemini/config/plugins/agy-sdlc`. O `agy plugin install` falha no Windows ("Acesso negado"); a cópia funciona.
2. Leia o JSON. Para cada item com `ok: false`:
   - **agy ausente:** baixe o instalador oficial para uma pasta própria no scratchpad (`curl -fsSL https://antigravity.google/cli/install.cmd -o <scratch>/agy/install.cmd`). **Leia o script inteiro** antes de rodar. Rode com `cmd /c`. Depois peça ao dono para rodar `! agy` uma vez e fazer o login Google. O login é dele, não seu.
   - **node < 20, git ou npx ausentes:** diga ao dono o que instalar. Não instale runtime sozinho.
   - **agent-desktop:** é opcional (computer use). Se o `--fix` não resolveu, mostre o erro.
3. Rode o `doctor` de novo e mostre a tabela final em uma linha por item.
4. Teste rápido de fumaça: `node "${CLAUDE_PLUGIN_ROOT}/hub/agy-hub.mjs" doctor` precisa voltar `ok: true`. Se o dono quiser, confirme também o login: `agy --agent sdlc-dev -p "responda só: ok" --print-timeout 90s`.
