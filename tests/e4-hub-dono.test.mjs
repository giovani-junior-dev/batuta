// D-36, camada 2: o hub recusa as operações do dono dentro da sessão do orquestrador (marca AGY_SDLC_ORQ).
import './home-temp.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const HUB = join(import.meta.dirname, '..', 'plugin', 'hub', 'agy-hub.mjs');

function repoAdotado() {
  const d = mkdtempSync(join(tmpdir(), 'agy-d36-'));
  mkdirSync(join(d, '.agy-sdlc'), { recursive: true });
  writeFileSync(join(d, '.agy-sdlc', 'team.json'), JSON.stringify({ autonomia: 'plano' }));
  execFileSync('git', ['init', '-q'], { cwd: d, windowsHide: true });
  return d;
}
const hub = (repo, args, env = {}) => {
  const e = { ...process.env, ...env };
  if (env.AGY_SDLC_ORQ === undefined) delete e.AGY_SDLC_ORQ;
  const r = spawnSync(process.execPath, [HUB, ...args, '--repo', repo], { encoding: 'utf8', env: e, windowsHide: true, timeout: 30000 });
  try { return JSON.parse(r.stdout.trim().split('\n').pop()); } catch { return { ok: false, erro: `sem JSON: ${r.stdout}${r.stderr}` }; }
};
const NA_SESSAO = { AGY_SDLC_ORQ: '1' };

test('hub: operações do dono recusam dentro da sessão do orquestrador (AGY_SDLC_ORQ=1)', () => {
  const repo = repoAdotado();
  const casos = [
    ['autonomia', '--modo', 'manual'], ['entregar', 'x', '--confirmado'], ['retomar', 'x', '--dono'], ['retomar', 'x', '--refazer-revisao'], ['retomar'],
    ['conta-e2e', '--remover'], ['conta-e2e', '--usuario-env', 'A', '--senha-env', 'B'], ['conta-e2e', '--seed', 'npm run seed'],
    ['intent', '--aprovar', 'x'], ['freios', '--limites', '{"demandas_dia":1}'], ['freios', '--protegidos', '[]'], ['batedor', '--rodar'],
  ];
  for (const a of casos) {
    const r = hub(repo, a, NA_SESSAO);
    assert.equal(r.ok, false, a.join(' '));
    assert.match(r.erro, /do dono/, `${a.join(' ')}: ${r.erro}`);
  }
});

test('hub: no terminal do dono (sem a marca) a operação do dono segue; o orquestrador lê e opera o resto', () => {
  const repo = repoAdotado();
  assert.equal(hub(repo, ['autonomia', '--modo', 'manual']).ok, true);
  assert.equal(hub(repo, ['autonomia', '--modo', 'plano']).autonomia, 'plano');
  assert.equal(hub(repo, ['autonomia', '--status'], NA_SESSAO).ok, true);
  assert.equal(hub(repo, ['conta-e2e', '--status'], NA_SESSAO).ok, true);
  assert.equal(hub(repo, ['freios'], NA_SESSAO).ok, true);
  assert.equal(hub(repo, ['intent', '--listar'], NA_SESSAO).ok, true);
});


// Camada 2 nas libs: importar a lib direto (script do orquestrador) também bate na checagem.
test('libs do hub: operação do dono lança dentro da sessão do orquestrador, sem passar pelo CLI', async () => {
  const lib = (n) => import(`../plugin/hub/lib/${n}.mjs`);
  const [freios, aprov, aut, conta, ret, ent] = await Promise.all(['freios', 'aprovacao', 'autonomia', 'e2e-conta', 'retomar', 'entrega'].map(lib));
  const repo = repoAdotado();
  const antes = process.env.AGY_SDLC_ORQ;
  process.env.AGY_SDLC_ORQ = '1';
  try {
    const casos = {
      salvarFreios: () => freios.salvarFreios(repo, { limites: { demandas_dia: 1 } }),
      retomarFreios: () => freios.retomarFreios(repo),
      aprovarIntent: () => aprov.aprovarIntent(repo, 'x'),
      gravarModoAutonomia: () => aut.gravarModoAutonomia(repo, 'manual', {}),
      gravarConta: () => conta.gravarConta(repo, {}, { usuario_env: 'E2E_U', senha_env: 'E2E_S' }),
      retomarDemandaDono: () => ret.retomarDemanda(repo, 'x', { dono: true }),
      gatesConfirmado: () => ent.gates({ estado: 'concluido', historico: [] }, { base: 'dev', confirmado: true }),
    };
    for (const [nome, f] of Object.entries(casos)) assert.throws(f, /do dono/, nome);
    // A fábrica escura aprova pelo laço com a própria etiqueta: não é o dono.
    assert.equal(aprov.aprovarIntent(repo, 'inexistente', 'fábrica escura'), false);
  } finally {
    if (antes === undefined) delete process.env.AGY_SDLC_ORQ; else process.env.AGY_SDLC_ORQ = antes;
  }
});
