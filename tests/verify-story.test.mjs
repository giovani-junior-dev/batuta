// W1 (etapa 6): o verify por dev funciona em qualquer projeto. O mapa de afetados só vale para tests/*.test.mjs; fora disso roda a
// suíte da story (aceite dela + os das anteriores) ou o verify completo, nunca "sem testes afetados" com nada rodando.
import './home-temp.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { ehRepoDoBatuta, GATILHOS_SUITE, testesAfetados } from '../plugin/hub/lib/afetados.mjs';
import { aceitesDaDemanda, combinarVerifys, suiteDaStory } from '../plugin/hub/lib/verify-story.mjs';
import { verifyDoDev } from '../plugin/hub/lib/stages.mjs';

const git = (cwd, ...a) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...a], { windowsHide: true, cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
const gravar = (raiz, arq, texto = '') => { mkdirSync(dirname(join(raiz, arq)), { recursive: true }); writeFileSync(join(raiz, arq), texto); };
const COMPLETO = 'node -e "console.log(\'SUITE-COMPLETA\')"';
const HISTORIA = 'node -e "console.log(\'STORY-RODOU\', process.argv.slice(1).join(\' \'))" {arquivos}';

/** Repo temporário: base `main` com `base`, e a branch `dev` com o commit dos `mudados` (o que o dev entregou). */
function projeto(base, mudados) {
  const repo = mkdtempSync(join(tmpdir(), 'agy-w1-'));
  git(repo, 'init', '-q', '-b', 'main');
  for (const [a, t] of Object.entries(base)) gravar(repo, a, t);
  git(repo, 'add', '.'); git(repo, 'commit', '-q', '-m', 'base', '--allow-empty');
  git(repo, 'switch', '-q', '-c', 'dev');
  for (const [a, t] of Object.entries(mudados)) gravar(repo, a, t);
  git(repo, 'add', '.'); git(repo, 'commit', '-q', '-m', 'dev', '--allow-empty');
  return repo;
}
const logDe = (repo) => join(repo, '.logs', 'verify.log');
const ler = (arq) => readFileSync(arq, 'utf8');
const team = (extra = {}) => ({ verify: { cmd: COMPLETO, timeout_s: 60, trava: false, ...(extra.verify || {}) }, ...(extra.qualidade ? { qualidade: extra.qualidade } : {}) });
const p0 = { branch: 'main' };

test('projeto Python-like (sem tests/*.test.mjs): sem aceite, roda o verify completo e não passa vazio', async () => {
  const repo = projeto({ 'app.py': 'x = 1\n', 'tests/test_app.py': 'def test_x(): pass\n' }, { 'app.py': 'x = 2\n' });
  const a = testesAfetados(repo, ['app.py']);
  assert.equal(a.entendido, false);
  const v = await verifyDoDev(repo, p0, team(), logDe(repo));
  assert.equal(v.status, 'pass');
  assert.match(ler(logDe(repo)), /SUITE-COMPLETA/);
  assert.match(ler(logDe(repo)), /verify completo: projeto sem tests/);
  // e o verify que falha reprova: a prova de que algo rodou
  const f = await verifyDoDev(repo, p0, team({ verify: { cmd: 'node -e "process.exit(3)"' } }), logDe(repo));
  assert.equal(f.status, 'fail'); assert.equal(f.codigo, 3);
});

test('projeto node com testes fora de tests/ (src/**/*.spec.ts): o fallback roda, não "sem testes afetados"', async () => {
  const repo = projeto({ 'src/a.ts': 'export const a = 1;\n', 'src/a.spec.ts': 'test("a", () => {});\n', 'package.json': '{}' }, { 'src/a.ts': 'export const a = 2;\n' });
  const v = await verifyDoDev(repo, p0, team(), logDe(repo));
  assert.equal(v.status, 'pass');
  assert.match(ler(logDe(repo)), /SUITE-COMPLETA/);
  assert.doesNotMatch(ler(logDe(repo)), /sem testes afetados/);
});

test('com aceite: a story 2 roda o aceite da story 1 e o da própria, e não a suíte central inteira', async () => {
  const aceites = { 'tests/aceite/s1.test.py': '# s1\n', 'tests/aceite/s2.test.py': '# s2\n' };
  const repo = projeto({ 'app.py': 'x = 1\n', ...aceites }, { 'app.py': 'x = 2\n' });
  const p = { branch: 'main', aceite: { chave: '2', testes: ['tests/aceite/s2.test.py'], arquivos: ['tests/aceite/s2.test.py'] }, aceites_fases: { 1: { arquivos: ['tests/aceite/s1.test.py'] }, 2: { arquivos: ['tests/aceite/s2.test.py'] } } };
  const t = team({ qualidade: { pasta: 'tests/aceite', cmd: HISTORIA } });
  assert.deepEqual(aceitesDaDemanda(p), ['tests/aceite/s1.test.py', 'tests/aceite/s2.test.py']);
  const v = await verifyDoDev(repo, p, t, logDe(repo));
  assert.equal(v.status, 'pass');
  const log = ler(logDe(repo));
  assert.match(log, /STORY-RODOU tests\/aceite\/s1\.test\.py tests\/aceite\/s2\.test\.py/);
  assert.doesNotMatch(log, /SUITE-COMPLETA/, 'a suíte central inteira fica para a integração');
});

test('aceite que falha reprova o verify do dev; aceite de arquivo que não existe na pasta é ignorado', async () => {
  const repo = projeto({ 'app.py': 'x = 1\n', 'tests/aceite/s1.test.py': '' }, { 'app.py': 'x = 2\n' });
  const p = { branch: 'main', aceites_fases: { 1: { arquivos: ['tests/aceite/s1.test.py', 'tests/aceite/sumiu.test.py'] } } };
  const ruim = team({ qualidade: { pasta: 'tests/aceite', cmd: 'node -e "process.exit(4)" {arquivos}' } });
  assert.deepEqual(suiteDaStory(repo, p, ruim).arquivos, ['tests/aceite/s1.test.py']);
  assert.equal((await verifyDoDev(repo, p, ruim, logDe(repo))).status, 'fail');
  assert.equal(suiteDaStory(repo, { branch: 'main' }, ruim), null, 'sem aceite conhecido');
});

test('projeto com tests/*.test.mjs: os afetados e a suíte da story rodam juntos; falha de um reprova o conjunto', async () => {
  const repo = projeto({ 'lib/a.mjs': 'export const a = 1;\n', 'tests/a.test.mjs': "import '../lib/a.mjs';\n", 'tests/x.test.mjs': '', 'tests/y.test.mjs': '', 'tests/z.test.mjs': '', 'tests/aceite/s1.test.mjs': '' }, { 'lib/a.mjs': 'export const a = 2;\n' });
  const p = { branch: 'main', aceites_fases: { 1: { arquivos: ['tests/aceite/s1.test.mjs'] } } };
  const t = team({ verify: { isolado: 'node -e "console.log(\'AFETADOS\', process.argv.slice(1).join(\' \'))" {arquivos}' }, qualidade: { pasta: 'tests/aceite', cmd: HISTORIA } });
  const v = await verifyDoDev(repo, p, t, logDe(repo));
  assert.equal(v.status, 'pass');
  assert.match(ler(logDe(repo)), /AFETADOS[^\n]*tests\/a\.test\.mjs/);
  assert.match(ler(join(repo, '.logs', 'verify-story.log')), /STORY-RODOU tests\/aceite\/s1\.test\.mjs/);
  assert.match(v.saida, /AFETADOS/); assert.match(v.saida, /STORY-RODOU/);
});

test('gatilhos do Batuta só valem no repo do Batuta; em outro projeto, só se o team.json os declara', () => {
  const outro = projeto({ 'lib/a.mjs': 'export const a = 1;\n', 'lib/b.mjs': 'export const b = 1;\n', 'tests/a.test.mjs': "import '../lib/a.mjs';\n", 'tests/b.test.mjs': "import '../lib/b.mjs';\n", 'tests/c.test.mjs': '', 'tests/d.test.mjs': '', 'package.json': '{}' }, {});
  assert.equal(ehRepoDoBatuta(outro), false);
  for (const g of GATILHOS_SUITE) assert.doesNotMatch(testesAfetados(outro, [g, 'lib/a.mjs']).motivo, /mudou: suíte completa/, `${g} não decide em projeto de outro dono`);
  assert.equal(testesAfetados(outro, ['package.json']).completo, false);
  assert.equal(testesAfetados(outro, ['package.json', 'lib/a.mjs'], { gatilhos: ['package.json'] }).completo, true, 'declarado no team.json');
  const batuta = projeto({ 'plugin/hub/agy-hub.mjs': '', 'lib/a.mjs': '', 'tests/a.test.mjs': "import '../lib/a.mjs';\n" }, {});
  assert.equal(ehRepoDoBatuta(batuta), true);
  assert.equal(testesAfetados(batuta, ['plugin/hub/lib/util.mjs']).completo, true);
  assert.equal(testesAfetados(batuta, ['README.md']).entendido, true, 'no Batuta, vazio é "nada a rodar"');
});

test('combinarVerifys: timeout vence fail, que vence pass; passando, soma a duração', () => {
  const pass = (d) => ({ status: 'pass', duracao_s: d, saida: 'ok' });
  assert.equal(combinarVerifys([pass(1.5), pass(2)]).duracao_s, 3.5);
  assert.equal(combinarVerifys([pass(1), { status: 'fail', codigo: 1, saida: 'x' }, { status: 'timeout', saida: 'y' }]).status, 'timeout');
  assert.equal(combinarVerifys([pass(1), { status: 'fail', codigo: 1, saida: 'x' }]).status, 'fail');
});

test('timeout do verify do dev segue a regra de infra: o estágio para como erro de ambiente, não gap de código', async () => {
  const repo = projeto({ 'app.py': 'x = 1\n' }, { 'app.py': 'x = 2\n' });
  const t = team({ verify: { cmd: 'node -e "setTimeout(()=>{}, 20000)"', timeout_s: 1 } });
  const v = await verifyDoDev(repo, p0, t, logDe(repo));
  assert.equal(v.status, 'timeout');
  const { tipoDaFalha } = await import('../plugin/hub/lib/ambiente.mjs');
  assert.equal(tipoDaFalha({ estagio: 'build', motivo: 'verify estourou 1s no dev-1' }), 'infra');
});
