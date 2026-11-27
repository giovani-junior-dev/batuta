---
name: tdd
description: Guia o ciclo vermelho-verde-refatora para implementar uma tarefa da SPEC. Usada pelo sdlc-dev sempre que o projeto tem testes ou a SPEC pede testes, inclusive ao resolver correções pedidas numa nova tentativa.
---

# TDD: vermelho, verde, refatora

## Antes de começar

- Descubra a pasta de testes, o framework e o comando (SPEC, `package.json`, README). Use o que existe; não traga framework novo sem a SPEC pedir.
- Testes ficam numa pasta persistente do projeto (por exemplo `tests/`), nunca em arquivo temporário. A suíte inteira precisa poder rodar de novo a qualquer momento.

## Ciclo, um comportamento por vez

1. **Vermelho.** Escreva um teste para um comportamento da SPEC (um critério, uma borda, uma correção pedida). Rode e veja falhar pelo motivo certo: a asserção, não erro de import ou sintaxe.
2. **Verde.** Escreva o mínimo de código que faz esse teste passar. Rode e veja passar.
3. **Refatora.** Com tudo verde, remova duplicação e melhore nomes dentro dos seus arquivos. Rode de novo: continua verde.
4. Próximo comportamento.

Correção pedida pelo reviewer ou pelo tester: primeiro um teste que reproduz o problema (vermelho), depois o conserto.

## Regras

- Nunca enfraqueça, desligue (`skip`, `only`) ou apague teste existente para ficar verde. Teste existente que contradiz a SPEC: grave `bloqueado` com o conflito.
- Teste verifica comportamento observável (saída, estado, DOM), não detalhe interno.
- Uma asserção que sempre passa não é teste.
- No fim, rode a suíte completa, não só os testes novos. A saída real vai para `testes.saida` do `resultado.json`.
