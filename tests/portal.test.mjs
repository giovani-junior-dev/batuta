import './home-temp.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { connect } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { listarProjetos, nomeDoProjeto, registrarProjeto } from '../plugin/hub/lib/projetos.mjs';

function repoAdotado(nomePasta, team = {}) {
  const base = mkdtempSync(join(tmpdir(), 'agy-portal-'));
  const repo = join(base, nomePasta);
  mkdirSync(join(repo, '.agy-sdlc'), { recursive: true });
  execFileSync('git', ['init', '-q', '-b', 'main'], { windowsHide: true, cwd: repo });
  writeFileSync(join(repo, '.agy-sdlc', 'team.json'), JSON.stringify({ pr_base: 'main', ...team }));
  return repo;
}

test('projetos: nome legível a partir da pasta, team.json manda, nome repetido ganha sufixo', () => {
  assert.equal(nomeDoProjeto(repoAdotado('Loja Online Ação')), 'loja-online-acao');
  assert.equal(nomeDoProjeto(repoAdotado('qualquer', { estudio: { nome: 'prumo' } })), 'prumo');
  assert.equal(nomeDoProjeto(repoAdotado('api')), 'api-projeto', 'nome reservado do portal');
  const a = repoAdotado('loja'); const b = repoAdotado('loja');
  assert.equal(registrarProjeto(a), 'loja');
  assert.equal(registrarProjeto(a), 'loja', 'idempotente');
  assert.equal(registrarProjeto(b), 'loja-2');
  const l = listarProjetos();
  assert.equal(l.loja, a); assert.equal(l['loja-2'], b);
});

test('projetos: pastas de AGY_SDLC_PROJETOS entram sem registro', () => {
  const repo = repoAdotado('varrido');
  const raiz = join(repo, '..');
  process.env.AGY_SDLC_PROJETOS = raiz;
  try { assert.equal(listarProjetos().varrido, repo); } finally { delete process.env.AGY_SDLC_PROJETOS; }
});

const statusUpgrade = (porta, caminho, origin) => new Promise((ok, falha) => {
  const s = connect(porta, '127.0.0.1', () => s.write(`GET ${caminho} HTTP/1.1\r\nHost: 127.0.0.1:${porta}\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\nSec-WebSocket-Version: 13\r\nOrigin: ${origin}\r\n\r\n`));
  let buf = '';
  s.on('data', (d) => { buf += d; if (buf.includes('\r\n')) { s.destroy(); ok(Number(buf.split(' ')[1])); } });
  s.on('error', falha);
  s.setTimeout(15000, () => { s.destroy(); falha(new Error('sem resposta')); });
});

test('portal: lista os projetos, encaminha /<nome>/ (página, API, WebSocket) e exige o próprio token', { timeout: 60000 }, async () => {
  const repo = repoAdotado('meu-app');
  const { iniciarEstudio, portaLivre } = await import('../plugin/estudio/server.mjs');
  const { iniciarPortal } = await import('../plugin/estudio/portal.mjs');
  const pPortal = await portaLivre(46000 + Math.floor(Math.random() * 900), 200);
  process.env.AGY_SDLC_PORTAL_PORTA = String(pPortal);
  const e = await iniciarEstudio(repo, await portaLivre(pPortal + 1, 200));
  const p = await iniciarPortal(pPortal);
  const base = `http://127.0.0.1:${pPortal}`;
  const origin = base;
  try {
    assert.equal((await fetch(`${base}/api/projetos`)).status, 403, 'lista exige o token do portal');
    const lista = await (await fetch(`${base}/api/projetos`, { headers: { 'x-portal-token': p.token } })).json();
    const proj = lista.projetos.find((x) => x.nome === 'meu-app');
    assert.ok(proj?.vivo, JSON.stringify(lista));
    assert.equal(proj.abrir, `/meu-app/?t=${e.token}`);

    const sem = await fetch(`${base}/meu-app?t=x`, { redirect: 'manual' });
    assert.equal(sem.status, 301); assert.equal(sem.headers.get('location'), '/meu-app/?t=x');
    const pag = await fetch(`${base}/meu-app/`);
    assert.equal(pag.status, 200); assert.match(await pag.text(), /src="estudio\.js"/, 'página com caminhos relativos');
    assert.equal((await fetch(`${base}/meu-app/estudio.js`)).status, 200);
    const d = await fetch(`${base}/meu-app/api/demandas`, { headers: { 'x-estudio-token': e.token, origin } });
    assert.equal(d.status, 200, 'API do Estúdio pelo portal, com a origem do portal');
    assert.equal((await fetch(`${base}/meu-app/api/demandas`, { headers: { 'x-estudio-token': p.token, origin } })).status, 403, 'token do portal não abre o Estúdio');
    assert.equal((await fetch(`${base}/nao-existe/`)).status, 404);
    // WebSocket chega ao Estúdio (que decide: sem terminal "x" → 403); projeto desconhecido para no portal (404).
    assert.equal(await statusUpgrade(pPortal, `/meu-app/api/terminal?id=x&t=${e.token}`, origin), 403);
    assert.equal(await statusUpgrade(pPortal, '/nao-existe/api/terminal', origin), 404);
  } finally { p.fechar(); e.fechar(); delete process.env.AGY_SDLC_PORTAL_PORTA; }
});

