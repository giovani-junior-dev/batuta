# Intent: F1 da etapa 3 — canal de entrega do hub (0.47.0)

Status: approved
Slug: etapa3-f1-canal-entrega
Data: 2026-12-06
Fonte: specs/etapa-3-esteira-consistente.html, "Phase 2: F1 Canal de entrega do hub", "Regras que valem para todas as fases" e "Mapa de colisão".

## Problema
O agente entrega o trabalho gravando `resultado.json` numa pasta do hub fora do worktree dele (specs/<slug>/runs/…). Regra de projeto, hook, sandbox ou .gitignore barram essa escrita, e a sessão fecha como "terminou sem resultado" depois de uma cobrança só (caso C3, crm-farma). Resultado com campo errado também só aparece depois que o turno acabou.

## Resultado esperado
- Servidor MCP do hub (`plugin/hub/mcp-batuta.mjs`, stdio, `node:readline`, sem dependência) com `entregar_resultado` e `reportar_bloqueio`, sobre `plugin/hub/lib/canal.mjs` (funções puras sobre `{ runDir, papel, cwd }`).
- O hub grava o resultado (não o agente) e devolve na hora "recebido" ou o erro de validação ao próprio agente, que corrige no mesmo turno.
- O canal entra em toda sessão ACP (agy e OpenCode) e na TUI do agy; a política libera as ferramentas do canal mesmo com `mcp` do papel vazio.
- Ordem de leitura do resultado: canal → bloco ```json``` da resposta → arquivo gravado pelo agente.
- Prompts e cobrança mandam chamar `entregar_resultado`; o caminho do arquivo sai dos prompts dos papéis.
- Evento `{ tipo: 'entrega', via, motor }` e corte nas métricas: entregas por via, por motor.
- Agente falso com os modos de entrega `canal | resposta | arquivo | nenhuma` e `entrega_invalida_primeiro`.
- Chave `team.json → canal` (padrão `true`; `false` volta ao caminho de hoje: bloco json e arquivo).

## Fora do escopo
- `remover_arquivos` (F3), `reportar_reproducao` (F7) e o tratamento de `tipo: ambiente` (F2): aqui o bloqueio só registra o tipo.
- Prompt do batedor (continua com o caminho do arquivo; ele ganha o canal de graça pelo worker).
- P3 (VPS, 3 demandas seguidas sem "terminou sem resultado"): validação no fim da etapa.
- CHANGELOG, README, versão e site.

## Restrições
- Arquivos quentes (worker.mjs, worker-tui.mjs, acp.mjs, policy.mjs, prompts.mjs, resultado.mjs, stages.mjs): módulo novo, gancho mínimo.
- Sem dependência nova. Texto que chega pelo canal é validado por esquema, mascarado e limitado em tamanho.
- O canal só escreve no runDir da sessão; nenhum caminho vem do agente.
- Demanda sem UI: e2e por CLI no worktree de integração, sem navegador.
- No máximo 2 devs, donos disjuntos, sem import cruzado entre as tarefas.
- verify = npm test (25–30 min), teto 3600 s.

## Critério de pronto
- P1: numa demanda do agy falso no modo canal, nenhum agente pede permissão de escrita fora do próprio cwd para entregar.
- P2: resultado com campo errado não fecha a sessão: o agente recebe o erro e corrige no mesmo turno, sem cobrança.
- `node tests/rodar.mjs tests/canal.test.mjs tests/canal-textos.test.mjs` passa; `npm test` passa (incluindo resultado.test.mjs e revisao-rodadas.test.mjs do f14).
