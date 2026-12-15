# Intent: Etapa 5 T3, spike do Archify

Status: approved
Slug: etapa5-t3-archify
Data: 2026-12-14
Tipo: docs

## Problema
A T4 (fundação) e a T5 (arquitetura como lei) precisam de um arquivo de arquitetura que o hub leia e imponha. O plano manda desenhar com o Archify, mas ninguém conferiu o que ele faz de fato: o README foi lido só em parte.

## Resultado esperado
Uma ADR em `docs/adr/` que decide se `docs/arquitetura/arquitetura.json` é o JSON do Archify ou um JSON próprio mínimo, com evidência medida e versão fixada.

## Fora do escopo
- Implementar a checagem do hub (T5) ou o comando de fundação (T4).
- Adicionar o Archify como dependência do repositório.
- Qualquer uso de chave de API de LLM.

## Restrições
- Clone em pasta temporária, `--depth 1`, tag registrada; nada global, nenhum script de instalação executado.
- Só o que roda sem LLM é avaliado.
- Artefatos do spike pequenos, em `docs/arquitetura/spike/`.

## Critério de pronto
- ADR com licença, schema, comandos headless, Windows/Linux, tempos, teste da dependência plantada, decisão e versão fixada.
- Se a decisão for JSON próprio, a ADR traz um exemplo mínimo do schema para a T5.
