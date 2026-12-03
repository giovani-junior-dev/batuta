// Caixa de entrada no Estúdio: o mesmo painel do portal, só deste projeto. Regras em hub/lib/caixa.mjs.
import { comVistos, contar, itensDoProjeto, marcarVistoNoRepo } from '../../hub/lib/caixa.mjs';

export const passiva = true;

export function rotas({ repo, json, lerCorpo }) {
  return async (req, res, url) => {
    if (req.method === 'GET' && url.pathname === '/api/caixa') {
      const falhas = [];
      const itens = comVistos(repo, itensDoProjeto(repo, Date.now(), { idioma: url.searchParams.get('idioma') || 'pt', falhas }), { podar: !falhas.length });
      json(res, 200, { itens, contador: contar(itens) });
      return true;
    }
    if (req.method !== 'POST' || url.pathname !== '/api/caixa/visto') return false;
    const b = await lerCorpo(req);
    if (marcarVistoNoRepo(repo, b?.id)) json(res, 200, { ok: true }); else json(res, 404, { erro: 'item não encontrado' });
    return true;
  };
}
