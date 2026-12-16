// verify por dev só com os testes afetados (fix-verify-rapido: A1-A5).
import './home-temp.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { comandoDev, GATILHOS_SUITE, mapaDeTestes, MARCA_LENTO, testesAfetados } from '../plugin/hub/lib/afetados.mjs';
import { git, projetoHub } from './projeto-hub.mjs';

const gravar = (raiz, arq, texto = '') => { mkdirSync(dirname(join(raiz, arq)), { recursive: true }); writeFileSync(join(raiz, arq), texto); };

// Repo temporário: testA importa lib/a.mjs -> lib/b.mjs; testB importa lib/c.mjs; testC cita o hub (processo filho).
function repoFalso() {
  const r = mkdtempSync(join(tmpdir(), 'agy-afet-'));
  gravar(r, 'lib/a.mjs', "import { b } from './b.mjs';\nexport const a = b;\n");
  gravar(r, 'lib/b.mjs', 'export const b = 1;\n');
  gravar(r, 'lib/c.mjs', 'export const c = 1;\n');
  gravar(r, 'lib/d.mjs', 'export const d = 1;\n');
  gravar(r, 'lib/e.mjs', 'export const e = 1;\n');
  gravar(r, 'lib/f.mjs', 'export const f = 1;\n');
  gravar(r, 'lib/g.mjs', 'export const g = 1;\n');
  gravar(r, 'lib/h.mjs', 'export const h = 1;\n');
  gravar(r, 'lib/i.mjs', 'export const i = 1;\n');
  gravar(r, 'lib/j.mjs', 'export const j = 1;\n');
  gravar(r, 'tests/a.test.mjs', "import { a } from '../lib/a.mjs';\n");
  gravar(r, 'tests/b.test.mjs', "import { c } from '../lib/c.mjs';\nconst m = await import('../lib/d.mjs');\n");
  gravar(r, 'tests/hub.test.mjs', "const HUB = 'plugin/hub/agy-hub.mjs';\n");
  for (const [n, l] of [['e', 'e'], ['f', 'f'], ['g', 'g'], ['h', 'h'], ['i', 'i'], ['j', 'j']]) gravar(r, `tests/${n}.test.mjs`, `import '../lib/${l}.mjs';\n`);
  gravar(r, 'README.md', '# x');
  gravar(r, 'plugin/hub/agy-hub.mjs', "import './lib/hub-dep.mjs';\n");
  gravar(r, 'plugin/hub/lib/hub-dep.mjs', 'export const x = 1;\n');
  return r;
}

test('A2: mapaDeTestes segue import estático e dinâmico em cadeia e o processo filho', () => {
  const r = repoFalso();
  const m = mapaDeTestes(r);
  assert.ok(m['tests/a.test.mjs'].has('lib/b.mjs'), 'fecho transitivo');
  assert.ok(m['tests/a.test.mjs'].has('lib/a.mjs'));
  assert.ok(!m['tests/a.test.mjs'].has('lib/c.mjs'));
  assert.ok(m['tests/b.test.mjs'].has('lib/d.mjs'), 'import() com literal');
  assert.ok(m['tests/hub.test.mjs'].has('plugin/hub/lib/hub-dep.mjs'), 'o teste que cita agy-hub.mjs depende do fecho do hub');
});

test('A2: mudar lib/b.mjs afeta o teste A; mudar lib/c.mjs não afeta o A', () => {
  const r = repoFalso();
  const b = testesAfetados(r, ['lib/b.mjs']);
  assert.equal(b.completo, false);
  assert.deepEqual(b.arquivos, ['tests/a.test.mjs']);
  const c = testesAfetados(r, ['lib/c.mjs']);
  assert.deepEqual(c.arquivos, ['tests/b.test.mjs']);
  const teste = testesAfetados(r, ['tests/e.test.mjs']);
  assert.deepEqual(teste.arquivos, ['tests/e.test.mjs'], 'o teste mudado entra');
  const nada = testesAfetados(r, ['README.md']);
  assert.deepEqual(nada, { completo: false, entendido: true, arquivos: [], motivo: 'sem testes afetados' });
});

test('A3: gatilhos da suíte pedem a suíte completa; acima de 60% dos testes também', () => {
  const r = repoFalso();
  for (const g of GATILHOS_SUITE) assert.equal(testesAfetados(r, [g, 'lib/c.mjs']).completo, true, g);
  assert.ok(GATILHOS_SUITE.includes('tests/fake-agy.mjs') && GATILHOS_SUITE.includes('plugin/hub/lib/util.mjs'));
  const muitos = testesAfetados(r, ['lib/b.mjs', 'lib/c.mjs', 'lib/e.mjs', 'lib/f.mjs', 'lib/g.mjs', 'lib/h.mjs']);
  assert.equal(muitos.completo, true);
  assert.match(muitos.motivo, /60%/);
});

