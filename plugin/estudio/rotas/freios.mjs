// Freios no Estúdio: o dono edita limites e áreas protegidas, para tudo (com dreno ou agora) e retoma. Regras em hub/lib/freios.mjs.
import { execFile } from 'node:child_process';
import { appendFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { duracao, gravarParada, retomarFreios, salvarFreios } from '../../hub/lib/freios.mjs';
import { slugValido } from '../../hub/lib/util.mjs';

const HUB = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'hub', 'agy-hub.mjs');
/** `agy-hub entregar <slug> --confirmado` em outro processo: a entrega roda o verify e pode demorar. */
const entregarComoDono = (repo, slug) => new Promise((ok) => {
  execFile(process.execPath, [HUB, 'entregar', slug, '--confirmado', '--repo', repo], { cwd: repo, windowsHide: true, timeout: 1800000, maxBuffer: 8 * 1024 * 1024 }, (erro, stdout, stderr) => {
    try { ok(JSON.parse(String(stdout).trim().split(/\r?\n/).pop())); } catch { ok({ ok: false, erro: String(stderr || erro?.message || 'falhou').slice(-400) }); }
  });
});

/**
 * Pedido feito por uma página no navegador? O navegador manda Origin no POST (o Estúdio já confere que é a dele ou a
 * do portal) e Sec-Fetch-Site. Um curl com o token lido do disco não manda: recusa. Não é segredo, é mais uma barreira.
 */
export const daPagina = (req) => !!req.headers.origin || req.headers['sec-fetch-site'] === 'same-origin';

export function rotas({ repo, json, lerCorpo, passoParada }) {
  const registrarEntrega = (evento) => appendFileSync(join(repo, '.agy-sdlc', 'eventos.jsonl'), `${JSON.stringify({ quando: new Date().toISOString(), ...evento })}\n`, 'utf8');
  return async (req, res, url) => {
    if (url.pathname.startsWith('/api/freios/') && req.method === 'POST' && !daPagina(req)) {
      json(res, 403, { erro: 'freios só pela página do Estúdio', codigo: 'origem' });
      return true;
    }
    if (url.pathname === '/api/freios/config' && req.method === 'POST') {
      const b = await lerCorpo(req);
      try { json(res, 200, { ok: true, ...salvarFreios(repo, { limites: b?.limites, protegidos: b?.protegidos }) }); } catch (e) { json(res, 400, { erro: e.message, codigo: e.codigo || 'config', dados: e.dados || {} }); }
      return true;
    }
    if (url.pathname === '/api/freios/parar' && req.method === 'POST') {
      const b = await lerCorpo(req);
      if (!['dreno', 'agora'].includes(b?.modo)) { json(res, 400, { erro: 'modo: dreno ou agora', codigo: 'modo' }); return true; }
      const limiteMs = b.modo === 'dreno' && b.limite ? duracao(b.limite) : null;
      if (b.modo === 'dreno' && b.limite && !limiteMs) { json(res, 400, { erro: 'limite: use 60m ou 2h', codigo: 'prazo' }); return true; }
      const p = gravarParada(repo, { modo: b.modo === 'agora' ? 'imediata' : 'dreno', limiteMs, quem: 'estudio' });
      json(res, 200, { ok: true, parada: p });
      // Depois da resposta: com nada em andamento (ou "agora"), o Estúdio para nesta volta.
      setTimeout(() => { passoParada().catch(() => {}); }, 300);
      return true;
    }
    // O dono entrega (área protegida, pausa, parada, main/master): o mesmo `entregar --confirmado` do terminal dele.
    if (url.pathname === '/api/freios/entregar' && req.method === 'POST') {
      const slug = (await lerCorpo(req))?.slug;
      if (!slugValido(slug)) { json(res, 400, { erro: 'demanda inválida', codigo: 'demanda' }); return true; }
      registrarEntrega({ tipo: 'entrega_dono_pedido', slug });
      const r = await entregarComoDono(repo, slug);
      registrarEntrega({ tipo: 'entrega_dono_resultado', slug, ok: !!r.ok, ...(!r.ok ? { motivo: [r.erro, ...(r.falhas || [])].filter(Boolean).join('; ') } : {}) });
      json(res, r.ok ? 200 : 409, r.ok ? r : { ...r, codigo: 'entrega', dados: { slug, motivo: [r.erro, ...(r.falhas || [])].filter(Boolean).join('; ') } });
      return true;
    }
    if (url.pathname === '/api/freios/retomar' && req.method === 'POST') {
      json(res, 200, { ok: true, ...retomarFreios(repo, 'estudio') });
      return true;
    }
    return false;
  };
}
