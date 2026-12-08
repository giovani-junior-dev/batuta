// F8: a casca do laço no Estúdio (A7–A9). O ponta a ponta usa o Estúdio real em porta livre, agy falso e orquestrador falso.
import './home-temp.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { criarLaco } from '../plugin/estudio/laco-casca.mjs';
import { projetoHub } from './projeto-hub.mjs';

const esperar = async (ok, seg = 120) => { for (let i = 0; i < seg * 5 && !ok(); i++) await new Promise((r) => setTimeout(r, 200)); };

test('casca: com laco orquestrador não chama o passo; com hub chama e devolve as ações', async () => {
  let chamadas = 0; let team = { laco: 'orquestrador' };
  const laco = criarLaco({ repo: 'x', lerTeam: () => team, acordar: async () => {}, passo: () => { chamadas++; return [{ slug: 'a', acao: 'stage' }]; }, executar: async (r, a) => a });
  assert.equal(await laco.tick(), null); assert.equal(chamadas, 0);
  team = { laco: 'hub' };
  assert.deepEqual(await laco.tick(), [{ slug: 'a', acao: 'stage' }]); assert.equal(chamadas, 1);
});

test('casca: tick em andamento não é repetido; erro no passo não lança e o tick seguinte funciona', async () => {
  let soltar; const preso = new Promise((r) => { soltar = r; });
  let n = 0;
  const laco = criarLaco({ repo: 'x', lerTeam: () => ({ laco: 'hub' }), acordar: async () => {}, passo: () => [{ acao: 'stage' }], executar: async () => { n++; await preso; return []; } });
  const a = laco.tick(); const b = await laco.tick();
  assert.equal(b, null, 'segundo tick durante o primeiro não roda');
  soltar(); await a; assert.equal(n, 1);
  const ruim = criarLaco({ repo: 'x', lerTeam: () => ({ laco: 'hub' }), acordar: async () => {}, passo: () => { throw new Error('disco'); } });
  assert.deepEqual(await ruim.tick(), { erro: 'disco' });
  assert.deepEqual(await ruim.tick(), { erro: 'disco' }, 'emTick foi liberado');
});

test('casca: acordar respeita a recusa do vigia e falha do envio vira "não acordou"', async () => {
  let recusa = 'ocupado'; let enviados = 0; let falha = false;
  let resp = [];
  const laco = criarLaco({
    repo: 'x', lerTeam: () => ({ laco: 'hub' }), recusa: () => recusa, acordar: async () => { if (falha) throw new Error('sem terminal'); enviados++; },
    passo: () => [{ acao: 'acordar_orq' }],
    executar: async (r, a, deps) => { resp = [await deps.acordar('t')]; return a; },
  });
  await laco.tick(); assert.deepEqual(resp, [false]); assert.equal(enviados, 0);
  recusa = null; falha = true; await laco.tick(); assert.deepEqual(resp, [false]);
  falha = false; await laco.tick(); assert.deepEqual(resp, [true]); assert.equal(enviados, 1);
});

/** Estúdio real com agy falso; devolve utilitários. O orquestrador é um programa que só grava o que recebe. */
async function estudioDe(time, extra = {}) {
  const hub = projetoHub({ time, cenario: {} });
  const casa = mkdtempSync(join(tmpdir(), 'agy-laco-casa-'));
  const recebido = join(casa, 'recebido.txt');
  writeFileSync(join(casa, 'falso.mjs'), `import { appendFileSync } from 'node:fs'; process.stdin.setRawMode?.(true); process.stdout.write('\u276f '); process.stdin.on('data', (d) => appendFileSync(${JSON.stringify(recebido)}, d));`);
  const t = JSON.parse(readFileSync(join(hub.repo, '.agy-sdlc', 'team.json'), 'utf8'));
  writeFileSync(join(hub.repo, '.agy-sdlc', 'team.json'), JSON.stringify({ ...t, estudio: { orquestrador_cmd: `node "${join(casa, 'falso.mjs')}"` } }));
  const antes = {};
  const novo = { HOME: casa, USERPROFILE: casa, AGY_SDLC_LACO_MS: '400', ...hub.env, ...extra };
  for (const [k, v] of Object.entries(novo)) { antes[k] = process.env[k]; process.env[k] = v; }
  const { iniciarEstudio } = await import('../plugin/estudio/server.mjs');
  const e = await iniciarEstudio(hub.repo, 0);
  const fim = async () => {
    await fetch(`http://127.0.0.1:${e.porta}/api/orq/parar`, { method: 'POST', headers: { 'x-estudio-token': e.token, 'content-type': 'application/json' }, body: '{}' }).catch(() => {});
    e.fechar();
    for (const [k, v] of Object.entries(antes)) if (v === undefined) delete process.env[k]; else process.env[k] = v;
  };
  return { ...hub, e, fim, ler: () => (existsSync(recebido) ? readFileSync(recebido, 'utf8') : '') };
}

test('A8: Estúdio real com laco hub leva a demanda de build a aguardando_aprovacao e acorda o orquestrador uma vez [estúdio real]', { timeout: 170000 }, async () => {
  const x = await estudioDe({ laco: 'hub' });
  try {
    await esperar(() => x.p().estado === 'aguardando_aprovacao');
    assert.equal(x.p().estado, 'aguardando_aprovacao', JSON.stringify(x.p().historico));
    const estagios = x.eventos().filter((v) => v.tipo === 'estagio').map((v) => `${v.estagio}:${v.resultado}`);
    assert.deepEqual(estagios.slice(0, 1), ['build:pass']);
    assert.equal(new Set(estagios).size, estagios.length, `nenhum estágio rodou duas vezes: ${estagios}`);
    await esperar(() => x.ler().includes('espera a sua aprovação'), 40);
    assert.match(x.ler(), /espera a sua aprovação/);
    await new Promise((r) => setTimeout(r, 2500)); // vários ticks depois: não acorda de novo
    assert.equal(x.ler().split('espera a sua aprovação').length - 1, 1);
    assert.equal(existsSync(join(x.repo, 'specs', 'todo', '.lock')), false, 'trava liberada');
  } finally { await x.fim(); }
});

test('A9: com laco orquestrador o Estúdio não roda stage sozinho [estúdio real]', { timeout: 60000 }, async () => {
  const x = await estudioDe({});
  try {
    await new Promise((r) => setTimeout(r, 3000));
    assert.equal(x.p().estado, 'rodando'); assert.equal(x.p().estagio, 'build');
    assert.equal(x.eventos().some((v) => v.tipo === 'estagio_inicio'), false);
    assert.equal(existsSync(join(x.repo, 'specs', 'todo', '.lock')), false);
  } finally { await x.fim(); }
});