test('A5: comandoDev usa o template isolado e só pula os lentos quando pularLentos', () => {
  const team = { verify: { cmd: 'npm test' } };
  const sem = comandoDev(team, ['tests/a.test.mjs'], true);
  assert.match(sem, /^node --test --test-skip-pattern=.*est.dio real.* "tests\/a\.test\.mjs"$/);
  const com = comandoDev(team, ['tests/a.test.mjs'], false);
  assert.equal(com, 'node --test "tests/a.test.mjs"');
  assert.equal(comandoDev({ verify: { isolado: 'meu-runner {arquivos} --x' } }, ['a.mjs'], true), 'meu-runner --test-skip-pattern="\\[estúdio real\\]" "a.mjs" --x');
  assert.equal(MARCA_LENTO, ' [estúdio real]');
});

test('A4: o verify do dev roda só os afetados e a integração roda o verify.cmd completo', { timeout: 170000 }, () => {
  const isolado = 'node -e "console.log(\'AFETADOS\', process.argv.slice(1).join(\' \'))" {arquivos}';
  const t = projetoHub({ iniciar: false, time: { verify: { cmd: 'node -e "console.log(\'SUITE-COMPLETA\')"', isolado, timeout_s: 60 } } });
  const g = (...a) => git(t.repo, ...a);
  g('switch', '-q', 'dev');
  gravar(t.repo, 'tests/a.test.mjs', "import '../arquivo-dev-1.txt';\n");
  for (const n of ['b', 'c', 'd']) gravar(t.repo, `tests/${n}.test.mjs`, `import '../lib/${n}.mjs';\n`), gravar(t.repo, `lib/${n}.mjs`, '');
  g('add', 'tests', 'lib'); g('commit', '-q', '-m', 'testes');
  g('switch', '-q', 'main');
  const i = t.hub('init', 'todo', '--adw', 'hotfix');
  assert.equal(i.ok, true, JSON.stringify(i));
  const s = t.hub('stage', 'todo');
  assert.equal(s.resultado, 'pass', JSON.stringify(s));
  const logDev1 = lerTexto(t.run('build-1', 'dev-1', 'verify.log'));
  assert.match(logDev1, /AFETADOS[^\n]*tests\/a\.test\.mjs/);
  assert.doesNotMatch(logDev1, /tests\/b\.test\.mjs/);
  // W1: projeto de outro dono sem testes afetados não passa vazio: roda o verify completo no lugar.
  const logDev2 = lerTexto(t.run('build-1', 'dev-2', 'verify.log'));
  assert.match(logDev2, /SUITE-COMPLETA/);
  assert.match(logDev2, /verify completo: sem testes afetados; sem aceite da story/);
  assert.match(lerTexto(t.run('build-1', 'integracao', 'verify.log')), /SUITE-COMPLETA/);
  const ev = t.eventos().filter((e) => e.tipo === 'verify');
  assert.ok(ev.length >= 3 && ev.every((e) => e.estagio === 'build' && typeof e.duracao_s === 'number'));
  assert.equal(t.p().verify_ok.estagio, 'build');
  assert.equal(t.p().verify_ok.commit, git(i.integracao, 'rev-parse', 'HEAD'));
  assert.equal(t.p().verify_ok.arvore, git(i.integracao, 'rev-parse', 'HEAD^{tree}'));
});
import { readFileSync } from 'node:fs';
function lerTexto(arq) { return readFileSync(arq, 'utf8'); }

