// Rotas do vigia no Estúdio. O portal consulta GET /api/vigia a cada 2 min (passiva: não impede a ociosidade) e pede
// POST /api/vigia/acordar { codigo, motivo }, que inicia o orquestrador se preciso e manda o resumo de estado.
import { autorizacao, fechadoPeloDono } from '../../hub/lib/resumo-estado.mjs';
import { mascarar } from '../../hub/lib/mascarar.mjs';
import { traduzir, txt } from '../../hub/lib/vigia-textos.mjs';

export const passiva = true;

export function rotas({ repo, json, lerCorpo, vezAgora, orqEstado, recusaAcordar, acordarOrq }) {
  return async (req, res, url) => {
    if (req.method === 'GET' && url.pathname === '/api/vigia') {
      json(res, 200, { vez: vezAgora(), orq: orqEstado.estado() });
      return true;
    }
    if (req.method !== 'POST' || url.pathname !== '/api/vigia/acordar') return false;
    const b = await lerCorpo(req);
    // Confere de novo aqui: entre os sinais e o pedido, o dono pode ter voltado ou tirado a autorização.
    const aut = autorizacao(repo);
    const codigo = !aut.autorizado ? 'autorizacao' : fechadoPeloDono(orqEstado.estado().paradoPeloDono, aut.ausente) ? 'fechou' : recusaAcordar();
    // codigo: o portal traduz no idioma do dono (vigia-textos.mjs, rec.<codigo>); motivo: o mesmo em português.
    // erro no idioma pedido (corpo ou ?idioma=, padrão pt); motivo segue em português para registro.
    if (codigo) { const idioma = b.idioma || url.searchParams.get('idioma'); json(res, 409, { erro: traduzir(txt('acordar.recusado', { motivo: txt(`rec.${codigo}`) }), idioma), motivo: traduzir(txt(`rec.${codigo}`)), codigo }); return true; }
    const motivo = mascarar(traduzir(b.motivo) || 'trabalho parado').replace(/\s+/g, ' ').slice(0, 300);
    acordarOrq(`[agy-sdlc · vigia] A esteira parou: ${motivo}. Rode agy-hub status, siga as pendências já autorizadas e não pergunte. Se precisar esperar algo, agende com agy-hub despertar --em <hora> --nota "..." e encerre o turno; se depender do dono, pare com --parar --motivo (ausente ou autonomia).`).catch(() => {});
    json(res, 200, { ok: true });
    return true;
  };
}
