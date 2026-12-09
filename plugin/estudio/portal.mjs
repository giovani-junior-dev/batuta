// Portal: um endereço só para todos os projetos. "/" lista os projetos; "/<nome>/..." encaminha (HTTP, SSE e o
// WebSocket do terminal) para o Estúdio daquele projeto, que continua em 127.0.0.1:<porta> com o próprio token.
// O portal tem token próprio (~/.agy-sdlc/portal.json): a lista e os botões Ligar/Parar exigem esse token.
import { createServer, request as httpRequest } from 'node:http';
import { connect } from 'node:net';
import { timingSafeEqual } from 'node:crypto';
import { criarConexoes, criarLimiteTroca, gerarToken, regravarToken } from '../hub/lib/token-acesso.mjs';
import { execFile, spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gravarJson, lerJson, urlDoPedido } from '../hub/lib/util.mjs';
import { homeAgy, listarProjetos, NOME_PROJETO, registrarProjeto } from '../hub/lib/projetos.mjs';
import { BRANCH, normalizarGithub, pendentes, prepararChave, raizProjetos, validarNome } from '../hub/lib/novo-projeto.mjs';
import { demandas } from './modelo.mjs';
import { apagarProjeto, infoGit, podeApagar, previaApagar } from '../hub/lib/projeto-info.mjs';
import { sistema } from '../hub/lib/sistema.mjs';
import { pararEstudio, varrerOrfaos } from '../hub/lib/unidade.mjs';
import { arquivoModulo, carregarRotas, paginaComModulos } from './modulos.mjs';
import { estudioAtivo } from './server.mjs';
import { criarVigia, desmarcarLigado, marcarLigado, marcarOcioso } from './vigia-portal.mjs';
import { avisarCaixa } from './caixa-portal.mjs';

const AQUI = dirname(fileURLToPath(import.meta.url));
const HUB = join(AQUI, '..', 'hub', 'agy-hub.mjs');
const PAGINA = join(AQUI, 'public', 'portal.html');
export const arqPortal = () => join(homeAgy(), 'portal.json');
const ESTATICOS_PORTAL = {
  '/monitor.js': { arq: 'monitor.js', tipo: 'text/javascript; charset=utf-8' },
  '/modal.js': { arq: 'modal.js', tipo: 'text/javascript; charset=utf-8' },
  '/sw.js': { arq: 'sw.js', tipo: 'text/javascript; charset=utf-8' },
  '/app.webmanifest': { arq: 'app.webmanifest', tipo: 'application/manifest+json; charset=utf-8' },
  '/marcas/batuta.svg': { arq: join('marcas', 'batuta.svg'), tipo: 'image/svg+xml' },
  '/marcas/claude.svg': { arq: join('marcas', 'claude.svg'), tipo: 'image/svg+xml' },
  '/marcas/antigravity.svg': { arq: join('marcas', 'antigravity.svg'), tipo: 'image/svg+xml' },
  '/marcas/opencode.svg': { arq: join('marcas', 'opencode.svg'), tipo: 'image/svg+xml' },
  '/marcas/codex.svg': { arq: join('marcas', 'codex.svg'), tipo: 'image/svg+xml' },
};

function iguais(a, b) {
  const x = Buffer.from(String(a || '')); const y = Buffer.from(String(b || ''));
  return x.length === y.length && timingSafeEqual(x, y);
}

// Cache curto do "está no ar" para o proxy: sem ele, cada pedido encaminhado (página, estáticos, API, SSE) fazia
// mais um GET no Estúdio, dobrando a carga justamente quando ele está ocupado.
const vivoCache = new Map();
async function ativoProxy(repo) {
  const c = vivoCache.get(repo);
  if (c && c.ate > Date.now()) return c.r;
  const r = await estudioAtivo(repo);
  if (r) vivoCache.set(repo, { r, ate: Date.now() + 5000 }); else vivoCache.delete(repo);
  return r;
}

const tokenDe = (url) => { try { return new URL(url).searchParams.get('t'); } catch { return null; } };

