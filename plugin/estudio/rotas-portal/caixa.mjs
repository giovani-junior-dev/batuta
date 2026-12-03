// Caixa de entrada no portal: GET /api/caixa junta todos os projetos registrados (ligados ou não); POST
// /api/caixa/visto { projeto, id } tira o item do contador. O token do portal é conferido antes (sem ele, 403).
import { caixaDeTodos, marcarVisto } from '../caixa-portal.mjs';
import { NOME_PROJETO } from '../../hub/lib/projetos.mjs';

export const passiva = true;

export function rotas({ json, lerCorpo }) {
  return async (req, res, url) => {
    if (req.method === 'GET' && url.pathname === '/api/caixa') { json(res, 200, caixaDeTodos(Date.now(), url.searchParams.get('idioma') || 'pt')); return true; }
    if (req.method !== 'POST' || url.pathname !== '/api/caixa/visto') return false;
    const b = await lerCorpo(req);
    if (typeof b.projeto !== 'string' || !NOME_PROJETO.test(b.projeto) || b.projeto in Object.prototype || typeof b.id !== 'string') { json(res, 400, { erro: 'projeto ou id inválido' }); return true; }
    if (marcarVisto(String(b.projeto || ''), b.id)) json(res, 200, { ok: true }); else json(res, 404, { erro: 'item não encontrado' });
    return true;
  };
}
