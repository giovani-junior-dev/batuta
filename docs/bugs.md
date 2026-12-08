# Bugs

Falhas encontradas na revisão e no e2e, e como foram corrigidas (tentativa N → N+1). Pendências fora do escopo de uma demanda também ficam aqui.

## 2026-12-07 — F3/K1–K2: exceção de rede local liberava saída e envio de arquivo (revisão 1 → build 2)

A revisão (review-1) reprovou C4: `rede-local.mjs` não reconhecia `--output`/`--output-document` separados, não inspecionava redirecionamento de shell nem `-F arquivo=@...`, e `policy.mjs` aplicava a exceção `rede-local` considerando só a primeira regex de negação — liberando comandos como `curl http://127.0.0.1:3000 && npm publish` e escrita fora do worktree. Corrigido no build 2/build-2b: `rede-local.mjs` usa allowlist fechada de argumentos, recusa operadores de shell, saídas dinâmicas e uploads; `policy.mjs` só libera quando a regra de rede é a única negação. Coberto em `tests/permissao.test.mjs`; aprovado no review-2.

## 2026-12-07 — F3/K6: remoção vulnerável a TOCTOU e contenção de caminho duplicada (revisão 1 → build 2/2b)

A revisão de segurança apontou que a remoção validava e depois apagava por nome lexical, permitindo trocar uma pasta pai por junção entre a checagem e o `rmSync` recursivo; a revisão de arquitetura apontou que `remover.mjs` recriava localmente a contenção de caminhos em vez de usar `dentro` de `util.mjs`. O build-2 do dev-1 ficou bloqueado em K6 (sem primitiva ancorada em handle no Windows); o orquestrador decidiu que não há remoção ancorada em handle e que a janela residual é risco aceito. Fechado no build-2b: remoção item a item com `unlinkSync`/`rmdirSync`, revalidação (`lstat`/`realpath`/`dentro`) antes de cada operação, recusa `"caminho mudou durante a remoção"`, import de `dentro`, e teste com gancho `_antesDeApagar` trocando o pai por junção. Também nega a criação de link a todos os papéis (`criar-link-proibido`). Aprovado no review-2.

## 2026-12-07 — F3/K4: teste não cobria recusa de remover_arquivos (revisão 1 → build 2b)

A revisão de testes apontou que o teste MCP de `remover_arquivos` só verificava o caminho de sucesso; uma regressão que omitisse as recusas do contrato C2 passaria. Adicionado em `tests/remover.test.mjs` um caso de chamada dev com caminho recusado, conferindo a linha `- <caminho>: <motivo>` na resposta e o conteúdo de `recusados` no evento `remocao`.

## 2026-12-05 — K1: planf3 contradizia slots de imagem desabilitados (revisão 3 → build 4)

`plugin/skills/planf3/SKILL.md` mandava incluir slots de imagem só quando habilitados, contrariando a regra de mantê-los comentados com `planos.imagens` falso. Corrigido no build 4: o modelo orienta a manter os slots comentados quando as imagens estão desligadas (linhas 26 e 49 alinhadas). Aprovado no review-4.

## 2026-12-05 — K2: reproduzir-bug aceitava trocar o teste por script/trace/harness (revisão 3 → build 4)

`plugin/agy-plugin/skills/reproduzir-bug/SKILL.md` permitia substituir o teste de falha por script HTTP/CLI, trace ou harness. Corrigido: a skill exige um teste de regressão que falhe pelo motivo do bug na base antes da correção e manda registrar bloqueio arquitetural quando não há seam.

## 2026-12-05 — K8: injeção de shell no workflow de imagens (revisão de segurança 3 → build 4)

`plugin/skills/planf3/workflows/image-generation.md` interpolava prompt/instrução em comandos shell entre aspas duplas, permitindo expansão de `$(...)`. Corrigido: o conteúdo passa por stdin/argumentos sem interpretação do shell em `plugin/skills/planf3/workflows/image-generation.md`, `plugin/skills/planf3/scripts/generate_gpt_image.py` e `plugin/skills/planf3/scripts/edit_gpt_image.py`.

## 2026-12-05 — K3–K7: cobertura de testes do doctor e do adopt (revisão de testes 3 → build 4)

A revisão de testes apontou falta de provas do gancho do doctor, do Claude ausente/JSON inválido, da regra de não reinstalar com `--fix`, das asserções de A5/A6 e da escolha de `AGENTS.md` quando não há `CLAUDE.md`. Corrigido em `tests/skills.test.mjs` (build 4), com os cenários correspondentes e um caso de commit dos docs no projeto clonado.

## 2026-12-05 — tests/hooks.test.mjs:47 falha no verify dentro do card Orquestrador (pendência)

O teste "sobe o Estúdio do projeto..." herda `AGY_SDLC_DENTRO_ESTUDIO=1` quando o hub roda dentro do card Orquestrador; `regras.mjs` então não sobe outro Estúdio e o teste falha. Passa sem a variável. Pendência: o teste deve limpar essa variável do ambiente.

