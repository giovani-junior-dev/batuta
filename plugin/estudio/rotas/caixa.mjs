// Caixa de entrada no Estúdio: o mesmo painel do portal, só deste projeto. Regras em hub/lib/caixa.mjs.
// Ações do dono a partir de um item (o hook dono.mjs nega estas rotas ao orquestrador pelo shell):
//   POST /api/caixa/visto     { id }        sai do contador
//   POST /api/caixa/retomar   { slug }      demanda bloqueada volta a andar (esgotada: 409, é com o orquestrador).
//                                           Parada geral (dreno ou agora): 409 parada, não retoma. Pausa: retoma e
//                                           devolve `pausa` (nada começa até o dono tirar a pausa nos Freios).
//   POST /api/caixa/descartar { slug, id }  sugestão da revisão descartada
//   GET  /api/caixa/team                    diff do team.json, chaves do dono mudadas, validade (W4b)
//   POST /api/caixa/team/commitar { mensagem? }  commita só o team.json na branch atual (403 fora da página; 409 main/inválido)
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { comVistos, contar, itensDoProjeto, marcarVistoNoRepo } from '../../hub/lib/caixa.mjs';
import { lerParada, lerPausa } from '../../hub/lib/freios.mjs';
import { commitarTeam, revisarTeam } from '../../hub/lib/team-commit.mjs';
import { daPagina } from './freios.mjs';
import { retomarDemanda } from '../../hub/lib/retomar.mjs';
import { descartarSugestao } from '../../hub/lib/revisao.mjs';
import { slugValido } from '../../hub/lib/util.mjs';

export const passiva = true;

export function rotas({ repo, json, lerCorpo }) {
  return async (req, res, url) => {
    if (req.method === 'GET' && url.pathname === '/api/caixa') {
      const falhas = [];
      const itens = comVistos(repo, itensDoProjeto(repo, Date.now(), { idioma: url.searchParams.get('idioma') || 'pt', falhas }), { podar: !falhas.length });
      json(res, 200, { itens, contador: contar(itens) });
      return true;
    }
    // Configuração do time: o diff para o dono rever (GET) e o commit só do team.json (POST, só pela página do Estúdio).
    if (req.method === 'GET' && url.pathname === '/api/caixa/team') { json(res, 200, { ok: true, ...revisarTeam(repo) }); return true; }
    if (req.method !== 'POST') return false;
    if (url.pathname === '/api/caixa/team/commitar') {
      if (!daPagina(req)) { json(res, 403, { erro: 'o commit da configuração só sai pela página do Estúdio', codigo: 'origem' }); return true; }
      const b = await lerCorpo(req);
      try { json(res, 200, commitarTeam(repo, { mensagem: b?.mensagem })); } catch (e) {
        if (!e.codigo) throw e;
        json(res, 409, { erro: e.message, codigo: e.codigo });
      }
      return true;
    }
    if (url.pathname === '/api/caixa/visto') {
      const b = await lerCorpo(req);
      if (marcarVistoNoRepo(repo, b?.id)) json(res, 200, { ok: true }); else json(res, 404, { erro: 'item não encontrado' });
      return true;
    }
    if (url.pathname === '/api/caixa/retomar') {
      const b = await lerCorpo(req);
      if (!slugValido(b?.slug)) { json(res, 400, { erro: 'demanda inválida' }); return true; }
      if (!existsSync(join(repo, 'specs', b.slug, 'pipeline.json'))) { json(res, 404, { erro: 'demanda não encontrada', codigo: 'sumiu' }); return true; }
      if (lerParada(repo)) { json(res, 409, { erro: 'parada geral em vigor: retome pelos Freios antes', codigo: 'parada' }); return true; }
      const pausa = lerPausa(repo);
      try { json(res, 200, { ok: true, ...retomarDemanda(repo, b.slug, { motivo: 'dono pela caixa de entrada', dono: true }), ...(pausa?.tudo ? { pausa: pausa.motivo } : {}) }); } catch (e) {
        if (!e.codigo) throw e;
        json(res, 409, { erro: e.message, codigo: e.codigo });
      }
      return true;
    }
    if (url.pathname === '/api/caixa/descartar') {
      const b = await lerCorpo(req);
      if (slugValido(b?.slug) && typeof b.id === 'string' && descartarSugestao(repo, b.slug, b.id)) json(res, 200, { ok: true });
      else json(res, 404, { erro: 'sugestão não encontrada', codigo: 'sumiu' });
      return true;
    }
    return false;
  };
}
