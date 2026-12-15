// Etapa 5 / T8: TDD conferido (teste junto com o código, trava contra teste enfraquecido) e suíte de aceite com regressão que tem dono.
import './home-temp.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { checarTestes, conferirTesteJunto, contarCasos, ehCodigoDeProduto, ehTeste, lerDiff, semTesteDoDono } from '../plugin/hub/lib/test-guard.mjs';
import { demandaDoCommit } from '../plugin/hub/lib/regressao.mjs';
import { conferirTdd, suiteDeAceite } from '../plugin/hub/lib/tdd-build.mjs';
import { lerPlano } from '../plugin/hub/lib/plano.mjs';
import { rodarVerifyAsync } from '../plugin/hub/lib/stages.mjs';

// ---------------------------------------------------------------- repositório temporário
const git = (cwd, ...args) => execFileSync('git', args, { cwd, encoding: 'utf8', windowsHide: true }).trim();
function novoRepo() {
  const dir = mkdtempSync(join(tmpdir(), 'e5-tdd-'));
  git(dir, 'init', '-q', '-b', 'main');
  git(dir, 'config', 'user.email', 't@t'); git(dir, 'config', 'user.name', 't'); git(dir, 'config', 'commit.gpgsign', 'false');
  writeFileSync(join(dir, 'LEIAME.md'), 'x\n'); git(dir, 'add', 'LEIAME.md'); git(dir, 'commit', '-q', '-m', 'chore: inicio');
  return dir;
}
function commitar(dir, assunto, arquivos) {
  for (const [a, c] of Object.entries(arquivos)) { mkdirSync(dirname(join(dir, a)), { recursive: true }); writeFileSync(join(dir, a), c); }
  git(dir, 'add', ...Object.keys(arquivos)); git(dir, 'commit', '-q', '-m', assunto);
  return git(dir, 'rev-parse', '--short', 'HEAD');
}
const limpar = (d) => rmSync(d, { recursive: true, force: true });
const TIMEOUT = { verify: { timeout_s: 60, trava: false } };
const gapsDe = (diffTexto, cfg) => checarTestes(diffTexto, cfg);
const diffDe = (dir, base) => git(dir, 'diff', '-U0', '--no-color', '--no-renames', `${base}...HEAD`);

// ---------------------------------------------------------------- heurística e funções puras
test('ehTeste / ehCodigoDeProduto: pasta, nome e pasta de aceite do team.json', () => {
  for (const f of ['tests/a.mjs', 'src/__tests__/a.js', 'src/a.test.ts', 'src/a.spec.js', 'pkg/test_a.py', 'pkg/a_test.go', 'src/AFooTest.java', 'conftest.py']) assert.ok(ehTeste(f), f);
  for (const f of ['src/a.mjs', 'pkg/a.py', 'main.go', 'docs/a.md']) assert.ok(!ehTeste(f), f);
  assert.ok(ehTeste('qa/aceite/x.js', { pastasTeste: ['qa/aceite'] }));
  assert.ok(ehCodigoDeProduto('src/a.mjs') && ehCodigoDeProduto('pkg/a.py') && ehCodigoDeProduto('main.go'));
  assert.ok(!ehCodigoDeProduto('src/a.test.ts') && !ehCodigoDeProduto('README.md') && !ehCodigoDeProduto('vite.config.ts') && !ehCodigoDeProduto('docs/x.js') && !ehCodigoDeProduto('package.json'));
});

test('conferirTesteJunto: código sem teste reprova; com teste ou só doc/config passa', () => {
  assert.equal(conferirTesteJunto(['src/a.mjs']).ok, false);
  assert.deepEqual(conferirTesteJunto(['src/a.mjs']).codigo, ['src/a.mjs']);
  assert.equal(conferirTesteJunto(['src/a.mjs', 'tests/a.test.mjs']).ok, true);
  assert.equal(conferirTesteJunto(['README.md', 'package.json']).ok, true);
  assert.equal(conferirTesteJunto(['src/a.mjs', 'qa/x.js'], { pastasTeste: ['qa'] }).ok, true);
});

