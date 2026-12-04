// Revisão no Estúdio: sugestões da demanda (virar intent em rascunho) e a seção Revisão do diálogo Time. Regras em hub/lib/revisao.mjs.
import { configRevisao, listarSugestoes, salvarRevisao, sugestaoParaIntent } from '../../hub/lib/revisao.mjs';
import { slugValido } from '../../hub/lib/util.mjs';

export function rotas({ repo, json, lerCorpo, lerTeam }) {
  return async (req, res, url) => {
    if (url.pathname === '/api/revisao/sugestoes' && req.method === 'GET') {
      const slug = url.searchParams.get('slug');
      if (!slugValido(slug)) json(res, 400, { erro: 'demanda inválida' });
      else json(res, 200, { sugestoes: listarSugestoes(repo, slug).map(({ id, lente, texto, evidencia, intent, descartada }) => ({ id, lente, texto, evidencia, intent, descartada })) });
      return true;
    }
    if (url.pathname === '/api/revisao/intent' && req.method === 'POST') {
      const b = await lerCorpo(req);
      const r = slugValido(b?.slug) && typeof b.id === 'string' ? sugestaoParaIntent(repo, b.slug, b.id) : null;
      if (r) json(res, 200, { ok: true, ...r }); else json(res, 404, { erro: 'sugestão não encontrada' });
      return true;
    }
    if (url.pathname === '/api/revisao/config' && req.method === 'GET') { json(res, 200, configRevisao(lerTeam())); return true; }
    if (url.pathname === '/api/revisao/config' && req.method === 'POST') {
      try { salvarRevisao(repo, await lerCorpo(req)); } catch (e) { json(res, 400, { erro: e.message }); return true; }
      json(res, 200, { ok: true });
      return true;
    }
    return false;
  };
}
