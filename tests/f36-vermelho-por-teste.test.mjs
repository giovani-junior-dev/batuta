// F36: o vermelho do aceite é conferido teste a teste (node:test, TAP), não por arquivo.
import './home-temp.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { comandoTap, ehNodeTest, folhasDoTap } from '../plugin/hub/lib/aceite-tap.mjs';
import { provarVermelho } from '../plugin/hub/lib/aceite.mjs';

const git = (cwd, ...a) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...a], { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true }).trim();

test('F36: TAP real do node:test (um arquivo com teste que passa e outro que falha, subteste e arquivo que não carrega)', () => {
  const r = folhasDoTap(readFileSync(new URL('./fixtures/node-test-misto.tap', import.meta.url), 'utf8'));
  const por = Object.fromEntries(r.testes.map((t) => [t.nome, t.passou]));
  assert.equal(por['já passa na base'], true);
  assert.equal(por['novo falha'], false);
  assert.equal(por.interno, true, 'a folha do subteste conta');
  assert.equal('com subteste' in por, false, 'o pai de subteste não é folha');
  assert.equal(por['b falha'], false);
  assert.equal(por['c.test.mjs'], false, 'arquivo que não carrega aparece como falha');
});

test('F36: saída que não é TAP não se interpreta; skip e todo não contam', () => {
  assert.equal(folhasDoTap('✔ passa (1ms)\nℹ pass 1'), null);
  assert.equal(folhasDoTap(''), null);
  const r = folhasDoTap('TAP version 13\nok 1 - a # SKIP\nnot ok 2 - b\n');
  assert.deepEqual(r.testes.map((t) => [t.nome, t.passou, t.ignorado]), [['a', true, true], ['b', false, false]]);
});

test('F36: comandoTap só mexe em node --test', () => {
  assert.equal(comandoTap('node --test {arquivos}'), 'node --test --test-reporter=tap {arquivos}');
  assert.equal(comandoTap('node --test --test-reporter=spec "tests/*.mjs"'), 'node --test --test-reporter=tap "tests/*.mjs"');
  assert.equal(comandoTap('npm test'), null);
  assert.equal(comandoTap('pytest {arquivos}'), null);
  assert.equal(ehNodeTest('node --test'), true);
  assert.equal(ehNodeTest('node run.mjs --testar'), false);
});

function cenario(arquivosDeTeste) {
  const repo = mkdtempSync(join(tmpdir(), 'agy-f36-'));
  git(repo, 'init', '-q', '-b', 'dev');
  writeFileSync(join(repo, 'lib.mjs'), 'export const dobro = (n) => n * 2;\nexport const soma = (a, b) => a + b;\n');
  git(repo, 'add', '.'); git(repo, 'commit', '-q', '-m', 'base');
  const base = git(repo, 'rev-parse', 'HEAD');
  const lista = [];
  for (const [nome, conteudo] of Object.entries(arquivosDeTeste)) { const f = join(repo, nome); mkdirSync(dirname(f), { recursive: true }); writeFileSync(f, conteudo); lista.push(nome); }
  return { repo, base, lista };
}
const q = (cmd) => ({ pasta: 'tests/aceite', cmd, timeout_s: 60 });
const CAB = "import test from 'node:test'; import assert from 'node:assert/strict'; import * as lib from '../../lib.mjs'; const { dobro, soma } = lib; const triplo = (n) => lib.triplo(n);\n";

test('F36: arquivo com um teste que passa na base e outro que falha NÃO é vermelho', () => {
  const { repo, base, lista } = cenario({ 'tests/aceite/a.test.mjs': `${CAB}test('dobra (já existe)', () => assert.equal(dobro(2), 4));\ntest('triplica (novo)', () => assert.equal(triplo(2), 6));\n` });
  const r = provarVermelho({ repo, base, wt: repo, arquivos: lista, q: q('node --test {arquivos}') });
  assert.equal(r.ok, false);
  assert.match(r.motivo, /1 de 2 teste\(s\) novo\(s\) já passa\(m\): "dobra \(já existe\)" \(tests\/aceite\/a\.test\.mjs\)/);
  assert.equal(r.por_arquivo, undefined);
});

test('F36: todo teste novo falhando na base é vermelho', () => {
  const { repo, base, lista } = cenario({ 'tests/aceite/a.test.mjs': `${CAB}test('triplica', () => assert.equal(triplo(2), 6));\ntest('soma 3', () => assert.equal(triplo(1) + soma(1, 1), 5));\n` });
  const r = provarVermelho({ repo, base, wt: repo, arquivos: lista, q: q('node --test {arquivos}') });
  assert.equal(r.ok, true, r.motivo);
  assert.equal(r.por_arquivo, undefined);
});

test('F36: arquivo de regressão (passa na base) fica fora da conferência por teste', () => {
  const { repo, base } = cenario({
    'tests/aceite/a.test.mjs': `${CAB}test('triplica', () => assert.equal(triplo(2), 6));\n`,
    'tests/aceite/preservacao.regressao.test.mjs': `${CAB}test('dobra', () => assert.equal(dobro(2), 4));\n`,
  });
  const r = provarVermelho({ repo, base, wt: repo, arquivos: ['tests/aceite/a.test.mjs', 'tests/aceite/preservacao.regressao.test.mjs'], testes: ['tests/aceite/a.test.mjs'], regressao: ['tests/aceite/preservacao.regressao.test.mjs'], q: q('node --test {arquivos}') });
  assert.equal(r.ok, true, r.motivo);
});

test('F36: runner que não é node:test mantém o vermelho por arquivo e diz o motivo', () => {
  const { repo, base, lista } = cenario({ 'tests/aceite/a.test.mjs': `${CAB}test('triplica', () => assert.equal(triplo(2), 6));\n` });
  writeFileSync(join(repo, 'rodar.mjs'), "import { spawnSync } from 'node:child_process'; process.exit(spawnSync(process.execPath, ['--test', ...process.argv.slice(2)], { stdio: 'inherit', windowsHide: true }).status);\n");
  git(repo, 'add', 'rodar.mjs'); git(repo, 'commit', '-q', '-m', 'runner'); // sem o runner na base não há como rodar
  const base2 = git(repo, 'rev-parse', 'HEAD');
  const r = provarVermelho({ repo, base: base2, wt: repo, arquivos: lista, q: q('node rodar.mjs {arquivos}') });
  assert.equal(r.ok, true, r.motivo);
  assert.match(r.por_arquivo, /não é node:test/);
  const sem = provarVermelho({ repo, base: base2, wt: repo, arquivos: lista, q: q('node --test tests/aceite/a.test.mjs') });
  assert.match(sem.por_arquivo, /sem \{arquivos\}|não tem \{arquivos\}/);
  void base;
});
