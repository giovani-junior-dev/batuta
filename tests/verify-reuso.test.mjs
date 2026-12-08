// Reaproveitar o verify de um commit já verificado (fix-verify-rapido: A6-A10).
import './home-temp.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { podeReaproveitar, verifyComReuso } from '../plugin/hub/lib/verify-reuso.mjs';
import { atualizarComBase } from '../plugin/hub/lib/entrega.mjs';
import { verificarBase } from '../plugin/hub/lib/freios.mjs';
import { lerTeam } from '../plugin/hub/lib/pipeline.mjs';
import { metricas } from '../plugin/hub/lib/metricas.mjs';
import { lerJsonl } from '../plugin/hub/lib/util.mjs';
import { git, projetoHub } from './projeto-hub.mjs';

// Verify falso: cada execução acrescenta um "x" no marcador (fora do worktree, para não sujar a árvore).
function comMarcador() {
  const dir = mkdtempSync(join(tmpdir(), 'agy-reuso-'));
  const marcador = join(dir, 'marcador.txt').replace(/\\/g, '/');
  const cmd = `node -e "require('node:fs').appendFileSync('${marcador}', 'x')"`;
  return { marcador, cmd, rodou: () => (existsSync(marcador) ? readFileSync(marcador, 'utf8').length : 0) };
}
// Repo limpo (sem os arquivos soltos do projetoHub) com a branch dev.
function repoLimpo() {
  const repo = mkdtempSync(join(tmpdir(), 'agy-reuso-repo-'));
  git(repo, 'init', '-q', '-b', 'main');
  writeFileSync(join(repo, 'a.txt'), 'a'); writeFileSync(join(repo, '.gitignore'), '.agy-sdlc/\n'); git(repo, 'add', 'a.txt', '.gitignore'); git(repo, 'commit', '-q', '-m', 'init');
  git(repo, 'branch', 'dev');
  return { repo, eventos: () => lerJsonl(join(repo, '.agy-sdlc', 'eventos.jsonl')) };
}
const arvoreDe = (wt, ref = 'HEAD') => git(wt, 'rev-parse', `${ref}^{tree}`);
const verifyOkDe = (wt) => ({ commit: git(wt, 'rev-parse', 'HEAD'), arvore: arvoreDe(wt), quando: '2026-12-07T00:00:00.000Z', duracao_s: 100, estagio: 'build' });

test('A6: podeReaproveitar exige o mesmo commit e a árvore limpa', () => {
  const t = repoLimpo();
  const wt = t.repo;
  const p = { verify_ok: verifyOkDe(wt) };
  assert.equal(podeReaproveitar(wt, p), true);
  assert.equal(podeReaproveitar(wt, {}), false, 'sem verify_ok');
  writeFileSync(join(wt, 'sujo.txt'), 'x');
  assert.equal(podeReaproveitar(wt, p), false, 'árvore suja');
  git(wt, 'add', 'sujo.txt'); git(wt, 'commit', '-q', '-m', 'novo');
  assert.equal(podeReaproveitar(wt, p), false, 'commit novo');
});

