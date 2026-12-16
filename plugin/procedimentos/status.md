# Procedimento: status

Mostra o estado das demandas do agy-sdlc no projeto (estágio, tentativa, bloqueios) e, com slug, o pipeline completo. Não muda nada. Convenções em `README.md` desta pasta.

Entrada: `[slug]`. Rode `HUB status <slug>`.

- **Sem slug:** uma linha por demanda (`slug · estágio · estado · tentativa · motivo`).
- **Com slug:** o histórico de estágios (resultado, duração, motivo). Se estiver `bloqueado` ou `esgotado`, mostre o motivo e o caminho do último run em `specs/<slug>/runs/`.

Para destravar, é o procedimento `run` para o slug (o orquestrador diagnostica e retoma).
