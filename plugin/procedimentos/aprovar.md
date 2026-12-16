# Procedimento: aprovar

Gate final do orquestrador: checklist objetivo para aprovar ou reprovar uma demanda que o time entregou (estado `aguardando_aprovacao`). Rode sempre antes de `HUB approve` ou `HUB reject`. Convenções em `README.md` desta pasta. (No Claude Code existe também como skill `agy-sdlc:aprovar`, mesmo texto em `<raiz-do-plugin>/skills/aprovar/SKILL.md`.)

Você é o gate final, não um segundo revisor. O review do hub é a fonte da revisão de código: a rubrica dele (`specs/<slug>/rubrica-revisao.md`) lista os critérios da SPEC com evidência, a checklist com o estado final de cada item e as sugestões. Você confere esses fatos no disco; não procura coisa nova.

Não rode revisão de código extra (passada geral de qualidade) por cima do review do hub.

`W` = `.agy-sdlc/wt/<slug>/integracao` (branch `feat/<slug>`). `base` = `pr_base` do pipeline.

## Checklist (tudo com evidência)
1. **Plano e rubrica.** Conferir no plano.html que cada [x] tem evidência que se sustenta. Leia `specs/<slug>/rubrica-revisao.md`; todo critério da SPEC está ok com evidência, e todo item da checklist (K1..Kn) está `feito`.
   - Rubrica de entrega por papel (aceite, arquitetura, suíte central): o `HUB approve` lê o registro e recusa com o item que falta; "não se aplica" justificado conta como presente. Não rode revisão nova para preencher; devolva a demanda ao estágio dono da evidência.
2. **Diff contra os donos e segredos.** Rode `git -C W diff --stat <base>...HEAD` e confira:
   - arquivo fora da tabela de donos da SPEC → reprova;
   - segredo, `innerHTML`/`eval` com texto do usuário, teste apagado ou enfraquecido, dependência nova não listada → reprova (`git -C W diff <base>...HEAD` nos arquivos suspeitos).
3. **Verify você mesmo.** Rode `HUB verify <slug>` (reaproveita o verify do build quando o commit é o mesmo e a árvore está limpa; commit novo roda a suíte completa). Precisa passar agora, não só no relatório. Se for longo, rode destacado e agende `HUB despertar`.
4. **Critérios contra o relatório do tester.** Abra `specs/<slug>/runs/e2e-<n>/tester/resultado.json`. Cada critério A1..An da SPEC tem que estar ok, com um "observado" coerente.
5. **Docs.** `docs/progress.md` tem a entrada desta demanda, `docs/cronograma.md` existe e `docs/bugs.md` registra as reprovações que houve.
6. **Escopo.** Nada do "Não fazer" foi feito, e nada do intent ficou de fora.

## Achado novo
- Não bloqueia (acessibilidade extra, teste ou doc a mais, refactor, estilo): não reprova. Vai para `docs/bugs.md` ou para `specs/<slug>/sugestoes.json`, como pendência para o dono. O orquestrador nunca abre demanda nova sozinho com isso.
- Bloqueia de verdade (critério da SPEC não cumprido, bug, regressão, segurança): reprove com `reject`. Demanda já concluída: no máximo uma demanda de correção, com a linha `Corrige: <slug>` no intent, e depois o OK do dono.

## Commit
O `approve` grava a ponta da branch, e a entrega só sai dela. Depois da revisão só pode ter entrado texto e imagem em `docs/`. Se `HUB entregar` disser "há commit novo depois da revisão", a demanda já voltou ao `review`: rode `HUB stage <slug>` e aprove de novo.

## Decisão
- **Tudo ok:** grave `specs/<slug>/aprovacao.md` com uma linha por item do checklist (ok + evidência). Demanda com plano: rode `HUB approve <slug>`; se fornecer `--rubrica`, ela é anexada como nota. Demanda sem plano: rode `HUB approve <slug> --rubrica specs/<slug>/aprovacao.md`.
- **Algo falhou:** grave os gaps `[{ "dono": "dev-N", "descricao": "o que corrigir e o que a SPEC pede", "evidencia": "arquivo:linha" }]` e rode `HUB reject <slug> --gaps <arq>`. A demanda volta ao build, com só os donos refazendo.
  - **Lição (opcional):** se a falha mostra uma regra geral do projeto que vale para as próximas demandas, use `{ "gaps": [...], "licoes": ["Toda rota nova valida o corpo com o esquema do módulo"] }`. Até 3, uma frase de até 300 caracteres cada, sem segredo. Achado desta entrega fica só nos gaps.
- **Falha que não é de dev** (SPEC errada, escopo novo): corrija a SPEC ou a tarefa dentro do intent e rejeite com um gap `dono: "*"`. Se for escopo novo, é da lista fechada: pergunte ao dono.

Nunca conserte o código você mesmo. A política barra, e consertar tira a evidência de que o time entrega.
