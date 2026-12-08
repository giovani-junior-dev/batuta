# Intent: F6 — a reprovação volta só ao necessário

Status: approved
Slug: etapa3-f6-volta-seletiva
Data: 2026-12-07
Fase: F6 da etapa 3 (alvo 0.52.0). Fonte: specs/etapa-3-esteira-consistente.html, "Phase 7: F6" (7.1 a 7.3). Depende de etapa3-f5b-marcas na dev (specs/etapa3-ordem.md).

## Problema
Qualquer fail volta ao build e percorre a lista inteira: uma falha de texto no e2e refaz review, e2e e document; uma reprovação na aprovação refaz tudo.

## Resultado esperado
- plugin/hub/lib/rota.mjs: `proximoEstagio(p, { origem, delta })`, função pura, com a regra de 7.1.
- `pipeline.json → aprovados: { review, e2e, document }` (commit de cada aprovação); `transicionar` usa `proximoEstagio` em vez de seguir a lista.
- "Código do app" = arquivo fora de tests/, docs/ e de `team.json → teste_globs`.
- Tester em modo delta: prompt com os critérios em `[f]` por inteiro e os outros de relance.
- Chave `team.json → volta_seletiva` (padrão true); false é o comportamento de hoje.

## Fora do escopo
- F7, F8, F9. P3. CHANGELOG, README, versão, site.

## Restrições
- Até 2 devs. Lógica em rota.mjs; pipeline.mjs/stages.mjs/prompts.mjs só chamadas. A entrega continua barrando commit depois da revisão (gate da etapa 2). e2e por CLI.

## Critério de pronto
- tests/rota.test.mjs (tabela de proximoEstagio + demanda do agy falso reprovada em cada estágio) e, com `volta_seletiva: false`, os testes atuais do pipeline sem mudança; `npm test` passa.
