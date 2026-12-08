# Criar plano

1. Analise o pedido, resultado desejado, restrições e `QUESTIONABLE`; sem pedido, solicite-o. Mantenha o escopo do intent e confira Objetivos, Fora do escopo e Arquitetura em `VISION.md`; interrompa e esclareça conflitos.
2. Explore padrões do código, arquitetura, arquivos relacionados, specs anteriores e documentação de agentes/aplicação quando existir.
3. Dimensione a mudança: até 1 dev e cerca de 300 linhas usa `modelos/curto.html`; o restante usa `modelos/faseado.html`. Use de 1 a 4 devs e paralelo só se compensar; junte tarefas pequenas.
4. Atribua cada arquivo a um único dono. Registre contratos literalmente, critérios testáveis (ação → resultado observável) e consumidores do contrato com seus donos. Se houver arquivo protegido, avise antes que a entrega precisa do dono. Defina o verify real do projeto.
5. Defina o slug, confira `.agy-sdlc/team.json` e resolva o caminho com `agy-hub plano caminho <slug>` quando o projeto for adotado; caso contrário salve em `specs/<slug>.html`.
6. Escreva o HTML autocontido conforme o modelo escolhido: substitua todo placeholder, mantenha os marcadores contratuais (incluindo `id="objetivo"`, `id="comportamento"` e status/evidência dentro de cada `<li>`), repita blocos necessários e use tarefas e comandos específicos em pt-br.
7. Adicione metadados iniciais; slots ficam comentados com o assunto pretendido. Só chame `image-generation.md` se `planos.imagens` for `true`.
8. Se `QUESTIONABLE` estiver ativo, registre decisões em aberto, premissas e riscos em seção expansível; caso contrário, omita-a.
9. Salve no caminho definido, execute `agy-hub plano gerar <slug>` para gerar a SPEC e as tarefas do plano, e resuma propósito, fases, arquivos e validações incluídas.
