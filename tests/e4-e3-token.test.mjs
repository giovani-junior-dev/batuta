import './home-temp.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { registrarProjeto } from '../plugin/hub/lib/projetos.mjs';

function repoAdotado(nome) {
  const repo = join(mkdtempSync(join(tmpdir(), 'agy-tok-')), nome);
  mkdirSync(join(repo, '.agy-sdlc'), { recursive: true });
  execFileSync('git', ['init', '-q', '-b', 'main'], { windowsHide: true, cwd: repo });
  writeFileSync(join(repo, '.agy-sdlc', 'team.json'), JSON.stringify({ pr_base: 'main' }));
  return repo;
}
// Prazo interno: sem a dependência `ws` (node_modules do Estúdio) o import ou a subida do servidor falha ou trava; o teste
// tem de falhar rápido e com a causa, não prender o runner.
const prazo = (p, ms, quem) => Promise.race([Promise.resolve(p), new Promise((_, no) => setTimeout(() => no(new Error(`${quem}: sem resposta em ${ms} ms (falta a dependência ws em plugin/estudio/node_modules?)`)), ms).unref())]);
const carregar = (caminho) => prazo(import(caminho), 15000, `import ${caminho}`);
const tokenDe = (url) => new URL(url).searchParams.get('t');
const post = (base, caminho, token, origin) => fetch(`${base}${caminho}`, { method: 'POST', headers: { 'x-portal-token': token, 'x-estudio-token': token, 'content-type': 'application/json', ...(origin ? { origin } : {}) }, body: '{}' });

test('A1-A3: portal troca o token, recusa o antigo, regrava portal.json e exige token e origem', { timeout: 30000 }, async () => {
  const { iniciarPortal, arqPortal } = await carregar('../plugin/estudio/portal.mjs');
  const p = await prazo(iniciarPortal(0), 15000, 'iniciarPortal');
  const base = `http://127.0.0.1:${p.porta}`;
  const antigo = p.token;
  try {
    assert.equal((await post(base, '/api/token/trocar', 'errado')).status, 403);
    assert.equal((await post(base, '/api/token/trocar', antigo, 'https://evil.example')).status, 403);
    assert.equal((await fetch(`${base}/api/novo`, { headers: { 'x-portal-token': antigo } })).status, 200, 'token segue o mesmo após tentativas barradas');
    const r = await post(base, '/api/token/trocar', antigo, base);
    assert.equal(r.status, 200);
    const j = await r.json();
    assert.match(j.token, /^[0-9a-f]{48}$/); assert.notEqual(j.token, antigo);
    assert.equal((await fetch(`${base}/api/novo`, { headers: { 'x-portal-token': antigo } })).status, 403, 'antigo recusado na hora');
    assert.equal((await fetch(`${base}/api/novo`, { headers: { 'x-portal-token': j.token } })).status, 200);
    const reg = JSON.parse(readFileSync(arqPortal(), 'utf8'));
    assert.equal(tokenDe(reg.url), j.token); assert.equal(reg.porta, p.porta); assert.equal(reg.pid, process.pid);
  } finally { p.fechar(); }
});

test('A4-A6: Estúdio troca o token, regrava o registro e o portal passa a mostrar o link novo', { timeout: 30000 }, async () => {
  const repo = repoAdotado('tok-app');
  const { iniciarEstudio } = await carregar('../plugin/estudio/server.mjs');
  const { iniciarPortal } = await carregar('../plugin/estudio/portal.mjs');
  const p = await prazo(iniciarPortal(0), 15000, 'iniciarPortal');
  process.env.AGY_SDLC_PORTAL_PORTA = String(p.porta);
  const e = await prazo(iniciarEstudio(repo, 0), 15000, 'iniciarEstudio');
  registrarProjeto(repo);
  const base = `http://127.0.0.1:${e.porta}`;
  const antigo = e.token;
  const reg = () => JSON.parse(readFileSync(join(repo, '.agy-sdlc', 'estudio-servidor.json'), 'utf8'));
  try {
    assert.equal((await post(base, '/api/token/trocar', 'errado')).status, 403);
    assert.equal((await post(base, '/api/token/trocar', antigo, 'https://evil.example')).status, 403);
    assert.equal(tokenDe(reg().url), antigo, 'barrado não mexe no registro');
    const r = await post(base, '/api/token/trocar', antigo, base);
    assert.equal(r.status, 200);
    const j = await r.json();
    assert.equal((await fetch(`${base}/api/ocioso`, { headers: { 'x-estudio-token': antigo } })).status, 403);
    assert.equal((await fetch(`${base}/api/ocioso`, { headers: { 'x-estudio-token': j.token } })).status, 200);
    assert.equal(tokenDe(reg().url), j.token); assert.equal(reg().porta, e.porta);
    const lista = await (await fetch(`http://127.0.0.1:${p.porta}/api/projetos`, { headers: { 'x-portal-token': p.token } })).json();
    assert.equal(lista.projetos.find((x) => x.nome === 'tok-app').abrir, `/tok-app/?t=${j.token}`, 'portal relê o registro');
  } finally { p.fechar(); e.fechar(); delete process.env.AGY_SDLC_PORTAL_PORTA; }
});

// ---- Rotação derruba o que o token antigo já tinha aberto ----
import { connect } from 'node:net';
import { Agent, request as httpRequest } from 'node:http';

