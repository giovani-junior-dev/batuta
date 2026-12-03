# Instalação em nuvem (VPS) do agy-sdlc

Guia para rodar projetos do agy-sdlc numa VPS Linux e abrir o Estúdio pelo navegador, sem nenhuma porta exposta além do SSH.
Validado em 2026-11-24 numa VPS Ubuntu 24.04 (12 vCPU, 47 GB): uma demanda completa (build → review → e2e → document → entrega) rodou sem intervenção, com pico de cerca de 1,7 GB de RAM.

Arquitetura e fases: `specs/estudio-vps/PLANO.md`.

## 0. Visão geral

```
navegador ──HTTPS──► Cloudflare Access (só o e-mail liberado) ──► Cloudflare Tunnel (conexão de saída da VPS)
                                                                    └─► Estúdio em 127.0.0.1:47xx (usuário agy)
```

- O usuário admin (ex.: `admin`) entra por SSH e tem sudo.
- O usuário de serviço `agy` roda tudo: Estúdio, orquestrador, agentes e túnel. Não tem sudo nem SSH. Entra-se nele com `sudo -iu agy`. O `-i` abre um shell de login, que carrega o `~/.profile` (PATH e variáveis); o `-u` sozinho não carrega.

## 1. Sistema e segurança (como root, uma vez)

1. Atualizar e instalar a base:
   `apt-get update && apt-get -y upgrade && apt-get -y install unattended-upgrades fail2ban ufw git curl build-essential jq python-is-python3`.
   O `python-is-python3` é necessário porque o Ubuntu não tem o comando `python`, e `team.json` de projetos costuma usá-lo.
2. Criar o usuário admin com sudo e a chave SSH de automação em `~/.ssh/authorized_keys`.
3. SSH numa porta alta (ex.: 2222), com root sem login e `AllowUsers <admin>`:
   - drop-in em `/etc/ssh/sshd_config.d/10-seguranca.conf`;
   - **no Ubuntu 24.04 o SSH é ativado por socket**: a porta também vai em `/etc/systemd/system/ssh.socket.d/porta.conf` (`ListenStream=` vazio e depois `ListenStream=2222`). Sem isso, o sshd continua na 22.
   - Testar a nova porta numa segunda sessão **antes** de fechar a 22.
4. Firewall: `ufw default deny incoming`, `ufw allow 2222/tcp`, `ufw enable`.
5. fail2ban no sshd com banimento crescente (até 1 semana).
6. Docker: em `/etc/docker/daemon.json`, `"ip": "127.0.0.1"`. No Linux, o Docker publica portas por cima do ufw; com isso elas ficam só no localhost.
7. Swap de 8 GB (`swappiness` 10) e fuso `America/Sao_Paulo`.
8. Instalar Node 22, Docker com compose e cloudflared (pacote oficial).
9. Usuário de serviço: `adduser --disabled-password agy`, `usermod -aG docker agy`, `loginctl enable-linger agy` (os serviços de usuário seguem vivos sem sessão aberta). Opcional: `agy.slice` com `MemoryMax` em 90% da RAM.

## 1b. Navegador do projeto (opcional, como root)

O botão **Navegador** do Estúdio abre um Chrome do projeto, que o orquestrador opera e você assiste e assume (senha e 2FA são seus). Ele precisa de tela virtual e VNC:

```bash
apt-get install -y xvfb openbox x11vnc xauth
```

Instale o Google Chrome oficial. O Estúdio prefere ele ao Chromium do Playwright: some a faixa "Chrome for Testing", o login do Google e os sites aceitam melhor, e o pacote traz o perfil AppArmor do Ubuntu (o sandbox funciona sem ajuste). O pacote também cadastra o repositório do Google, então o `apt upgrade` mantém o Chrome atualizado:

```bash
curl -fsSLo /tmp/chrome.deb https://dl.google.com/linux/direct/google-chrome-stable_current_amd64.deb
apt-get install -y /tmp/chrome.deb && rm /tmp/chrome.deb
```