test('plano: data-sem-teste vira semTeste; sem motivo é recusado; a isenção exige todas as tarefas do dono marcadas', () => {
  const html = (marca) => `<body data-slug="x"><div class="phase" data-fase="1" data-status="approved"><ul>
    <li data-id="T1" data-tipo="tarefa" data-dono="dev-1" data-arquivos="a.mjs" ${marca}>t <code class="status">[ ]</code></li>
    <li data-id="T2" data-tipo="tarefa" data-dono="dev-2" data-arquivos="b.mjs">u <code class="status">[ ]</code></li></ul></div></body>`;
  const ok = lerPlano(html('data-sem-teste="só renomeia constante"'));
  assert.deepEqual(ok.erros, []);
  const itens = ok.fases[0].itens;
  assert.equal(itens[0].semTeste, 'só renomeia constante');
  assert.equal(itens[1].semTeste, undefined);
  assert.equal(semTesteDoDono(itens, 'dev-1'), 'só renomeia constante');
  assert.equal(semTesteDoDono(itens, 'dev-2'), null);
  assert.match(lerPlano(html('data-sem-teste=""')).erros.join(), /data-sem-teste sem motivo/);
  assert.match(lerPlano(html('data-sem-teste="   "')).erros.join(), /sem motivo/);
  assert.match(lerPlano(html('data-sem-teste')).erros.join(), /sem motivo/);
});

const mod = (arq, antes, depois) => `diff --git a/${arq} b/${arq}\n--- a/${arq}\n+++ b/${arq}\n@@ -1,${antes.length} +1,${depois.length} @@\n${antes.map((l) => `-${l}`).join('\n')}${antes.length ? '\n' : ''}${depois.map((l) => `+${l}`).join('\n')}\n`;

test('test-guard: skip, only, xit e test.todo novos viram gap com arquivo:linha', () => {
  for (const l of ["it.skip('a', () => {});", "describe.only('a', () => {});", "xit('a', () => {});", "xdescribe('a', () => {});", "test.todo('a');", '@pytest.mark.skip', '\tt.Skip("x")', '#[ignore]']) {
    const g = gapsDe(mod('tests/a.test.mjs', [], [l]), {});
    assert.equal(g.length, 1, l);
    assert.equal(g[0].tipo, 'skip_novo');
    assert.equal(g[0].evidencia, 'tests/a.test.mjs:1');
  }
  assert.equal(gapsDe(mod('src/a.mjs', [], ["it.skip('a')"]), {}).length, 0, 'fora de teste não conta');
});

test('test-guard: caso removido, arquivo de teste apagado e asserção vazia', () => {
  const rem = gapsDe(mod('tests/a.test.mjs', ["it('a', () => {", '  assert.equal(f(), 1);', '});'], []), {});
  assert.deepEqual(rem.map((g) => g.tipo), ['teste_removido']);
  assert.equal(rem[0].evidencia, 'tests/a.test.mjs:1');
  const apagado = 'diff --git a/tests/b.test.mjs b/tests/b.test.mjs\ndeleted file mode 100644\n--- a/tests/b.test.mjs\n+++ /dev/null\n@@ -1,2 +0,0 @@\n-test(\'b\', () => {});\n-test(\'c\', () => {});\n';
  assert.deepEqual(gapsDe(apagado, {}).map((g) => g.tipo), ['teste_removido']);
  // trocar a asserção por algo que sempre passa
  for (const l of ['  expect(true).toBe(true);', '  assert.ok(true);', '  assert(true);', '  assert.equal(x, x);', '    assert True', '  self.assertTrue(True)']) {
    const g = gapsDe(mod('tests/a.test.mjs', ['  assert.equal(f(), 1);'], [l]), {});
    assert.ok(g.some((x) => x.tipo === 'assercao_vazia'), l);
  }
  // asserção apagada sem substituta, caso mantido
  const sem = gapsDe(mod('tests/a.test.mjs', ['  assert.equal(f(), 1);', '  assert.equal(g(), 2);'], ['  assert.equal(f(), 1);']), {});
  assert.deepEqual(sem.map((g) => g.tipo), ['assercao_apagada']);
});

