// Processo de teste: a fundação com um agente que nunca responde e nada mais no event loop (o motor morreu sem avisar).
// Antes da correção o Node saía em silêncio; agora o beforeExit registra a falha e a saída em JSON chega.
import { rodarAteODono } from '../plugin/hub/lib/fundacao.mjs';

const repo = process.argv[2];
const r = await rodarAteODono(repo, {}, { executar: () => new Promise(() => {}) });
console.log(JSON.stringify(r));