Sem o Chrome oficial, o Estúdio usa o Chromium do Playwright. Nesse caso, no Ubuntu 23.10+ (que bloqueia o sandbox do Chrome por namespaces de usuário), libere só esse Chromium do usuário `agy` em vez de desligar o sandbox:

```bash
cat > /etc/apparmor.d/agy-chrome <<'EOT'
abi <abi/4.0>,
include <tunables/global>
profile agy-chrome /home/agy/.cache/ms-playwright/chromium-*/chrome-linux*/chrome flags=(unconfined) {
  userns,
  include if exists <local/agy-chrome>
}
EOT
apparmor_parser -r /etc/apparmor.d/agy-chrome
```

- O Chrome sobe em português do Brasil e no fuso de Brasília. Para trocar: `team.json → "estudio": { "navegador": { "idioma": "en-US", "fuso": "America/New_York" } }`. O IP continua o da VPS.
- O perfil do Chrome (contas logadas) fica em `~/.agy-sdlc/navegadores/<projeto>` (700), fora do repositório.
- O VNC usa um socket unix e o CDP escuta só em 127.0.0.1. De fora, só pelo Estúdio, com token e Cloudflare Access.
- Gasta cerca de 500 MB por projeto com o navegador ligado. Desligue pelo botão quando não usar.
- Para desligar o recurso num projeto: `team.json → "estudio": { "navegador": false }`.

## 2. Ferramentas no usuário agy (`sudo -iu agy`)

1. Claude Code: `curl -fsSL https://claude.ai/install.sh | bash`.
2. OpenCode: o instalador oficial (vai para `~/.opencode/bin`).
3. agy: `curl -fsSL https://antigravity.google/cli/install.sh | bash`.
4. **PATH no `~/.profile`, não no `.bashrc`.** O `.bashrc` não roda em shell não interativo, e o hub e o Estúdio deixariam de achar o OpenCode:
   `export PATH="$HOME/.local/bin:$HOME/.opencode/bin:$PATH"`
5. Logins, feitos pelo dono da conta no terminal da VPS:
   - `claude`: assinatura Anthropic. Só é necessário se o orquestrador usar o Claude original; com um perfil (deepseek, glm…), não.
   - `agy`: conta Google, por OAuth. Não há chave para copiar.
6. Perfis de LLM e chaves: copiar `~/.claude-kit/profiles.json`, `~/.claude-kit/secrets.env` e `~/.local/share/opencode/auth.json` da máquina local como arquivos (`scp`), sem exibir os valores. Permissões: diretório 700, arquivos 600, dono `agy`.
7. **Aceitar o modo bypass uma vez:** rodar `claude --dangerously-skip-permissions` no terminal e escolher "Yes, I accept" (e "trust this folder", se aparecer). Sem isso, a primeira tecla que o Estúdio manda cai em "No, exit" e o orquestrador fecha na hora: o terminal fica vazio.
8. Chromium do Playwright, para o tester do e2e:
   - como agy: `npx -y playwright install chromium`;
   - como root: `npx -y playwright install-deps chromium` (bibliotecas do sistema que o agy não consegue instalar).
   - `node <plugin>/hub/agy-hub.mjs doctor --repo <projeto> --fix` registra o MCP playwright no agy com `--caps devtools` (vídeo e trace do e2e, plugin 0.16.0 ou superior) e, sem Google Chrome na máquina, com `--browser chromium` (0.20.2 ou superior).
9. Commits sem coautor: em `~/.claude/settings.json` do agy, `"attribution": { "commit": "", "pr": "" }`. O `doctor --fix` grava (0.20.2 ou superior). Sem isso, o orquestrador assina todo commit com `Co-Authored-By`.
10. Statusline do Claude Code (opcional, igual à da máquina local): copie `~/.claude/statusline.js` para `/home/agy/.claude/` e, em `~/.claude/settings.json` do agy, `"statusLine": { "type": "command", "command": "node /home/agy/.claude/statusline.js" }`. Só vale para sessões novas do Claude.

## 3. Plugin agy-sdlc pelo marketplace (repositório privado)