test('portal: projeto parado mostra a página "parado" e a API responde 503', { timeout: 30000 }, async () => {
  const repo = repoAdotado('parado-app');
  registrarProjeto(repo);
  const { portaLivre } = await import('../plugin/estudio/server.mjs');
  const { iniciarPortal } = await import('../plugin/estudio/portal.mjs');
  const porta = await portaLivre(45000 + Math.floor(Math.random() * 900), 200);
  const p = await iniciarPortal(porta);
  try {
    const r = await fetch(`http://127.0.0.1:${porta}/parado-app/`);
    assert.equal(r.status, 503); assert.match(await r.text(), /está parado/);
    assert.equal((await fetch(`http://127.0.0.1:${porta}/parado-app/api/demandas`)).status, 503);
    const l = await (await fetch(`http://127.0.0.1:${porta}/api/projetos?t=${p.token}`)).json();
    assert.equal(l.projetos.find((x) => x.nome === 'parado-app').vivo, false);
  } finally { p.fechar(); }
});

test('novo projeto: normaliza o repositório do GitHub e valida o nome', async () => {
  const { normalizarGithub, validarNome } = await import('../plugin/hub/lib/novo-projeto.mjs');
  assert.equal(normalizarGithub('giovani-junior-dev/meu-app'), 'giovani-junior-dev/meu-app');
  assert.equal(normalizarGithub('https://github.com/giovani-junior-dev/meu-app.git'), 'giovani-junior-dev/meu-app');
  assert.equal(normalizarGithub('git@github.com:giovani-junior-dev/meu-app.git'), 'giovani-junior-dev/meu-app');
  assert.equal(normalizarGithub('https://gitlab.com/x/y'), null);
  assert.equal(normalizarGithub('x; rm -rf /'), null);
  assert.match(validarNome('Meu App'), /inválido/);
  assert.match(validarNome('api'), /reservado/);
  assert.equal(validarNome('livre-123'), null);
});

test('novo projeto: chave só do projeto, Host no ssh config e GitHub no known_hosts', async () => {
  const ssh = mkdtempSync(join(tmpdir(), 'agy-ssh-'));
  process.env.AGY_SDLC_SSH_DIR = ssh;
  try {
    const { prepararChave, pendentes } = await import('../plugin/hub/lib/novo-projeto.mjs');
    const r = prepararChave('loja', 'dono/loja');
    assert.match(r.pub, /^ssh-ed25519 \S+ agy-sdlc loja$/);
    assert.equal(r.link, 'https://github.com/dono/loja/settings/keys/new');
    const { readFileSync } = await import('node:fs');
    assert.match(readFileSync(join(ssh, 'config'), 'utf8'), /Host github-agy-loja\n {2}HostName github\.com\n {2}User git\n {2}IdentityFile .*agy_loja\n {2}IdentitiesOnly yes/);
    assert.match(readFileSync(join(ssh, 'known_hosts'), 'utf8'), /^github\.com ssh-ed25519 /m);
    assert.equal(prepararChave('loja', 'dono/loja').pub, r.pub, 'reaproveita a chave');
    assert.equal((readFileSync(join(ssh, 'config'), 'utf8').match(/Host github-agy-loja/g) || []).length, 1, 'sem Host duplicado');
    assert.equal(pendentes().loja.github, 'dono/loja');
  } finally { delete process.env.AGY_SDLC_SSH_DIR; }
});