## 2026-12-05 — tests/revisao.test.mjs:780 sofre com faixa de portas reservada no Windows (pendência)

O teste sorteia porta em 49000–49899 com janela de 200; no Windows a faixa 49689–49988 está reservada (`netsh excludedportrange`), o que faz o teste falhar em ~11% das execuções. Pendência: sortear fora das faixas reservadas ou usar porta 0.

## 2026-12-07 — Resumo do dia expirava pelo relógio real (corrigido em fix-resumo-relogio, PR #119)

`ultimoResumo` em `plugin/hub/lib/batedor-caixa.mjs` comparava o mtime real do arquivo com o relógio injetado; o teste "resumo do dia" de `tests/batedor.test.mjs` falhava na `main`. Correção: expira pela data do nome do arquivo. Entrou na `main` remota (c9b07e7) e nesta branch pelo merge b5fa35d.

## 2026-12-07 — B1: refazer dispara numa re-review que convergia

`refazer_apos: 2` conta review-2 (10 gaps) e review-2b (2 gaps) como duas reprovações seguidas e joga fora todo o trabalho (`plugin/hub/lib/stages.mjs:258`, `reprovacoesSeguidas`). Na F1 isso disparou no build-3 (evento `refazer` em `runs/eventos-hub.jsonl`, 2026-12-07T08:01:39Z).

## 2026-12-07 — B2: refazer descarta merge da base feito depois do init

O `commit_inicial` é gravado no `init` (`plugin/hub/agy-hub.mjs:157`); `voltarPara(commit_inicial)` apagou o merge de origin/main (b5fa35d, com a fix do relógio) e todo o trabalho aprovado. O dono restaurou integração e devs para 82292ec. Correção vira demanda logo depois da F1 (D-16 do dono).

## 2026-12-07 — Falso positivo K3 na review-2

O diff `main...HEAD` usa a `main` local, que ficou em b82677d depois de o `entregar` fazer o merge só no GitHub (origin/main c9b07e7). A re-review conferiu contra `origin/main`, onde `batedor-caixa.mjs` e `batedor.test.mjs` não aparecem.

## 2026-12-07 — D-25: e2e por CLI barrado pelo ambiente do tester

No e2e-3b o A10 não terminou no teto de 120 s do shell do tester (a suíte leva ~140 s; o dono rodou na integração: 5 arquivos, 123/123, 0 falhas) e o smoke A3–A5 não pôde gravar script em pasta temporária (política: pasta externa negada). A reprovação 12/13 foi só de ambiente; o dono deu o e2e por aprovado.

## 2026-12-07 — D-26: tentativas_ambiente conta negação até em estágio que passou (0.46.1)

`ehAmbiente` (`plugin/hub/lib/verify-falhas.mjs:112`) marca como ambiente qualquer estágio com negação da política, mesmo com resultado pass; o contador soma a demanda inteira e o `retomar` não zera. Na F1 o document-3 passou (5ff83e7) com 2 negações, o contador chegou a 6 > 5 e o hub bloqueou. Contorno do dono: `team.json` `max_tentativas_ambiente: 30`. A correção entra na demanda logo depois da F1, junto com B1/B2.

## 2026-12-07 — etapa3-f5a-plano: gaps da review-3 corrigidos no build 3b/4 (tentativa 3 → 4)

A review-3 reprovou com 4 gaps de conformidade; os demais reviewers (arquitetura, segurança, testes) somaram correções pontuais. Todos entraram no build 3b/4:
- `lerPlano` passou a associar a evidência ao item, como no contrato C1 (evidência por item), de modo que o `approve` aceita item `[x]` com `span.evid` preenchido (`plugin/hub/lib/plano.mjs`).
- o status passou a ser lido só de `<code class="status">`; outra tag com `class="status"` é ignorada (`plugin/hub/lib/plano.mjs`).
- os modelos `plugin/skills/planf3/modelos/curto.html` e `faseado.html` ganharam `id="objetivo"` e `id="comportamento"`, que o `lerPlano` lê.
- `plugin/commands/plan.md` passou a registrar a aprovação no plano (`data-status="approved"` nas fases) e só depois rodar `plano gerar`, sem editar o `Status:` da SPEC gerada.
- correções de revisão: `plano gerar` remove tarefas geradas obsoletas, `approve` reconfere o hash e falha fechado para plano vazio/sem fases, e a `--rubrica` é restrita a `rubrica.md`/`specs/<slug>/aprovacao.md` (sem symlink, até 16384 bytes).
- cobertura: `tests/plano.test.mjs` passou a provar status em tag arbitrária, item sem `data-id`, geração multi-dono, JSON completo de `plano gerar`, `init` com hash alterado e rubrica em `nota_aprovacao`; `tests/porta-zero.test.mjs` confere a regra completa de consumidores em `planf3/SKILL.md`.

