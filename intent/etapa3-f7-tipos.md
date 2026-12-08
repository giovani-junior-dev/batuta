# Intent: F7 — fluxo por tipo de demanda

Status: approved
Slug: etapa3-f7-tipos
Data: 2026-12-07
Fase: F7 da etapa 3 (alvo 0.53.0). Fonte: specs/etapa-3-esteira-consistente.html, "Phase 8: F7" (8.1 a 8.4). Depende de etapa3-f5b-marcas na dev; roda em paralelo com etapa3-f6-volta-seletiva (specs/etapa3-ordem.md).

## Problema
Só existem os ADW feature e hotfix. Bug passa sem reprodução (TDD é só um pedido no prompt) e demanda só de texto sobe o app para o e2e.

## Resultado esperado
- ADW por tipo: feature, bug (`reproduzir`, build, review, e2e só se `Tela: sim`, aprovar), docs (build, review, aprovar), hotfix. O intent ganha `Tipo:` e `Tela:`; o init escolhe o ADW.
- Demanda docs cujo diff toca arquivo fora de docs/, *.md e imagens reprova no build com gap claro.
- Estágio `reproduzir`: o dev escreve o teste que falha pelo motivo do bug e chama `reportar_reproducao({ teste, comando })`; o hub roda o comando no commit da base num worktree limpo e exige falha citando o teste (V "reproduz"); no fim do build roda de novo e exige que passe (V "corrigido"). Sem reprodução depois de 2 tentativas: bloqueado tipo agente "não consegui reproduzir", na caixa do dono.
- O reviewer de bug recebe "a causa foi corrigida ou só o sintoma?".

## Fora do escopo
- Volta seletiva (F6), laço (F8), vagas (F9). P3. CHANGELOG, README, versão, site.

## Restrições
- Até 2 devs. Lógica em reproducao.mjs; stages/pipeline/prompts só chamadas; não tocar no corpo do e2e nem em proximoEstagio (F6). feature e hotfix sem mudança. e2e por CLI com repositório temporário com bug de verdade.

## Critério de pronto
- tests/reproducao.test.mjs (casos de 8.3) e `npm test` passam.
