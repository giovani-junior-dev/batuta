<!-- Traduzido de mattpocock/skills, issue-tracker-local.md; licença MIT. -->
# Rastreador de issues: Markdown local

Issues e especificações deste repositório ficam como arquivos Markdown em `.scratch/`.

## Convenções

- Uma funcionalidade por diretório: `.scratch/<slug-da-funcionalidade>/`
- A especificação fica em `.scratch/<slug-da-funcionalidade>/spec.md`.
- Cada issue de implementação ocupa um arquivo em `.scratch/<slug-da-funcionalidade>/issues/<NN>-<slug>.md`, numerado a partir de `01`; não agrupe tickets num único arquivo.
- O estado de triagem fica numa linha `Status:` perto do topo de cada issue (consulte `triage-labels.md` para os papéis).
- Comentários e histórico da conversa são acrescentados ao fim do arquivo, sob `## Comments`.

## Quando uma skill disser “publique no rastreador de issues”

Crie um arquivo em `.scratch/<slug-da-funcionalidade>/`, criando o diretório se necessário.

## Quando uma skill disser “busque o ticket relevante”

Leia o arquivo do caminho indicado. Normalmente o usuário fornece o caminho ou o número da issue.

## Operações de orientação

Usadas pelo `/wayfinder`. O **mapa** é um arquivo com um arquivo-filho por ticket.

- **Mapa**: `.scratch/<esforço>/map.md` (corpo de Notas / Decisões até aqui / Neblina).
- **Ticket-filho**: `.scratch/<esforço>/issues/NN-<slug>.md`, numerado a partir de `01`, com a pergunta no corpo. A linha `Type:` registra o tipo (`research`, `prototype`, `grilling` ou `task`); `Status:` registra `claimed` ou `resolved`.
- **Bloqueio**: linha `Blocked by: NN, NN` perto do topo. Um ticket fica desbloqueado quando todos os arquivos listados estão `resolved`.
- **Fronteira**: examine `.scratch/<esforço>/issues/` em busca de arquivos abertos, desbloqueados e não reivindicados; vence o de menor número.
- **Reivindicar**: defina `Status: claimed` e salve antes de começar o trabalho.
- **Resolver**: acrescente a resposta sob `## Answer`, defina `Status: resolved` e acrescente ao `map.md`, em Decisões até aqui, uma referência contextual (resumo e link).
