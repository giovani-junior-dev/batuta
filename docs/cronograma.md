# Cronograma

_Gerado pelo hub do agy-sdlc a partir de `.agy-sdlc/eventos.jsonl`. Não edite à mão._

| Demanda | Início | Fim | Duração | Tentativas de build | Estado |
|---|---|---|---|---|---|
| etapa3-f0-skills-orquestrador | 05/12/2026, 00:29 | — | 4h 18min (até agora) | 4 | rodando |
| fix-esteira-0461 | 05/12/2026, 04:53 | — | 3h 20min (até agora) | 3 | esgotado |
| etapa3-f1-canal-entrega | 06/12/2026, 17:08 | 07/12/2026, 08:01 | 14h 53min | 3 | concluido |
| fix-resumo-relogio | 06/12/2026, 17:57 | 06/12/2026, 23:04 | 5h 6min | 1 | concluido |
| etapa3-f2a-esteira | 07/12/2026, 08:08 | — | 4h 13min (até agora) | 3 | bloqueado |
| etapa3-f3-worktree-livre | 07/12/2026, 08:08 | 07/12/2026, 11:17 | 3h 8min | 2 | concluido |
| etapa3-f5a-plano | 07/12/2026, 09:59 | — | 5h 47min (até agora) | 4 | bloqueado |
| etapa3-f2b-ambiente | 07/12/2026, 12:22 | — | 3h 22min (até agora) | 1 | bloqueado |
| etapa3-f2a-esteira | 07/12/2026, 08:08 | 07/12/2026, 11:55 | 3h 47min | 3 | concluido |
| etapa3-f3-worktree-livre | 07/12/2026, 08:08 | 07/12/2026, 11:17 | 3h 8min | 2 | concluido |
| etapa3-f5a-plano | 07/12/2026, 09:59 | — | 1h 31min (até agora) | 1 | bloqueado |
| etapa3-f2a-esteira | 07/12/2026, 08:08 | — | 2h 1min (até agora) | 2 | em andamento |
| etapa3-f3-worktree-livre | 07/12/2026, 08:08 | — | 2h 51min (até agora) | 2 | bloqueado |
| etapa3-f5a-plano | 07/12/2026, 09:59 | — | 32min 34s (até agora) | 1 | bloqueado |

## etapa3-f0-skills-orquestrador

