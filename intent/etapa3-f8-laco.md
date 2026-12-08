# Intent: F8 — o laço anda sem o orquestrador

Status: approved
Slug: etapa3-f8-laco
Data: 2026-12-07
Fase: F8 da etapa 3 (alvo 0.54.0). Fonte: specs/etapa-3-esteira-consistente.html, "Phase 9: F8" (9.1 a 9.3). Depende de etapa3-f6-volta-seletiva e etapa3-f7-tipos na dev (specs/etapa3-ordem.md).

## Problema
O orquestrador roda cada stage e decide o próximo; quando ele espera, morre ou perde cota, a esteira para, e o vigia só o acorda depois de 2 a 10 min.

## Resultado esperado
- plugin/hub/lib/laco.mjs: `passo(repo, agora)` puro e idempotente → `[{ slug, acao: 'stage'|'retomar_infra'|'acordar_orq'|'nada', motivo }]`, lendo pipeline.json, freios, pausa, parada e sessoes.json; não roda o que a trava do slug segura.
- Casca no Estúdio: o laço de 60 s passa a 30 s e também roda logo depois de cada fim de estágio; roda o stage como processo filho com a trava de hoje.
- Acorda o orquestrador (pela rota do vigia) só em aguardando_aprovacao, bloqueado tipo agente, thrash e esgotado, com o resumo de estado.
- Respeita freios, pausa, dreno e limites do dia.
- orquestrador.md: "o hub roda os estágios; você trata o que ele te traz"; o stage manual continua valendo.
- Chave `team.json → laco: "hub" | "orquestrador"`; padrão "orquestrador" até a validação na VPS (P3 da etapa), depois "hub".

## Fora do escopo
- Vagas e várias demandas (F9). P3 (a validação na VPS fica para o fim da etapa). CHANGELOG, README, versão, site.

## Restrições
- Até 2 devs. Sem dependência nova. Com `laco: "orquestrador"`, nada muda. e2e por CLI com relógio falso, agy falso e Estúdio real em porta livre sem orquestrador vivo.

## Critério de pronto
- tests/laco.test.mjs (casos de 9.2) e `npm test` passam.
