# Gerar ou atualizar imagens

Este workflow só roda com `.agy-sdlc/team.json` contendo `planos.imagens: true`. Requer `uv` e `OPENAI_API_KEY`. Se a chave estiver ausente, não gere imagens: deixe o plano sem diagramas e registre a ausência em uma linha, nunca mostrando o valor da chave.

Scripts locais, executados com `uv run`:
- Criar: `uv run scripts/generate_gpt_image.py - <saida.png> --size 1536x1024 --quality high < prompt.txt`
- Editar: `uv run scripts/edit_gpt_image.py - <saida.png> <entrada.png> --size 1536x1024 --quality high < instrucao.txt`

Antes de executar, grave o prompt ou a instrução em `prompt.txt`/`instrucao.txt` usando a ferramenta de escrita de arquivos. O `-` faz o script ler o conteúdo pela entrada padrão; nunca coloque conteúdo derivado do pedido ou do plano na linha de comando.

Para toda imagem: formato horizontal `1536x1024`, qualidade alta, foco em uma ou duas ideias para engenheiros, identidade visual alinhada ao plano e menos de 10 conjuntos de palavras visíveis. Salve em `IMAGES_OUTPUT_DIR`.

## Criar

1. Localize slots comentados e use o assunto descrito para criar um prompt conciso.
2. Gere uma imagem por slot com `generate_gpt_image.py`.
3. Substitua o comentário por `<img>` com texto alternativo. Em plano adotado use `img/<arquivo>.png`; mantenha o `<figure>` e a legenda.
4. Liste imagens geradas e slots preenchidos.

## Atualizar

1. Identifique as imagens que o pedido quer alterar e escreva instruções objetivas, mantendo identidade e limites comuns.
2. Use `edit_gpt_image.py` com o PNG existente como entrada e saída; o script guarda cópia antes de sobrescrever.
3. Confirme `src`, texto alternativo e legenda no HTML e liste as imagens atualizadas.
