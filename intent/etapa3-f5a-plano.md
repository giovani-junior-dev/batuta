# Intent: F5 parte A — o plano HTML vira a fonte da SPEC e o gate da aprovação

Status: approved
Slug: etapa3-f5a-plano
Data: 2026-12-07
Fase: F5 da etapa 3 (alvo 0.51.0), seções 6.1, 6.2 (leitura), 6.4 e 6.6. Fonte: specs/etapa-3-esteira-consistente.html, "Phase 6: F5". Depende só da F1 (na dev). Arquivos disjuntos de F2a, F3, F2b e F4, então roda em paralelo com elas (specs/etapa3-ordem.md).

## Problema
A SPEC é markdown que ninguém marca, e o `approve` aceita qualquer arquivo em `--rubrica`. O dono não tem um lugar para ver "o que foi pedido e o que foi provado".

## Resultado esperado
- A planf3 da F0 ganha o formato do time: regras de ouro da planejar-spec, dois modelos (`modelos/curto.html`, `modelos/faseado.html`) com os atributos `data-id`/`data-tipo`/`data-dono`/`data-arquivos`/`data-por` e `code.status`; commands/plan.md manda usar a planf3; a planejar-spec vira aviso de uma linha.
- plugin/hub/lib/plano.mjs: `lerPlano(html)` (fases, itens, donos, arquivos, status; leitor de atributos restrito, sem dependência; id ausente ou repetido é erro; ids normalizados).
- `agy-hub plano gerar <slug>` escreve SPEC.md e tarefas/dev-N.md a partir de docs/planos/<slug>/plano.html com o cabeçalho "gerado de … em <hash>; não edite"; init e stage recusam plano mudado sem gerar; `Status: approved` sai do `data-status`.
- plano.html entra nos sempre protegidos para agentes.
- `approve` recusa com a lista dos ids não `[x]` ou sem evidência quando a demanda tem plano; `--rubrica` vira opcional (nota). Skill aprovar atualizada.
- Demanda antiga só com SPEC.md segue como hoje.

## Fora do escopo
- Quem marca as caixas e as fases da demanda grande (6.3, 6.5: etapa3-f5b-marcas). Botão "Plano" no Estúdio (vai com a F5b). P3. CHANGELOG, README, versão, site.

## Restrições
- Até 2 devs. Sem dependência nova. Não toca stages.mjs, pipeline.mjs, prompts.mjs (a conferência de hash no stage entra como uma chamada em agy-hub.mjs `stage`, antes de chamar stages). e2e por CLI.

## Critério de pronto
- tests/plano.test.mjs (leitura, geração idêntica à forma atual, hash, approve com caixa aberta/fechada, demanda sem plano) e `npm test` passam.
