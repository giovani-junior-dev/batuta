# Intent: F9 — várias demandas em voo

Status: approved
Slug: etapa3-f9-vagas
Data: 2026-12-07
Fase: F9 da etapa 3 (alvo 0.55.0). Fonte: specs/etapa-3-esteira-consistente.html, "Phase 10: F9" (10.1 a 10.3). Depende de etapa3-f8-laco na dev (specs/etapa3-ordem.md).

## Problema
Uma demanda por vez; `max_paralelo` vale só dentro da demanda; intents aprovados esperam atrás da demanda mais lenta.

## Resultado esperado
- plugin/hub/lib/vagas.mjs: `proximaVaga(demandas, emUso, team)`; `team.json → max_agentes` (padrão 3) no projeto; ordem: aprovação e revisão > correção > e2e > build novo > batedor.
- `team.json → max_demandas` (padrão 1 = hoje); com 2 ou mais, o laço da F8 abre a demanda seguinte só se a sobreposição do init der vazia.
- Entrega em ordem de chegada à aprovação; a segunda atualiza a branch com a base antes do verify (já é assim).
- Estúdio mostra as demandas em voo lado a lado (a Fábrica fica para depois, se não couber).

## Fora do escopo
- P3 (VPS, fim da etapa). CHANGELOG, README, versão, site.

## Restrições
- Até 2 devs. Sem dependência nova. `max_demandas: 1` é o comportamento de hoje. e2e por CLI.

## Critério de pronto
- tests/vagas.test.mjs (casos de 10.2) e `npm test` passam.