1. Deploy key só de leitura para o repositório do plugin:
   - gerar a chave como agy: `ssh-keygen -t ed25519 -f ~/.ssh/deploy_agy_sdlc -N ""`;
   - na máquina local: `gh repo deploy-key add deploy_agy_sdlc.pub -R giovani-junior-dev/agy-sdlc -t "vps (leitura)"`.
2. Em `~/.ssh/config` do agy:
   ```
   Host github-agy-sdlc
     HostName github.com
     User git
     IdentityFile ~/.ssh/deploy_agy_sdlc
     IdentitiesOnly yes
   ```
   Gravar a chave de host do GitHub em `~/.ssh/known_hosts` e conferir a impressão digital com a publicada pelo GitHub.
3. Instalar:
   - `claude plugin marketplace add git@github-agy-sdlc:giovani-junior-dev/agy-sdlc.git`;
   - `claude plugin install agy-sdlc@agy-sdlc`.
4. Conferir dentro do projeto com `node <plugin>/hub/agy-hub.mjs doctor --repo . --fix`. O `agent-desktop` aparece ausente; ele é opcional e não se aplica a servidor sem tela.
5. Atualizar depois: `claude plugin marketplace update agy-sdlc && claude plugin update agy-sdlc@agy-sdlc` e reiniciar o Estúdio.

## 3b. MCPs nos três motores (opcional; exemplo com os servidores do autor)

Exemplo de como registrar MCPs próprios (aqui um servidor de memória, o **ai-memory**, e um de tarefas, o **Kaneo**) nos três motores. Nenhum é obrigatório. O tester também usa o **playwright**, que o doctor registra no agy.

- **ai-memory** (cabeçalho com token): copie o valor do `Authorization` da máquina local para um arquivo temporário na VPS (600), sem exibir, e rode como agy:
  - `claude mcp add --transport http -s user ai-memory https://memory.<seu-dominio>/mcp --header "Authorization: $A"`
  - `agy mcp add --header "Authorization: $A" ai-memory https://memory.<seu-dominio>/mcp`
  - OpenCode: `mcp["ai-memory"] = {type:"remote", url, enabled:true, headers:{Authorization}}` em `~/.config/opencode/opencode.json` (600). Apague o arquivo temporário com `shred -u`.
- **agent-desktop**: como agy, `npm config set prefix ~/.npm-global`, `npm i -g agent-desktop` (PATH: `export PATH="$HOME/.npm-global/bin:$PATH"` no `.profile`, **com aspas simples no echo**, para o `$HOME` não expandir). Depois registre `agent-desktop mcp` nos três. Num servidor sem tela ele responde, mas só opera apps quando houver um desktop virtual (Xvfb e AT-SPI).
- **Kaneo** (OAuth, sem chave fixa): registre `https://task.<seu-dominio>/api/mcp` nos três e autorize cada um. O navegador do dono abre o link; o retorno para `localhost` dá erro de conexão, o que é esperado, e o endereço é colado de volta.
  - OpenCode: `opencode mcp auth kaneo`, num tmux. Entregue o retorno com `curl "<endereço colado>"` dentro da VPS.
  - Claude Code: `claude` num tmux, `/mcp` → kaneo → Authenticate. Cole o endereço de retorno no campo que ele mostra.
  - agy: `agy` num tmux (aceitar "trust this folder"), `/mcp` → kaneo → Authenticate. O retorno vai para `antigravity.google/oauth-callback`, que mostra um código; cole o código.
- **Conectores do claude.ai** (Gmail, Drive, Kaneo da conta...): desligue na VPS com `export ENABLE_CLAUDEAI_MCP_SERVERS=false` no `.profile`, depois de ligar o Kaneo direto. Isso não altera a conta nem outras máquinas. Reinicie o Estúdio para o orquestrador herdar a variável.

## 4. Projeto

- Projetos ficam em `/home/agy/projetos/<nome>`. Em produção, clonar do GitHub com uma deploy key **de escrita** por repositório (escreve só naquele repo); nunca um token da conta inteira.
- Configurar `git config user.name/user.email` no repositório.
- Subir o Estúdio só no localhost: `node <plugin>/hub/agy-hub.mjs estudio --repo . --detach --port 47xx`.

## 5. Túnel, portal e Access (Cloudflare)

