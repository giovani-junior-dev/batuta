# Intent: verify mais rápido sem perder garantia

Status: approved
Slug: fix-verify-rapido
Data: 2026-12-07
Tipo: fix (sai junto da próxima versão). Depende de etapa3-f2b-ambiente e etapa3-f5a-plano na dev (mesmos arquivos quentes: stages.mjs, pipeline.mjs, agy-hub.mjs, freios.mjs, skills/aprovar). Roda antes da F4.

## Problema
Medição do dono (etapa 3): build 30–72 min, aprovação 12–23 min. A suíte completa (~700 testes, ~30 min, mais com outra demanda rodando) roda no build (por dev e na integração), de novo na aprovação e de novo no entregar, sobre o mesmo código.

## Resultado esperado
1. Build: o verify por dev roda só os testes afetados pelos arquivos que ele mudou (mapa arquivo→teste por import estático, mais os testes que ele mudou). A suíte completa roda uma vez, na integração do build. Chave `team.json → verify.afetados` (padrão ligado); `verify.isolado` segue como está.
2. Aprovação: se o commit da integração é o mesmo que passou no verify completo do build (mesmo hash, árvore limpa), o resultado é reaproveitado. Qualquer commit novo roda a suíte completa. O evento registra o reaproveitamento.
3. Entregar: o verify da base depois do merge continua completo, mas é reaproveitado se a base não mudou desde o verify da integração (merge fast-forward).
4. Os testes lentos do Estúdio real ficam marcados, e o verify por dev os pula quando o dev não tocou em plugin/estudio. Na integração e no fim eles rodam.
5. Métrica: o tempo de verify por estágio fica nos eventos e em metricas.mjs.

## Fora do escopo
- Mudar a suíte, remover teste ou enfraquecer asserção. F4 em diante. CHANGELOG, README, versão, site.

## Restrições
- Até 2 devs. Sem dependência nova. Módulos novos (afetados.mjs, verify-reuso.mjs); stages/pipeline/agy-hub só com chamadas. e2e por CLI.

## Critério de pronto
- Nenhum teste removido nem enfraquecido.
- Uma demanda de teste (agy falso) mostra o verify por dev menor que a suíte e a integração completa.
- Aprovação com o mesmo hash não roda a suíte; um commit novo depois do build roda.
- `npm test` passa.