/** Estado de um projeto para a lista: no ar?, porta, demanda mais recente e o link com o token do Estúdio. */
async function resumo(nome, repo) {
  const ativo = await estudioAtivo(repo);
  let demanda = null;
  try { const d = demandas(repo)[0]; if (d) demanda = { slug: d.slug, estado: d.estado, estagio: d.estagio, tentativa: d.tentativa }; } catch { /* sem specs */ }
  const t = ativo ? tokenDe(ativo.url) : null;
  let vez = null; // F3: o orquestrador parou esperando o dono?
  if (ativo && t) { try { vez = await (await fetch(`http://127.0.0.1:${ativo.porta}/api/vez`, { headers: { 'x-estudio-token': t }, signal: AbortSignal.timeout(1500) })).json(); } catch { /* Estúdio antigo ou ocupado */ } }
  return { nome, repo, vez, vivo: !!ativo, porta: ativo?.porta || null, demanda, abrir: ativo && t ? `/${nome}/?t=${t}` : null, podeApagar: podeApagar(repo), git: await infoGit(repo) };
}

function ligar(repo) {
  return new Promise((ok) => {
    execFile(process.execPath, [HUB, 'estudio', '--repo', repo, '--detach'], { cwd: repo, timeout: 120000, windowsHide: true, env: process.env }, (erro, stdout, stderr) => {
      const linha = String(stdout || '').trim().split('\n').pop();
      try { const j = JSON.parse(linha); return ok(j.ok ? { ok: true } : { ok: false, erro: j.erro || 'falhou' }); } catch { /* sem json */ }
      ok({ ok: false, erro: (stderr || erro?.message || 'falhou').toString().slice(-400) });
    });
  });
}

const parar = (repo) => { vivoCache.delete(repo); return pararEstudio(repo); };

// Página de projeto parado: "Ligar e abrir" usa o token do portal que o navegador guardou ao abrir a lista.
const paginaParado = (nome) => `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${nome}</title>
<body style="font:15px/1.5 system-ui,sans-serif;background:#0e1014;color:#e6e8eb;padding:40px 16px;max-width:640px;margin:auto">
<p>O Estúdio de <b>${nome}</b> está parado.</p>
<p><button id="ligar" style="font:inherit;padding:8px 16px;border-radius:6px;border:0;background:#6ea8fe;color:#0b1220;font-weight:600;cursor:pointer">Ligar e abrir</button>
<a href="/" style="color:#8ab4ff;margin-left:12px">Projetos</a></p><p id="msg" style="color:#8a93a0"></p>
<script>
document.getElementById('ligar').onclick = async (e) => {
  e.target.disabled = true; const msg = document.getElementById('msg'); msg.textContent = 'Ligando…';
  let t = ''; try { t = localStorage.getItem('portal-token') || ''; } catch (x) {}
  if (!t) { msg.textContent = 'Abra o portal pelo link com o token primeiro.'; e.target.disabled = false; return; }
  const r = await fetch('/api/projetos/${nome}/ligar', { method: 'POST', headers: { 'x-portal-token': t, 'content-type': 'application/json' }, body: '{}' });
  const j = await r.json().catch(() => ({}));
  if (r.ok && j.projeto && j.projeto.abrir) location.href = j.projeto.abrir; else { msg.textContent = j.erro || ('HTTP ' + r.status); e.target.disabled = false; }
};
</script></body>`;