test('G5: o verify do dev usa o executor da suíte (TEMP isolado, OpenCode falso) e o skip passa por ele', async () => {
  const { copyFileSync } = await import('node:fs');
  const { rodarVerify } = await import('../plugin/hub/lib/stages.mjs');
  const raiz = mkdtempSync(join(tmpdir(), 'agy-g5-'));
  gravar(raiz, 'tests/x.test.mjs', [
    "import { test } from 'node:test';", "import assert from 'node:assert/strict';",
    "test('isolado', () => { assert.match(process.env.TEMP, /agy-testes-/); assert.ok(process.env.AGY_SDLC_OPENCODE_BIN); });",
    "test('lento [estúdio real]', () => { throw new Error('devia ter sido pulado'); });",
  ].join('\n'));
  copyFileSync(new URL('./rodar.mjs', import.meta.url), join(raiz, 'tests', 'rodar.mjs'));
  const team = { verify: { cmd: 'falha-se-rodar', timeout_s: 60 } };
  assert.equal(comandoDev(team, ['tests/x.test.mjs'], false, raiz), 'node tests/rodar.mjs "tests/x.test.mjs"');
  assert.equal(comandoDev(team, ['tests/x.test.mjs'], false), 'node --test "tests/x.test.mjs"', 'sem rodar.mjs no projeto, node --test');
  // dentro do runner do node, o filho herdaria NODE_TEST_CONTEXT e não falharia de verdade
  const ctx = process.env.NODE_TEST_CONTEXT; delete process.env.NODE_TEST_CONTEXT;
  const r = rodarVerify(raiz, team.verify, null, { arquivos: ['tests/x.test.mjs'], pularLentos: true });
  const sem = rodarVerify(raiz, team.verify, null, { arquivos: ['tests/x.test.mjs'], pularLentos: false });
  if (ctx !== undefined) process.env.NODE_TEST_CONTEXT = ctx;
  assert.equal(r.status, 'pass', r.saida);
  assert.equal(sem.status, 'fail', 'sem o skip o teste lento roda');
});

test('G6: teste que lê arquivo por texto, apagado ou renomeado continua afetado; na dúvida roda tudo', () => {
  const r = repoFalso();
  gravar(r, 'plugin/agy-plugin/agents/persona.md', 'x');
  gravar(r, 'plugin/hooks/regras.mjs', 'export const r = 1;\n');
  gravar(r, 'plugin/estudio/public/tela.html', '<p>x</p>');
  gravar(r, 'docs/nota.json', '{}');
  gravar(r, 'tests/texto-url.test.mjs', "import { readFileSync } from 'node:fs';\nreadFileSync(new URL('../plugin/agy-plugin/agents/persona.md', import.meta.url));\n");
  gravar(r, 'tests/texto-join.test.mjs', "import { join } from 'node:path';\nconst HOOKS = join(AQUI, '..', 'plugin', 'hooks');\nconst p = join(HOOKS, 'regras.mjs');\nconst d = join(AQUI, '..', 'plugin', 'estudio', 'public');\n");
  gravar(r, 'tests/texto-nome.test.mjs', "const lista = ['nota.json'];\n");
  assert.ok(testesAfetados(r, ['plugin/agy-plugin/agents/persona.md']).arquivos.includes('tests/texto-url.test.mjs'));
  assert.ok(testesAfetados(r, ['plugin/hooks/regras.mjs']).arquivos.includes('tests/texto-join.test.mjs'), 'arquivo por join');
  assert.ok(testesAfetados(r, ['plugin/estudio/public/tela.html']).arquivos.includes('tests/texto-join.test.mjs'), 'pasta por join');
  assert.ok(testesAfetados(r, ['docs/nota.json']).arquivos.includes('tests/texto-nome.test.mjs'), 'só o nome do arquivo');
  assert.ok(!testesAfetados(r, ['plugin/agy-plugin/agents/persona.md']).arquivos.includes('tests/b.test.mjs'));
  // apagado: o teste que o importava segue afetado
  rmSync(join(r, 'lib', 'a.mjs'));
  assert.deepEqual(testesAfetados(r, ['lib/a.mjs']).arquivos, ['tests/a.test.mjs']);
  // renomeado (o antigo some e o novo aparece): o teste que citava o antigo continua afetado
  rmSync(join(r, 'plugin/agy-plugin/agents/persona.md'));
  gravar(r, 'plugin/agy-plugin/agents/persona2.md', 'x');
  assert.ok(testesAfetados(r, ['plugin/agy-plugin/agents/persona.md', 'plugin/agy-plugin/agents/persona2.md']).arquivos.includes('tests/texto-url.test.mjs'));
  // apagado que ninguém cita: não dá para provar que está fora de todos
  const duvida = testesAfetados(r, ['lib/ninguem-cita.mjs']);
  assert.equal(duvida.completo, true);
  assert.match(duvida.motivo, /não existe mais/);
});

test('G6: no repo real, mudar a persona do dev afeta o teste que a lê por URL', () => {
  const raiz = fileURLToPath(new URL('..', import.meta.url));
  const a = testesAfetados(raiz, ['plugin/agy-plugin/agents/sdlc-dev.md']);
  assert.ok(a.completo || a.arquivos.includes('tests/fix-achados.test.mjs'), JSON.stringify(a.arquivos));
  assert.ok(a.completo || a.arquivos.includes('tests/canal-textos.test.mjs'));
  assert.ok(testesAfetados(raiz, ['plugin/hooks/regras.mjs']).arquivos.includes('tests/hooks.test.mjs'));
});
