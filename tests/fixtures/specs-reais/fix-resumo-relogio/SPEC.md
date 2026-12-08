## Arquivos e donos
| Arquivo | Dono | Conteúdo |
|---|---|---|
| plugin/hub/lib/batedor-caixa.mjs | dev-1 | `ultimoResumo()` (linhas 131-140) |
| tests/batedor.test.mjs | dev-1 | teste de reprodução novo; o teste da linha 404 não muda |

Consumidores de `ultimoResumo` (grep): `fonteResumo` (batedor-caixa.mjs:180) e `plugin/estudio/rotas/batedor-estado.mjs:12` (chama sem `agora`, usa `Date.now()`). O retorno `{ dia, arquivo, texto, mtime }` não muda: os dois seguem iguais.
