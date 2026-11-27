---
name: e2e-playwright
description: Ensina a validar critérios de aceite no app rodando pelo servidor MCP playwright, com estado limpo, snapshot depois de cada ação, leitura do console, teste em 360 px e passos de reprodução. Usada pelo sdlc-tester em todo teste end-to-end.
---

# E2E com o MCP playwright

## Ferramentas

Os nomes exatos vêm do servidor MCP `playwright` da sessão. As usuais:
- `browser_navigate`: abrir a URL (só `localhost`/`127.0.0.1`).
- `browser_snapshot`: árvore de acessibilidade da página, com as referências (`ref`) dos elementos. Use antes de agir e depois de cada ação.
- `browser_click`, `browser_type` (com `submit` para Enter), `browser_press_key`, `browser_select_option`: agir pelos `ref` do snapshot.
- `browser_console_messages`: mensagens do console.
- `browser_resize`: mudar o tamanho da janela.
- `browser_evaluate`: rodar JavaScript na página, só para preparar estado (limpar storage) ou ler algo que a tela não mostra.
- `browser_take_screenshot`: captura, quando o visual importa.
- `browser_start_tracing` / `browser_stop_tracing`, `browser_start_video` / `browser_stop_video`, `browser_video_chapter`: gravação do teste (o hub liga com `--caps devtools`).

## Roteiro

1. **Estado limpo.** Navegue para a URL, rode `browser_evaluate` com `() => { localStorage.clear(); sessionStorage.clear(); }`, recarregue (navegue de novo) e tire snapshot.
   **Grave o teste:** em seguida, `browser_start_tracing` e `browser_start_video`. O humano assiste ao vídeo e abre o trace pelo card do tester no Estúdio.
2. **Golden path de cada critério.** Faça o que o usuário faria. Depois de cada ação, snapshot e confira o que mudou na tela.
3. **Bordas.** Para cada entrada: vazio, só espaços, texto longo, `<b>x</b>` (precisa aparecer como texto, não negrito), aspas e acentos. Para cada estado salvo: recarregue e confira que persistiu.
4. **Tela pequena.** `browser_resize` para 360 x 740, snapshot e captura: nada cortado, nada sobreposto, sem rolagem horizontal. Volte ao tamanho normal depois.
5. **Console.** Leia `browser_console_messages` depois de cada critério. Copie erros e avisos relevantes para `console_erros`.
6. **Encerre a gravação.** Antes de gravar o `resultado.json`: `browser_stop_tracing` e `browser_stop_video`. Sem isso o vídeo não é salvo.

Antes de cada critério, `browser_video_chapter` com o id e o título (`A3 — contador no plural`): o vídeo fica navegável por critério. Se as ferramentas de gravação não existirem na sessão, siga o teste sem elas e diga isso no `resumo`.

## Registrar falha

Cada falha precisa de:
- **Passos**: lista numerada a partir do estado limpo (`1. abrir http://localhost:8765/ 2. digitar "a" no campo Tarefa 3. Enter`).
- **Esperado**: o que a SPEC diz.
- **Observado**: o que apareceu na tela ou no console, literal.

Sem passos e observado concreto não é falha, é opinião. Critério que você não conseguiu executar é `falha` com o motivo.

## Limites

Não navegue fora do localhost. Não edite arquivos do projeto. Não use `browser_evaluate` para mudar o comportamento do app nem para "fazer passar".
