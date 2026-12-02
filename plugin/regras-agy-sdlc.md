# Regras do agy-sdlc (projeto adotado)

Este projeto usa o agy-sdlc: o Claude orquestra e um time de agentes agy (Gemini) executa.

1. **Papéis.** Claude: intent, plano (SPEC + tarefas), orquestração, aprovação final. agy: dev, reviewer, tester, document. O orquestrador não escreve código do produto. O hook `guard-orquestrador` barra isso enquanto há demanda rodando.
2. **Nada sai sem revisão.** Toda demanda passa por build → review → (e2e) → document → aprovar. Só o hub muda `specs/<slug>/pipeline.json`. Ninguém edita esse arquivo à mão.
3. **Gates humanos.** Aprovar o intent, aprovar o plano, e push/PR/merge. Fora isso, o orquestrador segue sozinho. Ele escala ao dono só nos casos da lista fechada da persona orquestrador.
4. **Evidência.** "Concluído" exige o JSON do hub (`stage`), o verify rodado, o resultado do reviewer e do tester e a rubrica de aprovação. Achismo é proibido.
5. **Git.** Uma branch `feat/<slug>` por demanda, a partir do `pr_base` do `.agy-sdlc/team.json`. Cada dev tem um worktree em `.agy-sdlc/wt/<slug>/dev-N`. Só o hub commita e integra. Nunca há commit direto em main/master.
6. **Contrato.** Os formatos estão em `CONTRATO.md` na raiz do plugin: resultado.json, pipeline.json, team.json e a CLI do hub.
7. **Histórico.** `docs/progress.md`, `docs/decisions.md` e `docs/bugs.md` são escritos pelo agy-document. `docs/cronograma.md` é gerado pelo hub. A entrega também vai para o ai-memory (escrita pelo orquestrador).
8. **Navegador do projeto (VPS).** No Linux sem tela, o orquestrador tem o MCP `navegador`: um Chrome do projeto com os logins salvos, que o dono assiste no botão Navegador do Estúdio. Antes da primeira ferramenta, ligue com `node <plugin>/hub/agy-hub.mjs navegador --subir` (ou peça ao dono para ligar no botão). Ele é só do orquestrador: nunca o passe aos agentes. Senha, 2FA, captcha e códigos ficam com o dono: rode `node <plugin>/hub/agy-hub.mjs navegador --pedir "<o que ele precisa fazer>"` com timeout de 600000 no Bash. O Estúdio avisa o dono e abre o Navegador; o comando volta quando ele clicar em **Devolver**. Se voltar `pendente`, rode `navegador --aguardar` de novo (ou `--cancelar` para desistir). A tela mostra uma borda âmbar e o histórico das suas ações: o dono vê tudo o que você faz ali. Nunca copie segredo que aparecer na tela para chat, arquivo ou commit.
