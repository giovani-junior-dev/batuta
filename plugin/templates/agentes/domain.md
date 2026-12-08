<!-- Traduzido de mattpocock/skills, domain.md; licença MIT. -->
# Documentação de domínio

Como as skills de engenharia devem usar a documentação de domínio deste repositório ao explorar a base de código.

## Antes de explorar, leia

- `GLOSSARY.md` na raiz; ou
- `GLOSSARY-MAP.md` na raiz, se existir: ele aponta para um `GLOSSARY.md` por contexto. Leia os que forem relevantes ao assunto.
- `docs/adr/`: leia as ADRs relacionadas à área em que vai trabalhar. Em repositórios com vários contextos, confira também `src/<contexto>/docs/adr/` para decisões específicas.

Se algum desses arquivos não existir, prossiga sem alarde. Não sinalize a ausência nem sugira criá-los antes da hora. A skill `/domain-modeling` (alcançada por `/grill-with-docs` e `/improve-codebase-architecture`) os cria sob demanda, quando termos ou decisões forem realmente definidos.

## Estrutura de arquivos

Repositório de contexto único (a maioria):

```
/
├── GLOSSARY.md
├── docs/adr/
│   ├── 0001-eventos.md
│   └── 0002-postgres-para-escrita.md
└── src/
```

Repositório com vários contextos (presença de `GLOSSARY-MAP.md` na raiz):

```
/
├── GLOSSARY-MAP.md
├── docs/adr/                       ← decisões de todo o sistema
└── src/
    ├── pedidos/
    │   ├── GLOSSARY.md
    │   └── docs/adr/               ← decisões específicas do contexto
    └── cobranca/
        ├── GLOSSARY.md
        └── docs/adr/
```

## Use o vocabulário do glossário

Ao nomear um conceito de domínio na saída (título de issue, proposta de refatoração, hipótese ou nome de teste), use o termo definido em `GLOSSARY.md`. Não substitua por sinônimos que o glossário rejeita.

Se o conceito necessário ainda não estiver no glossário, talvez a linguagem não seja usada pelo projeto (reconsidere) ou exista uma lacuna real (registre-a para `/domain-modeling`).

## Sinalize conflitos com ADRs

Se sua saída contradisser uma ADR existente, exponha o conflito em vez de substituí-la silenciosamente:

> _Contradiz a ADR-0007 (pedidos orientados a eventos), mas vale reabri-la porque…_