test('portal: "Novo projeto" vazio cria, adota, commita e liga o Estúdio; ocioso é medido e o supervisor para', { timeout: 120000 }, async () => {
  const raiz = mkdtempSync(join(tmpdir(), 'agy-raiz-'));
  process.env.AGY_SDLC_PROJETOS = raiz;
  const { portaLivre } = await import('../plugin/estudio/server.mjs');
  const { iniciarPortal, verificarOciosos } = await import('../plugin/estudio/portal.mjs');
  const porta = await portaLivre(44000 + Math.floor(Math.random() * 900), 200);
  process.env.AGY_SDLC_PORTAL_PORTA = String(porta);
  const p = await iniciarPortal(porta);
  const api = (c, corpo) => fetch(`http://127.0.0.1:${porta}/${c}`, { method: corpo ? 'POST' : 'GET', headers: { 'x-portal-token': p.token, 'content-type': 'application/json' }, body: corpo ? JSON.stringify(corpo) : undefined });
  try {
    assert.equal((await api('api/novo', { nome: 'API', origem: 'vazio' })).status, 400);
    const r = await api('api/novo', { nome: 'app-vazio', origem: 'vazio' });
    const j = await r.json();
    assert.equal(r.status, 200, JSON.stringify(j));
    assert.equal(j.etapa, 'pronto'); assert.equal(j.base, 'dev');
    assert.ok(j.projeto.vivo); assert.match(j.projeto.abrir, /^\/app-vazio\/\?t=[0-9a-f]{48}$/);
    const repo = join(raiz, 'app-vazio');
    const log = execFileSync('git', ['log', '--oneline', 'dev'], { windowsHide: true, cwd: repo, encoding: 'utf8' });
    assert.match(log, /chore: adota o agy-sdlc/); assert.match(log, /chore: início do projeto/);
    assert.equal(execFileSync('git', ['branch', '--show-current'], { windowsHide: true, cwd: repo, encoding: 'utf8' }).trim(), 'dev');
    const { readFileSync } = await import('node:fs');
    assert.equal(JSON.parse(readFileSync(join(repo, '.agy-sdlc', 'team.json'), 'utf8')).pr_base, 'dev');
    assert.equal((await api('api/novo', { nome: 'app-vazio', origem: 'vazio' })).status, 400, 'nome repetido');

    // Ociosidade: com a página aberta (SSE) não é ocioso; sem ninguém, o supervisor para.
    const et = j.projeto.abrir.split('t=')[1];
    const o1 = await (await fetch(`http://127.0.0.1:${j.projeto.porta}/api/ocioso`, { headers: { 'x-estudio-token': et } })).json();
    assert.equal(o1.ocioso, true, JSON.stringify(o1));
    const ctrl = new AbortController();
    const sse = await fetch(`http://127.0.0.1:${j.projeto.porta}/api/sse?t=${et}`, { signal: ctrl.signal });
    const o2 = await (await fetch(`http://127.0.0.1:${j.projeto.porta}/api/ocioso`, { headers: { 'x-estudio-token': et } })).json();
    assert.equal(o2.ocioso, false); assert.equal(o2.motivo, 'página aberta');
    assert.deepEqual(await verificarOciosos(0.0001, new Set(), () => {}), [], 'com a página aberta, não para');
    ctrl.abort(); await sse.body?.cancel().catch(() => {});
    // O Estúdio percebe o fim do SSE quando o socket fecha: espera até 8 s (máquina carregada), sem prazo fixo.
    let parados = [];
    for (let i = 0; i < 40 && !parados.length; i++) { await new Promise((ok) => setTimeout(ok, 200)); parados = await verificarOciosos(0.0001, new Set(), () => {}); }
    assert.deepEqual(parados, ['app-vazio']);
    await new Promise((ok) => setTimeout(ok, 1500));
    const l = await (await api('api/projetos')).json();
    assert.equal(l.projetos.find((x) => x.nome === 'app-vazio').vivo, false);
  } finally {
    // O Estúdio do projeto novo é um processo destacado: se uma asserção falhar, sem isto ele fica no ar.
    const { pararEstudio } = await import('../plugin/hub/lib/unidade.mjs');
    try { pararEstudio(join(raiz, 'app-vazio')); } catch { /* não chegou a subir */ }
    p.fechar(); delete process.env.AGY_SDLC_PROJETOS; delete process.env.AGY_SDLC_PORTAL_PORTA;
  }
});