test('A7: verifyComReuso com o mesmo commit não roda o comando; A8: com commit novo roda e atualiza verify_ok', () => {
  const t = repoLimpo();
  const m = comMarcador();
  const team = { ...lerTeam(t.repo), verify: { cmd: m.cmd, timeout_s: 60 } };
  const p = { slug: 'todo', verify_ok: verifyOkDe(t.repo) };
  const log = join(m.marcador + '.d', 'v.log');
  const a = verifyComReuso({ repo: t.repo, wt: t.repo, p, team, log, rotulo: 'aprovar' });
  assert.equal(a.status, 'pass');
  assert.equal(a.reaproveitado, true);
  assert.equal(a.de, p.verify_ok.commit);
  assert.equal(m.rodou(), 0, 'o comando não rodou');
  writeFileSync(join(t.repo, 'novo.txt'), 'x'); git(t.repo, 'add', 'novo.txt'); git(t.repo, 'commit', '-q', '-m', 'commit novo');
  const b = verifyComReuso({ repo: t.repo, wt: t.repo, p, team, log, rotulo: 'aprovar' });
  assert.equal(b.status, 'pass');
  assert.ok(!b.reaproveitado);
  assert.equal(m.rodou(), 1, 'rodou a suíte completa');
  assert.equal(p.verify_ok.commit, git(t.repo, 'rev-parse', 'HEAD'));
  assert.equal(p.verify_ok.arvore, arvoreDe(t.repo));
  assert.equal(p.verify_ok.estagio, 'aprovar');
  const ev = t.eventos().filter((e) => e.tipo === 'verify');
  assert.deepEqual(ev.map((e) => [e.estagio, e.reaproveitado]), [['aprovar', true], ['aprovar', false]]);
  // Verify que falha não atualiza o verify_ok.
  const antes = p.verify_ok;
  writeFileSync(join(t.repo, 'outro.txt'), 'x'); git(t.repo, 'add', 'outro.txt'); git(t.repo, 'commit', '-q', '-m', 'outro');
  const c = verifyComReuso({ repo: t.repo, wt: t.repo, p, team: { ...team, verify: { cmd: 'node -e "process.exit(1)"', timeout_s: 60 } }, log, rotulo: 'aprovar' });
  assert.equal(c.status, 'fail');
  assert.equal(p.verify_ok, antes);
});

test('A7/A8 pelo hub: agy-hub verify reaproveita com o mesmo commit e roda com commit novo', { timeout: 170000 }, () => {
  const m = comMarcador();
  const t = projetoHub({ time: { verify: { cmd: m.cmd, timeout_s: 60 } } });
  const wt = t.integ;
  t.gravarP({ ...t.p(), verify_ok: verifyOkDe(wt) });
  const a = t.hub('verify', 'todo');
  assert.equal(a.ok, true, JSON.stringify(a));
  assert.equal(a.reaproveitado, true);
  assert.equal(a.commit, git(wt, 'rev-parse', 'HEAD'));
  assert.equal(m.rodou(), 0);
  writeFileSync(join(wt, 'novo.txt'), 'x'); git(wt, 'add', 'novo.txt'); git(wt, 'commit', '-q', '-m', 'commit novo');
  const b = t.hub('verify', 'todo');
  assert.equal(b.ok, true, JSON.stringify(b));
  assert.equal(b.reaproveitado, false);
  assert.equal(m.rodou(), 1);
  assert.equal(t.p().verify_ok.commit, git(wt, 'rev-parse', 'HEAD'), 'verify_ok gravado no pipeline');
});

test('A7: atualizarComBase com a base parada devolve em_dia reaproveitado quando o verify vale', () => {
  const t = repoLimpo();
  git(t.repo, 'switch', '-q', '-c', 'feat/x');
  writeFileSync(join(t.repo, 'x.txt'), 'x'); git(t.repo, 'add', 'x.txt'); git(t.repo, 'commit', '-q', '-m', 'feat');
  const p = { verify_ok: verifyOkDe(t.repo) };
  const r = atualizarComBase(t.repo, 'dev', () => assert.fail('não verifica'), null, null, (wt) => podeReaproveitar(wt, p));
  assert.deepEqual(r, { status: 'em_dia', reaproveitado: true });
  const sem = atualizarComBase(t.repo, 'dev', () => assert.fail('não verifica'));
  assert.deepEqual(sem, { status: 'em_dia' });
});