A review-3c ainda reprovou em K7 (Status do multi-dono) e K12 (texto completo de consumidores); corrigidos no build 4 e aprovados na review-4.

## 2026-12-07 — D-30: e2e-4 negou comando composto mesmo com a tmp do run liberada

No e2e-4 da F5a, o comando do tester `mkdir -p <runDir>/tmp && node tests/rodar.mjs … > <runDir>/tmp/x.log 2>&1` foi negado pela regra `padrao-negar`, embora a pasta tmp do run esteja liberada (D-25). O e2e-4 e o e2e-4b ficaram sem execução por isso; o e2e-4c aprovou rodando um comando por chamada, sem `&&`/redirecionamento. A correção fica para uma demanda futura.

## 2026-12-07 — D-29: reprovação com `status: bloqueado` vira erro e perde os gaps

Um reviewer que reprova com `status: bloqueado` e `veredito: reprovado` vira `erro` no review e os gaps se perdem. Aconteceu na review-3 da F5a. O hub deveria tratar `veredito: reprovado` com gaps como `fail`, qualquer que seja o `status`.
## 2026-12-07 — etapa3-f2a-esteira: C8/B6 e A8 reprovados na review-2 (build 2 → build 3)

Review-2 reprovou C8/B6 (`plugin/hub/lib/entrega.mjs:147-162`): a atualização da base sem worktree aberto usava `origin/<base>:<base>` e o fetch não achava a ref, devolvendo `base_local: 'nao_atualizada'` mesmo com a base atualizável. Corrigido no build 3 (dev-2): `git fetch -q origin <base>:<base>` (refspec remoto sem o prefixo `origin/`), com aviso só em falha real; teste de regressão em `tests/entrega-f2a.test.mjs:81-101`. Review-2 também reprovou A8 (`tests/esteira-f2a.test.mjs:45-46`): o teste provava só `tamanhoDoDiff`. Corrigido no build 3 (dev-1): o mesmo cenário agora afirma que `protegidosDaBranch(wt, baseDoDiff(...))` não lista `AGENTS.md` criado só no remoto, e que a base local atrasada o lista (`tests/esteira-f2a.test.mjs:46-53`). review-3 aprovou.

## 2026-12-07 — etapa3-f2a-esteira: teste de entrega sem `windowsHide` (build 1 → build 2)

No build 1, as quatro chamadas `execFileSync` de inicialização do git em `tests/entrega-f2a.test.mjs` rodavam sem `windowsHide`. Corrigido no build 2 (dev-2): as quatro passaram a usar `windowsHide: true` (`tests/entrega-f2a.test.mjs:29,34,51,57`).

## 2026-12-07 — D-27: critério em falha na rubrica não virou item K da checklist (pendente)

Na review-2 da F2a a rubrica tinha C8, B6 e A8 em falha, mas a checklist saiu vazia; os devs receberam só o texto dos gaps. O orquestrador completou pela `orientacao.md`. A correção fica para uma demanda futura (não nesta).

## 2026-12-07 — correções da etapa3-f2a-esteira fecham B1, B2, D-24/K3, D-25, D-26, D-21 e D-23

- B1 (refazer disparava numa re-review que convergia): fechado por `reprovacoesSeguidas` com `gaps_n` em `plugin/hub/lib/convergencia.mjs` e o gancho em `plugin/hub/lib/stages.mjs`.
- B2 (refazer descartava o merge da base e o trabalho aprovado): fechado por `alvoDoRefazer`/`refazerIntegracao` (`plugin/hub/lib/convergencia.mjs`) e o gancho de reset em `plugin/hub/lib/stages.mjs`.
- D-26 (contador de ambiente contava negação em estágio que passou): fechado por `ehAmbiente` em `plugin/hub/lib/verify-falhas.mjs` e por `transicionar` em `plugin/hub/lib/pipeline.mjs` (zera no `pass`).
- D-25 (e2e por CLI reprovava por ambiente): fechado pela pasta `tmp` do tester e critério `nao_executado` em `plugin/hub/lib/stages.mjs`/`plugin/hub/lib/prompts.mjs`, com `r.so_ambiente` em `plugin/hub/lib/pipeline.mjs`.
- D-24/K3 (review contra base local desatualizada): fechado por `baseDoDiff` em `plugin/hub/lib/base-remota.mjs`, usado em `plugin/hub/lib/stages.mjs`.
- D-21 (botão Entregar como dono): fechado por `plugin/estudio/rotas/freios.mjs` e `plugin/estudio/public/mod/freios.js` (dois cliques, botão desabilitado, resultado e eventos), com teste em `tests/freios.test.mjs`.
- D-23 (erro de credencial cru do git): fechado por `traduzirErroGit` em `plugin/hub/lib/erros-git.mjs` e o tratamento em `plugin/hub/lib/entrega.mjs`.
