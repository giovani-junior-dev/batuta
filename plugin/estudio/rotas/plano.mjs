// Plano da demanda no Estúdio: GET /api/plano/<slug> devolve docs/planos/<slug>/plano.html só para leitura.
// O HTML é escrito por agente. A página o busca com o header x-estudio-token (nunca com o token na URL, que vazaria pelo
// Referer) e o mostra num <iframe sandbox="" srcdoc>. Aqui: slug validado, só a origem da página, CSP sem script, sem
// formulário e sem <base>, e <meta>, <base>, <script> e <link> tirados do que sai (o arquivo no disco não muda).
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { slugValido } from '../../hub/lib/util.mjs';
import { daPagina } from './freios.mjs';

export const CSP_DO_PLANO = "default-src 'none'; style-src 'unsafe-inline'; form-action 'none'; base-uri 'none'; frame-ancestors 'none'; sandbox";

/** O plano para exibir: sem as tags que mudam o referrer, a base, redirecionam (refresh) ou carregam código. */
export function planoParaExibir(html) {
  return String(html)
    .replace(/<script\b[\s\S]*?<\/script\s*>/gi, '')
    .replace(/<(?:meta|base|link|script|iframe|frame|object|embed)\b[^>]*>/gi, '');
}

export function rotas({ repo, json }) {
  return async (req, res, url) => {
    const m = /^\/api\/plano\/([^/]*)$/.exec(url.pathname);
    if (!m) return false;
    if (req.method !== 'GET') { json(res, 405, { erro: 'só GET', codigo: 'metodo' }); return true; }
    // O token vai no header: na URL ele vazaria pelo Referer de um plano malicioso.
    if (url.searchParams.has('t') || !req.headers['x-estudio-token']) { json(res, 403, { erro: 'o plano pede o token no header, não na URL', codigo: 'token' }); return true; }
    // O navegador manda Origin ou Sec-Fetch-Site: same-origin no fetch da página; curl com o token lido do disco não.
    if (!daPagina(req)) { json(res, 403, { erro: 'o plano abre só pela página do Estúdio', codigo: 'origem' }); return true; }
    let slug;
    try { slug = decodeURIComponent(m[1]); } catch { slug = ''; }
    if (!slugValido(slug)) { json(res, 400, { erro: 'demanda inválida', codigo: 'demanda' }); return true; }
    const arq = join(repo, 'docs', 'planos', slug, 'plano.html');
    if (!existsSync(arq)) { json(res, 404, { erro: 'sem plano para esta demanda', codigo: 'sem-plano' }); return true; }
    res.writeHead(200, {
      'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'content-security-policy': CSP_DO_PLANO,
      'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer', 'x-frame-options': 'DENY',
    });
    res.end(planoParaExibir(readFileSync(arq, 'utf8')));
    return true;
  };
}