O túnel aponta para o **portal** (porta 4700), e não para um Estúdio: `estudio.<domínio>/` lista os projetos e `estudio.<domínio>/<nome>/` abre o Estúdio de cada um (plugin 0.17.0 ou superior).

1. Como agy: `cloudflared tunnel login`. O comando imprime um link; o dono da conta abre, escolhe o domínio e autoriza. O certificado fica em `~/.cloudflared/cert.pem`.
2. `cloudflared tunnel create <nome>` e `cloudflared tunnel route dns <nome> estudio.<domínio>`.
3. `~/.cloudflared/config.yml`:
   ```yaml
   tunnel: <id>
   credentials-file: /home/agy/.cloudflared/<id>.json
   ingress:
     - hostname: estudio.<domínio>
       service: http://127.0.0.1:4700
     - service: http_status:404
   ```
4. Serviço de usuário em `~/.config/systemd/user/cloudflared.service`:
   - `ExecStart=/usr/local/bin/cloudflared --no-autoupdate tunnel run <nome>`, `Restart=always`;
   - `systemctl --user enable --now cloudflared` (com `XDG_RUNTIME_DIR=/run/user/$(id -u)` quando entrar por `sudo`).
5. **Criar o Access antes de ligar o túnel.** Em Zero Trust → Access → Aplicativos, criar um aplicativo auto-hospedado para `estudio.<domínio>`, com uma política que inclui só o e-mail do dono (login por código de uso único, sessão de 24 h). Enquanto o aplicativo não existe, deixe o túnel parado.
5b. **Portal como serviço** em `~/.config/systemd/user/agy-portal.service`. O `bash -lc` carrega o `~/.profile` (PATH, origens, `AGY_SDLC_PROJETOS`), que o portal passa aos Estúdios que ele liga, e usa sempre a versão mais nova do plugin:
   ```ini
   [Unit]
   Description=Portal de projetos do agy-sdlc
   [Service]
   ExecStart=/bin/bash -lc 'exec node "$(ls -d $HOME/.claude/plugins/cache/agy-sdlc/agy-sdlc/*/ | sort -V | tail -1)hub/agy-hub.mjs" portal --port 4700'
   Restart=always
   # Os Estúdios que o portal liga ficam vivos quando o portal reinicia.
   KillMode=process
   [Install]
   WantedBy=default.target
   ```
   No `~/.profile`: `export AGY_SDLC_PROJETOS="$HOME/projetos"`. Estúdio ocioso há 60 min para sozinho (`AGY_SDLC_OCIOSO_MIN`, 0 desliga). Depois, `systemctl --user enable --now agy-portal`. O link do portal (com o token) está em `~/.agy-sdlc/portal.json` e vai só para o dono.
6. **Origem do Estúdio:** no `~/.profile` do agy, `export AGY_SDLC_ESTUDIO_ORIGENS="https://estudio.<domínio>"`, e reiniciar o Estúdio. Também dá para declarar em `team.json → estudio.origens`. Sem isso, o Estúdio recusa a API e o terminal que vêm pelo túnel (plugin 0.15.4 ou superior, que também usa `wss://` em página `https`).
7. Conferir: um `curl https://estudio.<domínio>/` sem login deve responder `302` para `<equipe>.cloudflareaccess.com`.

O link de uso é `https://estudio.<domínio>/?t=<token do portal>`. Depois do primeiro acesso, o navegador guarda o token e basta `https://estudio.<domínio>/`. Cada projeto abre em `/<nome>/` pelo botão Abrir, que já leva o token do Estúdio dele.

## 5b. Gatilhos externos (opcional)

Pedidos de fora viram intent em **rascunho** (`Status: draft`). Nada roda até você aprovar o intent.

- **Issues do GitHub:** rótulo `agy-sdlc` na issue. Um agendamento só, para a máquina inteira, olha todos os projetos registrados no portal, inclusive os adicionados depois:
  `node ~/.claude/plugins/cache/agy-sdlc/agy-sdlc/<versão>/hub/agy-hub.mjs gatilho agendar` (a cada 15 min; `--minutos N` muda). Linux: timer `agy-gatilhos.timer` do systemd de usuário. Windows: tarefa `agy-sdlc-gatilhos`. Atualizar o plugin não pede reinstalar.
  - Para tirar um projeto: `team.json → gatilhos.github: false`. Outro rótulo: `gatilhos.rotulo`. A mesma issue não gera dois intents.
