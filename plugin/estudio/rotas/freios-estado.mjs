// Estado dos freios para o painel (consulta periódica: não conta como uso do Estúdio).
import { demandas } from '../../hub/lib/ausente.mjs';
import { estadoFreios } from '../../hub/lib/freios.mjs';

export const passiva = true;

export function rotas({ repo, json, lerTeam }) {
  return async (req, res, url) => {
    if (url.pathname !== '/api/freios' || req.method !== 'GET') return false;
    // Concluídas e não entregues: o dono pode entregar daqui (o hub confere os gates, menos os que são dele).
    const entregas = demandas(repo).filter((d) => d.estado === 'concluido' && !d.entrega).map((d) => ({ slug: d.slug, base: d.base }));
    json(res, 200, { ...estadoFreios(repo, lerTeam()), entregas });
    return true;
  };
}
