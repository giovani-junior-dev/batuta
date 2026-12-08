---
name: reproduzir-bug
description: Reproduz um bug por um teste que falha na base antes de corrigir. Use quando algo estiver quebrado, falhando, lançando erro ou lento.
---

# Reproduzir bug

Disciplina adaptada de `diagnosing-bugs` do mattpocock/skills, por Matt Pocock, sob licença MIT.

## 1. Construa um ciclo de feedback

Antes de teorizar sobre a causa, escreva na base um teste de falha no seam público que percorra o caminho real do bug e detecte o sintoma exato, não apenas ausência de crash. O teste precisa falhar pelo motivo do bug; só depois disso investigue causas e faça qualquer correção. Se não houver seam correto para um teste, pare e registre o bloqueio arquitetural; não substitua o teste por script HTTP/CLI, trace ou harness.

Para bug não determinístico, repita e estreite a janela até obter taxa de reprodução útil; fixe tempo, aleatoriedade, rede e dados quando possível. Se não houver loop executável, pare e peça o acesso ou artefato redigido que falta. Não faça instrumentação HITL.

## 2. Reproduza e minimize

Execute o ciclo e confirme que falha pelo sintoma relatado. Guarde comando e resultado relevante, sem segredos. Remova entradas, chamadas, configuração e passos um por vez, repetindo o ciclo a cada redução; pare quando cada elemento restante for necessário para manter a falha.

## 3. Formule hipóteses

Antes de testar causas, liste de três a cinco hipóteses ordenadas e falsificáveis: para cada uma, diga que alteração faria o bug sumir ou piorar. Se não consegue prever um resultado observável, descarte ou refine a hipótese.

## 4. Investigue com probes

Associe cada probe a uma hipótese e altere uma variável de cada vez. Prefira debugger/REPL a logs; use logs direcionados e identificáveis apenas quando distinguirem previsões. Em regressão de performance, meça baseline antes de alterar código.

## 5. Fixe com regressão

Na base, antes de qualquer correção, escreva o teste de regressão na interface que reproduz o cenário real. Rode e confirme o vermelho pelo motivo do bug; então aplique a menor correção e confirme o verde. Por fim, rode o teste contra o cenário original completo.

Se não houver seam correto para o teste, documente isso e a limitação de arquitetura; não substitua por um teste que não alcança o padrão real.

## 6. Limpe e valide

Repita o ciclo original, confirme o teste de regressão, remova instrumentação de depuração e harness descartável, e registre a hipótese confirmada no resumo da mudança. Redija segredos em comandos, saídas e artefatos; se os dados redigidos não bastarem, peça o material necessário.