test('projeto-info: GitHub pelo remote (https, ssh e alias da chave do projeto)', async () => {
  const { githubDoRemote } = await import('../plugin/hub/lib/projeto-info.mjs');
  assert.equal(githubDoRemote('https://github.com/dono/repo.git'), 'dono/repo');
  assert.equal(githubDoRemote('git@github.com:dono/repo.git'), 'dono/repo');
  assert.equal(githubDoRemote('git@github-agy-disparador:giovani-junior-dev/disparador.git'), 'giovani-junior-dev/disparador');
  assert.equal(githubDoRemote('https://gitlab.com/x/y.git'), null);
});

test('portal: uso do servidor, informações do projeto e apagar com confirmação (só dentro da pasta de projetos)', { timeout: 120000 }, async () => {
  const raiz = mkdtempSync(join(tmpdir(), 'agy-raiz-'));
  const ssh = mkdtempSync(join(tmpdir(), 'agy-ssh-'));
  process.env.AGY_SDLC_PROJETOS = raiz; process.env.AGY_SDLC_SSH_DIR = ssh;
  const { portaLivre } = await import('../plugin/estudio/server.mjs');
  const { iniciarPortal } = await import('../plugin/estudio/portal.mjs');
  const { prepararChave } = await import('../plugin/hub/lib/novo-projeto.mjs');
  const { existsSync, readFileSync } = await import('node:fs');
  const porta = await portaLivre(43000 + Math.floor(Math.random() * 900), 200);
  process.env.AGY_SDLC_PORTAL_PORTA = String(porta);
  const p = await iniciarPortal(porta);
  const api = (c, corpo) => fetch(`http://127.0.0.1:${porta}/${c}`, { method: corpo ? 'POST' : 'GET', headers: { 'x-portal-token': p.token, 'content-type': 'application/json' }, body: corpo ? JSON.stringify(corpo) : undefined });
  try {
    const s = await (await api('api/sistema')).json();
    assert.ok(s.nucleos >= 1 && s.memoria.total > 0 && Array.isArray(s.cpu.nucleos), JSON.stringify(s).slice(0, 200));
    assert.equal((await fetch(`http://127.0.0.1:${porta}/api/sistema`)).status, 403, 'exige o token');
    assert.equal((await fetch(`http://127.0.0.1:${porta}/monitor.js`)).status, 200);
    assert.equal((await fetch(`http://127.0.0.1:${porta}/marcas/opencode.svg`)).status, 200);

    const j = await (await api('api/novo', { nome: 'some-app', origem: 'vazio' })).json();
    assert.equal(j.etapa, 'pronto', JSON.stringify(j));
    assert.equal(j.projeto.git.branch, 'dev'); assert.equal(j.projeto.git.base, 'dev');
    assert.match(j.projeto.git.ultimo.msg, /adota o agy-sdlc/);
    assert.equal(j.projeto.podeApagar, true);
    prepararChave('some-app', 'dono/some-app');
    const repo = join(raiz, 'some-app');
    writeFileSync(join(repo, 'novo.txt'), 'x');
    const { pastaPerfil } = await import('../plugin/hub/lib/navegador.mjs');
    const perfil = pastaPerfil('some-app'); mkdirSync(join(perfil, 'Default'), { recursive: true }); mkdirSync(perfil + '.run', { recursive: true });
    const pv = await (await api('api/projetos/some-app/apagar')).json();
    assert.equal(pv.navegador, true, 'prévia avisa do navegador');
    assert.equal(pv.alterados, 1); assert.ok(pv.commitsNaoEnviados >= 2, 'sem remote: tudo é não enviado');
    assert.equal((await api('api/projetos/some-app/apagar', { confirmar: 'outro' })).status, 400, 'confirmação errada');
    const r = await api('api/projetos/some-app/apagar', { confirmar: 'some-app' });
    assert.equal(r.status, 200, await r.clone().text());
    assert.ok(!existsSync(repo), 'pasta apagada');
    assert.ok(!existsSync(perfil) && !existsSync(perfil + '.run'), 'perfil do navegador apagado');
    assert.ok(!existsSync(join(ssh, 'agy_some-app')), 'chave apagada');
    assert.doesNotMatch(readFileSync(join(ssh, 'config'), 'utf8'), /github-agy-some-app/);
    const l = await (await api('api/projetos')).json();
    assert.ok(!l.projetos.some((x) => x.nome === 'some-app'), 'saiu da lista');

    // Projeto registrado fora da pasta de projetos (ex.: um repo do PC) nunca é apagado pelo portal.
    const fora = repoAdotado('de-fora');
    registrarProjeto(fora);
    assert.equal((await api('api/projetos/de-fora/apagar', { confirmar: 'de-fora' })).status, 400);
    assert.ok(existsSync(fora));
  } finally { p.fechar(); delete process.env.AGY_SDLC_PROJETOS; delete process.env.AGY_SDLC_SSH_DIR; delete process.env.AGY_SDLC_PORTAL_PORTA; }
});