| Estágio | Tentativa | Resultado | Início | Duração | Motivo |
|---|---|---|---|---|---|
| build | 1 | infra (dev-2, repetição 1) | 05/12/2026, 00:31 | 0s | agente terminou sem resultado valido: resultado.json nao existe |
| build | 1 | infra (dev-2, repetição 2) | 05/12/2026, 00:33 | 0s | agente terminou sem resultado valido: resultado.json nao existe |
| build | 1 | erro | 05/12/2026, 00:29 | 3min 49s | dev-1 bloqueado: Nenhum arquivo do projeto foi alterado e os testes não foram executados; não há evidência para declarar os critérios atendi |
| build | 1 | infra (dev-2, repetição 1) | 05/12/2026, 00:35 | 0s | agente terminou sem resultado valido: resultado.json nao existe |
| build | 1 | infra (dev-1, repetição 1) | 05/12/2026, 00:36 | 0s | agente terminou sem resultado valido: resultado.json nao existe |
| build | 1 | erro | 05/12/2026, 01:12 | 16min 48s | dev-2 bloqueado: O verify obrigatório npm test permanece vermelho em testes fora dos arquivos autorizados: tests/hooks.test.mjs:47, tests/mo |
| build | 1 | fail | 05/12/2026, 01:30 | 26min 58s | verify da integração falhou |
| build | 2 | fail | 05/12/2026, 01:58 | 26min 57s | verify da integração falhou |
| build | 2 | fail | 05/12/2026, 02:27 | 28min 38s | verify da integração falhou |
| build | 3 | pass | 05/12/2026, 02:57 | 19min 7s | 2 dev(s) integrados; verify: pass |
| review | 3 | fail | 05/12/2026, 03:16 | 12min 0s | revisão reprovada: 8 gap(s) (lentes: conformidade, arquitetura, testes, seguranca) |
| build | 4 | pass | 05/12/2026, 03:28 | 31min 53s | 2 dev(s) integrados; verify: pass |
| review | 4 | pass | 05/12/2026, 04:00 | 2min 35s | revisão aprovada (28 itens) · rodada 2 |
| e2e | 4 | erro | 05/12/2026, 04:03 | 1min 16s | tester bloqueado: Execucao do teste nao iniciou: a primeira chamada de terminal (curl para http://127.0.0.1:4790/) foi rejeitada e o passo s |
| e2e | 4 | erro | 05/12/2026, 04:05 | 1min 18s | tester bloqueado: App sem token de acesso: a UI carrega em http://127.0.0.1:4790/ mas o hub responde 403 Forbidden em todos os endpoints de  |
| e2e | 4 | pass | 05/12/2026, 04:07 | 3min 23s | e2e 10/10 |
| document | 4 | pass | 05/12/2026, 04:11 | 2min 2s | documentação: docs/bugs.md, docs/decisions.md, docs/progress.md, docs/cronograma.md |
| aprovar | 4 | pass | 05/12/2026, 04:13 | 17min 45s | aprovado pelo orquestrador (specs/etapa3-f0-skills-orquestrador/aprovacao.md) |

## fix-esteira-0461

| Estágio | Tentativa | Resultado | Início | Duração | Motivo |
|---|---|---|---|---|---|
| build | 1 | erro | 05/12/2026, 04:53 | 39min 57s | dev-2 bloqueado: tests/revisao.test.mjs falha em 3 asserções não relacionadas à porta: nos testes de revisão automática/cross review, espera |
| build | 1 | fail | 05/12/2026, 05:40 | 40min 19s | verify da integração falhou |
| build | 2 | erro | 05/12/2026, 06:21 | 8min 28s | dev-1 bloqueado: Para cumprir a correção exigida (gate aceitar somente SPEC.md, tarefas/*.md e orientacao.md da própria demanda no commit de |
| build | 2 | pass | 05/12/2026, 06:30 | 39min 38s | 2 dev(s) integrados; verify: pass |
| review | 2 | fail | 05/12/2026, 07:10 | 11min 44s | revisão reprovada: 9 gap(s) (lentes: conformidade, arquitetura, testes, seguranca) |
| build | 3 | erro | 05/12/2026, 07:22 | 11min 8s | dev-1 bloqueado: A correção completa de K1/K9 precisa estender a política de segurança interna de commitar() em plugin/hub/lib/git.mjs para  |
| build | 3 | pass | 05/12/2026, 07:34 | 31min 43s | 2 dev(s) integrados; verify: pass |
| review | 3 | pass | 05/12/2026, 08:05 | 2min 27s | revisão aprovada (27 itens) · rodada 2 |
| e2e | 3 | fail | 05/12/2026, 08:08 | 1min 49s | e2e reprovado 0/11 |

## etapa3-f1-canal-entrega

| Estágio | Tentativa | Resultado | Início | Duração | Motivo |
|---|---|---|---|---|---|
| build | 1 | erro | 06/12/2026, 17:08 | 45min 18s | dev-2 bloqueado: A11 não pode ser concluído sem alterar plugin/hub/lib/worker.mjs e plugin/hub/lib/worker-tui.mjs, arquivos atribuídos ao de |
| build | 1 | fail | 06/12/2026, 23:07 | 29min 45s | verify da integração falhou: 3 teste(s): e2e ACP: bloqueio pelo canal e canal desligado com resposta; e2e ACP com canal false: resposta JSON |
| build | 2 | pass | 06/12/2026, 23:41 | 29min 24s | 2 dev(s) integrados; verify: pass |
| review | 2 | fail | 07/12/2026, 00:10 | 6min 22s | revisão reprovada: 10 gap(s) (lentes: conformidade, arquitetura, testes, seguranca) |
| build | 2 | pass | 07/12/2026, 00:18 | 31min 30s | 2 dev(s) integrados; verify: pass |
| review | 2 | fail | 07/12/2026, 04:50 | 10min 14s | revisão reprovada: 2 gap(s) · rodada 2 |
| build | 3 | erro | 07/12/2026, 05:01 | 28min 17s | dev-1 bloqueado: A suíte de verify exigida não passou. Comando: node tests/rodar.mjs tests/canal.test.mjs tests/resultado.test.mjs tests/rev |
| build | 3 | pass | 07/12/2026, 05:36 | 24min 17s | 2 dev(s) integrados; verify: pass |
| review | 3 | pass | 07/12/2026, 06:00 | 1min 27s | revisão aprovada (32 itens) · rodada 3 |
| e2e | 3 | infra (tester, repetição 1) | 07/12/2026, 06:18 | 0s | agente terminou sem resultado valido: resultado.json nao existe |
| e2e | 3 | fail | 07/12/2026, 06:02 | 26min 0s | e2e reprovado 12/13 |
| build | 3 | pass | 07/12/2026, 06:31 | 17min 59s | 2 dev(s) integrados; verify: pass |
| review | 3 | pass | 07/12/2026, 06:49 | 11min 13s | revisão aprovada (32 itens) · rodada 4 |
| e2e | 3 | pass | 07/12/2026, 07:01 | 5min 41s | e2e 13/13 |
| document | 3 | pass | 07/12/2026, 07:06 | 1min 43s | documentação: docs/bugs.md, docs/cronograma.md, docs/decisions.md, docs/progress.md |
| document | 3 | pass | 07/12/2026, 07:20 | 1min 0s | documentação: docs/bugs.md, docs/cronograma.md |
| aprovar | 3 | pass | 07/12/2026, 07:21 | 8min 39s | aprovado pelo orquestrador (specs/etapa3-f1-canal-entrega/aprovacao.md) |

## fix-resumo-relogio

| Estágio | Tentativa | Resultado | Início | Duração | Motivo |
|---|---|---|---|---|---|
| build | 1 | pass | 06/12/2026, 17:57 | 17min 53s | 1 dev(s) integrados; verify: pass |
| review | 1 | fail | 06/12/2026, 18:15 | 1min 36s | revisão reprovada: 1 gap(s) |
| build | 1 | pass | 06/12/2026, 18:17 | 16min 36s | 1 dev(s) integrados; verify: pass |
| review | 1 | pass | 06/12/2026, 18:34 | 1min 4s | revisão aprovada (6 itens) · rodada 2 |
| aprovar | 1 | pass | 06/12/2026, 18:35 | 7min 54s | aprovado pelo orquestrador (specs/fix-resumo-relogio/aprovacao.md) |

## etapa3-f2a-esteira

| Estágio | Tentativa | Resultado | Início | Duração | Motivo |
|---|---|---|---|---|---|
| build | 1 | fail | 07/12/2026, 08:08 | 1h 7min | verify da integração falhou: 1 teste(s): windowsHide: toda chamada de processo filho esconde a janela no Windows |
| build | 2 | pass | 07/12/2026, 09:15 | 32min 49s | 2 dev(s) integrados; verify: pass |
| review | 2 | fail | 07/12/2026, 09:48 | 18min 59s | revisão reprovada: 2 gap(s) |
| build | 3 | pass | 07/12/2026, 10:08 | 1h 12min | 2 dev(s) integrados; verify: pass |
| review | 3 | pass | 07/12/2026, 11:21 | 2min 54s | revisão aprovada (30 itens) · rodada 2 |
| e2e | 3 | pass | 07/12/2026, 11:24 | 16min 20s | e2e 13/13 |
| document | 3 | pass | 07/12/2026, 11:41 | 1min 55s | documentação: docs/bugs.md, docs/cronograma.md, docs/decisions.md, docs/progress.md |
| aprovar | 3 | pass | 07/12/2026, 11:43 | 12min 37s | aprovado pelo orquestrador (specs/etapa3-f2a-esteira/aprovacao.md) |

## etapa3-f3-worktree-livre

| Estágio | Tentativa | Resultado | Início | Duração | Motivo |
|---|---|---|---|---|---|
| build | 1 | pass | 07/12/2026, 08:08 | 55min 53s | verify instável: Estúdio, batedor: cartão (estado), rodar recusado sem visão, recusar e conferir só pela página |
| review | 1 | fail | 07/12/2026, 09:04 | 4min 29s | revisão reprovada: 6 gap(s) (lentes: conformidade, arquitetura, testes, seguranca) |
| build | 2 | erro | 07/12/2026, 09:09 | 12min 54s | dev-1 bloqueado: A SPEC exige proteção TOCTOU também no Windows. Não há, na API Node.js usada aqui, remoção relativa a handle de diretório;  |
| build | 2 | pass | 07/12/2026, 09:22 | 41min 47s | 2 dev(s) integrados; verify: pass |
| review | 2 | pass | 07/12/2026, 10:04 | 12min 41s | revisão aprovada (21 itens) · rodada 2 |
| e2e | 2 | pass | 07/12/2026, 10:17 | 14min 35s | e2e 10/10 |
| document | 2 | pass | 07/12/2026, 10:33 | 2min 50s | documentação: docs/bugs.md, docs/cronograma.md, docs/decisions.md, docs/progress.md |
| aprovar | 2 | pass | 07/12/2026, 10:35 | 23min 40s | aprovado pelo orquestrador (specs/etapa3-f3-worktree-livre/aprovacao.md) |

## etapa3-f5a-plano

| Estágio | Tentativa | Resultado | Início | Duração | Motivo |
|---|---|---|---|---|---|
| build | 1 | erro | 07/12/2026, 10:00 | 30min 54s | dev-1 bloqueado: A9 exige negar escrita de agente em `docs/planos/x/plano.html`, mas a lógica de `decidir` está em `plugin/hub/lib/policy.mj |
| build | 1 | fail | 07/12/2026, 10:32 | 58min 27s | verify da integração falhou: 2 teste(s): portaLivre continua coberta e a skill documenta consumidores do contrato; plano caminho exige adoçã |
| build | 2 | fail | 07/12/2026, 11:31 | 44min 30s | verify da integração falhou: 1 teste(s): plano caminho exige adoção e slug válido |
| build | 3 | pass | 07/12/2026, 12:16 | 38min 59s | verify instável: portal: "Novo projeto" vazio cria, adota, commita e liga o Estúdio; ocioso é medido e o supervisor para |
| review | 3 | erro | 07/12/2026, 12:55 | 4min 57s | reviewer bloqueado: Reprovado por 4 gaps de conformidade. A estrutura principal, CLI, hash, proteção e gates existem; porém o HTML contratua |
| review | 3 | fail | 07/12/2026, 13:01 | 3min 23s | revisão reprovada: 14 gap(s) (lentes: conformidade, arquitetura, testes, seguranca) |
| build | 3 | pass | 07/12/2026, 13:05 | 52min 38s | 2 dev(s) integrados; verify: pass |
| review | 3 | fail | 07/12/2026, 13:58 | 2min 25s | revisão reprovada: 2 gap(s) · rodada 2 |
| build | 4 | pass | 07/12/2026, 14:00 | 57min 14s | 2 dev(s) integrados; verify: pass |
| review | 4 | pass | 07/12/2026, 14:59 | 3min 46s | revisão aprovada (19 itens) · rodada 3 |
| e2e | 4 | fail | 07/12/2026, 15:04 | 3min 6s | e2e não executado por ambiente: A1, A2, A3, A4, A5, A6, A7, A9, A10 |
| e2e | 4 | fail | 07/12/2026, 15:08 | 2min 11s | e2e não executado por ambiente: A1, A2, A3, A4, A5, A6, A7, A8, A9 |
| e2e | 4 | pass | 07/12/2026, 15:11 | 2min 47s | e2e 10/10 |
| document | 4 | pass | 07/12/2026, 15:14 | 3min 57s | documentação: docs/bugs.md, docs/cronograma.md, docs/decisions.md, docs/progress.md |
| aprovar | 4 | pass | 07/12/2026, 15:18 | 28min 45s | aprovado pelo orquestrador (specs/etapa3-f5a-plano/aprovacao.md) |

## etapa3-f2b-ambiente

| Estágio | Tentativa | Resultado | Início | Duração | Motivo |
|---|---|---|---|---|---|
| build | 1 | erro | 07/12/2026, 12:23 | 35min 0s | dev-1 bloqueado: Conflito de especificação/teste reportado ao hub: SPEC.md:45–58 determina que timeout de verify é infra e transiciona para  |
| build | 1 | fail | 07/12/2026, 12:58 | 1h 5min | verify da integração falhou: 5 teste(s): e2e ACP: watchdog encerra agente travado e o processo batuta filho; pipeline: thrash e esgotamento; |
| build | 1 | erro | 07/12/2026, 14:04 | 26min 40s | dev-2 bloqueado: A suíte de escopo exigida passou (89/89), mas `node tests/rodar.mjs tests/hub.test.mjs tests/canal.test.mjs` apresentou 4 f |
| build | 1 | fail | 07/12/2026, 14:31 | 1h 14min | conflito ao integrar |