test('test-guard: mudança legítima passa (caso novo, asserção trocada por outra real, renomear caso, mover teste)', () => {
  assert.equal(gapsDe(mod('tests/a.test.mjs', [], ["it('novo', () => { assert.equal(f(), 3); });"]), {}).length, 0);
  assert.equal(gapsDe(mod('tests/a.test.mjs', ["it('a', () => { assert.equal(f(), 1); });"], ["it('a2', () => { assert.equal(f(), 2); });"]), {}).length, 0);
  // teste apagado de um arquivo e escrito de novo em outro: o total de casos se mantém
  const mover = 'diff --git a/tests/a.test.mjs b/tests/a.test.mjs\ndeleted file mode 100644\n--- a/tests/a.test.mjs\n+++ /dev/null\n@@ -1 +0,0 @@\n-test(\'a\', () => {});\n'
    + 'diff --git a/tests/novo/a.test.mjs b/tests/novo/a.test.mjs\nnew file mode 100644\n--- /dev/null\n+++ b/tests/novo/a.test.mjs\n@@ -0,0 +1 @@\n+test(\'a\', () => {});\n';
  assert.equal(gapsDe(mover, {}).length, 0);
  assert.equal(contarCasos(["test.each([[1, 2], [3, 4], [5, 6]])('x', () => {})"]), 3);
  assert.equal(lerDiff(mover).length, 2);
});

test('demandaDoCommit: slug e fase do assunto do commit do hub', () => {
  assert.deepEqual(demandaDoCommit('feat(story-1): dev-1 tentativa 2'), { demanda: 'story-1', fase: null });
  assert.deepEqual(demandaDoCommit('feat(mae--f2): dev-1 tentativa 1'), { demanda: 'mae', fase: 'f2' });
  assert.deepEqual(demandaDoCommit('chore: x'), { demanda: null, fase: null });
});

// ---------------------------------------------------------------- repositório git: o que o build confere
test('conferirTdd: diff sem teste reprova apontando o dev; com teste, passa', () => {
  const dir = novoRepo();
  try {
    const base = git(dir, 'rev-parse', 'HEAD');
    commitar(dir, 'feat(demo): dev-1 tentativa 1', { 'src/soma.mjs': 'export const soma = (a, b) => a + b;\n' });
    const r = conferirTdd(dir, base, 'demo', {}, []);
    assert.equal(r.estado, 'violacoes');
    assert.equal(r.gaps.length, 1);
    assert.equal(r.gaps[0].dono, 'dev-1');
    assert.equal(r.gaps[0].evidencia, 'src/soma.mjs:1');
    assert.match(r.gaps[0].descricao, /data-sem-teste/);
    commitar(dir, 'feat(demo): dev-1 tentativa 2', { 'tests/soma.test.mjs': "import { test } from 'node:test';\ntest('soma', () => {});\n" });
    assert.equal(conferirTdd(dir, base, 'demo', {}, []).estado, 'ok');
  } finally { limpar(dir); }
});

