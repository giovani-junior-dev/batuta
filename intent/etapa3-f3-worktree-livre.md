# Intent: F3 — livre dentro do worktree

Status: approved
Slug: etapa3-f3-worktree-livre
Data: 2026-12-07
Fase: F3 da etapa 3 (alvo 0.49.0). Fonte: specs/etapa-3-esteira-consistente.html, "Phase 4: F3 Livre dentro do worktree" (4.1 a 4.4), "Regras que valem para todas as fases", "Mapa de colisão". Roda em paralelo com etapa3-f2a-esteira (arquivos disjuntos).

## Problema
Dentro do próprio worktree o agente não consegue fazer o que um dev faz: apagar arquivo que a SPEC manda remover (rm/del/Remove-Item e a ferramenta de apagar negados; TUI nega rm; o prompt proíbe) e consultar o app local (curl para 127.0.0.1 negado).

## Resultado esperado
- Ferramenta `remover_arquivos({ caminhos, recursivo? })` no canal batuta: só caminho relativo dentro do cwd, sem sair por `..` nem link, fora de `.git/` e dos sempre protegidos; até 200 por chamada; resposta lista removidos e recusados com motivo. Só o dev a recebe (reviewer, tester e batedor não).
- Prompt do dev: "Não rode git. Para apagar arquivo, use remover_arquivos; rm no shell continua negado."
- Apagado dentro do worktree sai no commit (teste).
- curl/wget/Invoke-WebRequest/Invoke-RestMethod liberados quando toda URL tem host em `team.rede_permitida` e não há saída (-o/-OutFile) para fora do cwd; TUI perde curl/wget/Invoke-* da lista deny com a regra de rede local aplicada (ou, sem hook no agy, o agente usa `agy-hub saude`).
- `npm|pnpm|yarn install` liberado ao dev dentro do cwd; `docker compose` só com `team.json → docker: true`. Todo agente recebe `CI=true` e `npm_config_yes=true`; o prompt pede instalação, build e testes em primeiro plano.

## Fora do escopo
- F2 (ambiente e correções da esteira). reportar_reproducao (F7). P3 (VPS). CHANGELOG, README, versão e site.

## Restrições
- Até 2 devs. Sem dependência nova. Gancho mínimo nos arquivos quentes (policy.mjs, worker.mjs, worker-tui.mjs, prompts.mjs); lógica nova em módulo novo. e2e por CLI (node:test com repositório temporário, link simbólico e junção no Windows; agy falso pedindo cada permissão).
- Base: dev. O build começa depois que a F1 estiver na base dev.

## Critério de pronto
- tests/permissao.test.mjs cobre os casos de 4.3; os testes atuais de policy só mudam onde a fase muda a regra; `npm test` passa. P1–P3 da fase.