const aberto = (porta, caminho, origin, extra = '') => new Promise((ok, falha) => {
  const s = connect(porta, '127.0.0.1', () => s.write(`GET ${caminho} HTTP/1.1\r\nHost: 127.0.0.1:${porta}\r\n${extra}Origin: ${origin}\r\n\r\n`));
  let buf = ''; let respondeu = false;
  s.on('data', (d) => { buf += d; if (!respondeu && buf.includes('\r\n')) { respondeu = true; ok({ s, status: Number(/^HTTP\/1\.1 (\d+)/.exec(buf)?.[1]) }); } });
  s.on('error', () => {}); s.on('close', () => { if (!respondeu) falha(new Error('fechou sem resposta')); });
  s.setTimeout(8000, () => { if (!respondeu) { s.destroy(); falha(new Error('sem resposta em 8 s')); } });
});
const fechou = (s, ms = 5000) => new Promise((ok, falha) => { if (s.destroyed) return ok(); const t = setTimeout(() => falha(new Error('conexão não fechou')), ms); s.on('close', () => { clearTimeout(t); ok(); }); });
const WS = 'Upgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\nSec-WebSocket-Version: 13\r\n';

test('A10: Estúdio fecha SSE e WebSocket abertos com o token antigo e não os reabre com ele', { timeout: 30000 }, async () => {
  const repo = repoAdotado('tok-sse');
  const { iniciarEstudio } = await carregar('../plugin/estudio/server.mjs');
  const e = await prazo(iniciarEstudio(repo, 0), 15000, 'iniciarEstudio');
  const base = `http://127.0.0.1:${e.porta}`;
  const antigo = e.token;
  try {
    const sse = await aberto(e.porta, `/api/sse?t=${antigo}`, base);
    assert.equal(sse.status, 200);
    const ws = await aberto(e.porta, `/api/terminal?id=orq&t=${antigo}`, base, WS);
    assert.equal(ws.status, 101);
    const r = await post(base, '/api/token/trocar', antigo, base);
    assert.equal(r.status, 200);
    const j = await r.json();
    await Promise.all([fechou(sse.s), fechou(ws.s)]);
    assert.equal((await aberto(e.porta, `/api/sse?t=${antigo}`, base)).status, 403);
    assert.equal((await aberto(e.porta, `/api/terminal?id=orq&t=${antigo}`, base, WS)).status, 403);
    const novo = await aberto(e.porta, `/api/sse?t=${j.token}`, base);
    assert.equal(novo.status, 200); novo.s.destroy();
  } finally { e.fechar(); }
});

test('A11: portal destrói sockets proxiados abertos na troca do token', { timeout: 30000 }, async () => {
  const { iniciarPortal } = await carregar('../plugin/estudio/portal.mjs');
  const { createServer } = await import('node:http');
  const repo = repoAdotado('tok-proxy');
  const falso = createServer((q, r) => { r.writeHead(200, { 'content-type': 'text/event-stream' }); r.write('data: 1\n\n'); });
  falso.on('upgrade', (q, s) => { s.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n\r\n'); });
  await new Promise((ok) => falso.listen(0, '127.0.0.1', ok));
  writeFileSync(join(repo, '.agy-sdlc', 'estudio-servidor.json'), JSON.stringify({ url: `http://127.0.0.1:${falso.address().port}/?t=${'a'.repeat(48)}`, porta: falso.address().port, pid: process.pid }));
  registrarProjeto(repo);
  const p = await prazo(iniciarPortal(0), 15000, 'iniciarPortal');
  const base = `http://127.0.0.1:${p.porta}`;
  try {
    const sse = await aberto(p.porta, `/tok-proxy/api/sse?t=${p.token}`, base);
    assert.equal(sse.status, 200, 'proxy encaminha');
    const ws = await aberto(p.porta, `/tok-proxy/api/terminal?id=orq&t=${p.token}`, base, WS);
    assert.equal(ws.status, 101);
    assert.equal((await post(base, '/api/token/trocar', p.token, base)).status, 200);
    await Promise.all([fechou(sse.s), fechou(ws.s)]);
  } finally { p.fechar(); falso.closeAllConnections(); falso.close(); }
});

test('B1: trocas em sequência rápida levam 429 e não mudam o token', { timeout: 30000 }, async () => {
  const { iniciarPortal } = await carregar('../plugin/estudio/portal.mjs');
  const p = await prazo(iniciarPortal(0), 15000, 'iniciarPortal');
  const base = `http://127.0.0.1:${p.porta}`;
  try {
    const r1 = await post(base, '/api/token/trocar', p.token, base);
    assert.equal(r1.status, 200);
    const { token } = await r1.json();
    const r2 = await post(base, '/api/token/trocar', token, base);
    assert.equal(r2.status, 429);
    assert.equal((await fetch(`${base}/api/novo`, { headers: { 'x-portal-token': token } })).status, 200, 'token do 1º segue valendo');
  } finally { p.fechar(); }
});

test('B3: regravarToken sem registro cria com o padrão; sem padrão falha com erro claro', { timeout: 15000 }, async () => {
  const { regravarToken } = await import('../plugin/hub/lib/token-acesso.mjs');
  const dir = mkdtempSync(join(tmpdir(), 'agy-reg-'));
  const arq = join(dir, 'sub', 'portal.json');
  const tk = 'b'.repeat(48);
  assert.throws(() => regravarToken(arq, tk), /registro/i);
  assert.equal(regravarToken(arq, tk, { url: 'http://127.0.0.1:1/?t=x', porta: 1, pid: 2 }), true);
  const r = JSON.parse(readFileSync(arq, 'utf8'));
  assert.equal(tokenDe(r.url), tk); assert.equal(r.porta, 1);
});
