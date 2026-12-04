---
name: planejar-spec
description: Formato e método para o orquestrador do agy-sdlc escrever specs/<slug>/SPEC.md e as tarefas dev-N.md que um time de agentes agy executa em paralelo sem se ver. Use ao planejar qualquer demanda do agy-sdlc (/agy-sdlc:plan) ou ao replanejar depois de um bloqueio.
---

# planejar-spec

Os devs agy trabalham **em paralelo, em worktrees separados, sem se comunicar**. O que faz as peças encaixarem é a SPEC. Ela precisa ser exata a ponto de dois devs que nunca se viram produzirem arquivos compatíveis. No teste de 2026-11-18, um app HTML/CSS/JS feito por 3 devs em paralelo integrou de primeira porque a SPEC fixava IDs, classes e textos.

## Regras de ouro
1. **Um dono por arquivo.** Nenhum arquivo aparece em duas tarefas. Se dois devs precisam do mesmo arquivo, junte as tarefas ou separe o arquivo.
2. **Contrato antes de tarefa.** Todo nome que cruza fronteira entre devs fica escrito literalmente: IDs, classes, rotas, assinaturas, nomes de eventos, chaves de storage, formato JSON e mensagens de UI.
3. **Critério testável.** Cada critério A1..An diz ação e resultado observável. O tester executa pela interface e o reviewer confere no código.
4. **Escopo do intent, nada além.** O que ficou "Fora do escopo" no intent vai para a SPEC como "Não fazer".
5. **Paralelo só se compensa.** De 1 a 4 devs. Tarefa pequena demais → junte. Mais de 4 → divida a demanda em duas.
6. **Área protegida avisa antes.** Se a tabela de donos lista arquivo de área protegida (sempre: `.agy-sdlc/**`, `.claude/`, `CLAUDE.md` e `AGENTS.md` em qualquer pasta, `LICENSE*`, `COPYING*`, `NOTICE*`, `VISION.md`; mais os `protegidos` do `team.json`, ver `agy-hub freios`), escreva logo abaixo do `Status:` a linha `Entrega: precisa do dono na entrega (área protegida: <arquivos>)`. O hub barra a entrega automática dela; só o dono entrega (Estúdio → Freios → Entregar como dono, ou o terminal dele).
7. **Confira contra a visão antes de escrever.** Se o projeto tem `VISION.md` (`agy-hub visao` devolve as seções), leia Objetivos, Fora do escopo e Arquitetura antes da SPEC. Intent que cai em "Fora do escopo" ou contradiz um objetivo: não planeje, devolva ao dono com o trecho da visão que conflita. A SPEC segue as regras de Arquitetura (camadas, padrões obrigatórios, o que nunca fazer); se o intent pede algo que as quebra, escreva o conflito e pergunte ao dono antes de seguir. As Áreas protegidas da visão somam à regra 6 (`agy-hub freios` já as lista em `protegidos.visao`).
8. **Verify real.** É o comando do `team.json` (testes + build). Se a demanda cria testes, diga quais e em qual arquivo; o dono do teste é o dono do código.

## Formato de `specs/<slug>/SPEC.md`

```markdown
# SPEC — <título>
Status: draft
Intent: intent/<slug>.md
Entrega: precisa do dono na entrega (área protegida: <arquivos>)   <- só quando a tabela lista arquivo protegido

## Objetivo
<2-3 linhas: o que o usuário ganha>

## Arquivos e donos
| Arquivo | Dono | Conteúdo |
|---|---|---|
| src/x.ts | dev-1 | ... |
| tests/x.test.ts | dev-1 | ... |

## Contrato
<tudo que cruza fronteira, literal: IDs/classes/rotas/assinaturas/JSON/textos>

## Comportamento
1. <regra numerada, verificável>

## Não fazer
- <fora do escopo do intent>; sem dependência nova a menos que listada aqui

## Critérios de aceite (o tester executa cada um pela interface)
- A1 <ação> → <resultado observável>

## Verify
`<comando do team.json>` — <o que ele cobre>
```

## Formato de `specs/<slug>/tarefas/dev-N.md`

```markdown
# dev-N: <resumo de uma linha — aparece como "dono" para reviewer/tester>

Arquivos seus (só estes): src/x.ts, tests/x.test.ts
Seções da SPEC que você implementa: Contrato (partes X, Y), Comportamento 1-4, critérios A1-A3
Dependências de outros devs: <o que você consome do contrato de dev-M, sem esperar o arquivo dele>
Pronto quando: <testes que passam / comando>
```

## Antes de pedir a aprovação
- [ ] Todo arquivo da tabela tem exatamente um dono, e toda tarefa lista só arquivos dela.
- [ ] Todo nome usado em mais de uma tarefa está no Contrato.
- [ ] Cada critério tem ação e resultado observável, e algum dev é responsável por ele.
- [ ] O `team.json` tem `verify.cmd` e `run.cmd` que servem a esta demanda.
- [ ] A SPEC cita nomes reais do repo.
- [ ] Com `VISION.md`: o intent cabe nos Objetivos, nada cai em Fora do escopo e a SPEC segue a Arquitetura.
- [ ] Se algum arquivo da tabela é protegido (`agy-hub freios` lista os padrões), a SPEC tem a linha `Entrega: precisa do dono na entrega`.
- [ ] Nenhum arquivo da tabela está na SPEC de outra demanda aberta (o `agy-hub init` avisa a sobreposição).