test('conferirTdd: tarefa marcada sem teste, com motivo, passa; marca de outro dono não vale', () => {
  const dir = novoRepo();
  try {
    const base = git(dir, 'rev-parse', 'HEAD');
    commitar(dir, 'feat(demo): dev-1 tentativa 1', { 'src/cfg.mjs': 'export const K = 1;\n' });
    const itens = [{ tipo: 'tarefa', dono: 'dev-1', semTeste: 'constante sem comportamento' }];
    const r = conferirTdd(dir, base, 'demo', {}, itens);
    assert.equal(r.estado, 'ok');
    assert.deepEqual(r.isentos, [{ dono: 'dev-1', motivo: 'constante sem comportamento' }]);
    assert.equal(conferirTdd(dir, base, 'demo', {}, [{ tipo: 'tarefa', dono: 'dev-2', semTeste: 'x' }]).estado, 'violacoes');
    assert.equal(conferirTdd(dir, base, 'demo', {}, [{ tipo: 'tarefa', dono: 'dev-1', semTeste: '' }]).estado, 'violacoes');
  } finally { limpar(dir); }
});

test('conferirTdd: skip novo e teste removido no diff reprovam com arquivo:linha e dono; marca sem-teste não isenta a trava', () => {
  const dir = novoRepo();
  try {
    commitar(dir, 'feat(story-0): dev-1 tentativa 1', { 'tests/a.test.mjs': "import { test } from 'node:test';\ntest('a', () => {});\ntest('b', () => {});\n" });
    const base = git(dir, 'rev-parse', 'HEAD');
    commitar(dir, 'feat(demo): dev-2 tentativa 1', { 'tests/a.test.mjs': "import { test } from 'node:test';\ntest.skip('a', () => {});\n" });
    const r = conferirTdd(dir, base, 'demo', {}, [{ tipo: 'tarefa', dono: 'dev-2', semTeste: 'qualquer' }]);
    const tipos = r.gaps.map((g) => g.tipo).sort();
    assert.deepEqual(tipos, ['skip_novo', 'teste_removido']);
    assert.ok(r.gaps.every((g) => g.dono === 'dev-2' && /^tests\/a\.test\.mjs:\d+$/.test(g.evidencia)));
    assert.equal(r.gaps.find((g) => g.tipo === 'skip_novo').evidencia, 'tests/a.test.mjs:2');
  } finally { limpar(dir); }
});

// ---------------------------------------------------------------- suíte de aceite com regressão
const TEAM = { ...TIMEOUT, qualidade: { cmd: 'node --test --test-reporter=tap "tests/aceite/**/*.test.*"', pasta: 'tests/aceite' } };
const ACEITE_1 = "import { test } from 'node:test';\nimport assert from 'node:assert/strict';\nimport { soma } from '../../src/soma.mjs';\ntest('soma 2+2', () => { assert.equal(soma(2, 2), 4); });\n";

async function rodarAceite(dir, base, team = TEAM) {
  const eventos = [];
  // dentro do runner do node, o `node --test` filho herdaria NODE_TEST_CONTEXT e não falharia de verdade
  const ctx = process.env.NODE_TEST_CONTEXT; delete process.env.NODE_TEST_CONTEXT;
  try {
    const r = await suiteDeAceite({ wt: dir, base, tocados: [], team, log: join(dir, 'aceite.log'), rodar: rodarVerifyAsync, evento: (x) => eventos.push(x) });
    return { r, eventos };
  } finally { if (ctx !== undefined) process.env.NODE_TEST_CONTEXT = ctx; }
}

