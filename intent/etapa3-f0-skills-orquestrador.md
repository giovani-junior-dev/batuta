# Intent: F0 da etapa 3 — skills obrigatórias e orquestrador engenheiro

Status: approved
Slug: etapa3-f0-skills-orquestrador
Data: 2026-12-05

Fonte da verdade: `specs/etapa-3-esteira-consistente.html`, "Phase 1: F0" (alvo 0.46.0), com as "Regras que valem para todas as fases", o "Mapa de colisão" e a nota "Custo da planf3 em demanda pequena". Q1–Q5 aprovadas com as recomendações.

## Problema
O orquestrador sabe o que é dele (orquestrador.md), mas não como decide: não há regra de menor mudança, fatia vertical, prova antes de opinião, parar no critério. A planf3 que o dono usa só existe no cache do plugin sdlc desta máquina, não na VPS. O doctor não confere nenhuma skill do lado Claude, então uma VPS sem planf3 ou sem mattpocock-skills passa como íntegra.

## Resultado esperado
1. `plugin/skills/planf3/` (skill `agy-sdlc:planf3`), base na adaptação do sdlc 0.28.7, com LICENSE MIT e README com crédito a disler/planf3. Em projeto adotado grava `docs/planos/<slug>/plano.html` (imagens em `img/`). Workflows Create, Update, Update References e Image Generation em pt-br; Build Plan vira "entregue ao hub", a skill nunca marca caixa. Imagens desligadas por padrão (`team.json → planos.imagens: false`).
2. `agy-hub plano caminho <slug>` devolve o caminho do plano, mesmo cálculo da skill.
3. doctor: itens obrigatórios "planf3" (do plugin) e "mattpocock-skills" (`claude plugin list`); `doctor --fix` roda `claude plugin install mattpocock-skills@claude-plugins-official`; aviso quando há outra planf3 em `~/.claude/skills`; `uv` e `OPENAI_API_KEY` só aparecem com `planos.imagens: true`, nunca obrigatórios. Setup na VPS falha do mesmo jeito.
4. adopt: cria `docs/planos/`, `docs/adr/` e grava, com rascunho mostrado ao dono, `docs/agents/issue-tracker.md` (markdown local), `docs/agents/domain.md` (um contexto: GLOSSARY.md + docs/adr/) e o bloco `## Agent skills` no CLAUDE.md ou AGENTS.md que já existir. Com `--ignorar-local`, nada versionado muda (vai para `.git/info/exclude`).
5. `plugin/agents/orquestrador.md`: seções "Como você decide" (6 regras, uma linha cada) e "Gatilhos de skill" (uma linha por momento: gatilho + nome), escrita com writing-for-agents, até 110 linhas. `commands/intent.md` cita grilling; `commands/plan.md` cita planf3.
6. Lado agy: `tdd` conferido contra o tdd do Matt (um teste por vez, fatia vertical, ver falhar antes) com crédito MIT; nova `reproduzir-bug` adaptada de diagnosing-bugs (MIT); `revisar-spec` com os eixos padrões do projeto e conformidade com a spec.
7. `tests/skills.test.mjs` cobrindo tudo acima (HOME temporário, `claude` falso no PATH, repo temporário).

## Fora do escopo
- CHANGELOG, README, versão e site (o release é do dono).
- Marcação de caixas do plano pelo hub, modelos curto/faseado e geração de SPEC a partir do HTML (F5).
- Estágio `reproduzir` e fluxo por tipo (F7); só a skill nasce aqui.
- Vendorizar as skills do Matt; rodar `setup-matt-pocock-skills` de verdade.
- Gerar imagens ou qualquer chamada paga.

## Restrições
- Só a F0 toca `hub/lib/doctor.mjs` e `commands/adopt.md`; a estrutura da persona fixada aqui é a que F5 e F8 vão editar.
- Padrão seguro: comportamento novo com chave no team.json (`planos.imagens`).
- Módulo novo, gancho mínimo. Testes atuais do doctor e do adopt mudam só nos itens novos.
- Licenças MIT e crédito preservados.
- No máximo 2 devs, dono por arquivo disjunto.
- verify = `npm test`, 25–30 min nesta máquina, teto 3600 s.

## Critério de pronto
- `node tests/rodar.mjs tests/skills.test.mjs` e `npm test` passam, sem teste removido ou pulado.
- Sem as skills, `doctor` falha nos dois itens; depois de `doctor --fix` (com `claude` falso) passa.
- `adopt` num repo novo deixa `docs/planos/`, `docs/adr/` e `docs/agents/` sem pergunta além do rascunho.
- `agy-hub plano caminho x` dá `docs/planos/x/plano.html` em projeto adotado.
- Persona cita grilling, domain-modeling, codebase-design, research, prototype, diagnosing-bugs, writing-for-agents, code-review e planf3, com até 110 linhas.
- P1 (VPS) e P3 (fabrica-teste) ficam para a validação do dono na VPS, depois do release.
