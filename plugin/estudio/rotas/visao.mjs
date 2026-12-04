// Visão do projeto no Estúdio: o dono edita o VISION.md com a prévia das seções. Regras em hub/lib/visao.mjs.
import { existsSync, readFileSync } from 'node:fs';
import { areasDaVisao } from '../../hub/lib/freios.mjs';
import { evento } from '../../hub/lib/pipeline.mjs';
import { arqVisao, lerTextoVisao, MAX_BYTES, modeloVisao, salvarVisao } from '../../hub/lib/visao.mjs';
import { daPagina } from './freios.mjs';

const previa = (texto) => { const v = lerTextoVisao(texto); return { previa: v, areas: areasDaVisao(v) }; };

export function rotas({ repo, json, lerCorpo }) {
  return async (req, res, url) => {
    if (url.pathname === '/api/visao' && req.method === 'GET') {
      const existe = existsSync(arqVisao(repo));
      const texto = existe ? readFileSync(arqVisao(repo), 'utf8').slice(0, MAX_BYTES) : '';
      json(res, 200, { existe, texto, modelo: modeloVisao(), ...previa(texto) });
      return true;
    }
    if (!url.pathname.startsWith('/api/visao') || req.method !== 'POST') return false;
    if (!daPagina(req)) { json(res, 403, { erro: 'a visão só muda pela página do Estúdio', codigo: 'origem' }); return true; }
    const b = await lerCorpo(req);
    if (typeof b?.texto !== 'string' || Buffer.byteLength(b.texto) > MAX_BYTES) { json(res, 400, { erro: 'visão inválida: texto de até 64 KB', codigo: 'texto' }); return true; }
    if (url.pathname === '/api/visao/previa') { json(res, 200, previa(b.texto)); return true; }
    if (url.pathname === '/api/visao') {
      try { salvarVisao(repo, b.texto); } catch (e) { json(res, 400, { erro: e.message, codigo: e.codigo || 'texto' }); return true; }
      evento(repo, { tipo: 'visao_salva', por: 'estudio' });
      json(res, 200, { ok: true, existe: true, ...previa(b.texto) });
      return true;
    }
    return false;
  };
}
