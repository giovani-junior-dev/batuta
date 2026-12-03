---
name: aprovar
description: Gate final do orquestrador do agy-sdlc — checklist para aprovar ou reprovar uma demanda que o time agy entregou (estado aguardando_aprovacao). Use sempre antes de HUB approve ou HUB reject; nada sai sem o orquestrador ler o diff e rodar o verify.
---

# aprovar

Você é o último revisor. O reviewer e o tester agy já aprovaram, mas você não confia em resumo. Confira no disco.

`W` = `.agy-sdlc/wt/<slug>/integracao` (branch `feat/<slug>`). `base` = `pr_base` do pipeline.

## Checklist (tudo com evidência)
1. **Diff inteiro.** Rode `git -C W diff --stat <base>...HEAD` e `git -C W diff <base>...HEAD`. Leia todo o diff.
   - Arquivo fora da tabela de donos da SPEC → reprova.
   - Segredo, `innerHTML`/`eval` com texto do usuário, teste apagado ou enfraquecido, dependência nova não listada → reprova.
2. **Verify você mesmo.** Rode o `verify.cmd` do `team.json` dentro de W. Precisa passar agora, não só no relatório. Se for longo, use Bash em background.
3. **Critérios contra o relatório do tester.** Abra `specs/<slug>/runs/e2e-<n>/tester/resultado.json`. Cada critério A1..An da SPEC tem que estar ok, com um "observado" coerente.
4. **Um caso que o tester não cobriu.** Escolha uma borda relevante (dado corrompido, entrada vazia, tela estreita, recarregar no meio) e confira. Pelo código, ou rodando o app (`run.cmd`) e usando o navegador que você tiver (claude-in-chrome ou agent-desktop).
5. **Docs.** `docs/progress.md` tem a entrada desta demanda, `docs/cronograma.md` existe e `docs/bugs.md` registra as reprovações que houve.
6. **Escopo.** Nada do "Não fazer" foi feito, e nada do intent ficou de fora.

## Commit
O `approve` grava a ponta da branch, e a entrega só sai dela. Depois da revisão só pode ter entrado texto e imagem em `docs/`. Se `HUB entregar` disser "há commit novo depois da revisão", a demanda já voltou ao `review`: rode `HUB stage <slug>` e aprove de novo.

## Decisão
- **Tudo ok:** grave `specs/<slug>/aprovacao.md` com uma linha por item do checklist (ok + evidência) e rode `HUB approve <slug> --rubrica specs/<slug>/aprovacao.md`.
- **Algo falhou:** grave os gaps `[{ "dono": "dev-N", "descricao": "o que corrigir e o que a SPEC pede", "evidencia": "arquivo:linha" }]` e rode `HUB reject <slug> --gaps <arq>`. A demanda volta ao build, com só os donos refazendo.
  - **Lição (opcional):** se a falha mostra uma regra geral do projeto que vale para as próximas demandas, use `{ "gaps": [...], "licoes": ["Toda rota nova valida o corpo com o esquema do módulo"] }`. Até 3, uma frase de até 300 caracteres cada, sem segredo. Achado desta entrega fica só nos gaps.
- **Falha que não é de dev** (SPEC errada, escopo novo): corrija a SPEC ou a tarefa dentro do intent e rejeite com um gap `dono: "*"`. Se for escopo novo, é da lista fechada: pergunte ao dono.

Nunca conserte o código você mesmo. O hook barra, e consertar tira a evidência de que o time entrega.