test('A9: verificarBase reaproveita quando a árvore da base é a do verify_ok; com a base andada roda', () => {
  const m = comMarcador();
  const t = projetoHub({ iniciar: false, time: { verify: { cmd: m.cmd, timeout_s: 60 } } });
  const team = lerTeam(t.repo);
  // fast-forward: a base passa a ser exatamente o commit verificado
  git(t.repo, 'switch', '-q', '-c', 'feat/x');
  writeFileSync(join(t.repo, 'x.txt'), 'x'); git(t.repo, 'add', 'x.txt'); git(t.repo, 'commit', '-q', '-m', 'feat');
  const verifyOk = verifyOkDe(t.repo);
  git(t.repo, 'switch', '-q', 'dev'); git(t.repo, 'merge', '-q', '--ff-only', 'feat/x');
  const chamadas = [];
  const verificar = (wt) => { chamadas.push(wt); return { status: 'pass' }; };
  const a = verificarBase(t.repo, { slug: 'todo', base: 'dev', team, verificar, verifyOk });
  assert.deepEqual(a, { status: 'pass', reaproveitado: true });
  assert.equal(chamadas.length, 0);
  // a base andou: outra demanda entrou
  writeFileSync(join(t.repo, 'y.txt'), 'y'); git(t.repo, 'add', 'y.txt'); git(t.repo, 'commit', '-q', '-m', 'outra demanda');
  const b = verificarBase(t.repo, { slug: 'todo', base: 'dev', team, verificar, verifyOk });
  assert.equal(b.status, 'pass');
  assert.ok(!b.reaproveitado);
  assert.equal(chamadas.length, 1);
  assert.ok(t.eventos().some((e) => e.tipo === 'verify' && e.estagio === 'base' && e.reaproveitado === true));
});

test('A10: metricas devolve verify_por_estagio com soma, média e reaproveitados', () => {
  const t = projetoHub({ iniciar: false });
  const eventos = [
    { tipo: 'verify', estagio: 'build', duracao_s: 100, reaproveitado: false, status: 'pass' },
    { tipo: 'verify', estagio: 'build', duracao_s: 50, reaproveitado: false, status: 'pass' },
    { tipo: 'verify', estagio: 'aprovar', duracao_s: 0, reaproveitado: true, status: 'pass' },
    { tipo: 'verify', estagio: 'base', duracao_s: 30, reaproveitado: false, status: 'pass' },
    { tipo: 'estagio', estagio: 'build' },
  ];
  mkdirSync(join(t.repo, '.agy-sdlc'), { recursive: true });
  writeFileSync(join(t.repo, '.agy-sdlc', 'eventos.jsonl'), eventos.map((e) => JSON.stringify(e)).join('\n') + '\n');
  const v = metricas(t.repo, lerTeam(t.repo)).verify_por_estagio;
  assert.deepEqual(v.build, { n: 2, reaproveitados: 0, total_s: 150, media_s: 75 });
  assert.deepEqual(v.aprovar, { n: 1, reaproveitados: 1, total_s: 0, media_s: 0 });
  assert.deepEqual(v.entrega, { n: 0, reaproveitados: 0, total_s: 0, media_s: 0 });
  assert.deepEqual(v.base, { n: 1, reaproveitados: 0, total_s: 30, media_s: 30 });
});

test('G9: com a árvore suja o verify roda, mas não grava verify_ok', () => {
  const t = repoLimpo();
  const m = comMarcador();
  const team = { ...lerTeam(t.repo), verify: { cmd: m.cmd, timeout_s: 60 } };
  const p = { slug: 'todo' };
  writeFileSync(join(t.repo, 'sujo.txt'), 'x');
  const v = verifyComReuso({ repo: t.repo, wt: t.repo, p, team, log: join(m.marcador + '.d', 'v.log'), rotulo: 'aprovar' });
  assert.equal(v.status, 'pass');
  assert.equal(m.rodou(), 1);
  assert.equal(p.verify_ok, undefined);
  git(t.repo, 'add', 'sujo.txt'); git(t.repo, 'commit', '-q', '-m', 'limpa');
  verifyComReuso({ repo: t.repo, wt: t.repo, p, team, log: join(m.marcador + '.d', 'v.log'), rotulo: 'aprovar' });
  assert.equal(p.verify_ok.commit, git(t.repo, 'rev-parse', 'HEAD'));
});
