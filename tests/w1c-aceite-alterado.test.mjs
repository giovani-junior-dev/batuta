// W1c (LB11): story que altera um arquivo de aceite que já existia. O vermelho (F36) vale só para o teste novo ou de corpo mudado;
// os inalterados são regressão e passam na base. E mover teste sem mudança de um arquivo para outro não é "teste removido".
import './home-temp.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { inalteradosDe, testesDoFonte } from '../plugin/hub/lib/aceite-tap.mjs';
import { provarVermelho } from '../plugin/hub/lib/aceite.mjs';
import { checarTestes } from '../plugin/hub/lib/test-guard.mjs';
import { conferirTdd } from '../plugin/hub/lib/tdd-build.mjs';

const git = (cwd, ...a) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...a], { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true }).trim();
const gravar = (repo, arq, texto) => { mkdirSync(dirname(join(repo, arq)), { recursive: true }); writeFileSync(join(repo, arq), texto); };
const CAB = "import test from 'node:test'; import assert from 'node:assert/strict'; import * as lib from '../../lib.mjs'; const { dobro, soma } = lib; const triplo = (n) => lib.triplo(n);\n";
const ARQ = 'tests/aceite/fase2.test.mjs';
const A5 = "test('A5 dobra', () => { assert.equal(dobro(2), 4); assert.equal(dobro(3), 6); });\n";
const A6 = "test('A6 soma', () => { assert.equal(soma(1, 2), 3); });\n";
const A7_ANTES = "test('A7 colunas', () => { assert.equal(soma(0, 0), 0); });\n";
const A7_DEPOIS = "test('A7 colunas', () => { assert.equal(triplo(1) + soma(0, 0), 3); });\n"; // muda o corpo: precisa falhar na base (triplo não existe)
const q = { pasta: 'tests/aceite', cmd: 'node --test {arquivos}', timeout_s: 60 };

/** Base com o arquivo de aceite já existente (A5, A6, A7 antigo); a branch o troca por `depois`. */
function cenario(depois) {
  const repo = mkdtempSync(join(tmpdir(), 'agy-w1c-'));
  git(repo, 'init', '-q', '-b', 'dev');
  gravar(repo, 'lib.mjs', 'export const dobro = (n) => n * 2;\nexport const soma = (a, b) => a + b;\n');
  gravar(repo, ARQ, CAB + A5 + A6 + A7_ANTES);
  git(repo, 'add', '.'); git(repo, 'commit', '-q', '-m', 'base');
  const base = git(repo, 'rev-parse', 'HEAD');
  gravar(repo, ARQ, CAB + depois);
  return { repo, base };
}

test('W1c: testesDoFonte lê nome e hash do corpo; espaço não muda o hash, o corpo muda', () => {
  const a = testesDoFonte(CAB + A5 + A6);
  assert.deepEqual([...a.keys()], ['A5 dobra', 'A6 soma']);
  const b = testesDoFonte(`${CAB}test('A5 dobra', () => {\n  assert.equal(dobro(2), 4);\n  assert.equal(dobro(3), 6);\n});\n`);
  assert.equal(a.get('A5 dobra'), b.get('A5 dobra'), 'só espaço e quebra de linha');
  assert.notEqual(testesDoFonte(CAB + A7_ANTES).get('A7 colunas'), testesDoFonte(CAB + A7_DEPOIS).get('A7 colunas'));
  assert.equal(testesDoFonte("test(`dinamico ${x}`, () => {});\ntest('par', () => { f('a)'); /* ) */ });\n").has('par'), true, 'parêntese em string e comentário');
});

test('W1c: inalteradosDe separa o que não mudou; renomeado, alterado e repetido contam como novos', () => {
  const base = CAB + A5 + A6 + A7_ANTES;
  const novo = CAB + A5 + A6.replace('A6 soma', 'A6 soma renomeada') + A7_DEPOIS;
  assert.deepEqual([...inalteradosDe(base, novo)], ['A5 dobra']);
  assert.deepEqual([...inalteradosDe(base, CAB + A5 + A5 + A6)].sort(), ['A6 soma'], 'nome repetido: não dá para provar que é o mesmo teste');
  assert.deepEqual([...inalteradosDe(null, novo)], [], 'arquivo que não existia na base: tudo é novo');
});

test('W1c: arquivo existente com 3 testes, 1 muda e 2 não: o aceite é vermelho (os 2 passam na base como regressão)', () => {
  const { repo, base } = cenario(A5 + A6 + A7_DEPOIS);
  const r = provarVermelho({ repo, base, wt: repo, arquivos: [ARQ], q });
  assert.equal(r.ok, true, r.motivo);
  assert.equal(r.por_arquivo, undefined);
});

test('W1c: teste novo num arquivo existente que já passa na base continua reprovando', () => {
  const { repo, base } = cenario(`${A5}${A6}${A7_DEPOIS}test('A8 novo que já passa', () => { assert.equal(dobro(1), 2); });\n`);
  const r = provarVermelho({ repo, base, wt: repo, arquivos: [ARQ], q });
  assert.equal(r.ok, false);
  assert.match(r.motivo, /1 de 2 teste\(s\) novo\(s\) já passa\(m\): "A8 novo que já passa"/);
});

test('W1c: teste renomeado conta como novo (e o que já passa na base reprova)', () => {
  const { repo, base } = cenario(`${A5.replace('A5 dobra', 'A5 dobra renomeado')}${A6}${A7_DEPOIS}`);
  const r = provarVermelho({ repo, base, wt: repo, arquivos: [ARQ], q });
  assert.equal(r.ok, false);
  assert.match(r.motivo, /"A5 dobra renomeado"/);
});

test('W1c: o teste inalterado que FALHA na base reprova: o critério de preservação está errado', () => {
  const quebrado = "test('A5 dobra', () => { assert.equal(dobro(2), 5); });\n";
  const repo = mkdtempSync(join(tmpdir(), 'agy-w1c-'));
  git(repo, 'init', '-q', '-b', 'dev');
  gravar(repo, 'lib.mjs', 'export const dobro = (n) => n * 2;\nexport const soma = (a, b) => a + b;\n');
  gravar(repo, ARQ, CAB + quebrado + A7_ANTES);
  git(repo, 'add', '.'); git(repo, 'commit', '-q', '-m', 'base');
  const base = git(repo, 'rev-parse', 'HEAD');
  gravar(repo, ARQ, CAB + quebrado + A7_DEPOIS);
  const r = provarVermelho({ repo, base, wt: repo, arquivos: [ARQ], q });
  assert.equal(r.ok, false);
  assert.match(r.motivo, /"A5 dobra".*(regress|preserva)/);
});

// ---------------------------------------------------------------- test-guard
const hunk = (antes, depois, arq) => `diff --git a/${arq} b/${arq}\n--- a/${arq}\n+++ b/${arq}\n@@ -1,${antes.length} +1,${depois.length} @@\n${[...antes.map((l) => `-${l}`), ...depois.map((l) => `+${l}`)].join('\n')}\n`;
const novoArq = (linhas, arq) => `diff --git a/${arq} b/${arq}\nnew file mode 100644\n--- /dev/null\n+++ b/${arq}\n@@ -0,0 +1,${linhas.length} @@\n${linhas.map((l) => `+${l}`).join('\n')}\n`;
const T5 = ["test('A5 dobra', () => {", '  assert.equal(dobro(2), 4);', '  assert.equal(dobro(3), 6);', '});'];
const T6 = ["test('A6 soma', () => {", '  assert.equal(soma(1, 2), 3);', '});'];

