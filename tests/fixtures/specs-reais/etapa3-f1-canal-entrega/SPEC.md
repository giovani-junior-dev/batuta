## Arquivos e donos
| Arquivo | Dono | Conteúdo |
|---|---|---|
| plugin/hub/lib/canal.mjs (novo) | dev-1 | ferramentas como funções puras; sessão do canal (env ou registro por cwd); textos de entrega e cobrança |
| plugin/hub/lib/canal-sessao.mjs (novo) | dev-1 | registro da sessão por cwd (TUI) e cadastro global do `batuta` no agy |
| plugin/hub/mcp-batuta.mjs (novo) | dev-1 | protocolo MCP por stdio (`node:readline`), sem dependência |
| plugin/hub/lib/acp.mjs | dev-1 | `mcpCanal()` |
| plugin/hub/lib/resultado.mjs | dev-1 | `entregaDoRun()` (ordem de leitura) |
| plugin/hub/lib/worker.mjs | dev-1 | canal na sessão ACP, ordem de leitura, cobrança, evento `entrega` |
| plugin/hub/lib/worker-tui.mjs | dev-1 | canal na TUI (registro, `mcp(batuta/*)`), ordem de leitura, cobrança, evento `entrega` |
| plugin/hub/lib/stages.mjs | dev-1 | uma linha em `executarNoMotor`: `canal` do team.json |
| tests/fake-agy.mjs | dev-1 | modos de entrega |
| tests/canal.test.mjs (novo) | dev-1 | canal, MCP stdio, registro, worker ACP/TUI-registro, P1, P2 |
| plugin/hub/lib/policy.mjs | dev-2 | ferramentas do canal sempre liberadas |
| plugin/hub/lib/prompts.mjs | dev-2 | `fim()` e `secaoPassagem()` sem o caminho do arquivo |
| plugin/hub/lib/metricas.mjs | dev-2 | `entregasPorVia()` e corte em `metricas()` |
| plugin/agy-plugin/agents/sdlc-dev.md, sdlc-reviewer.md, sdlc-tester.md, sdlc-document.md | dev-2 | passo de entrega cita a ferramenta |
| plugin/agy-plugin/rules/AGENTS.md | dev-2 | linha 37: entrega pela ferramenta |
| plugin/CONTRATO.md | dev-2 | seção "Canal batuta" e eventos `entrega`/`entrega_canal` |
| tests/canal-textos.test.mjs (novo) | dev-2 | política, prompts, métricas, textos |
| tests/passagem.test.mjs | dev-2 | só a asserção da linha 185 (caminho do resultado no prompt de passagem) |

### Consumidores dos contratos que mudam (grep do orquestrador, 2026-12-06)
Contrato K1 — `resultado.json` do run (quem grava passa a ser o hub; caminho e formato iguais):
| Consumidor | O que faz hoje | Dono nesta demanda | O que muda |
|---|---|---|---|
| plugin/hub/lib/worker.mjs:37,270,297,327 | valida o arquivo, espera no "assumido", grava o bloco json | dev-1 | lê por `entregaDoRun()`; o "assumido" segue com `validarResultado` (o canal grava o mesmo arquivo) |
| plugin/hub/lib/worker-tui.mjs:120,290,308,316 | idem na TUI | dev-1 | idem |
| plugin/hub/lib/resultado.mjs | `validarResultado`, `resultadoDaResposta`, `validarObjeto` | dev-1 | soma `entregaDoRun()`; as três funções não mudam |
| plugin/hub/lib/stages.mjs:279,295,353,569 | passa o caminho ao prompt; lê `r.resultado` (`status: 'bloqueado'`, `bloqueio`) | dev-1 (só a linha de `executarNoMotor`) | nada além de `canal`; `r.resultado` mantém o formato |
| plugin/hub/lib/passagem.mjs:222 | passa o caminho a `secaoPassagem` | sem mudança | o parâmetro segue; o texto sai em prompts.mjs (dev-2) |
| plugin/hub/lib/batedor.mjs:438 | prompt próprio com o caminho | sem mudança | ganha o canal pelo worker; prompt igual |
| plugin/hub/lib/alertas.mjs:11,14 | texto de ação cita resultado.json | sem mudança | o arquivo continua existindo |
| plugin/hub/lib/vigia.mjs | lê eventos e pipeline, não o resultado.json | sem mudança | — |
| plugin/estudio/modelo.mjs:77,282 (Estúdio e Fábrica) | estado do card pelo `status`/`veredito` do arquivo | sem mudança | o canal grava o arquivo na hora da chamada, como o agente gravava |
| plugin/hub/painel/server.mjs:35 | idem no painel | sem mudança | idem |
| tests/resultado.test.mjs:75-76,129 | evento `resultado_pela_resposta` | dev-1 (só se quebrar) | continua quando a via é `resposta` |

Contrato K2 — texto do prompt com o caminho do resultado: `tests/fake-agy.mjs:37` (dev-1: troca pela env do canal), `tests/passagem.test.mjs:185` (dev-2), `tests/batedor.test.mjs:229` (prompt do batedor não muda), `tests/licoes.test.mjs:181` (cabeçalho `## Entrega (obrigatório)` fica igual), `tests/resultado.test.mjs:51-61` (asserções do texto antigo do `fim()`; emenda do build 2).

Emenda do build 2 (orquestrador, 2026-12-07): o grep da K2 deixou de fora dois consumidores, e o verify da integração caiu neles. Os dois ajustes passam ao dev-2 só nesta correção, porque o dev-1 não roda nela:
- `tests/fake-agy.mjs`, só a condição de entrega (`if (resultado && !pular)`): sem `BATUTA_RUN_DIR` (canal desligado), o prompt novo não traz caminho, e hoje o agy falso não entrega nada nem no modo `resposta`. Os modos `resposta`, `canal`, `bloqueio` e `nenhuma` não dependem do caminho; só o modo `arquivo` grava arquivo, e só quando há caminho. Falham por isso os testes de `tests/canal.test.mjs` "e2e ACP com canal false…" e "e2e ACP: bloqueio pelo canal e canal desligado com resposta".
- `tests/resultado.test.mjs:51-61` ("prompt de todo papel…"): passa a conferir o texto do C10 (`entregar_resultado`, bloco ```json```, `reportar_bloqueio` e o caminho passado em `resultado` ausente) em vez de "pasta de execução do hub", "não é arquivo do projeto", "regras de escrita… não valem" e "última mensagem".

Contrato K3 — texto da cobrança: `tests/fake-agy.mjs:114` casa `/Falta o resultado/` → a cobrança nova começa por "Falta o resultado" (dev-1).

Contrato K4 — retorno de `rodarAgente`/`rodarAgenteTui`: `stages.mjs` (`ok`, `resultado`, `erro`, `fase`, `pelaResposta`) → igual; soma `via` (dev-1).

Contrato K5 — política de MCP (`policy.mjs`): `tests/hub.test.mjs:45` (`MCP Tool browser_navigate` segue negado sem `mcp` no papel) → dev-2 confere que continua passando.
