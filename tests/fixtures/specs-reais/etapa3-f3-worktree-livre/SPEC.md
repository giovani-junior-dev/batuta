## Arquivos e donos
| Arquivo | Dono | Conteúdo |
|---|---|---|
| plugin/hub/lib/remover.mjs (novo) | dev-1 | `removerArquivos({ cwd, caminhos, recursivo })` |
| plugin/hub/lib/canal.mjs | dev-1 | ferramenta `remover_arquivos`, `ferramentasDoPapel(papel)` |
| plugin/hub/mcp-batuta.mjs | dev-1 | `tools/list` por papel |
| tests/canal.test.mjs | dev-1 | só a asserção `FERRAMENTAS.length` (:66) e o que ela arrasta |
| tests/remover.test.mjs (novo) | dev-1 | A1–A4 |
| plugin/hub/lib/rede-local.mjs (novo) | dev-2 | `comandoDeRedeLocal(cmd, { rede, cwd })` |
| plugin/hub/lib/policy.mjs | dev-2 | canal com `remover_arquivos`; curl/wget/Invoke-* pela rede local; `docker compose` só com `ctx.docker` |
| plugin/hub/lib/motores.mjs | dev-2 | env `CI=true`, `npm_config_yes=true` no ACP (`acpDe`) |
| plugin/hub/lib/worker-tui.mjs | dev-2 | envia `env: { CI: 'true', npm_config_yes: 'true' }` no pedido `/api/pty` |
| plugin/estudio/server.mjs | dev-2 | `POST /api/pty` junta `b.env` ao `envLimpo()`, só com as chaves `CI` e `npm_config_yes` |
| plugin/hub/lib/prompts.mjs | dev-2 | só `promptDev` (linhas de regra, ~84-88) |
| plugin/hub/lib/stages.mjs | dev-2 | só a linha do `permBase` (~178): `docker: team.docker === true` |
| tests/permissao.test.mjs (novo) | dev-2 | A5–A9 |
| tests/hub.test.mjs, tests/seguranca.test.mjs, tests/motores.test.mjs | dev-2 | só se uma asserção de política mudar por esta SPEC |

Colisão com a demanda paralela etapa3-f2a-esteira. Ela muda em prompts.mjs `promptTester` e `FORMATO`, e no stages.mjs o refazer, o review e o e2e. Do lado desta demanda, toque em prompts.mjs só em `promptDev` e em stages.mjs só na linha do `permBase`. A frase do tester sobre curl (prompts.mjs:204, conferida em tests/esteira-fix.test.mjs:188) não muda nesta demanda.

### Consumidores dos contratos que mudam (grep do orquestrador, 2026-12-07)
- K1 `FERRAMENTAS`:
  - tests/canal.test.mjs:66 (`length === 2`, dev-1): passa a 3.
  - mcp-batuta.mjs:13 (dev-1).
  - policy.mjs:81-85, regex do canal (dev-2): ganha `remover_arquivos`.
  - worker-tui.mjs `mcp(batuta/*)`: já libera todas.
- K2 regra de negação de comando:
  - tests/hub.test.mjs:37 (`rm -rf src`, `Remove-Item`, `curl https://evil.com`) e tests/seguranca.test.mjs:22-31 (rm, del, Remove-Item, interpretador apagando) seguem negados.
  - tests/motores.test.mjs:65-85: não muda.
- K3 texto do dev (`Não apague arquivos.`, prompts.mjs:86): procure com grep em tests/ asserções sobre esse texto antes de trocar (dev-2).
- K4 env dos agentes:
  - acp.mjs:36 já junta `process.env` + env do motor;
  - a TUI recebe pelo Estúdio (server.mjs:1042, `envLimpo()`).