test('F3: /api/vez sem orquestrador e sem demanda é null; limites da unidade vêm do team.json', async () => {
  const repo = repoAdotado('vez-app', { estudio: { limites: { memoria: '8G', cpu: '300%' } } });
  const { iniciarEstudio, portaLivre } = await import('../plugin/estudio/server.mjs');
  const e = await iniciarEstudio(repo, await portaLivre(42000 + Math.floor(Math.random() * 900), 200));
  try {
    const v = await (await fetch(`http://127.0.0.1:${e.porta}/api/vez`, { headers: { 'x-estudio-token': e.token } })).json();
    assert.equal(v.vez, null, JSON.stringify(v));
    assert.equal((await fetch(`http://127.0.0.1:${e.porta}/api/vez`)).status, 403);
  } finally { e.fechar(); }
  const { limites, usaUnidade, varrerOrfaos } = await import('../plugin/hub/lib/unidade.mjs');
  assert.deepEqual(limites(repo), { MemoryMax: '8G', CPUQuota: '300%', TasksMax: '4096' });
  assert.equal(usaUnidade(), false, 'nunca dentro dos testes');
  assert.deepEqual(varrerOrfaos({ 'vez-app': repo }, new Set(['vez-app'])), [], 'projeto vivo não é varrido');
});

test('portal: Estúdio vivo que demora a responder conta como ocupado, não parado (sem 503 e sem varrer órfãos)', { timeout: 20000 }, async () => {
  const { createServer } = await import('node:http');
  const { estudioAtivo } = await import('../plugin/estudio/server.mjs');
  const repo = repoAdotado('lento');
  const pendurado = createServer(() => { /* nunca responde */ });
  await new Promise((ok) => pendurado.listen(0, '127.0.0.1', ok));
  const porta = pendurado.address().port;
  try {
    writeFileSync(join(repo, '.agy-sdlc', 'estudio-servidor.json'), JSON.stringify({ url: `http://127.0.0.1:${porta}/?t=x`, porta, pid: process.pid }));
    const r = await estudioAtivo(repo);
    assert.equal(r?.ocupado, true, 'processo vivo + timeout = ocupado');
  } finally { pendurado.closeAllConnections?.(); pendurado.close(); }
  // Porta fechada (conexão recusada) continua sendo parado.
  assert.equal(await estudioAtivo(repo), null);
});

// Remoto local (bare) com histórico e só main, como o crm-farma.
function remotoComMain({ dev = false } = {}) {
  const base = mkdtempSync(join(tmpdir(), 'agy-remoto-'));
  const trab = join(base, 'trab'); const bare = join(base, 'remoto.git');
  mkdirSync(trab);
  const g = (cwd, ...a) => execFileSync('git', a, { cwd, windowsHide: true, stdio: 'pipe' });
  g(trab, 'init', '-q', '-b', 'main');
  g(trab, 'config', 'user.email', 't@t'); g(trab, 'config', 'user.name', 't');
  writeFileSync(join(trab, 'package.json'), '{"name":"x","scripts":{"test":"echo ok"}}');
  g(trab, 'add', '.'); g(trab, 'commit', '-q', '-m', 'inicio');
  if (dev) { g(trab, 'branch', 'dev'); }
  g(base, 'clone', '-q', '--bare', trab, bare);
  return bare;
}

