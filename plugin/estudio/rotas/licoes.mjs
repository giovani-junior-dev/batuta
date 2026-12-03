// Lições da revisão no Estúdio: listar as que valem e esquecer uma. Regras em hub/lib/licoes.mjs.
import { esquecer, listar } from '../../hub/lib/licoes.mjs';

export function rotas({ repo, json, lerCorpo }) {
  return async (req, res, url) => {
    if (url.pathname === '/api/licoes' && req.method === 'GET') {
      const licoes = listar(repo).filter((l) => !l.esquecida).map((l) => ({ id: l.id, texto: l.texto, vezes: l.vezes, slug: l.origem?.slug || null, papel: l.origem?.papel || null, nova: !l.vale_desde_demanda }));
      json(res, 200, { licoes });
      return true;
    }
    if (url.pathname === '/api/licoes/esquecer' && req.method === 'POST') {
      const id = (await lerCorpo(req))?.id;
      if (typeof id === 'string' && esquecer(repo, id)) json(res, 200, { ok: true }); else json(res, 404, { erro: 'lição não encontrada' });
      return true;
    }
    return false;
  };
}
