# Intent: F4 — o dev espera o veredito e corrige o próprio trabalho

Status: approved
Slug: etapa3-f4-sessao-dev
Data: 2026-12-07
Fase: F4 da etapa 3 (alvo 0.50.0). Fonte: specs/etapa-3-esteira-consistente.html, "Phase 5: F4" (5.1 a 5.5). Depende de etapa3-f2b-ambiente, etapa3-f3-worktree-livre e fix-verify-rapido na dev (specs/etapa3-ordem.md).

## Problema
Cada tentativa de build abre sessão nova do dev; o contexto chega só pelo resumo da passagem e pelo texto dos gaps. O dev da rodada 2 relê a SPEC, redescobre o código e às vezes desfaz o que estava certo.

## Resultado esperado
- Sessão guardada por agente em specs/<slug>/sessoes.json (só o hub escreve): `guardar`, `retomavel`, `esquecer` em plugin/hub/lib/sessoes.mjs.
- Reprovação reabre a mesma conversa do dev (ACP agy `session/load`; OpenCode `session/load` se `loadSession`; TUI `--conversation`) com `promptCorrecao` só com os itens dele; falha ao reabrir → sessão nova com passagem e evento `sessao_nao_retomada`.
- Nenhum processo de agente fica vivo esperando veredito; tarefa do dev em `aguardando_veredito` no pipeline.json (`tarefas`).
- Resultado do dev na correção traz `itens: [{ id, feito, onde }]`, repassado ao reviewer (o hub não marca nada com isso). A re-revisão reabre a sessão do reviewer anterior.
- refazer descarta as sessões guardadas.

## Fora do escopo
- Plano HTML e marcas (F5). Volta seletiva (F6). P3. CHANGELOG, README, versão, site.

## Restrições
- Até 2 devs. Chave team.json `sessoes: { retomar: true, retomar_ate_h: 24 }`; `retomar: false` é o comportamento de hoje. Sem dependência nova. e2e por CLI com agy falso que guarda histórico por sessionId.

## Critério de pronto
- tests/sessoes.test.mjs (casos de 5.4); passagem.test.mjs e reserva.test.mjs passam; `npm test` passa.
