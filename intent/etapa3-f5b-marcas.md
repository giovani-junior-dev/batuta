# Intent: F5 parte B — o hub marca o plano pelo que aconteceu, e as fases da demanda grande

Status: approved
Slug: etapa3-f5b-marcas
Data: 2026-12-07
Fase: F5 da etapa 3 (alvo 0.51.0), seções 6.2 (`marcar`), 6.3, 6.5 e o botão Plano de 6.6. Depende de etapa3-f4-sessao-dev e etapa3-f5a-plano na dev (specs/etapa3-ordem.md).

## Problema
Com o plano.html da F5a, ainda falta quem marque as caixas com evidência, e a demanda grande ainda roda como um bloco só.

## Resultado esperado
- `marcar(repo, slug, id, { status, evidencia, run, commit, por })`: único escritor do HTML; troca só `code.status` e `span.evid` daquele item; gravação atômica; evento `marca` em eventos.jsonl.
- Quem marca: T pelo build (commit tocou os arquivos, verify da integração passou, revisão aprovou os itens do dono); A pelo veredito do reviewer (arquivo:linha) e, com tela, pelo tester; V pelo comando rodado pelo hub. Ninguém marca a si mesmo; reprovação devolve `[f]` e põe `[wip]` nas tarefas que voltam.
- O prompt do reviewer lista os A do plano e exige um item por id; id sem item = resultado inválido (volta pelo canal).
- Fases: cada fase do plano é um ciclo (build, review, e2e só das tarefas/critérios da fase); a fase N+1 só começa com a fase N toda `[x]`; `pipeline.json` ganha `fase` e `fases_fechadas`; o document roda uma vez no fim.
- Estúdio: botão "Plano" no card da demanda abre o plano.html (só leitura, sem script).

## Fora do escopo
- Volta seletiva (F6). P3. CHANGELOG, README, versão, site.

## Restrições
- Até 2 devs. Lógica em plano.mjs (estendido) e num módulo novo de fases; stages.mjs/pipeline.mjs/prompts.mjs só com chamadas. Demanda sem plano roda como hoje. e2e por CLI.

## Critério de pronto
- tests/plano-marcas.test.mjs (marca só a caixa, dev não marca a própria tarefa, reviewer sem id é recusado, fase 2 não começa com a fase 1 aberta, HTML byte a byte fora das caixas) e `npm test` passam. P1–P3 de 6.8.
