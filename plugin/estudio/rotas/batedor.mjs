// Batedor no Estúdio: o dono pede uma rodada, recusa um rascunho e confere entregas. O laço de 60 s dispara a rodada
// agendada (só quando deveRodar deixa) e grava o resumo do dia. Regras em hub/lib/batedor.mjs e batedor-caixa.mjs.
// A rodada roda no hub, em outro processo (`agy-hub batedor --rodar`): o Estúdio não espera os agentes.
import { execFile } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deveRodar, recusar } from '../../hub/lib/batedor.mjs';
import { conferirEntrega, gerarResumo, resumoAtivo } from '../../hub/lib/batedor-caixa.mjs';
import { aprovarIntent, exigeDono } from '../../hub/lib/aprovacao.mjs';
import { slugValido } from '../../hub/lib/util.mjs';
import { daPagina } from './freios.mjs';

const HUB = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'hub', 'agy-hub.mjs');

export function rotas({ repo, json, lerCorpo, lerTeam }) {
  let filho = null; // a rodada em andamento por este Estúdio
  const rodada = (agendada) => {
    if (filho) return false;
    filho = execFile(process.execPath, [HUB, 'batedor', '--rodar', ...(agendada ? ['--agendado'] : []), '--repo', repo], { cwd: repo, windowsHide: true, timeout: 3 * 3600000, maxBuffer: 8 * 1024 * 1024 }, () => { filho = null; });
    return true;
  };

  // Laço: resumo do dia (uma vez por dia, com o aviso da F2) e a rodada agendada. Erro aqui nunca derruba o Estúdio.
  let ocupado = false;
  const volta = async () => {
    if (ocupado) return;
    ocupado = true;
    try {
      const team = lerTeam();
      if (resumoAtivo(team)) {
        const { avisar } = await import('../../hub/lib/avisos.mjs');
        await gerarResumo(repo, team, Date.now(), { avisar }).catch(() => null);
      }
      if (deveRodar(repo, team).rodar) rodada(true);
    } catch { /* arquivo em uso ou ilegível: na próxima volta */ } finally { ocupado = false; }
  };
  setInterval(() => { volta(); }, Number(process.env.AGY_SDLC_BATEDOR_MS) || Number(process.env.AGY_SDLC_ACORDAR_MS) || 60000).unref();

  return async (req, res, url) => {
    if (!url.pathname.startsWith('/api/batedor/') || req.method !== 'POST') return false;
    if (!daPagina(req)) { json(res, 403, { erro: 'o batedor só muda pela página do Estúdio', codigo: 'origem' }); return true; }
    const b = await lerCorpo(req);
    if (url.pathname === '/api/batedor/rodar') {
      const d = deveRodar(repo, lerTeam(), Date.now(), { manual: true });
      if (!d.rodar) { json(res, 409, { erro: `o batedor não roda agora: ${d.motivo}`, codigo: d.motivo, dados: { detalhe: d.detalhe || '' } }); return true; }
      if (!rodada(false)) { json(res, 409, { erro: 'já há uma rodada em andamento', codigo: 'rodando', dados: {} }); return true; }
      json(res, 202, { ok: true, iniciado: true });
      return true;
    }
    if (url.pathname === '/api/batedor/recusar') {
      if (!slugValido(b?.slug)) { json(res, 400, { erro: 'rascunho inválido', codigo: 'slug' }); return true; }
      if (!recusar(repo, b.slug)) { json(res, 404, { erro: 'rascunho do batedor não encontrado', codigo: 'slug' }); return true; }
      json(res, 200, { ok: true });
      return true;
    }
    // O dono aprova um intent que veio de fora dele (gatilho, revisão, batedor): só por aqui, nunca pela mão do orquestrador.
    if (url.pathname === '/api/batedor/aprovar') {
      if (!slugValido(b?.slug)) { json(res, 400, { erro: 'intent inválido', codigo: 'slug' }); return true; }
      if (!exigeDono(repo, b.slug) || !aprovarIntent(repo, b.slug, 'dono')) { json(res, 404, { erro: 'intent de fora não encontrado', codigo: 'slug' }); return true; }
      json(res, 200, { ok: true });
      return true;
    }
    if (url.pathname === '/api/batedor/conferir') {
      try { json(res, 200, conferirEntrega(repo, b?.slug, { resultado: b?.resultado, texto: typeof b?.texto === 'string' ? b.texto : '' })); } catch (e) { json(res, 400, { erro: e.message, codigo: e.codigo || 'conferir' }); }
      return true;
    }
    return false;
  };
}
