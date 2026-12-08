# Intent: F2 — ambiente não é defeito

Status: approved
Slug: etapa3-f2b-ambiente
Data: 2026-12-07
Fase: F2 da etapa 3 (alvo 0.48.0). Fonte: specs/etapa-3-esteira-consistente.html, "Phase 3: F2 Ambiente não é defeito" (3.1 a 3.6), "Regras que valem para todas as fases", "Mapa de colisão". Depende de etapa3-f2a-esteira (mesmos arquivos quentes: stages.mjs, pipeline.mjs).

## Problema
Falha de ambiente vira defeito de produto: um 502 do app virou gap `dono: '*'`; o tester rodou com o app fora do ar (health só antes de abrir o tester) e o curl dele foi negado; todo erro de infra vira `bloqueado` e conta para a pausa dos freios.

## Resultado esperado
- `tipoDaFalha({ estagio, erro, resultado, health })` → infra | ambiente | agente | codigo, função pura em plugin/hub/lib/ambiente.mjs, com tabela de casos reais.
- infra e ambiente levam a `aguardando_infra` (com `p.infra = { tipo, motivo, tentativas, proxima }`), que não conta nos freios nem no thrash; agente segue `bloqueado`.
- `agy-hub retomar-infra` repete o estágio quando a causa some (espera 2, 5, 15 min; `infra.max_retomadas`, padrão 3); esgotou → `bloqueado` "infra esgotada" com alerta e item na caixa.
- Sentinela do app no e2e: health a cada 10 s, queda registrada em runs/e2e-N/app.jsonl; app caiu → o hub sobe uma vez e avisa o tester; critério com 5xx/timeout/conexão recusada e health em falha no mesmo minuto não vira gap.
- `agy-hub saude <slug>` para o tester; reviewer/tester com `bloqueio: "ambiente"` → o hub roda o verify num worktree limpo e devolve ao mesmo agente sem rodada nova; segunda vez → aguardando_infra.

- D-28 (pedido do dono): `.gitattributes` com `merge=union` para docs/progress.md, decisions.md, cronograma.md e bugs.md. Assim, demandas em paralelo não conflitam nesses docs append-only.

## Fora do escopo
- Correções da parte 0 (etapa3-f2a-esteira). F3. P3 (VPS). CHANGELOG, README, versão e site.

## Restrições
- Até 2 devs. Lógica em ambiente.mjs; stages.mjs e pipeline.mjs só com a chamada. Chave no team.json (`infra`). Sem dependência nova. e2e por CLI com agy falso e app falso (200 depois 502) e relógio falso.
- Base: dev. Começa depois que etapa3-f2a-esteira estiver na base.

## Critério de pronto
- tests/ambiente.test.mjs cobre os casos de 3.5; freios.test.mjs e vigia.test.mjs seguem passando; `npm test` passa. P1–P3 da fase.
