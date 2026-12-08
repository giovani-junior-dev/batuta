# Intent: resumo do dia expira pelo relógio recebido

Status: approved
Slug: fix-resumo-relogio
Data: 2026-12-06

## Problema
`tests/batedor.test.mjs:435` ("resumo do dia… vai à caixa") falha na main desde 2026-12-06 e não volta sozinho. `ultimoResumo()` (plugin/hub/lib/batedor-caixa.mjs:137-138) mede a idade do resumo pelo `mtime` do arquivo (relógio real), mas compara com o `agora` recebido (no teste, relógio falso fixo em 2026-12-03). Resultado: o verify (`npm test`) de toda demanda falha.

## Resultado esperado
- A idade do resumo sai da data do nome do arquivo (`AAAA-MM-DD.md`) contra o `agora` recebido, não do `mtime`.
- Teste de reprodução com relógio falso que falha antes da correção e passa depois.

## Fora do escopo
- Qualquer outra mudança no batedor, na caixa ou no Estúdio. CHANGELOG, README, versão, site.

## Restrições
- 1 dev. Sem dependência nova. verify = npm test (teto 3600 s).

## Critério de pronto
- `node tests/rodar.mjs tests/batedor.test.mjs` passa 42/42 e `npm test` passa.
