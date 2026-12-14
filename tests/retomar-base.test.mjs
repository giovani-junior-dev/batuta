// Retomar absorve a base: o que entrou na base de entrega depois que a demanda começou (correção de teste instável, outra
// demanda) entra na integração antes de o estágio rodar de novo. Sem isso o verify repetia no commit antigo e bloqueava igual.
import './home-temp.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { retomarDemanda } from '../plugin/hub/lib/retomar.mjs';
import { podeReaproveitar, verifyComReuso } from '../plugin/hub/lib/verify-reuso.mjs';
import { lerJsonl } from '../plugin/hub/lib/util.mjs';

const HUB = join(dirname(fileURLToPath(import.meta.url)), '..', 'plugin', 'hub', 'agy-hub.mjs');
const git = (dir, ...a) => execFileSync('git', ['-c', 'user.email=t@t', '-c', 'user.name=t', ...a], { windowsHide: true, cwd: dir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const contem = (wt, commit) => { try { git(wt, 'merge-base', '--is-ancestor', commit, 'HEAD'); return true; } catch { return false; } };
const lerP = (repo, slug) => JSON.parse(readFileSync(join(repo, 'specs', slug, 'pipeline.json'), 'utf8'));
const gravarP = (repo, p) => { mkdirSync(join(repo, 'specs', p.slug), { recursive: true }); writeFileSync(join(repo, 'specs', p.slug, 'pipeline.json'), JSON.stringify(p)); };
const eventos = (repo) => lerJsonl(join(repo, '.agy-sdlc', 'eventos.jsonl'));
const commitar = (wt, arq, texto, msg) => { writeFileSync(join(wt, arq), texto); git(wt, 'add', arq); git(wt, 'commit', '-q', '-m', msg); return git(wt, 'rev-parse', 'HEAD'); };

/** Repo com base `dev` e a demanda `slug` bloqueada no estágio dado, com a integração em .agy-sdlc/wt/<slug>/integracao. */
function projeto({ slug = 'd', adw = 'hotfix', estagio = 'build', estagios = ['build', 'review', 'aprovar'], estado = 'bloqueado' } = {}) {
  const repo = mkdtempSync(join(tmpdir(), 'agy-retbase-'));
  git(repo, 'init', '-q', '-b', 'main');
  writeFileSync(join(repo, '.gitignore'), '.agy-sdlc/\nspecs/\n');
  writeFileSync(join(repo, 'app.txt'), 'linha 1\n');
  git(repo, 'add', '.'); git(repo, 'commit', '-q', '-m', 'init');
  git(repo, 'branch', 'dev');
  mkdirSync(join(repo, '.agy-sdlc'), { recursive: true });
  writeFileSync(join(repo, '.agy-sdlc', 'team.json'), JSON.stringify({ pr_base: 'dev', verify: { cmd: '' } }));
  const integ = join(repo, '.agy-sdlc', 'wt', slug, 'integracao');
  git(repo, 'worktree', 'add', '-q', '-b', `feat/${slug}`, integ, 'dev');
  commitar(integ, 'demanda.txt', 'trabalho da demanda\n', 'feat: trabalho');
  gravarP(repo, { slug, adw, estado, estagio, tentativa_build: 2, estagios, historico: [], branch: `feat/${slug}`, base: 'dev', motivo: 'verify falhou: teste instável' });
  return { repo, integ };
}

/** A base anda num worktree temporário (como a entrega de outra demanda faria) e devolve a ponta nova. */
function avancarBase(repo, arq = 'flaky.txt', texto = 'corrigido\n') {
  const wt = mkdtempSync(join(tmpdir(), 'agy-retbase-dev-'));
  git(repo, 'worktree', 'add', '-q', wt, 'dev');
  const ponta = commitar(wt, arq, texto, 'fix: teste instável');
  git(repo, 'worktree', 'remove', '--force', wt);
  return ponta;
}

test('base avançou: retomar junta a base na integração e registra base_absorvida', () => {
  const { repo, integ } = projeto();
  const de = git(integ, 'rev-parse', 'HEAD');
  const ponta = avancarBase(repo);
  const r = retomarDemanda(repo, 'd', { motivo: 'base corrigida' });
  assert.equal(r.estado, 'rodando');
  assert.ok(contem(integ, ponta), 'a integração contém a ponta da base');
  const para = git(integ, 'rev-parse', 'HEAD');
  assert.notEqual(para, de);
  assert.match(git(integ, 'log', '-1', '--format=%s'), /^merge dev na integração \(retomar\)$/);
  assert.equal(git(integ, 'log', '-1', '--format=%an'), 'agy-sdlc');
  assert.equal(git(integ, 'status', '--porcelain'), '');
  const ev = eventos(repo).find((e) => e.tipo === 'base_absorvida');
  assert.deepEqual({ slug: ev.slug, base: ev.base, de: ev.de, para: ev.para }, { slug: 'd', base: 'dev', de, para });
  assert.deepEqual(r.base_absorvida, { base: 'dev', de, para });
});

test('base igual: retomar não mexe na integração', () => {
  const { repo, integ } = projeto();
  const antes = git(integ, 'rev-parse', 'HEAD');
  const r = retomarDemanda(repo, 'd', { motivo: 'nada novo' });
  assert.equal(r.estado, 'rodando');
  assert.equal(git(integ, 'rev-parse', 'HEAD'), antes);
  assert.equal(eventos(repo).filter((e) => e.tipo === 'base_absorvida').length, 0);
  assert.equal(r.base_absorvida, undefined);
});

test('conflito com a base: continua bloqueada com os arquivos, merge abortado e árvore limpa', () => {
  const { repo, integ } = projeto();
  commitar(integ, 'app.txt', 'versão da demanda\n', 'feat: muda app');
  const antes = git(integ, 'rev-parse', 'HEAD');
  avancarBase(repo, 'app.txt', 'versão da base\n');
  assert.throws(() => retomarDemanda(repo, 'd', { motivo: 'base corrigida' }), (e) => e.codigo === 'conflito_base' && /app\.txt/.test(e.message) && e.conflitos?.includes('app.txt'));
  const p = lerP(repo, 'd');
  assert.equal(p.estado, 'bloqueado');
  assert.equal(p.estagio, 'build');
  assert.equal(p.tentativa_build, 2, 'nada da retomada ficou gravado');
  assert.match(p.motivo, /conflito/); assert.match(p.motivo, /dev/); assert.match(p.motivo, /app\.txt/);
  assert.equal(git(integ, 'rev-parse', 'HEAD'), antes, 'merge abortado');
  assert.equal(git(integ, 'status', '--porcelain'), '', 'árvore limpa');
  assert.ok(eventos(repo).some((e) => e.tipo === 'estado' && e.estado === 'bloqueado' && /conflito/.test(e.motivo)));
  assert.equal(eventos(repo).filter((e) => e.tipo === 'retomado').length, 0);
});

test('conflito com a base pelo CLI: ok false, codigo conflito_base e os arquivos', () => {
  const { repo, integ } = projeto();
  commitar(integ, 'app.txt', 'versão da demanda\n', 'feat: muda app');
  avancarBase(repo, 'app.txt', 'versão da base\n');
  const env = { ...process.env, AGY_SDLC_ESTUDIO_AUTO: '0', AGY_SDLC_ESTUDIO_REGISTRAR: '0' };
  let s;
  try { s = execFileSync(process.execPath, [HUB, 'retomar', 'd', '--motivo', 'base corrigida'], { cwd: repo, env, encoding: 'utf8', windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] }); } catch (e) { s = String(e.stdout); }
  const r = JSON.parse(s.trim().split('\n').pop());
  assert.equal(r.ok, false);
  assert.equal(r.codigo, 'conflito_base');
  assert.deepEqual(r.conflitos, ['app.txt']);
  assert.match(r.erro, /app\.txt/);
  assert.equal(lerP(repo, 'd').estado, 'bloqueado');
});

test('depois da revisão (aprovar, entrega): não junta a base, a entrega é quem junta e verifica', () => {
  const { repo, integ } = projeto({ estagio: 'fim' });
  const antes = git(integ, 'rev-parse', 'HEAD');
  avancarBase(repo);
  const r = retomarDemanda(repo, 'd', { motivo: 'entregar de novo' });
  assert.equal(r.estado, 'concluido');
  assert.equal(git(integ, 'rev-parse', 'HEAD'), antes, 'o commit aprovado continua a ponta');
});

test('mãe de enxame: a mãe absorve, a fase em curso parte da mãe nova e o verify não reaproveita o commit antigo', () => {
  const mae = 'grande';
  const { repo, integ } = projeto({ slug: mae, adw: 'enxame', estagio: 'enxame', estagios: ['enxame', 'build', 'review', 'e2e', 'document', 'aprovar'] });
  const antigo = git(integ, 'rev-parse', 'HEAD');
  // O verify da mãe já passou neste commit uma vez (cache por commit).
  const p0 = lerP(repo, mae); p0.verify_ok = { commit: antigo, quando: 'x', estagio: 'build' }; gravarP(repo, p0);
  assert.equal(podeReaproveitar(integ, p0), true, 'controle: antes do merge o verify seria reaproveitado');
  // Fase aberta (sub-demanda) com integração própria, a partir da mãe; e outra já integrada (não se mexe).
  const fase = `${mae}--f2`;
  const integF = join(repo, '.agy-sdlc', 'wt', fase, 'integracao');
  git(repo, 'worktree', 'add', '-q', '-b', `feat/${fase}`, integF, `feat/${mae}`);
  commitar(integF, 'fase.txt', 'trabalho da fase\n', 'feat: fase f2');
  gravarP(repo, { slug: fase, adw: 'fase', estado: 'bloqueado', estagio: 'build', tentativa_build: 1, estagios: ['build', 'gerente'], historico: [], branch: `feat/${fase}`, base: `feat/${mae}`, fase_de: mae, fase_id: 'f2' });
  const integrada = `${mae}--f1`;
  const integI = join(repo, '.agy-sdlc', 'wt', integrada, 'integracao');
  git(repo, 'worktree', 'add', '-q', '-b', `feat/${integrada}`, integI, `feat/${mae}`);
  const pontaI = git(integI, 'rev-parse', 'HEAD');
  gravarP(repo, { slug: integrada, adw: 'fase', estado: 'concluido', estagio: 'fim', estagios: ['build', 'gerente'], historico: [], branch: `feat/${integrada}`, base: `feat/${mae}`, fase_de: mae, fase_id: 'f1', integrada_em: 'ontem' });

  const ponta = avancarBase(repo);
  const r = retomarDemanda(repo, mae, { motivo: 'base corrigida' });
  assert.equal(r.estado, 'rodando');
  assert.equal(r.estagio, 'enxame');
  assert.ok(contem(integ, ponta), 'a mãe contém a ponta da base');
  const novo = git(integ, 'rev-parse', 'HEAD');
  assert.notEqual(novo, antigo);
  const p1 = lerP(repo, mae);
  assert.equal(podeReaproveitar(integ, p1), false, 'o próximo verify roda no commit novo');
  const v = verifyComReuso({ repo, wt: integ, p: p1, team: { verify: { cmd: `"${process.execPath}" -e "process.exit(0)"`, trava: false, timeout_s: 60 } }, log: join(repo, 'verify.log'), rotulo: 'aprovar' });
  assert.equal(v.status, 'pass'); assert.ok(!v.reaproveitado);
  assert.equal(p1.verify_ok.commit, novo);
  assert.ok(contem(integF, novo), 'a fase em curso absorveu a mãe atualizada');
  assert.ok(contem(integF, ponta));
  assert.equal(git(integF, 'status', '--porcelain'), '');
  assert.equal(git(integI, 'rev-parse', 'HEAD'), pontaI, 'fase já integrada não muda');
  const ev = eventos(repo).filter((e) => e.tipo === 'base_absorvida');
  assert.deepEqual(ev.map((e) => [e.slug, e.base]), [[mae, 'dev'], [fase, `feat/${mae}`]]);
});

test('mãe de enxame: conflito numa fase não barra a retomada da mãe (o gerente resolve na integração da fase)', () => {
  const mae = 'm';
  const { repo, integ } = projeto({ slug: mae, adw: 'enxame', estagio: 'enxame', estagios: ['enxame', 'build', 'review', 'e2e', 'document', 'aprovar'] });
  const fase = `${mae}--f1`;
  const integF = join(repo, '.agy-sdlc', 'wt', fase, 'integracao');
  git(repo, 'worktree', 'add', '-q', '-b', `feat/${fase}`, integF, `feat/${mae}`);
  const antesF = commitar(integF, 'app.txt', 'versão da fase\n', 'feat: fase muda app');
  gravarP(repo, { slug: fase, adw: 'fase', estado: 'rodando', estagio: 'build', tentativa_build: 1, estagios: ['build', 'gerente'], historico: [], branch: `feat/${fase}`, base: `feat/${mae}`, fase_de: mae, fase_id: 'f1' });
  const ponta = avancarBase(repo, 'app.txt', 'versão da base\n');
  const r = retomarDemanda(repo, mae, { motivo: 'base corrigida' });
  assert.equal(r.estado, 'rodando');
  assert.ok(contem(integ, ponta));
  assert.equal(git(integF, 'rev-parse', 'HEAD'), antesF, 'merge da fase abortado');
  assert.equal(git(integF, 'status', '--porcelain'), '');
  assert.ok(eventos(repo).some((e) => e.tipo === 'base_conflito' && e.slug === fase && e.conflitos.includes('app.txt')));
});