test('novo projeto: branches do remoto e sugestão (em andamento quando não há dev/develop)', async () => {
  const { branchesDe, sugerirBase } = await import('../plugin/hub/lib/novo-projeto.mjs');
  const b = branchesDe(remotoComMain());
  assert.deepEqual(b.branches, ['main']); assert.equal(b.padrao, 'main');
  assert.deepEqual(sugerirBase(b), { base: 'main', andamento: true });
  assert.deepEqual(sugerirBase(branchesDe(remotoComMain({ dev: true }))), { base: 'dev', andamento: false });
  assert.deepEqual(sugerirBase({ branches: [], padrao: null }), { base: 'dev', andamento: false });
});

test('novo projeto: em andamento na main não cria dev nem commita; base inexistente falha antes do clone', { timeout: 120000 }, async () => {
  const raiz = mkdtempSync(join(tmpdir(), 'agy-raiz-'));
  process.env.AGY_SDLC_PROJETOS = raiz;
  const { clonarDe } = await import('../plugin/hub/lib/novo-projeto.mjs');
  const { existsSync, readFileSync } = await import('node:fs');
  const url = remotoComMain();
  assert.throws(() => clonarDe('app-x', url, { base: 'nao-existe', andamento: true }), /não existe no remoto/);
  assert.ok(!existsSync(join(raiz, 'app-x')), 'sem clone pela metade');
  const r = clonarDe('app-and', url, { base: 'main', andamento: true });
  assert.equal(r.base, 'main');
  const g = (...a) => execFileSync('git', a, { cwd: r.repo, windowsHide: true, encoding: 'utf8' }).trim();
  assert.equal(g('branch', '--show-current'), 'main');
  assert.equal(g('branch', '--list', 'dev'), '', 'não cria dev');
  assert.equal(g('log', '--oneline').split('\n').length, 1, 'sem commit de adoção');
  assert.equal(g('status', '--porcelain'), '', 'nada versionado mudou');
  assert.equal(JSON.parse(readFileSync(join(r.repo, '.agy-sdlc', 'team.json'), 'utf8')).pr_base, 'main');
  assert.match(readFileSync(join(r.repo, '.git', 'info', 'exclude'), 'utf8'), /\.agy-sdlc\//);
  // Sem opções: comportamento antigo (dev criada e adoção commitada).
  const v = clonarDe('app-old', url);
  assert.equal(v.base, 'dev');
  assert.match(execFileSync('git', ['log', '-1', '--format=%s'], { cwd: v.repo, windowsHide: true, encoding: 'utf8' }), /adota o agy-sdlc/);
});

test('portal: branches e continuar validam o pendente, a base e o modo', { timeout: 60000 }, async () => {
  process.env.AGY_SDLC_PROJETOS = mkdtempSync(join(tmpdir(), 'agy-raiz-')); process.env.AGY_SDLC_SSH_DIR = mkdtempSync(join(tmpdir(), 'agy-ssh-'));
  const { portaLivre } = await import('../plugin/estudio/server.mjs');
  const { iniciarPortal } = await import('../plugin/estudio/portal.mjs');
  const { prepararChave } = await import('../plugin/hub/lib/novo-projeto.mjs');
  const porta = await portaLivre(44000 + Math.floor(Math.random() * 900), 200);
  const p = await iniciarPortal(porta);
  const api = (c, corpo) => fetch(`http://127.0.0.1:${porta}/${c}`, { method: corpo ? 'POST' : 'GET', headers: { 'x-portal-token': p.token, 'content-type': 'application/json' }, body: corpo ? JSON.stringify(corpo) : undefined });
  try {
    assert.equal((await api('api/novo/nada/branches')).status, 404);
    assert.equal((await fetch(`http://127.0.0.1:${porta}/api/novo/nada/branches`)).status, 403, 'exige o token');
    prepararChave('pend-app', 'dono/pend-app');
    assert.equal((await api('api/novo/pend-app/continuar', { base: '--upload-pack=x' })).status, 400, 'branch inválida');
    assert.equal((await api('api/novo/pend-app/continuar', { andamento: true })).status, 400, 'andamento sem base');
  } finally { p.fechar(); }
});
