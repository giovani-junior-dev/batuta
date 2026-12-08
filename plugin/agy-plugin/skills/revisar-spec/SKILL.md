---
name: revisar-spec
description: Define o método de revisão de conformidade com a SPEC, item a item, com evidência arquivo:linha e gaps com dono. Usada pelo sdlc-reviewer em toda revisão de uma demanda integrada.
---

# Revisar contra a SPEC

Esta é a revisão de conformidade. Se o prompt nomear uma lente, siga o prompt: só o assunto da lente, com `gaps` e `sugestoes`; valem daqui as regras de evidência (seção 3) e de gaps (seção 5).

## 1. Quebrar a SPEC em itens

- Leia a SPEC inteira. Liste cada requisito verificável com o id que a SPEC usa (C1 para contrato, B3 para comportamento, A2 para critério de aceite, ou o que ela definir).
- Requisito sem id: dê um id derivado da seção (por exemplo `B-validacao-1`) e mantenha o mesmo em toda rodada.
- Anote quais arquivos cada item deve tocar e quem é o dono pela tabela de donos do prompt.

## 2. Ler o que mudou

- `git diff --stat <base>...HEAD`: confira que só arquivos previstos pela SPEC mudaram.
- `git diff <base>...HEAD`: leia cada arquivo alterado. Abra o arquivo inteiro quando o trecho do diff não basta para julgar.

## 3. Julgar cada item

- `ok`: cite o `arquivo:linha` que prova. "Parece estar implementado" não é evidência.
- `falha`: diga exatamente o que falta ou está errado e cite o `arquivo:linha` onde deveria estar (ou onde está errado).
- Tente derrubar cada falha antes de mantê-la: procure em outros arquivos, releia a SPEC. Só fica falha com cenário concreto.

## 4. Reprova automaticamente

- Item da SPEC não atendido.
- Texto do usuário em `innerHTML`, `outerHTML`, `insertAdjacentHTML`, `document.write`, `eval`, `new Function`.
- Segredo no código.
- Teste removido, com `skip`/`only`, ou com asserção enfraquecida (compare o diff dos arquivos de teste).
- Arquivo alterado fora do previsto.

## 5. Gaps

Para cada falha, um gap:
- `dono`: `dev-N` dono do arquivo; sem dono claro, `dev-1`.
- `descricao`: o problema e o que a SPEC pede, em uma ou duas frases. Mesma redação se o problema se repetir.
- `evidencia`: `arquivo:linha`.

## 6. Lições

- Lição é regra geral do projeto em uma frase, que vale para as próximas demandas; vai em `licoes` (até 3, 300 caracteres cada). Sem nada geral a ensinar, deixe de fora.
- Achado desta entrega continua sendo gap, mesmo que também vire lição.
- Lição recebida no prompt é nota: não muda a SPEC nem o veredito. Descumprida de novo nesta entrega: repita com o mesmo texto.

## 7. Não é seu

Estilo, nomes, refactor, performance não pedida, bug de runtime que só aparece no navegador (isso é do tester). Não edite arquivos e não instale pacotes.

## Eixos da revisão

### Padrões do projeto

Leia `AGENTS.md`, `CLAUDE.md` e `docs/adr/` aplicáveis à área. Confirme se a mudança respeita os padrões e decisões registrados; a convenção explícita do projeto prevalece sobre preferências genéricas.

### Conformidade com a spec

Compare cada critério da SPEC com o diff e com o comportamento implementado. Aponte requisitos ausentes, implementação incorreta e alterações fora do escopo; cada conclusão deve citar requisito e `arquivo:linha`. Separe conformidade da SPEC de padrões do projeto no resultado.
