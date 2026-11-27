---
name: documentar-historico
description: Define o formato de docs/progress.md, docs/decisions.md e docs/bugs.md e como preenchê-los só a partir do diff e dos resultado.json da demanda. Usada pelo sdlc-document ao fechar uma demanda.
---

# Documentar o histórico da demanda

Fontes permitidas: o diff (`git diff <base>...HEAD`), a SPEC e os `resultado.json` da pasta de runs. Tudo que for escrito precisa ser rastreável a uma delas. Sempre acrescente no fim; não reescreva entradas antigas.

## docs/progress.md

Uma entrada por demanda:

```markdown
## AAAA-MM-DD — <slug>: <título curto>

- Entregue: <o que o usuário passa a ter, 1 a 3 itens>
- Arquivos principais: `caminho/a.js`, `caminho/b.css`
- Testes: `<comando>` verde
- E2E: <placar do último e2e, ex.: 11/11>
- Tentativas de build: <N>
```

Data de hoje. Arquivos só do diff.

## docs/decisions.md

Só quando o diff mostra uma decisão técnica relevante (estrutura de dados, formato de persistência, biblioteca, padrão adotado). Sem decisão, não crie entrada.

```markdown
## ADR-<n>: <decisão em uma frase> (AAAA-MM-DD, <slug>)

- Contexto: <o problema que exigiu escolher>
- Decisão: <o que foi feito, com arquivo>
- Consequência: <o que isso implica para quem mexer depois>
```

`<n>` continua a numeração existente no arquivo.

## docs/bugs.md

Só quando houve tentativa reprovada no review ou no e2e. Uma entrada por falha:

```markdown
## AAAA-MM-DD — <slug>: <falha em uma frase>

- Encontrado por: reviewer | tester, tentativa <N>
- Falha: <descrição e evidência do resultado.json>
- Correção: tentativa <N+1>, <o que mudou, arquivo>
```

## Nunca

- Editar `docs/cronograma.md` (o hub gera).
- Mexer em código, teste ou config.
- Escrever roadmap, intenção futura ou suposição.
