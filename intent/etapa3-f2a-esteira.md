# Intent: F2 parte 0 — correções da esteira (refazer, contador de ambiente, e2e por CLI, base do review, entrega pelo Estúdio, credencial)

Status: approved
Slug: etapa3-f2a-esteira
Data: 2026-12-07
Fase: F2 da etapa 3 (alvo 0.48.0), parte 0. Fonte: specs/etapa-3-esteira-consistente.html ("Phase 3: F2", "Regras que valem para todas as fases", "Mapa de colisão") e docs/bugs.md (B1, B2, D-25, D-26, K3).

## Problema
A esteira travou a F0 e a F1 por defeitos dela mesma:
- D-16/B1/B2: o refazer (`refazer_apos`) dispara com re-review que converge (10 → 2 gaps) e volta ao `commit_inicial` do init, apagando trabalho aprovado e o merge da base feito depois.
- D-26: `tentativas_ambiente` conta negação da política até em estágio que passou, soma a demanda inteira e não zera; um document que passou ficou bloqueado.
- D-25: o e2e por CLI reprova por ambiente: o shell do tester corta em 120 s e a política nega escrita em pasta temporária; critério não executado por ambiente vira fail e manda a demanda ao build.
- D-24: o review compara com a base local (`main...HEAD`), que o `entregar` via GitHub não atualiza; acusou como fora de escopo o que já estava na base.
- D-21: o botão Estúdio → Freios → Entregar como dono não mostrou resultado e o clique não chegou ao hub.
- D-23: o `entregar` devolve o erro cru do git quando falta credencial ("could not read Username").

## Resultado esperado
- Refazer só com reprovações sem convergência (mesmo conjunto de gaps ou maior); checklist que encolhe nunca refaz. Refazer volta à ponta atual da base e nunca descarta trabalho aprovado pela revisão nem merge da base feito depois.
- `tentativas_ambiente` só conta em resultado fail/erro; negação só conta se o agente terminou bloqueado ou sem resultado; o contador zera quando o estágio passa.
- O tester ganha a pasta `runDir/tmp` liberada; critério "não executado por ambiente" (teto do shell, escrita negada) vira ambiente, não fail; e2e reprovado só por ambiente não volta ao build.
- O review compara com a base atualizada (`origin/<base>` depois de fetch, quando há remoto) e o `entregar` faz fast-forward da base local depois do merge no GitHub.
- O botão Entregar como dono chama o hub, mostra o resultado (ok ou erro com motivo) e registra evento.
- Falha de credencial do git no `entregar` vira instrução: "rode gh auth setup-git".

## Fora do escopo
- O restante da F2 (aguardando_infra, retomada sozinha, sentinela do app, tipoDaFalha): demanda etapa3-f2b-ambiente.
- F3 (remover_arquivos, rede local, comandos de dev): demanda etapa3-f3-worktree-livre.
- P3 (VPS). CHANGELOG, README, versão e site.

## Restrições
- Até 2 devs. Sem dependência nova. Módulo novo e gancho mínimo nos arquivos quentes (stages.mjs, pipeline.mjs). Toda mudança de comportamento com chave no team.json quando fizer sentido; o padrão novo vale com teste que prova.
- e2e por CLI no worktree de integração, sem navegador (a parte do Estúdio é conferida pela rota HTTP com curl em 127.0.0.1 ou por teste).
- Base: dev.

## Critério de pronto
- Testes novos provam cada correção (refazer com e sem convergência, contador de ambiente, e2e só-ambiente, base do review, rota do Estúdio, mensagem de credencial) e `npm test` passa.
