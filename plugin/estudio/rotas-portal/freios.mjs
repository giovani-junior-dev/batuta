// Portal: "Parar tudo" (com dreno ou agora) e "Retomar tudo", para todos os projetos. Regras em hub/lib/freios.mjs.
// Estúdio no ar recebe o pedido pela própria API (ele encerra os estágios e para na hora certa); parado, a parada
// fica gravada (agora: já conta como feita; dreno: o Estúdio religado continua de onde estava).
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { concluirParada, gravarParada, retomarFreios } from '../../hub/lib/freios.mjs';
import { listarProjetos } from '../../hub/lib/projetos.mjs';
import { estudioAtivo } from '../server.mjs';

const tokenDe = (url) => { try { return new URL(url).searchParams.get('t'); } catch { return null; } };

async function noEstudio(ativo, caminho, corpo) {
  const r = await fetch(`http://127.0.0.1:${ativo.porta}${caminho}`, { method: 'POST', headers: { 'x-estudio-token': tokenDe(ativo.url) || '', 'content-type': 'application/json', origin: `http://127.0.0.1:${ativo.porta}` }, body: JSON.stringify(corpo), signal: AbortSignal.timeout(8000) });
  if (!r.ok) throw new Error((await r.json().catch(() => ({}))).erro || `HTTP ${r.status}`);
}

export function rotas({ json, lerCorpo, ocupados }) {
  return async (req, res, url) => {
    const m = /^\/api\/freios\/(parar|retomar)-tudo$/.exec(url.pathname);
    if (!m || req.method !== 'POST') return false;
    // Como no Estúdio: só pela página (o portal já conferiu a origem quando ela vem).
    if (!req.headers.origin && req.headers['sec-fetch-site'] !== 'same-origin') { json(res, 403, { erro: 'freios só pela página do portal', codigo: 'origem' }); return true; }
    const b = m[1] === 'parar' ? await lerCorpo(req) : {};
    if (m[1] === 'parar' && !['dreno', 'agora'].includes(b?.modo)) { json(res, 400, { erro: 'modo: dreno ou agora', codigo: 'modo' }); return true; }
    const projetos = [];
    for (const [nome, repo] of Object.entries(listarProjetos())) {
      if (!existsSync(join(repo, '.agy-sdlc', 'team.json')) || ocupados.has(nome)) { projetos.push({ nome, ok: false, erro: 'não adotado ou com ação em andamento', codigo: 'indisponivel' }); continue; }
      try {
        const ativo = await estudioAtivo(repo);
        if (m[1] === 'retomar') retomarFreios(repo, 'portal');
        else if (ativo && !ativo.ocupado) await noEstudio(ativo, '/api/freios/parar', { modo: b.modo });
        else {
          gravarParada(repo, { modo: b.modo === 'agora' ? 'imediata' : 'dreno', quem: 'portal' });
          if (b.modo === 'agora' && !ativo) concluirParada(repo, []);
        }
        projetos.push({ nome, ok: true, vivo: !!ativo });
      } catch (e) { projetos.push({ nome, ok: false, erro: e.message, codigo: 'estudio' }); }
    }
    json(res, 200, { ok: projetos.every((p) => p.ok), projetos });
    return true;
  };
}
