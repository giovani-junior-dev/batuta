// Rotas do vigia e dos avisos no portal. O webhook só se configura no arquivo ~/.agy-sdlc/avisos.json: a tela recebe
// "configurado: sim ou não" e o tipo do canal, nunca o endereço, a inscrição ou a chave privada.
import { avisar, estadoAvisos, inscrever, removerAparelho } from '../../hub/lib/avisos.mjs';
import { txt } from '../../hub/lib/vigia-textos.mjs';

export const passiva = true;

export function rotas({ json, lerCorpo, vigia }) {
  const responder = (res, fn) => { try { json(res, 200, fn()); } catch (e) { json(res, 400, { erro: e.message }); } return true; };
  return async (req, res, url) => {
    const rota = `${req.method} ${url.pathname}`;
    if (rota === 'GET /api/vigia') { json(res, 200, vigia.estado(url.searchParams.get('idioma'))); return true; }
    if (rota === 'GET /api/avisos') return responder(res, estadoAvisos);
    if (rota === 'POST /api/avisos/inscrever') { const b = await lerCorpo(req); return responder(res, () => { const aparelho = inscrever(b); vigia.reavisar(); return { ok: true, aparelho }; }); }
    if (rota === 'POST /api/avisos/remover') { const b = await lerCorpo(req); return responder(res, () => ({ ok: removerAparelho(String(b.id || '')) })); }
    if (rota === 'POST /api/avisos/testar') {
      const r = await avisar({ titulo: txt('teste.titulo'), texto: txt('teste.texto'), gravidade: 'info' });
      json(res, 200, { ok: r.ok, configurado: r.configurado, envios: r.envios });
      return true;
    }
    return false;
  };
}
