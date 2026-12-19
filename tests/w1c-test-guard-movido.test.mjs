// W1c: o test-guard reconhece teste MOVIDO por teste inteiro (nome e hash do corpo), não por linha solta.
import './home-temp.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { checarTestes } from '../plugin/hub/lib/test-guard.mjs';
import { conferirTdd } from '../plugin/hub/lib/tdd-build.mjs';

const git = (cwd, ...a) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...a], { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true }).trim();
const gravar = (repo, arq, texto) => { mkdirSync(dirname(join(repo, arq)), { recursive: true }); writeFileSync(join(repo, arq), texto); };

const hunk = (antes, depois, arq) => `diff --git a/${arq} b/${arq}\n--- a/${arq}\n+++ b/${arq}\n@@ -1,${antes.length} +1,${depois.length} @@\n${[...antes.map((l) => `-${l}`), ...depois.map((l) => `+${l}`)].join('\n')}\n`;
const novoArq = (linhas, arq) => `diff --git a/${arq} b/${arq}\nnew file mode 100644\n--- /dev/null\n+++ b/${arq}\n@@ -0,0 +1,${linhas.length} @@\n${linhas.map((l) => `+${l}`).join('\n')}\n`;
const T5 = ["test('A5 dobra', () => {", '  assert.equal(dobro(2), 4);', '  assert.equal(dobro(3), 6);', '});'];
const T6 = ["test('A6 soma', () => {", '  assert.equal(soma(1, 2), 3);', '});'];
const T7 = ["test('A7', () => { assert.equal(f(), 1); });"];
const T7NOVO = ["test('A7', () => { assert.equal(f(), 2); });"];
const FONTE = (...ts) => `import test from 'node:test';\n${ts.map((t) => t.join('\n')).join('\n')}\n`;
const ctx = (base, branch) => ({ lerBase: (a) => base[a] ?? null, lerBranch: (a) => branch[a] ?? null });
const F2 = 'tests/aceite/fase2.test.mjs';
const FR = 'tests/aceite/fase2.regressao.test.mjs';
const tipos = (diff, cfg) => checarTestes(diff, cfg).map((g) => g.tipo);

test('W1c: mover A5 e A6 inteiros para outro arquivo não acusa remoção nem asserção apagada', () => {
  const diff = hunk([...T5, ...T6, ...T7], T7NOVO, F2) + novoArq(["import test from 'node:test';", ...T5, ...T6], FR);
  const fontes = ctx({ [F2]: FONTE(T5, T6, T7) }, { [F2]: FONTE(T7NOVO), [FR]: FONTE(T5, T6) });
  assert.deepEqual(tipos(diff, fontes), []);
  // sem os fontes o guard não presume movimento: o comportamento seguro de antes
  assert.ok(tipos(diff, {}).length > 0);
});

test('W1c: apagar uma asserção de um teste e colar a MESMA linha num teste novo trivial continua acusando', () => {
  const mudado = ["test('A5 dobra', () => {", '  assert.equal(dobro(2), 4);', '});']; // perdeu a 2ª asserção
  const trivial = ["test('trivial novo', () => {", '  assert.equal(dobro(3), 6);', '});']; // a linha apagada colada aqui
  const diff = hunk(T5, mudado, F2) + hunk([], trivial, F2);
  const t = tipos(diff, ctx({ [F2]: FONTE(T5) }, { [F2]: FONTE(mudado, trivial) }));
  assert.ok(t.includes('assercao_apagada') || t.includes('teste_removido'), JSON.stringify(t));
});

test('W1c: apagar um teste inteiro continua acusando, mesmo com outro teste movido no mesmo diff', () => {
  const diff = hunk([...T5, ...T6, ...T7], T7NOVO, F2) + novoArq(["import test from 'node:test';", ...T5], FR); // o A6 sumiu de todos os arquivos
  const t = tipos(diff, ctx({ [F2]: FONTE(T5, T6, T7) }, { [F2]: FONTE(T7NOVO), [FR]: FONTE(T5) }));
  assert.ok(t.includes('teste_removido') || t.includes('assercao_apagada'), JSON.stringify(t));
  assert.deepEqual(tipos(hunk(T6, [], 'tests/a.test.mjs'), ctx({ 'tests/a.test.mjs': FONTE(T6) }, { 'tests/a.test.mjs': FONTE() })), ['teste_removido']);
});

test('W1c: mover o teste mudando o corpo (asserção a menos) ainda reprova', () => {
  const enfraquecido = ["test('A5 dobra', () => {", '  assert.equal(dobro(2), 4);', '});'];
  const diff = hunk([...T5], [], F2) + novoArq(["import test from 'node:test';", ...enfraquecido], FR);
  const t = tipos(diff, ctx({ [F2]: FONTE(T5) }, { [F2]: FONTE(), [FR]: FONTE(enfraquecido) }));
  assert.ok(t.includes('assercao_apagada') || t.includes('teste_removido'), JSON.stringify(t));
});

test('W1c: o conferirTdd real (git de verdade) deixa mover os testes e barra o que foi apagado', () => {
  const repo = mkdtempSync(join(tmpdir(), 'agy-w1c-tdd-'));
  const CAB = "import test from 'node:test'; import assert from 'node:assert/strict'; import { dobro, soma } from '../../lib.mjs';\n";
  const a5 = "test('A5 dobra', () => { assert.equal(dobro(2), 4); assert.equal(dobro(3), 6); });\n";
  const a6 = "test('A6 soma', () => { assert.equal(soma(1, 2), 3); });\n";
  const a7 = "test('A7 colunas', () => { assert.equal(soma(0, 0), 0); });\n";
  const a7novo = "test('A7 colunas', () => { assert.equal(soma(1, 0), 1); assert.equal(dobro(0), 0); });\n";
  const team = { qualidade: { pasta: 'tests/aceite', cmd: 'node --test {arquivos}' } };
  git(repo, 'init', '-q', '-b', 'dev');
  gravar(repo, 'lib.mjs', 'export const dobro = (n) => n * 2;\nexport const soma = (a, b) => a + b;\n');
  gravar(repo, F2, CAB + a5 + a6 + a7);
  git(repo, 'add', '.'); git(repo, 'commit', '-q', '-m', 'base');
  const base = git(repo, 'rev-parse', 'HEAD');
  git(repo, 'switch', '-q', '-c', 'feat');
  gravar(repo, F2, CAB + a7novo);
  gravar(repo, FR, CAB + a5 + a6);
  gravar(repo, 'lib.mjs', 'export const dobro = (n) => n * 2;\nexport const soma = (a, b) => a + b;\nexport const triplo = (n) => n * 3;\n');
  git(repo, 'add', '.'); git(repo, 'commit', '-q', '-m', 'feat(x): dev-1 tentativa 1');
  const movido = conferirTdd(repo, base, 'x', team, []);
  assert.deepEqual(movido.gaps.filter((g) => /teste_removido|assercao_apagada/.test(g.tipo)), []);
  gravar(repo, FR, CAB + a5); // o A6 some de vez
  git(repo, 'add', '.'); git(repo, 'commit', '-q', '-m', 'feat(x): dev-1 tentativa 2');
  const apagado = conferirTdd(repo, base, 'x', team, []);
  assert.ok(apagado.gaps.some((g) => /teste_removido|assercao_apagada/.test(g.tipo)), JSON.stringify(apagado.gaps.map((g) => g.tipo)));
});
