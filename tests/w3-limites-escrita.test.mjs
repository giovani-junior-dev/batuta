// W3: arquivo gerado (lockfile, snapshot) sai da negação de escrita por exceção do dono; negação de política não conta no
// freio; a mesma negação três vezes na demanda vira pendência do dono e o laço não gira.
import './home-temp.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { decidir } from '../plugin/hub/lib/policy.mjs';
import { geradosDe } from '../plugin/hub/lib/limite-papel.mjs';
import { chavesDoDonoMudadas } from '../plugin/hooks/dono.mjs';
import { bloqueioDeNegacao, bloqueiosSeguidos } from '../plugin/hub/lib/freios.mjs';
import { REGRAS_DE_LIMITE, limparNegacoes, pendenciaNegacao, registrarNegacao } from '../plugin/hub/lib/negacoes.mjs';
import { decidirDemanda } from '../plugin/hub/lib/laco.mjs';
import { pendencias } from '../plugin/hub/lib/ausente.mjs';

const opts = [{ optionId: 'allow', kind: 'allow_once' }, { optionId: 'deny', kind: 'reject_once' }];
const CWD = 'C:/proj/wt/x/integracao';
const RUN = 'C:/proj/runs/x';
const escreve = (papel, rel, gerados) => decidir(
  { toolCall: { name: 'write_file', kind: 'edit', locations: [{ path: `${CWD}/${rel}` }] }, options: opts },
  { papel, cwd: CWD, leitura: ['C:/proj'], escrita: [CWD, RUN], mcp: [], rede: ['127.0.0.1'], ...(gerados ? { gerados } : {}) },
);

test('W3: lockfile e snapshot fora do escreve passam com a exceção; sem ela seguem negados', () => {
  for (const rel of ['package-lock.json', 'web/yarn.lock', 'pnpm-lock.yaml', 'poetry.lock', 'web/__snapshots__/a.test.js.snap']) {
    assert.equal(escreve('qualidade', rel).regra, 'limite-do-papel', `${rel} sem exceção`);
    const d = escreve('qualidade', rel, geradosDe({}));
    assert.equal(d.decisao, 'permitir', `${rel} com exceção (${d.regra})`);
  }
  assert.equal(escreve('qualidade', 'src/app.js', geradosDe({})).regra, 'limite-do-papel', 'código comum não ganha exceção');
});

test('W3: a lista do dono soma ao padrão (limites.gerados)', () => {
  assert.equal(escreve('qualidade', 'api/schema.gen.ts', geradosDe({})).regra, 'limite-do-papel');
  assert.equal(escreve('qualidade', 'api/schema.gen.ts', geradosDe({ limites: { gerados: ['api/*.gen.ts'] } })).decisao, 'permitir');
  assert.deepEqual(geradosDe({ limites: { gerados: [3, '', '  x/** '] } }).slice(-1), ['x/**']);
});

test('W3: papel que não constrói não ganha a exceção', () => {
  assert.equal(escreve('document', 'package-lock.json', geradosDe({})).regra, 'limite-do-papel');
});

test('W3: VISION.md, .agy-sdlc, pipeline.json e aceite continuam negados mesmo na lista do dono', () => {
  const lista = geradosDe({ limites: { gerados: ['VISION.md', '**', '.agy-sdlc/**', 'specs/**', 'tests/aceite/**'] } });
  for (const rel of ['VISION.md', 'specs/x/pipeline.json']) assert.equal(escreve('dev', rel, lista).decisao, 'negar', `dev ${rel}`);
  for (const rel of ['VISION.md', '.agy-sdlc/team.json', 'specs/x/pipeline.json', 'docs/adr/a.md']) assert.equal(escreve('qualidade', rel, lista).decisao, 'negar', `qualidade ${rel}`);
  assert.equal(escreve('qualidade', 'sub/VISION.md', lista).decisao, 'negar', 'VISION.md em subpasta também fica de fora da exceção');
  assert.equal(escreve('dev', 'tests/aceite/a.test.js', lista).decisao, 'negar');
});

test('W3: orquestrador mudando limites.gerados é pego pelo hook do dono', () => {
  const antes = JSON.stringify({ limites: { demandas_dia: 2 } });
  const depois = JSON.stringify({ limites: { demandas_dia: 2, gerados: ['**'] } });
  assert.deepEqual(chavesDoDonoMudadas(antes, depois), ['limites']);
  assert.deepEqual(chavesDoDonoMudadas(JSON.stringify({}), JSON.stringify({ limites: { gerados: ['a.lock'] } })), ['limites']);
});

const AGY = '.agy-sdlc';
function projeto() {
  const repo = mkdtempSync(join(tmpdir(), 'agy-w3-'));
  mkdirSync(join(repo, AGY), { recursive: true });
  writeFileSync(join(repo, AGY, 'team.json'), JSON.stringify({ freios: { bloqueios: 'pausa' } }));
  return repo;
}
const runDe = (repo, slug) => { const d = join(repo, 'specs', slug, 'runs', 'build-a', 'dev'); mkdirSync(d, { recursive: true }); return d; };
const eventos = (repo, ...l) => writeFileSync(join(repo, AGY, 'eventos.jsonl'), l.map((x) => JSON.stringify(x)).join('\n') + '\n');
const bloq = (slug, motivo, extra = {}) => ({ tipo: 'estado', slug, estado: 'bloqueado', motivo, ...extra });

