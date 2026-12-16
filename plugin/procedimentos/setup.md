# Procedimento: setup

Confere e instala o que o agy-sdlc precisa nesta máquina (agy, login, Node, git, npx, agent-desktop, personas do lado agy, planf3). Rode antes do primeiro uso e sempre que algo falhar no hub. Convenções em `README.md` desta pasta.

1. Rode `HUB doctor --fix`. A única skill obrigatória é a `planf3`, que já vem no plugin agy-sdlc. Plugin de terceiro é opcional e recomendado: o `doctor` só o lista e o `--fix` não o instala. O `--fix` instala o `agent-desktop` (npm) e copia as personas `sdlc-*` para `~/.gemini/config/plugins/agy-sdlc`. O `agy plugin install` falha no Windows ("Acesso negado"); a cópia funciona. A skill `planf3` já vem dentro do plugin agy-sdlc.
2. Leia o JSON. Para cada item com `ok: false`:
   - **agy ausente:** baixe o instalador oficial (`https://antigravity.google/cli/install.cmd`) para uma pasta própria no scratchpad (`curl -fsSL <url> -o <scratch>/agy/install.cmd`). **Leia o script inteiro** antes de rodar. Rode com `cmd /c`. Depois peça ao dono para rodar `agy` uma vez no terminal dele e fazer o login Google. O login é dele, não seu.
   - **node < 20, git ou npx ausentes:** diga ao dono o que instalar. Não instale runtime sozinho.
   - **agent-desktop:** é opcional (computer use). Se o `--fix` não resolveu, mostre o erro.
   - **Reason Network (app padrão, opcional):** os itens "Reason Network (daemon)" e "MCP reason-network" vêm no `doctor`. Nunca rode instalador, login nem `join`: mostre ao dono o texto do campo `acao` (vem da config `apps.reason_network` do team.json ou de apps.json na pasta do hub: `binario`, `instrucoes`, `relay`; sem config, aponta o README oficial). Com `relay` definido, o texto traz o fluxo do fork: `reason-network endpoint` → liberar o id no relay (`rede-permitir`) → `invite --me` noutra máquina → `join '<rn1-…>' --as <pessoa>`. Com o binário já instalado e só o MCP faltando, `doctor --fix` roda `reason-network setup` (sem rede).
3. Rode o `doctor` de novo e mostre a tabela final em uma linha por item.
4. Teste rápido de fumaça: `HUB doctor` precisa voltar `ok: true`. Se o dono quiser, confirme também o login: `agy --agent sdlc-dev -p "responda só: ok" --print-timeout 90s`.