- **Cron ou alerta:** `agy-hub gatilho texto --titulo "..." --texto "..." --origem cron --ref <id único>`.
- **Webhook:** `POST /api/gatilho` no Estúdio, com o token, corpo `{ "titulo", "texto", "origem", "ref" }`. Responde 201 quando cria e 200 quando o `ref` já existia.

## 5c. Vigia da esteira e avisos

O portal vigia todos os projetos a cada 2 min. Religa o Estúdio que caiu, acorda o orquestrador parado quando há trabalho já autorizado e avisa você quando algo espera a sua resposta ou quando não conseguiu destravar. Depois de um reinício da VPS, religa o que estava ligado.

- **Parar de propósito:** o botão Parar do portal tira o projeto do vigia. `agy-hub estudio --parar` só pausa: volta a valer quando o Estúdio voltar. `systemctl --user stop agy-projeto-<nome>` conta como queda, e o vigia religa.
- **Ociosidade:** o Estúdio ocioso com demanda aberta só desliga depois de um aviso, e não é religado sozinho (volta quando a VPS reinicia).
- **Avisos no celular e no computador:** no portal, **Vigia → Ativar avisos neste aparelho**, e depois **Testar aviso**. Cada aparelho é ativado uma vez, pelo endereço https. No iPhone, primeiro adicione o portal à Tela de Início e abra por lá; na primeira vez, cole o link do portal (ou só o token de `~/.agy-sdlc/portal.json`) no campo que aparece, porque o app não divide o armazenamento com o Safari. O serviço de push do navegador (Google, Mozilla, Apple ou Microsoft) entrega a mensagem cifrada; ela leva projeto e motivo, nunca token.
- **Webhook (opcional):** só pelo arquivo `~/.agy-sdlc/avisos.json`, campo `"webhook": "https://..."`. Recebe um POST JSON por aviso (formato no `CONTRATO.md`). Não apague o campo `vapid`: trocar a chave perde todos os aparelhos.
- **Testar pelo terminal:** `node <plugin>/hub/agy-hub.mjs aviso --testar`.
- **Tempos:** `~/.agy-sdlc/vigia.json`, só o que quiser mudar. Padrões: `{ "orq_morto_min": 2, "orq_parado_min": 10, "espera_dono_min": 15, "repetir_h": 4, "esperas_min": [2, 5, 15], "estavel_min": 30, "travado_min": 10, "teto_acordadas": 6, "teto_janela_min": 10 }`.
- **Registro:** `~/.agy-sdlc/vigia.jsonl` (os últimos 20 aparecem no painel do portal). Para desligar o vigia: `AGY_SDLC_VIGIA=0` no `~/.profile` e reiniciar o portal.

## 6. Problemas conhecidos

| Sintoma | Causa | Correção |
|---|---|---|
| Terminal do orquestrador vazio, `claude` some logo | aviso do modo bypass não aceito | passo 2.7 |
| Terminal não aceita digitação pelo túnel | origem não declarada ou plugin < 0.15.4 | passo 5.6 |
| doctor: "OpenCode não encontrado" | PATH só no `.bashrc` | passo 2.4 |
| e2e: "app não respondeu", `python` | Ubuntu sem `python` | `python-is-python3` (passo 1.1) |
| e2e 1 sem resultado, tester baixando o Chromium | navegador do Playwright ausente | passo 2.8 |
| `pkill -f <padrão>` derruba o próprio SSH | o padrão casa com a linha de comando do ssh | `pgrep -u agy -x <nome>` ou script em arquivo |
| `.profile` com PATH fixo de outro usuário: `claude` some | `echo "export PATH=$HOME..."` com aspas duplas expandiu na hora | `echo 'export PATH="$HOME/...:$PATH"'` |
| comando colado com `\` no fim da linha quebra | quebras de linha do terminal | colar uma linha por vez |
