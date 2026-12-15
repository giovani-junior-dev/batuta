# Intent: T2 — papéis produto, arquiteto e qualidade no hub

Status: approved
Slug: etapa5-t2-papeis
Data: 2026-12-14
Fase: T2 da etapa 5 (onda 1, alvo 0.55.0). Fonte: specs/etapa-5-time-tecnico.html, "Desenho" (Papéis, Os dois arquivos de contexto, Fluxo) e "T2". Roda em paralelo com T1 (identidade e limite por papel) e T3 (spike do Archify).

## Problema
O hub só conhece dev, reviewer, tester, document e gerente, com a lista de papéis repetida em vários arquivos (motores, mcps, pipeline, worker, painel Time, Estúdio). Não há quem seja dono de produto, de arquitetura e de aceite.

## Resultado esperado
- Os papéis `produto`, `arquiteto` e `qualidade` existem no hub: motor, modelo, esforço e MCP no team.json; vagas, doctor, painel Time e Estúdio (cards e i18n).
- Uma fonte única de papéis (`plugin/hub/lib/papeis.mjs`). Nenhuma lista fixa de papéis fora dela.
- Personas `sdlc-produto`, `sdlc-arquiteto` e `sdlc-qualidade` no formato da T1 (frontmatter `escreve:` e `nunca:`; seis seções: Profissão e finalidade, Artefato, Decide e veta, Limite, Régua, Passagem). Nenhum escreve código do produto.
- Contratos de `resultado.json` dos três em `plugin/CONTRATO.md`, entregues por `entregar_resultado`.
- O doctor avisa (não bloqueia) quando arquiteto ou qualidade usam o mesmo modelo do dev.

## Fora do escopo
- Colocar os papéis em estágio de ADW (T4 a T7). Aqui só existem, abrem e entregam.
- policy.mjs e as personas existentes (T1). Versão, CHANGELOG, site.

## Restrições
- Hub só com `node:`. Sem dependência nova. Persona curta e acionável.

## Critério de pronto
- Um projeto de teste abre os três papéis por ACP com o agy falso; cada um entrega resultado válido pelo canal; o painel Time mostra os três. Testes relacionados passam.