export async function iniciarPortal(porta = 4700, { novoToken = false, pastaRotas = join(AQUI, 'rotas-portal') } = {}) {
  const ant = lerJson(arqPortal(), null);
  let token = !novoToken && /^[0-9a-f]{48}$/.test(tokenDe(ant?.url) || '') ? tokenDe(ant.url) : gerarToken();
  const extras = String(process.env.AGY_SDLC_ESTUDIO_ORIGENS || '').split(',').map((o) => o.trim().replace(/\/+$/, '')).filter((o) => /^https:\/\/[a-z0-9.-]+(:\d+)?$/i.test(o));
  const origens = new Set([`http://127.0.0.1:${porta}`, `http://localhost:${porta}`, ...extras]);
  const origemOk = (req) => !req.headers.origin || origens.has(req.headers.origin);
  const autorizado = (req, url) => origemOk(req) && iguais(req.headers['x-portal-token'] || url.searchParams.get('t'), token);
  const json = (res, code, obj) => { res.writeHead(code, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }); res.end(JSON.stringify(obj)); };
  const ocupados = new Set(); // ligar/parar em andamento, por projeto
  const conexoes = criarConexoes(); // proxy em andamento (HTTP, SSE, WebSocket): a troca do token derruba tudo
  const podeTrocar = criarLimiteTroca();
  const vigia = criarVigia({ ocupados, ligar, parar, estudioAtivo });

  const lerCorpo = (req) => new Promise((ok) => { let s = ''; req.on('data', (d) => { s += d; if (s.length > 20000) req.destroy(); }); req.on('end', () => { try { ok(JSON.parse(s || '{}')); } catch { ok({}); } }); });
  /** Cria o projeto (`agy-hub novo`, em outro processo: clone e adopt não travam o portal), registra e liga. */
  const criarELigar = async (res, nome, args) => {
    ocupados.add(nome);
    try {
      const r = await new Promise((ok) => execFile(process.execPath, [HUB, 'novo', '--nome', nome, ...args], { timeout: 900000, windowsHide: true, env: process.env, maxBuffer: 8 * 1024 * 1024 }, (erro, stdout, stderr) => {
        try { ok(JSON.parse(String(stdout).trim().split(/\r?\n/).pop())); } catch { ok({ ok: false, erro: String(stderr || erro?.message || 'falhou').slice(-400) }); }
      }));
      if (!r.ok) return json(res, 400, { erro: r.erro || 'falhou' });
      const nomeReg = registrarProjeto(r.repo);
      const l = await ligar(r.repo);
      if (l.ok) marcarLigado(nomeReg);
      return json(res, l.ok ? 200 : 500, { etapa: 'pronto', base: r.base, ...(l.ok ? {} : { erro: `projeto criado em ${r.repo}, mas o Estúdio não subiu: ${l.erro}` }), projeto: await resumo(nomeReg, r.repo) });
    } finally { ocupados.delete(nome); }
  };

  /** "/<nome>/resto" → { nome, repo, resto } ou null. */
  const alvo = (caminho) => {
    const m = /^\/([a-z0-9][a-z0-9-]{0,40})(\/.*)?$/.exec(caminho);
    if (!m || !NOME_PROJETO.test(m[1])) return null;
    const repo = listarProjetos()[m[1]];
    return repo ? { nome: m[1], repo, resto: m[2] ?? null } : null;
  };

  const modulos = await carregarRotas(pastaRotas, { porta, json, lerCorpo, ocupados, ligar, parar, resumo, vigia });
  const srv = createServer(async (req, res) => {
    // Alvo inválido ("//") faz new URL lançar; sem isto a exceção derruba o portal e todos os projetos.
    const url = urlDoPedido(req, porta);
    if (!url) { res.writeHead(400); return res.end(); }
    try {
      if (req.method === 'GET' && (url.pathname === '/' || url.pathname === '/index.html')) {
        res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'content-security-policy': "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data:; frame-ancestors 'none'" });
        return res.end(paginaComModulos(PAGINA, join(AQUI, 'public'), 'mod-portal'));
      }
      const estatico = ESTATICOS_PORTAL[url.pathname];
      if (req.method === 'GET' && estatico) {
        res.writeHead(200, { 'content-type': estatico.tipo, 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' });
        return res.end(readFileSync(join(AQUI, 'public', estatico.arq)));
      }
      const modulo = req.method === 'GET' ? arquivoModulo(join(AQUI, 'public'), url.pathname, ['mod-portal']) : null;
      if (modulo) {
        res.writeHead(200, { 'content-type': `text/${modulo.endsWith('.css') ? 'css' : 'javascript'}; charset=utf-8`, 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' });
        return res.end(readFileSync(modulo));
      }
      if (url.pathname.startsWith('/api/')) {
        if (!autorizado(req, url)) return json(res, 403, { erro: 'token ou origem inválidos' });
        if (req.method === 'GET' && url.pathname === '/api/projetos') {
          const lista = await Promise.all(Object.entries(listarProjetos()).map(([n, r]) => resumo(n, r)));
          return json(res, 200, { projetos: lista.sort((a, b) => a.nome.localeCompare(b.nome)) });
        }
        // Trocar o token: o antigo morre na hora (o `token` do fechamento muda antes da resposta), o registro é regravado
        // e o novo vai só nesta resposta. Quem tem o token e a origem do portal pode trocar; mais ninguém.
        if (req.method === 'POST' && url.pathname === '/api/token/trocar') {
          if (!podeTrocar()) return json(res, 429, { erro: 'troca recente: espere um segundo' });
          const novo = gerarToken();
          const url2 = `http://127.0.0.1:${porta}/?t=${novo}`;
          try { if (process.env.AGY_SDLC_ESTUDIO_REGISTRAR !== '0') regravarToken(arqPortal(), novo, { url: url2, porta, pid: process.pid, inicio: new Date().toISOString() }); }
          catch (e) { return json(res, 500, { erro: e.message }); }
          token = novo;
          conexoes.fecharTodas();
          return json(res, 200, { ok: true, token: novo, url: url2 });
        }
        if (req.method === 'GET' && url.pathname === '/api/novo') return json(res, 200, { raiz: raizProjetos(), pendentes: pendentes() });
        if (req.method === 'GET' && url.pathname === '/api/sistema') return json(res, 200, await sistema({ raiz: raizProjetos() }));
        // Apagar: GET mostra o que se perde; POST { confirmar: <nome> } para o Estúdio e apaga a pasta, os worktrees,
        // a chave SSH e o registro. O repositório no GitHub fica (a deploy key, o dono tira lá).
        const ma = /^\/api\/projetos\/([a-z0-9-]+)\/apagar$/.exec(url.pathname);
        if (ma) {
          const repo = listarProjetos()[ma[1]];
          if (!repo) return json(res, 404, { erro: 'projeto não encontrado' });
          if (req.method === 'GET') return json(res, 200, await previaApagar(repo));
          if (req.method !== 'POST') return json(res, 405, { erro: 'método' });
          const b = await lerCorpo(req);
          if (b.confirmar !== ma[1]) return json(res, 400, { erro: 'digite o nome do projeto para confirmar' });
          if (!podeApagar(repo)) return json(res, 400, { erro: `por segurança, o portal só apaga projetos dentro de ${raizProjetos()}` });
          if (ocupados.has(ma[1])) return json(res, 409, { erro: 'já tem uma ação em andamento neste projeto' });
          ocupados.add(ma[1]);
          try {
            const prev = await previaApagar(repo);
            desmarcarLigado(ma[1]);
            parar(repo);
            await new Promise((ok) => setTimeout(ok, 1500)); // o Estúdio e os terminais soltam os arquivos
            return json(res, 200, { ...(await apagarProjeto(ma[1], repo)), deployKeys: prev.deployKeys });
          } catch (e) { return json(res, 500, { erro: e.message }); } finally { ocupados.delete(ma[1]); }
        }
        if (req.method === 'POST' && url.pathname === '/api/novo') {
          // { nome, origem: 'github' | 'vazio', github?: 'dono/repo' }
          const b = await lerCorpo(req);
          const nome = String(b.nome || '').trim();
          const erroNome = validarNome(nome);
          if (erroNome) return json(res, 400, { erro: erroNome });
          if (ocupados.has(nome)) return json(res, 409, { erro: 'já tem uma ação em andamento neste projeto' });
          if (b.origem === 'github') {
            const gh = normalizarGithub(b.github);
            if (!gh) return json(res, 400, { erro: 'repositório inválido: use dono/repo ou o link do GitHub' });
            return json(res, 200, { etapa: 'chave', nome, github: gh, ...prepararChave(nome, gh) });
          }
          if (b.origem !== 'vazio') return json(res, 400, { erro: 'origem inválida' });
          return criarELigar(res, nome, ['--vazio']);
        }
        const mc = /^\/api\/novo\/([a-z0-9-]+)\/continuar$/.exec(url.pathname);
        if (req.method === 'POST' && mc) {
          const gh = pendentes()[mc[1]]?.github;
          if (!gh) return json(res, 404, { erro: 'nenhum projeto pendente com esse nome' });
          if (ocupados.has(mc[1])) return json(res, 409, { erro: 'já tem uma ação em andamento neste projeto' });
          // { base?, andamento? }: base escolhida no diálogo; em andamento adota sem commitar nada.
          const b = await lerCorpo(req);
          const extra = [];
          if (b.base) { if (!BRANCH.test(String(b.base))) return json(res, 400, { erro: 'nome de branch inválido' }); extra.push('--base', String(b.base)); }
          if (b.andamento) { if (!b.base) return json(res, 400, { erro: 'projeto em andamento precisa da base' }); extra.push('--andamento'); }
          return criarELigar(res, mc[1], ['--continuar', ...extra]);
        }
        const mb = /^\/api\/novo\/([a-z0-9-]+)\/branches$/.exec(url.pathname);
        if (req.method === 'GET' && mb) {
          if (!pendentes()[mb[1]]?.github) return json(res, 404, { erro: 'nenhum projeto pendente com esse nome' });
          const r = await new Promise((ok) => execFile(process.execPath, [HUB, 'novo', '--nome', mb[1], '--branches'], { timeout: 60000, windowsHide: true, env: process.env }, (erro, stdout, stderr) => {
            try { ok(JSON.parse(String(stdout).trim().split(/\r?\n/).pop())); } catch { ok({ ok: false, erro: String(stderr || erro?.message || 'falhou').slice(-400) }); }
          }));
          return json(res, r.ok ? 200 : 400, r.ok ? { branches: r.branches, padrao: r.padrao, sugestao: r.sugestao } : { erro: r.erro || 'falhou' });
        }
        const m = /^\/api\/projetos\/([a-z0-9-]+)\/(ligar|parar)$/.exec(url.pathname);
        if (req.method === 'POST' && m) {
          const repo = listarProjetos()[m[1]];
          if (!repo) return json(res, 404, { erro: 'projeto não encontrado' });
          if (ocupados.has(m[1])) return json(res, 409, { erro: 'já tem uma ação em andamento neste projeto' });
          ocupados.add(m[1]);
          try {
            if (m[2] === 'parar') desmarcarLigado(m[1]); // o dono quis parar: o vigia não religa
            const r = m[2] === 'ligar' ? await ligar(repo) : parar(repo);
            if (m[2] === 'ligar' && r.ok) marcarLigado(m[1]);
            return json(res, r.ok ? 200 : 500, { ...r, projeto: await resumo(m[1], repo) });
          } finally { ocupados.delete(m[1]); }
        }
        if (await modulos.atender(req, res, url, true) || await modulos.atender(req, res, url, false)) return;
        return json(res, 404, { erro: 'não encontrado' });
      }

      const a = alvo(url.pathname);
      if (!a) return json(res, 404, { erro: 'projeto não encontrado' });
      // Sem a barra final, os caminhos relativos da página resolveriam fora do projeto.
      if (a.resto === null) { res.writeHead(301, { location: `/${a.nome}/${url.search}` }); return res.end(); }
      const ativo = await ativoProxy(a.repo);
      if (!ativo) {
        if (req.method === 'GET' && a.resto === '/') {
          res.writeHead(503, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
          return res.end(paginaParado(a.nome));
        }
        return json(res, 503, { erro: `o Estúdio de ${a.nome} está parado` });
      }
      conexoes.adicionar(res);
      const p = httpRequest({ host: '127.0.0.1', port: ativo.porta, method: req.method, path: a.resto + url.search, headers: req.headers }, (r) => {
        res.writeHead(r.statusCode || 502, r.headers);
        r.pipe(res);
      });
      p.on('error', (e) => { if (!res.headersSent) json(res, 502, { erro: `Estúdio de ${a.nome} não respondeu: ${e.message}` }); else res.end(); });
      req.pipe(p);
      res.on('close', () => p.destroy());
    } catch (e) {
      if (!res.headersSent) json(res, 500, { erro: e.message });
    }
  });

  // WebSocket do terminal: reescreve o caminho e liga os dois sockets. A autorização é do Estúdio (token + origem).
  srv.on('upgrade', async (req, socket, head) => {
    const url = urlDoPedido(req, porta);
    if (!url) { socket.end('HTTP/1.1 400 Bad Request\r\n\r\n'); return; }
    socket.on('error', () => socket.destroy());
    conexoes.adicionar(socket);
    let a, ativo;
    try {
      a = alvo(url.pathname);
      ativo = a && a.resto ? await ativoProxy(a.repo) : null;
    } catch { socket.destroy(); return; }
    if (!ativo) { socket.end('HTTP/1.1 404 Not Found\r\n\r\n'); return; }
    const up = connect(ativo.porta, '127.0.0.1', () => {
      const linhas = [`${req.method} ${a.resto}${url.search} HTTP/1.1`];
      for (let i = 0; i < req.rawHeaders.length; i += 2) linhas.push(`${req.rawHeaders[i]}: ${req.rawHeaders[i + 1]}`);
      up.write(`${linhas.join('\r\n')}\r\n\r\n`);
      if (head?.length) up.write(head);
      up.pipe(socket); socket.pipe(up);
    });
    conexoes.adicionar(up);
    const fechar = () => { up.destroy(); socket.destroy(); };
    up.on('error', fechar); socket.on('error', fechar); up.on('close', fechar); socket.on('close', fechar);
  });

  await new Promise((ok, falha) => { srv.once('error', falha); srv.listen(porta, '127.0.0.1', ok); });
  porta = srv.address().port;
  origens.add(`http://127.0.0.1:${porta}`);
  origens.add(`http://localhost:${porta}`);
  const url = `http://127.0.0.1:${porta}/?t=${token}`;
  const supervisor = iniciarSupervisor(ocupados, vigia);
  if (process.env.AGY_SDLC_ESTUDIO_REGISTRAR !== '0') gravarJson(arqPortal(), { url, porta, pid: process.pid, inicio: new Date().toISOString() }, { privado: true });
  // Devolve a espera do vigia: um Estúdio que ele estava religando termina de subir antes, e nada sobe depois.
  const fechar = () => { if (supervisor) clearInterval(supervisor); srv.close(); return vigia.encerrar(); };
  process.once('SIGINT', () => { fechar(); process.exit(0); });
  process.once('SIGTERM', () => { fechar(); process.exit(0); });
  return { url, token, porta, fechar, srv };
}

/** Portal já no ar? */
export async function portalAtivo() {
  const r = lerJson(arqPortal(), null);
  if (!r?.pid || !r?.porta) return null;
  try { process.kill(r.pid, 0); } catch { return null; }
  try { const resp = await fetch(`http://127.0.0.1:${r.porta}/`, { signal: AbortSignal.timeout(1500) }); if (resp.status !== 200) return null; } catch { return null; }
  return r;
}

/**
 * Para Estúdios ociosos (sem demanda rodando, sem modo ausente, sem ninguém com a página aberta, sem saída nos
 * terminais) há `limiteMin` minutos. Libera a RAM do orquestrador e dos agentes; o projeto volta pelo Ligar, na
 * mesma conversa. Portal: AGY_SDLC_OCIOSO_MIN (padrão 60; 0 desliga), verificado a cada 2 min.
 */
export async function verificarOciosos(limiteMin, ocupados = new Set(), log = console.log, vigia = null) {
  const parados = [];
  if (!(limiteMin > 0)) return parados;
  for (const [nome, repo] of Object.entries(listarProjetos())) {
    if (ocupados.has(nome)) continue;
    const ativo = await estudioAtivo(repo);
    const t = ativo ? tokenDe(ativo.url) : null;
    if (!t) continue;
    let o;
    try { o = await (await fetch(`http://127.0.0.1:${ativo.porta}/api/ocioso`, { headers: { 'x-estudio-token': t }, signal: AbortSignal.timeout(5000) })).json(); } catch { continue; }
    if (!o?.ocioso || !(o.min >= limiteMin)) continue;
    // Com demanda aberta, o dono é avisado antes; se seguir ocioso, para na próxima volta.
    if (await vigia?.antesDeOciar(nome, repo)) continue;
    if (ocupados.has(nome)) continue;
    marcarOcioso(nome, repo);
    parar(repo);
    parados.push(nome);
    log(`${new Date().toISOString()} portal: ${nome} parado por ociosidade (${o.min} min)`);
  }
  return parados;
}

/** R3: encerra processos órfãos de projetos parados (Linux). Desliga com AGY_SDLC_ORFAOS=0. */
export async function limparOrfaos(log = console.log, ocupados = new Set()) {
  if (process.env.AGY_SDLC_ORFAOS === '0') return [];
  const projetos = listarProjetos();
  const vivos = new Set();
  for (const [n, repo] of Object.entries(projetos)) if (await estudioAtivo(repo)) vivos.add(n);
  for (const n of ocupados) vivos.add(n); // subindo agora: os processos dele ainda não são órfãos
  return varrerOrfaos(projetos, vivos, { matar: true, log });
}

function iniciarSupervisor(ocupados, vigia) {
  const lim = process.env.AGY_SDLC_OCIOSO_MIN === undefined ? 60 : Number(process.env.AGY_SDLC_OCIOSO_MIN);
  const vigiar = process.env.AGY_SDLC_VIGIA !== '0';
  if (vigiar) vigia.passar({ subida: true });
  let rodando = false;
  const iv = setInterval(async () => {
    if (rodando) return;
    rodando = true;
    try {
      if (lim > 0) await verificarOciosos(lim, ocupados, console.log, vigiar ? vigia : null).catch(() => {});
      await limparOrfaos(console.log, ocupados).catch(() => {});
      if (vigiar) await vigia.passar();
      if (vigiar) await avisarCaixa({ ocupado: vigia.ocupado }).catch(() => {}); // F3: item alto que o vigia não cobre avisa uma vez
    } finally { rodando = false; }
  }, 120000);
  iv.unref?.();
  return iv;
}