test('suíte de aceite: a story 2 quebra o aceite da story 1 e a integração reprova apontando a story 1, o arquivo e o commit', async () => {
  const dir = novoRepo();
  try {
    commitar(dir, 'feat(story-1): dev-1 tentativa 1', { 'src/soma.mjs': 'export const soma = (a, b) => a + b;\n', 'tests/aceite/soma.test.mjs': ACEITE_1 });
    const base = git(dir, 'rev-parse', 'HEAD'); // a story 2 nasce daqui
    assert.equal((await rodarAceite(dir, base)).r, null, 'na base a suíte passa');
    const quebrou = commitar(dir, 'feat(story-2): dev-2 tentativa 1', { 'src/soma.mjs': 'export const soma = (a, b) => a - b;\n', 'tests/subtracao.test.mjs': "import { test } from 'node:test';\ntest('sub', () => {});\n" });
    const { r, eventos } = await rodarAceite(dir, base);
    assert.equal(r.resultado, 'fail');
    assert.equal(r.gaps.length, 1);
    const g = r.gaps[0];
    assert.equal(g.tipo, 'regressao');
    assert.equal(g.arquivo, 'tests/aceite/soma.test.mjs');
    assert.equal(g.story, 'story-1');
    assert.equal(g.commit_quebrou, quebrou);
    assert.equal(g.dono, 'dev-2');
    assert.match(g.descricao, /story "story-1"/);
    assert.match(g.descricao, new RegExp(`commit ${quebrou}`));
    assert.match(r.motivo, /regressão da story story-1/);
    assert.equal(eventos.at(-1).estado, 'reprovada');
  } finally { limpar(dir); }
});

test('suíte de aceite: teste de aceite que nasceu na própria demanda não é regressão; sem qualidade pula; verde passa', async () => {
  const dir = novoRepo();
  try {
    const base = git(dir, 'rev-parse', 'HEAD');
    commitar(dir, 'feat(story-3): dev-1 tentativa 1', { 'src/soma.mjs': 'export const soma = (a, b) => a - b;\n', 'tests/aceite/soma.test.mjs': ACEITE_1 });
    const { r } = await rodarAceite(dir, base);
    assert.equal(r.resultado, 'fail');
    assert.equal(r.gaps[0].tipo, 'aceite_quebrado');
    assert.match(r.gaps[0].descricao, /criado nesta demanda/);
    const pulada = await rodarAceite(dir, base, TIMEOUT);
    assert.equal(pulada.r, null);
    assert.equal(pulada.eventos[0].estado, 'pulado');
    commitar(dir, 'fix(story-3): dev-1 tentativa 2', { 'src/soma.mjs': 'export const soma = (a, b) => a + b;\n' });
    assert.equal((await rodarAceite(dir, base)).r, null);
  } finally { limpar(dir); }
});

// F15: o cmd é relativo à raiz do worktree; suíte com 0 testes nunca é verde.
test('suíte de aceite: o comando real com glob roda na raiz e conta os testes (não 0/0)', async () => {
  const dir = novoRepo();
  try {
    const base = git(dir, 'rev-parse', 'HEAD');
    commitar(dir, 'feat(story-1): dev-1 tentativa 1', { 'src/soma.mjs': 'export const soma = (a, b) => a + b;\n', 'tests/aceite/soma.test.mjs': ACEITE_1 });
    const team = { ...TIMEOUT, qualidade: { cmd: 'node --test "tests/aceite/**/*.test.*"', pasta: 'tests/aceite' } };
    const { r, eventos } = await rodarAceite(dir, base, team);
    assert.equal(r, null);
    assert.equal(eventos.at(-1).estado, 'ok');
    assert.equal(eventos.at(-1).placar, '1/1');
  } finally { limpar(dir); }
});

test('suíte de aceite: comando que executa 0 testes reprova com o motivo, não vira ok', async () => {
  const dir = novoRepo();
  try {
    const base = git(dir, 'rev-parse', 'HEAD');
    commitar(dir, 'feat(story-1): dev-1 tentativa 1', { 'tests/aceite/soma.test.mjs': ACEITE_1, 'src/soma.mjs': 'export const soma = (a, b) => a + b;\n' });
    const team = { ...TIMEOUT, qualidade: { cmd: 'node --test "tests/inexistente/**/*.test.*"', pasta: 'tests/aceite' } };
    const { r, eventos } = await rodarAceite(dir, base, team);
    assert.equal(r.resultado, 'fail');
    assert.match(r.motivo, /não executou nenhum teste/);
    assert.match(r.gaps[0].descricao, /pode não ser seu/i);
    assert.notEqual(eventos.at(-1).estado, 'ok');
  } finally { limpar(dir); }
});
