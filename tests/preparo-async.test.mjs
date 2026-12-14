// O preparo do worktree (ex.: `npm ci`, minutos) roda no mesmo processo do `agy-hub stage` que conduz as sessões ACP. Com ele
// síncrono, o event loop parava: a resposta do initialize dos adaptadores não era lida e, quando o loop soltava, os timers de
// initialize estouravam todos juntos ("erro abrir: timeout initialize", stderr vazio). Bug real no enxame do crm-farma (0.53.0).
import './home-temp.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { AcpClient } from '../plugin/hub/lib/acp.mjs';
import { prepararWorktree } from '../plugin/hub/lib/worktrees.mjs';

// ACP falso: responde o initialize na hora.
const FAKE_ACP = `
let buf = '';
process.stdin.on('data', (d) => {
  buf += d;
  let i;
  while ((i = buf.indexOf('\\n')) >= 0) {
    const m = JSON.parse(buf.slice(0, i)); buf = buf.slice(i + 1);
    if (m.method === 'initialize') process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id: m.id, result: { protocolVersion: 1, agentCapabilities: {} } }) + '\\n');
  }
});`;

function repoComWorktree() {
  const repo = mkdtempSync(join(tmpdir(), 'agy-prep-'));
  execFileSync('git', ['init', '-q', '-b', 'main'], { cwd: repo, windowsHide: true });
  mkdirSync(join(repo, '.agy-sdlc'), { recursive: true });
  const wt = join(repo, 'wt');
  mkdirSync(wt);
  return { repo, wt };
}

const acpFalso = () => new AcpClient({ comando: [process.execPath, '-e', FAKE_ACP], onPermission: () => null });

test('preparo lento não derruba a sessão ACP aberta antes dele (initialize responde durante o preparo)', { timeout: 30000 }, async () => {
  const { repo, wt } = repoComWorktree();
  const team = { preparar: { cmd: `"${process.execPath}" -e "setTimeout(()=>{},3000)"`, timeout_s: 60 } };
  const c = acpFalso();
  try {
    const ini = c.initialize(1500); // a sessão já viva quando a fase seguinte começa a preparar o worktree dela
    const prep = prepararWorktree(repo, wt, team);
    const [r, p] = await Promise.all([ini, prep]);
    assert.equal(r.protocolVersion, 1);
    assert.equal(p.ok, true, JSON.stringify(p));
    assert.deepEqual(p.feito, [`cmd ${team.preparar.cmd}`]);
  } finally { await c.encerrar(); }
});

test('preparo assíncrono mantém código de saída, mensagem e o registro em preparados.json', { timeout: 30000 }, async () => {
  const { repo, wt } = repoComWorktree();
  const falha = { preparar: { cmd: `"${process.execPath}" -e "console.error('sem rede'); process.exit(3)"` } };
  const r = await prepararWorktree(repo, wt, falha);
  assert.equal(r.ok, false);
  assert.match(r.erro, /^preparar: ".*" saiu com 3: sem rede/);

  const lento = { preparar: { cmd: `"${process.execPath}" -e "setTimeout(()=>{},10000)"`, timeout_s: 1 } };
  const t = await prepararWorktree(repo, wt, lento);
  assert.equal(t.ok, false);
  assert.match(t.erro, /saiu com SIGTERM/, t.erro);

  const ok = { preparar: { cmd: `"${process.execPath}" -e "require('fs').writeFileSync('feito.txt','x')"` } };
  const r2 = await prepararWorktree(repo, wt, ok);
  assert.equal(r2.ok, true);
  assert.equal(readFileSync(join(wt, 'feito.txt'), 'utf8'), 'x');
  const reg = JSON.parse(readFileSync(join(repo, '.agy-sdlc', 'preparados.json'), 'utf8'));
  assert.ok(Object.keys(reg).some((k) => k.endsWith('wt')), 'worktree marcado como preparado');
  assert.deepEqual(await prepararWorktree(repo, wt, ok), { ok: true, feito: [], ja: true });
});

test('dois preparos ao mesmo tempo não perdem a marca um do outro em preparados.json', { timeout: 30000 }, async () => {
  const { repo, wt } = repoComWorktree();
  const wt2 = join(repo, 'wt2');
  mkdirSync(wt2);
  const team = { preparar: { cmd: `"${process.execPath}" -e "setTimeout(()=>{},300)"` } };
  const [a, b] = await Promise.all([prepararWorktree(repo, wt, team), prepararWorktree(repo, wt2, team)]);
  assert.equal(a.ok && b.ok, true);
  const reg = JSON.parse(readFileSync(join(repo, '.agy-sdlc', 'preparados.json'), 'utf8'));
  assert.equal(Object.keys(reg).length, 2, JSON.stringify(reg));
});

test('event loop preso além do timeout: a resposta que já chegou ganha do timer do initialize', { timeout: 30000 }, async () => {
  const c = acpFalso();
  try {
    // Espera o processo subir e responder um initialize (o próximo responde na hora).
    await c.initialize(10000);
    const ini = c.initialize(300);
    const fim = Date.now() + 1500; while (Date.now() < fim) { /* loop bloqueado (ex.: um spawnSync longo em outro ponto) */ }
    const r = await ini;
    assert.equal(r.protocolVersion, 1);
  } finally { await c.encerrar(); }
});