test('W3: bloqueio vindo de negação da política não conta no freio', () => {
  assert.equal(bloqueioDeNegacao({ motivo: 'dev-1 bloqueado: x (última negação: limite-do-papel package-lock.json)' }), true);
  assert.equal(bloqueioDeNegacao({ motivo: 'thrash: as mesmas falhas' }), false);
  const repo = projeto();
  eventos(repo,
    bloq('a', 'dev-1 bloqueado: lockfile (última negação: limite-do-papel package-lock.json)'),
    bloq('b', 'dev-1 bloqueado: snap', { negacao: true }),
    bloq('c', 'thrash: as mesmas falhas'));
  assert.equal(bloqueiosSeguidos(repo), 1, 'só c é defeito da demanda');
});

test('W3: a terceira negação igual vira pendência do dono (evento + alerta) e conta separado por papel, regra e caminho', () => {
  const repo = projeto();
  const run = runDe(repo, 'demo');
  const n = { papel: 'dev', regra: 'limite-do-papel', alvo: 'C:/p/package-lock.json' };
  assert.equal(registrarNegacao(run, n).pendencia, false);
  assert.equal(registrarNegacao(run, { ...n, alvo: 'C:/p/outro.lock' }).pendencia, false, 'outro caminho tem contagem própria');
  assert.equal(registrarNegacao(run, { ...n, papel: 'qualidade' }).pendencia, false, 'outro papel também');
  assert.equal(registrarNegacao(run, n).pendencia, false);
  assert.equal(pendenciaNegacao(repo, 'demo'), null);
  const r = registrarNegacao(run, n);
  assert.deepEqual([r.n, r.pendencia], [3, true]);
  const p = pendenciaNegacao(repo, 'demo');
  assert.equal(p.regra, 'limite-do-papel');
  const ev = readFileSync(join(repo, AGY, 'eventos.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
  assert.equal(ev.filter((e) => e.tipo === 'pendencia_dono').length, 1);
  assert.equal(ev.find((e) => e.tipo === 'pendencia_dono').motivo, 'negacao_repetida');
  const al = readFileSync(join(repo, AGY, 'alertas.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
  assert.equal(al.filter((a) => a.codigo === 'negacao_repetida').length, 1);
  registrarNegacao(run, n); // a quarta não repete o evento nem o alerta
  assert.equal(readFileSync(join(repo, AGY, 'alertas.jsonl'), 'utf8').trim().split('\n').length, 1);
});

test('W3: só regra de limite de escrita abre pendência; git push, curl e rm não', () => {
  const repo = projeto();
  const run = runDe(repo, 'demo');
  for (const regra of ['comando-proibido', 'rede-fora', 'apagar-proibido', 'padrao-negar', 'plano-protegido']) {
    for (let i = 0; i < 4; i++) assert.equal(registrarNegacao(run, { papel: 'dev', regra, alvo: 'git push origin main' }).pendencia, false, regra);
  }
  assert.equal(pendenciaNegacao(repo, 'demo'), null);
  for (const regra of REGRAS_DE_LIMITE) {
    const r = runDe(projeto(), 'x');
    for (let i = 0; i < 2; i++) registrarNegacao(r, { papel: 'dev', regra, alvo: 'a.lock' });
    assert.equal(registrarNegacao(r, { papel: 'dev', regra, alvo: 'a.lock' }).pendencia, true, regra);
  }
});

test('W3: com a pendência o laço não gira a demanda, o orquestrador a vê só como do dono, e retomar fecha', () => {
  const repo = projeto();
  const run = runDe(repo, 'demo');
  const n = { papel: 'dev', regra: 'limite-do-papel', alvo: 'package-lock.json' };
  for (let i = 0; i < 3; i++) registrarNegacao(run, n);
  const d = { slug: 'demo', estado: 'bloqueado', estagio: 'build', atualizado: 't1', motivo: 'agente bloqueado em build: x' };
  const ctx = { repo, laco: { acordados: {}, lances: {}, ociosos: {} }, auto: { retomadas_max: 2 }, team: {}, agora: Date.now() };
  const a = decidirDemanda(d, ctx);
  assert.equal(a.acao, 'nada');
  assert.match(a.motivo, /pendência do dono/);
  limparNegacoes(repo, 'demo');
  assert.equal(pendenciaNegacao(repo, 'demo'), null);
  assert.notEqual(decidirDemanda(d, ctx).acao, 'nada', 'sem a pendência o laço volta a decidir (acorda o orquestrador)');
});

test('W3: run fora do formato do hub não grava nada', () => {
  const dir = mkdtempSync(join(tmpdir(), 'agy-w3-fora-'));
  assert.deepEqual(registrarNegacao(join(dir, 'x', 'y'), { papel: 'dev', regra: 'limite-do-papel', alvo: 'a' }), { n: 0, pendencia: false });
});

test('W3: pendência de negação aparece ao orquestrador só como item do dono', () => {
  const repo = projeto();
  const run = runDe(repo, 'demo');
  writeFileSync(join(repo, 'specs', 'demo', 'pipeline.json'), JSON.stringify({ slug: 'demo', estado: 'bloqueado', estagio: 'build', motivo: 'agente bloqueado em build: x', base: 'dev' }));
  for (let i = 0; i < 3; i++) registrarNegacao(run, { papel: 'dev', regra: 'limite-do-papel', alvo: 'yarn.lock' });
  assert.equal(pendencias(repo, { merge: false }).filter((i) => i.slug === 'demo').length, 0);
  const dono = pendencias(repo, { merge: false }, { comDono: true }).filter((i) => i.slug === 'demo');
  assert.equal(dono.length, 1);
  assert.equal(dono[0].doDono, true);
});
