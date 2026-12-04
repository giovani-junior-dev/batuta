// Estado do batedor para o cartão (consulta periódica: não conta como uso do Estúdio).
import { statusBatedor } from '../../hub/lib/batedor.mjs';
import { entregasParaConferir, ultimoResumo } from '../../hub/lib/batedor-caixa.mjs';
import { esperandoAprovacao } from '../../hub/lib/aprovacao.mjs';

export const passiva = true;

export function rotas({ repo, json, lerTeam }) {
  return async (req, res, url) => {
    if (url.pathname !== '/api/batedor' || req.method !== 'GET') return false;
    const team = lerTeam();
    const r = ultimoResumo(repo);
    json(res, 200, { ...statusBatedor(repo, team), conferir: entregasParaConferir(repo, team), aprovar: esperandoAprovacao(repo), resumo: r ? { dia: r.dia, texto: r.texto } : null });
    return true;
  };
}
