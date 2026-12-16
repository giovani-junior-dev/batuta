// F7: reprodução de bug provada pelo hub (A1-A6) e a regra da demanda docs. Repositório temporário com bug de verdade
// (soma que subtrai) e o agente falso escrevendo o teste.
import './home-temp.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { git, projetoHub } from './projeto-hub.mjs';
import { caminhoDoTeste, comandoDaReproducao, comandoValido, provarCorrecao, provarReproducao, soDocs } from '../plugin/hub/lib/reproducao.mjs';
import { adwDoRun, chamarFerramenta, ferramentasDoPapel } from '../plugin/hub/lib/canal.mjs';
import { lerJson, lerJsonl } from '../plugin/hub/lib/util.mjs';

const BUG = 'export const soma = (a, b) => a - b;\n';
const FIX = 'export const soma = (a, b) => a + b;\n';
const TESTE_QUE_FALHA = "import { test } from 'node:test';\nimport assert from 'node:assert/strict';\nimport { soma } from '../src/soma.mjs';\ntest('soma soma', () => assert.equal(soma(2, 3), 5));\n";
const TESTE_QUE_PASSA = "import { test } from 'node:test';\nimport assert from 'node:assert/strict';\nimport { soma } from '../src/soma.mjs';\ntest('soma zero', () => assert.equal(soma(0, 0), 0));\n";
const CMD = (arq) => `node --test ${arq}`;

const escrever = (raiz, rel, texto) => { mkdirSync(dirname(join(raiz, rel)), { recursive: true }); writeFileSync(join(raiz, rel), texto); };

/** Repositório com o bug no commit `main`; devolve { repo, base }. */
function repoComBug() {
  const repo = mkdtempSync(join(tmpdir(), 'agy-bug-'));
  git(repo, 'init', '-q', '-b', 'main');
  escrever(repo, 'src/soma.mjs', BUG);
  git(repo, 'add', '.'); git(repo, 'commit', '-q', '-m', 'bug');
  return { repo, base: git(repo, 'rev-parse', 'HEAD') };
}
/** Pasta do dev: o projeto com o arquivo de teste (não precisa ser git). */
function pastaDoDev({ teste = 'tests/soma.test.mjs', conteudo = TESTE_QUE_FALHA, codigo = BUG } = {}) {
  const wt = mkdtempSync(join(tmpdir(), 'agy-dev-'));
  escrever(wt, 'src/soma.mjs', codigo);
  escrever(wt, teste, conteudo);
  return wt;
}
const worktreesDe = (repo) => git(repo, 'worktree', 'list', '--porcelain').split('\n').filter((l) => l.startsWith('worktree ')).length;

test('A2: teste que passa na base não prova o bug', () => {
  const { repo, base } = repoComBug();
  const wt = pastaDoDev({ teste: 'tests/ok.test.mjs', conteudo: TESTE_QUE_PASSA });
  const r = provarReproducao({ repo, base, wt, teste: 'tests/ok.test.mjs', comando: CMD('tests/ok.test.mjs') });
  assert.equal(r.ok, false);
  assert.match(r.motivo, /passou na base/);
  assert.equal(worktreesDe(repo), 1, 'o worktree da prova some no fim');
});

test('A3: teste que falha na base (bug de verdade) prova; depois do fix o hub confere que passa', () => {
  const { repo, base } = repoComBug();
  const wt = pastaDoDev();
  const r = provarReproducao({ repo, base, wt, teste: 'tests/soma.test.mjs', comando: CMD('tests/soma.test.mjs') });
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.match(r.saida, /soma\.test\.mjs/, 'a saída do hub cita o teste');
  assert.equal(worktreesDe(repo), 1);
  assert.equal(existsSync(join(repo, 'tests', 'soma.test.mjs')), false, 'a prova não suja o repositório');
  // Sem a correção, provarCorrecao reprova; com ela, aprova.
  assert.equal(provarCorrecao({ wt, teste: 'tests/soma.test.mjs', comando: CMD('tests/soma.test.mjs') }).ok, false);
  escrever(wt, 'src/soma.mjs', FIX);
  const c = provarCorrecao({ wt, teste: 'tests/soma.test.mjs', comando: CMD('tests/soma.test.mjs') });
  assert.equal(c.ok, true, c.saida);
});

test('prova só copia o arquivo de teste: o código do dev (a correção) não vale na base', () => {
  const { repo, base } = repoComBug();
  const wt = pastaDoDev({ codigo: FIX }); // o dev já mexeu no código: na base o bug continua lá
  const r = provarReproducao({ repo, base, wt, teste: 'tests/soma.test.mjs', comando: CMD('tests/soma.test.mjs') });
  assert.equal(r.ok, true, JSON.stringify(r));
});

test('G2/G3: o hub só roda node --test <o arquivo copiado>; comando livre, flag, caminho que escapa e teste que não existe são recusados', () => {
  const { repo, base } = repoComBug();
  const wt = pastaDoDev();
  const pr = (teste, comando, extra = {}) => provarReproducao({ repo, base, wt, teste, comando, ...extra });
  const T = 'tests/soma.test.mjs';
  // comando livre ou com algo a mais
  for (const ruim of [`${CMD(T)}; echo oi`, `${CMD(T)} && curl x`, `${CMD(T)} | cat`, `${CMD(T)} > x.txt`, `${CMD(T)} extra.test.mjs`, `${CMD(T)} --import ./x.mjs`,
    `node --import ./x.mjs --test ${T}`, `node -r ./x.cjs --test ${T}`, `node --require ./x.cjs --test ${T}`, `node -e "1" ${T}`, `node --eval 1 --test ${T}`, `node --loader ./l.mjs --test ${T}`,
    `FOO=1 ${CMD(T)}`, `NODE_OPTIONS=--import=./x.mjs ${CMD(T)}`, `npm test -- ${T}`, 'node --test tests/outro.test.mjs', 'node tests/soma.test.mjs', '']) {
    const r = pr(T, ruim);
    assert.equal(r.ok, false, ruim);
    assert.match(r.motivo, /exatamente "node --test tests\/soma\.test\.mjs"/, ruim);
  }
  // o arquivo executado é o copiado: caminho fora do projeto ou com opção não passa, nem pelo comando nem pelo teste
  for (const fora of ['C:/fora/x.test.mjs', '/etc/x.test.mjs', '../tests/x.test.mjs', 'tests/../../x.test.mjs', '--import=x.mjs', '-x.test.mjs', 'tests/*.test.mjs', 'tests/a b.test.mjs', 'tests/a;b.test.mjs', '']) {
    const r = pr(fora, `node --test ${fora}`);
    assert.equal(r.ok, false, fora);
    assert.match(r.motivo, /inválido/, fora);
    assert.equal(caminhoDoTeste(fora), null, fora);
  }
  assert.match(pr('tests/nao-existe.test.mjs', CMD('tests/nao-existe.test.mjs')).motivo, /não existe/);
  assert.equal(caminhoDoTeste('a\\b\\x.test.mjs'), 'a/b/x.test.mjs');
  assert.equal(caminhoDoTeste('./tests/x.test.mjs'), 'tests/x.test.mjs');
  // mesmo arquivo no comando, na cópia e na prova: a forma normalizada serve (./ e barra invertida)
  assert.equal(pr(T, 'node --test ./tests/soma.test.mjs').ok, true);
  assert.equal(comandoValido('npm test -- tests/a.test.mjs', 'tests/a.test.mjs').ok, false);
  assert.equal(comandoValido(CMD('tests/a.test.mjs'), 'tests/a.test.mjs').ok, true);
  assert.equal(worktreesDe(repo), 1);
});

test('G2: arquivo que não é node só roda com o verify.isolado do team, trocando {arquivos}; sem ele, recusa', () => {
  assert.match(comandoDaReproducao('tests/test_x.py', '').erro, /não roda comando livre/);
  assert.match(comandoDaReproducao('tests/test_x.py', 'pytest {arquivos} && rm -rf x').erro, /não roda comando livre/);
  assert.match(comandoDaReproducao('tests/test_x.py', 'pytest').erro, /não roda comando livre/);
  const c = comandoDaReproducao('tests/test_x.py', 'pytest -q {arquivos}');
  assert.deepEqual(c.argv, ['pytest', '-q', 'tests/test_x.py']);
  assert.equal(c.texto, 'pytest -q tests/test_x.py');
  assert.equal(c.node, false);
  assert.equal(comandoValido('pytest -q tests/test_x.py', 'tests/test_x.py', 'pytest -q {arquivos}').ok, true);
  assert.equal(comandoValido('pytest tests/test_x.py', 'tests/test_x.py', 'pytest -q {arquivos}').ok, false);
  const n = comandoDaReproducao('tests/a.test.mjs', 'pytest {arquivos}');
  assert.equal(n.node, true, 'arquivo .mjs sempre é node --test');
  assert.deepEqual(n.argv.slice(1), ['--test', '--test-reporter=tap', 'tests/a.test.mjs']);
});

test('G2: o hub roda sem shell e sem as variáveis que mudam o node (NODE_OPTIONS)', () => {
  const { repo, base } = repoComBug();
  const wt = pastaDoDev();
  const antes = process.env.NODE_OPTIONS;
  // NODE_OPTIONS que carregaria um módulo inexistente derrubaria o node: o hub o tira do ambiente do teste
  process.env.NODE_OPTIONS = '--import file:///nao/existe/hook.mjs';
  try {
    assert.equal(provarReproducao({ repo, base, wt, teste: 'tests/soma.test.mjs', comando: CMD('tests/soma.test.mjs') }).ok, true);
  } finally { if (antes === undefined) delete process.env.NODE_OPTIONS; else process.env.NODE_OPTIONS = antes; }
});

const TESTE_SEM_HELPER = "import { test } from 'node:test';\nimport { ajuda } from '../src/ajuda-que-nao-existe.mjs';\ntest('usa o helper', () => ajuda());\n";
const TESTE_SINTAXE = "import { test } from 'node:test';\ntest('quebrado', ( => {});\n";
const TESTE_SAI_COM_ERRO = "import { test } from 'node:test';\nprocess.exit(1);\ntest('nunca roda', () => {});\n";
const TESTE_REQUIRE = "import { test } from 'node:test';\nimport { createRequire } from 'node:module';\nconst r = createRequire(import.meta.url);\ntest('req', () => r('./nao-existe.cjs'));\n";

test('G1: teste que nem carrega (helper ausente na base, sintaxe, require) ou que sai sem rodar caso não prova o bug', () => {
  const { repo, base } = repoComBug();
  for (const [nome, conteudo, esperado] of [['sem-helper', TESTE_SEM_HELPER, /nem carrega/], ['sintaxe', TESTE_SINTAXE, /nem carrega/], ['require', TESTE_REQUIRE, /nem carrega/], ['sai', TESTE_SAI_COM_ERRO, /nenhum caso/]]) {
    const arq = `tests/${nome}.test.mjs`;
    const wt = pastaDoDev({ teste: arq, conteudo });
    // o helper existe na pasta do dev (só ele o tem): na base não
    escrever(wt, 'src/ajuda-que-nao-existe.mjs', 'export const ajuda = () => { throw new Error("x"); };\n');
    const r = provarReproducao({ repo, base, wt, teste: arq, comando: CMD(arq) });
    assert.equal(r.ok, false, nome);
    assert.match(r.motivo, esperado, nome);
  }
  assert.equal(worktreesDe(repo), 1);
});

test('G1: um caso que de fato falha na base continua valendo (o relatório TAP tem caso falhando)', () => {
  const { repo, base } = repoComBug();
  const r = provarReproducao({ repo, base, wt: pastaDoDev(), teste: 'tests/soma.test.mjs', comando: CMD('tests/soma.test.mjs') });
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.match(r.saida, /not ok 1 - soma soma/);
  assert.match(r.saida, /# fail 1/);
});

test('G4: teste instável não prova nada: falha na 1ª e passa na 2ª na base, ou o contrário na correção', () => {
  const { repo, base } = repoComBug();
  const FALHA_NA_1A = "import { test } from 'node:test';\nimport assert from 'node:assert/strict';\nimport { existsSync, writeFileSync } from 'node:fs';\ntest('instavel', () => { if (!existsSync('.visto')) { writeFileSync('.visto', '1'); assert.fail('só na 1a vez'); } });\n";
  const wt = pastaDoDev({ teste: 'tests/flaky.test.mjs', conteudo: FALHA_NA_1A });
  const r = provarReproducao({ repo, base, wt, teste: 'tests/flaky.test.mjs', comando: CMD('tests/flaky.test.mjs') });
  assert.equal(r.ok, false);
  assert.match(r.motivo, /2ª rodada/);
  const PASSA_NA_1A = "import { test } from 'node:test';\nimport assert from 'node:assert/strict';\nimport { existsSync, writeFileSync } from 'node:fs';\ntest('instavel', () => { if (existsSync('.visto')) assert.fail('só na 2a vez'); writeFileSync('.visto', '1'); });\n";
  const dev = pastaDoDev({ teste: 'tests/flaky2.test.mjs', conteudo: PASSA_NA_1A });
  const c = provarCorrecao({ wt: dev, teste: 'tests/flaky2.test.mjs', comando: CMD('tests/flaky2.test.mjs') });
  assert.equal(c.ok, false);
  assert.match(c.motivo, /2ª rodada/);
  // Math.random: com p = 0,5 a chance de passar 2x seguidas é baixa, mas o contrato é as duas rodadas; o determinístico passa
  assert.equal(provarCorrecao({ wt: pastaDoDev({ codigo: FIX }), teste: 'tests/soma.test.mjs', comando: CMD('tests/soma.test.mjs') }).ok, true);
});

test('soDocs: lista o que não é docs/**, *.md nem imagem', () => {
  const { repo, base } = repoComBug();
  git(repo, 'checkout', '-q', '-b', 'topico');
  escrever(repo, 'docs/guia.txt', 'x'); escrever(repo, 'README.md', '# x'); escrever(repo, 'img/logo.PNG', 'png'); escrever(repo, 'src/x.js', 'x'); escrever(repo, 'tests/a.test.mjs', 'x');
  git(repo, 'add', '.'); git(repo, 'commit', '-q', '-m', 'mudancas');
  assert.deepEqual(soDocs(repo, base).sort(), ['src/x.js', 'tests/a.test.mjs']);
});

test('canal: reportar_reproducao só existe para o dev de demanda bug, e só aceita comando que roda o teste', () => {
  const raiz = mkdtempSync(join(tmpdir(), 'agy-canal-bug-'));
  const runDir = join(raiz, 'specs', 'x', 'runs', 'reproduzir-1', 'dev-1');
  mkdirSync(runDir, { recursive: true });
  const ctx = { runDir, papel: 'dev', cwd: raiz, token: 't' };
  // sem pipeline.json: não é bug
  assert.equal(ferramentasDoPapel('dev', ctx).some((f) => f.name === 'reportar_reproducao'), false);
  assert.equal(chamarFerramenta(ctx, 'reportar_reproducao', { teste: 'tests/a.test.mjs', comando: 'node --test tests/a.test.mjs' }).ok, false);
  writeFileSync(join(raiz, 'specs', 'x', 'pipeline.json'), JSON.stringify({ adw: 'bug-sem-tela' }));
  assert.equal(adwDoRun(runDir), 'bug-sem-tela');
  assert.equal(ferramentasDoPapel('dev', ctx).some((f) => f.name === 'reportar_reproducao'), true);
  assert.equal(ferramentasDoPapel('reviewer', { ...ctx, papel: 'reviewer' }).some((f) => f.name === 'reportar_reproducao'), false);
  assert.equal(chamarFerramenta({ ...ctx, papel: 'reviewer' }, 'reportar_reproducao', { teste: 'a', comando: 'b' }).ok, false);
  const ruim = chamarFerramenta(ctx, 'reportar_reproducao', { teste: 'tests/a.test.mjs', comando: 'node --test tests/a.test.mjs; rm -rf x' });
  assert.equal(ruim.ok, false);
  assert.match(ruim.texto, /recusada/);
  assert.equal(existsSync(join(runDir, 'reproducao.json')), false);
  assert.equal(chamarFerramenta(ctx, 'reportar_reproducao', { teste: 'tests/a.test.mjs' }).ok, false);
  const bom = chamarFerramenta(ctx, 'reportar_reproducao', { teste: 'tests\\a.test.mjs', comando: 'node --test tests/a.test.mjs' });
  assert.equal(bom.ok, true, bom.texto);
  const rep = lerJson(join(runDir, 'reproducao.json'));
  assert.equal(rep.teste, 'tests/a.test.mjs');
  assert.equal(rep.comando, 'node --test tests/a.test.mjs');
  // feature: não existe
  writeFileSync(join(raiz, 'specs', 'x', 'pipeline.json'), JSON.stringify({ adw: 'feature' }));
  assert.equal(ferramentasDoPapel('dev', ctx).some((f) => f.name === 'reportar_reproducao'), false);
});

// ---------------------------------------------------------------- estágios, com o agente falso
const SPEC_BUG = '# SPEC\n\nBug: soma subtrai em vez de somar (src/soma.mjs).\n';
const TESTE = { arquivo: 'tests/soma.test.mjs', conteudo: TESTE_QUE_FALHA, comando: CMD('tests/soma.test.mjs') };
const SO_PASSA = { arquivo: 'tests/ok.test.mjs', conteudo: TESTE_QUE_PASSA, comando: CMD('tests/ok.test.mjs') };

/** Projeto com o bug na base `dev`; demanda `bug1` ainda sem init. */
function projetoDeBug(cenario, { adw = 'bug', time = {} } = {}) {
  const t = projetoHub({ cenario, time, spec: SPEC_BUG, slug: 'bug1', adw, iniciar: false });
  escrever(t.repo, 'src/soma.mjs', BUG);
  git(t.repo, 'add', 'src'); git(t.repo, 'commit', '-q', '-m', 'bug na base'); git(t.repo, 'branch', '-f', 'dev', 'main');
  const i = t.hub('init', 'bug1', '--adw', adw);
  assert.equal(i.ok, true, JSON.stringify(i));
  t.integ = i.integracao;
  return t;
}

test('A3 e A4 na esteira: reproduzir prova, o fix que passa avança, o fix que não passa reprova o build', { timeout: 600000 }, () => {
  const t = projetoDeBug({ reproduzir: [TESTE], corrigir: [{ arquivo: 'src/soma.mjs', conteudo: BUG }, { arquivo: 'src/soma.mjs', conteudo: FIX }] });
  assert.deepEqual(t.p().estagios, ['reproduzir', 'build', 'review', 'e2e', 'aprovar']);
  assert.equal(t.p().estagio, 'reproduzir');
  const inicial = t.p().commit_inicial;
  const r = t.hub('stage', 'bug1');
  assert.equal(r.resultado, 'pass', JSON.stringify(r));
  const p1 = t.p();
  assert.equal(p1.estagio, 'build');
  assert.equal(p1.reproducao.teste, 'tests/soma.test.mjs');
  assert.notEqual(p1.commit_inicial, inicial, 'o teste entra no commit inicial: "jogar fora" não o perde');
  assert.ok(existsSync(join(t.integ, 'tests', 'soma.test.mjs')), 'o teste está na integração');
  assert.match(readFileSync(join(t.run('reproduzir-1', 'dev-1', 'prova', 'reproducao-base.log')), 'utf8'), /ok: true/);
  assert.equal(t.eventos().some((e) => e.tipo === 'reproducao' && e.ok === true), true);

  // A4: o dev "corrige" sem mudar o comportamento (BUG de novo): o teste continua falhando → build fail, com a saída do hub no gap
  const b1 = t.hub('stage', 'bug1');
  assert.equal(b1.resultado, 'fail', JSON.stringify(b1));
  assert.match(JSON.stringify(b1.gaps), /ainda falha depois da correção/);
  assert.match(JSON.stringify(b1.gaps), /soma\.test\.mjs/);
  assert.equal(t.p().estagio, 'build');
  assert.equal(t.p().tentativa_build, 2);

  // Segunda tentativa: o fix de verdade; o hub roda o MESMO teste na integração
  const b2 = t.hub('stage', 'bug1');
  assert.equal(b2.resultado, 'pass', JSON.stringify(b2));
  assert.equal(t.p().estagio, 'review');
  assert.match(readFileSync(join(t.run(b2.run, 'integracao', 'reproducao-corrigido.log')), 'utf8'), /ok: true/);

  // O reviewer de bug recebe a pergunta da causa
  const rv = t.hub('stage', 'bug1');
  assert.equal(rv.resultado, 'pass', JSON.stringify(rv));
  assert.match(readFileSync(t.run(rv.run, 'reviewer', 'prompt.md'), 'utf8'), /a causa foi corrigida ou só o sintoma\?/);
  assert.equal(t.p().estagio, 'e2e');
});

test('o build de bug barra o teste de reprodução alterado ou removido depois da prova', { timeout: 600000 }, () => {
  const t = projetoDeBug({ reproduzir: [TESTE], corrigir: [{ arquivo: 'tests/soma.test.mjs', conteudo: TESTE_QUE_PASSA }] });
  assert.equal(t.hub('stage', 'bug1').resultado, 'pass');
  const b = t.hub('stage', 'bug1');
  assert.equal(b.resultado, 'fail', JSON.stringify(b));
  assert.match(JSON.stringify(b.gaps), /alterado depois da prova do hub/);
});

test('bug-sem-tela não passa pelo e2e; bug sem prova de reprodução do hub não vai ao build', { timeout: 600000 }, () => {
  const t = projetoDeBug({ reproduzir: [SO_PASSA] }, { adw: 'bug-sem-tela' });
  assert.deepEqual(t.p().estagios, ['reproduzir', 'build', 'review', 'aprovar']);
  const r = t.hub('stage', 'bug1');
  assert.equal(r.resultado, 'fail', JSON.stringify(r));
  assert.match(r.motivo, /passou na base/);
  const p = t.p();
  assert.equal(p.estagio, 'reproduzir', 'continua na reprodução');
  assert.equal(p.estado, 'rodando');
  assert.equal(p.tentativa_build, 1, 'não gasta tentativa de build');
  assert.equal(p.reproducao, undefined);
  assert.match(JSON.stringify(p.gaps_reproducao), /passou na base/);
});

test('A6: sem reprodução provada em 3 tentativas, bloqueia com "não consegui reproduzir"', { timeout: 900000 }, () => {
  const t = projetoDeBug({ reproduzir: [SO_PASSA] });
  assert.equal(t.hub('stage', 'bug1').resultado, 'fail');
  assert.equal(t.p().estado, 'rodando');
  // a 2ª tentativa recebe o motivo da 1ª no prompt
  assert.equal(t.hub('stage', 'bug1').resultado, 'fail');
  assert.match(readFileSync(t.run('reproduzir-1b', 'dev-1', 'prompt.md'), 'utf8'), /passou na base/);
  const r = t.hub('stage', 'bug1');
  assert.equal(r.resultado, 'erro', JSON.stringify(r));
  const p = t.p();
  assert.equal(p.estado, 'bloqueado');
  assert.match(p.motivo, /não consegui reproduzir/);
  assert.equal(p.bloqueio_tipo, 'agente');
  assert.equal(p.estagio, 'reproduzir');
  assert.equal(p.tentativa_build, 1);
  assert.doesNotMatch(p.motivo, /infraestrutura/);
});

test('dev que não chama reportar_reproducao não prova nada', { timeout: 600000 }, () => {
  const t = projetoDeBug({ reproduzir: [{ ...TESTE, sem_chamar: true }] });
  const r = t.hub('stage', 'bug1');
  assert.equal(r.resultado, 'fail', JSON.stringify(r));
  assert.match(r.motivo, /reportar_reproducao/);
});

function projetoDocs(cenario) {
  const t = projetoHub({ cenario: { dev_em_docs: true, ...cenario }, slug: 'doc1', spec: '# SPEC\n\nAtualizar o guia.\n', adw: 'docs', iniciar: false });
  escrever(t.repo, 'src/x.js', 'export const x = 1;\n');
  git(t.repo, 'add', 'src'); git(t.repo, 'commit', '-q', '-m', 'codigo'); git(t.repo, 'branch', '-f', 'dev', 'main');
  assert.equal(t.hub('init', 'doc1', '--adw', 'docs').ok, true);
  return t;
}

test('A5: demanda docs que mexe em src/ reprova no build com o gap da regra; docs puro passa e não tem e2e', { timeout: 600000 }, () => {
  const ruim = projetoDocs({ corrigir: [{ arquivo: 'src/x.js', conteudo: 'export const x = 2;\n' }] });
  const r = ruim.hub('stage', 'doc1');
  assert.equal(r.resultado, 'fail', JSON.stringify(r));
  assert.equal(r.gaps[0].dono, '*');
  assert.match(r.gaps[0].descricao, /demanda docs mudou arquivo fora de docs\/, \*\.md ou imagem: .*src\/x\.js/);
  assert.equal(ruim.p().estagio, 'build');

  const boa = projetoDocs({});
  const b = boa.hub('stage', 'doc1');
  assert.equal(b.resultado, 'pass', JSON.stringify(b));
  assert.deepEqual(boa.p().estagios, ['build', 'review', 'aprovar']);
  assert.equal(boa.p().estagio, 'review');
  assert.equal(boa.eventos().some((e) => e.estagio === 'e2e'), false);
  assert.equal(lerJsonl(join(boa.repo, '.agy-sdlc', 'eventos.jsonl')).filter((e) => e.tipo === 'estagio').length, 1);
});

test('K4: a prova do hub marca V-REPRODUZ e V-CORRIGIDO no plano, quando ele os tiver; sem prova não marca', () => {
  const { repo, base } = repoComBug();
  const item = (id, texto) => `<li data-id="${id}" data-tipo="validacao" data-por="reproduz"><code class="status">[]</code><span class="evid" data-run=""></span>${texto}</li>`;
  escrever(repo, 'docs/planos/bug1/plano.html', `<html><body data-slug="bug1"><div class="phase" data-fase="1"><ul>${item('V-REPRODUZ', 'o teste falha na base')}${item('V-CORRIGIDO', 'o teste passa na correção')}</ul></div></body></html>`);
  const status = (id) => new RegExp(`data-id="${id}"[^>]*><code class="status">([^<]*)</code><span class="evid"[^>]*>([^<]*)</span>`).exec(readFileSync(join(repo, 'docs', 'planos', 'bug1', 'plano.html'), 'utf8')).slice(1);
  const wt = pastaDoDev({ teste: 'tests/ok.test.mjs', conteudo: TESTE_QUE_PASSA });
  provarReproducao({ repo, base, wt, teste: 'tests/ok.test.mjs', comando: CMD('tests/ok.test.mjs'), marca: { repo, slug: 'bug1', run: 'reproduzir-1' } });
  assert.deepEqual(status('V-REPRODUZ'), ['[]', ''], 'teste que passou na base não marca');
  const dev = pastaDoDev();
  assert.equal(provarReproducao({ repo, base, wt: dev, teste: 'tests/soma.test.mjs', comando: CMD('tests/soma.test.mjs'), marca: { repo, slug: 'bug1', run: 'reproduzir-1' } }).ok, true);
  const [st, ev] = status('V-REPRODUZ');
  assert.equal(st, '[x]');
  assert.match(ev, /soma\.test\.mjs/);
  assert.equal(provarCorrecao({ wt: dev, teste: 'tests/soma.test.mjs', comando: CMD('tests/soma.test.mjs'), marca: { repo, slug: 'bug1', run: 'build-1' } }).ok, false);
  assert.deepEqual(status('V-CORRIGIDO'), ['[]', ''], 'correção que não passa não marca');
  escrever(dev, 'src/soma.mjs', FIX);
  assert.equal(provarCorrecao({ wt: dev, teste: 'tests/soma.test.mjs', comando: CMD('tests/soma.test.mjs'), marca: { repo, slug: 'bug1', run: 'build-1' } }).ok, true);
  assert.equal(status('V-CORRIGIDO')[0], '[x]');
  assert.equal(lerJsonl(join(repo, '.agy-sdlc', 'eventos.jsonl')).filter((e) => e.tipo === 'marca' && e.por === 'hub').length, 2);
  // sem o item no plano ou sem plano: segue sem erro
  assert.equal(provarCorrecao({ wt: dev, teste: 'tests/soma.test.mjs', comando: CMD('tests/soma.test.mjs'), marca: { repo, slug: 'outro', run: 'x' } }).ok, true);
});

function projetoDeBugComPlano(cenario) {
  const t = projetoHub({ cenario, slug: 'bug1', adw: 'bug', iniciar: false });
  escrever(t.repo, 'src/soma.mjs', BUG);
  const item = (id) => `<li data-id="${id}" data-tipo="validacao" data-por="reproduz"><code class="status">[]</code> prova do hub <span class="evid" data-run=""></span></li>`;
  const html = readFileSync(join(import.meta.dirname, 'planos', 'curto.html'), 'utf8').replaceAll('curto', 'bug1').replace('data-arquivos="src/pessoas.mjs tests/pessoas.test.mjs"', 'data-arquivos="src/soma.mjs arquivo-dev-1.txt"').replace('</ul>', `${item('V-REPRODUZ')}${item('V-CORRIGIDO')}</ul>`);
  escrever(t.repo, 'docs/planos/bug1/plano.html', html);
  git(t.repo, 'add', '.'); git(t.repo, 'commit', '-q', '-m', 'bug e plano'); git(t.repo, 'branch', '-f', 'dev', 'main');
  assert.equal(t.hub('plano', 'gerar', 'bug1').ok, true);
  const i = t.hub('init', 'bug1', '--adw', 'bug');
  assert.equal(i.ok, true, JSON.stringify(i));
  t.integ = i.integracao;
  t.statusV = (id) => new RegExp(`data-id="${id}"[^>]*><code class="status">([^<]*)</code>`).exec(readFileSync(join(t.repo, 'docs', 'planos', 'bug1', 'plano.html'), 'utf8'))[1];
  return t;
}

test('G9: V-REPRODUZ só é marcado depois de p.reproducao gravado; sem prova nada é marcado; V-CORRIGIDO vem do build', { timeout: 900000 }, () => {
  const sem = projetoDeBugComPlano({ reproduzir: [SO_PASSA] });
  assert.equal(sem.hub('stage', 'bug1').resultado, 'fail');
  assert.equal(sem.statusV('V-REPRODUZ'), '[]');
  assert.equal(sem.eventos().some((e) => e.tipo === 'marca'), false);

  const t = projetoDeBugComPlano({ reproduzir: [TESTE], corrigir: [{ arquivo: 'src/soma.mjs', conteudo: FIX }] });
  const r = t.hub('stage', 'bug1');
  assert.equal(r.resultado, 'pass', JSON.stringify(r));
  assert.equal(t.statusV('V-REPRODUZ'), '[x]');
  assert.equal(t.statusV('V-CORRIGIDO'), '[]', 'a correção ainda não foi provada');
  const p = t.p();
  assert.equal(p.reproducao.teste, 'tests/soma.test.mjs');
  assert.equal(p.reproducao.comando, 'node --test tests/soma.test.mjs');
  assert.ok(p.reproducao.sha);
  assert.equal(t.eventos().filter((e) => e.tipo === 'marca' && e.id === 'V-REPRODUZ').length, 1);
  const b = t.hub('stage', 'bug1');
  assert.equal(b.resultado, 'pass', JSON.stringify(b));
  assert.equal(t.statusV('V-CORRIGIDO'), '[x]');
});

test('G8: docs/ vale só para texto e imagem (sem svg); markdown de agente, skill e regra conta como código', () => {
  const { repo, base } = repoComBug();
  git(repo, 'checkout', '-q', '-b', 'topico');
  const bons = ['docs/guia.md', 'docs/nota.txt', 'docs/img/a.png', 'docs/img/b.JPG', 'docs/img/c.jpeg', 'docs/img/d.gif', 'docs/img/e.webp', 'docs/manual.pdf', 'README.md', 'notas/ideia.md', 'img/logo.png'];
  const codigo = ['docs/diagrama.svg', 'docs/script.js', 'docs/pagina.html', 'docs/dados.json', 'img/logo.svg', 'CLAUDE.md', 'AGENTS.md', 'sub/SKILL.md', 'GEMINI.md', 'docs/CLAUDE.md', 'plugin/agy-plugin/agents/sdlc-dev.md', 'plugin/skills/planf3/SKILL.md', 'plugin/skills/x/referencia.md', 'plugin/hub/rules/regra.md', '.claude/agents/x.md', 'src/x.js'];
  for (const f of [...bons, ...codigo]) escrever(repo, f, 'x');
  git(repo, 'add', '.'); git(repo, 'commit', '-q', '-m', 'mudancas');
  assert.deepEqual(soDocs(repo, base).sort(), [...codigo].sort());
});

test('N2: fixture ou arquivo que o teste lê e a base não tem (ENOENT dentro do caso) não prova o bug', () => {
  const { repo, base } = repoComBug();
  const LE_FIXTURE = "import { test } from 'node:test';\nimport assert from 'node:assert/strict';\nimport { readFileSync } from 'node:fs';\nimport { soma } from '../src/soma.mjs';\ntest('le fixture', () => assert.equal(soma(2, 3), JSON.parse(readFileSync('fixtures/dados.json', 'utf8')).esperado));\n";
  const wt = pastaDoDev({ teste: 'tests/fixture.test.mjs', conteudo: LE_FIXTURE });
  escrever(wt, 'fixtures/dados.json', '{"esperado":5}'); // só a pasta do dev tem a fixture
  const r = provarReproducao({ repo, base, wt, teste: 'tests/fixture.test.mjs', comando: CMD('tests/fixture.test.mjs') });
  assert.equal(r.ok, false);
  assert.match(r.motivo, /nem carrega.*(ENOENT|no such file)/i);
  // com a fixture na base, o mesmo teste falha pelo bug e prova
  escrever(repo, 'fixtures/dados.json', '{"esperado":5}');
  git(repo, 'add', '.'); git(repo, 'commit', '-q', '-m', 'fixture');
  assert.equal(provarReproducao({ repo, base: git(repo, 'rev-parse', 'HEAD'), wt, teste: 'tests/fixture.test.mjs', comando: CMD('tests/fixture.test.mjs') }).ok, true);
});

test('N3: teste todo pulado (sem caso passando) não prova a correção', () => {
  const PULADO = "import { test } from 'node:test';\ntest('pulado', { skip: true }, () => { throw new Error('nunca roda'); });\n";
  const wt = pastaDoDev({ teste: 'tests/pulado.test.mjs', conteudo: PULADO });
  const r = provarCorrecao({ wt, teste: 'tests/pulado.test.mjs', comando: CMD('tests/pulado.test.mjs') });
  assert.equal(r.ok, false);
  assert.match(r.motivo, /nenhum caso passando/);
  const TODO = "import { test } from 'node:test';\ntest('todo', { todo: true }, () => {});\n";
  assert.equal(provarCorrecao({ wt: pastaDoDev({ teste: 'tests/todo.test.mjs', conteudo: TODO }), teste: 'tests/todo.test.mjs', comando: CMD('tests/todo.test.mjs') }).ok, false);
  assert.equal(provarCorrecao({ wt: pastaDoDev({ codigo: FIX }), teste: 'tests/soma.test.mjs', comando: CMD('tests/soma.test.mjs') }).ok, true);
});

test('N4: asserção que cita SyntaxError na mensagem não é erro de carga; erro de carga de verdade continua recusado', () => {
  const { repo, base } = repoComBug();
  const assercao_com_palavra = "import { test } from 'node:test';\nimport assert from 'node:assert/strict';\nimport { soma } from '../src/soma.mjs';\ntest('soma', () => assert.equal(soma(2, 3), 5, 'o resultado veio como SyntaxError: Unexpected token'));\n";
  const wt = pastaDoDev({ teste: 'tests/palavra.test.mjs', conteudo: assercao_com_palavra });
  const r = provarReproducao({ repo, base, wt, teste: 'tests/palavra.test.mjs', comando: CMD('tests/palavra.test.mjs') });
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.match(r.saida, /SyntaxError/);
  const sintaxe = pastaDoDev({ teste: 'tests/sintaxe.test.mjs', conteudo: "import { test } from 'node:test';\ntest('quebrado', ( => {});\n" });
  assert.match(provarReproducao({ repo, base, wt: sintaxe, teste: 'tests/sintaxe.test.mjs', comando: CMD('tests/sintaxe.test.mjs') }).motivo, /nem carrega/);
});

test('N5: .agy-sdlc/segredos/ fica fora do git (gitignore do repo, lista do init e commit do hub)', async () => {
  const raiz = join(import.meta.dirname, '..');
  assert.match(readFileSync(join(raiz, '.gitignore'), 'utf8'), /^\.agy-sdlc\/segredos\/$/m);
  assert.match(readFileSync(join(raiz, 'plugin', 'hub', 'lib', 'gitignore.mjs'), 'utf8'), /'\.agy-sdlc\/segredos\/'/); // a lista do adopt/init vive em gitignore.mjs (W4e)
  const { proibido } = await import('../plugin/hub/lib/git.mjs');
  assert.equal(proibido('.agy-sdlc/segredos/x-tester.txt'), true);
  assert.equal(proibido('src/segredos/x.js'), false);
});

test('N6/P3: .md de agents, commands e hooks é código só em plugin/, na raiz e em .claude/; docs/ é isento', () => {
  const { repo, base } = repoComBug();
  git(repo, 'checkout', '-q', '-b', 'topico');
  const codigo = ['agents/x.md', 'commands/c.md', 'hooks/h.md', 'plugin/p/commands/c.md', 'plugin/hooks/x.md', 'plugin/hub/hooks/leia.md', 'plugin/agy-plugin/agents/sdlc-dev.md', '.claude/agents/x.md', '.claude/commands/y.md'];
  const documento = ['docs/commands/ajuda.md', 'docs/hooks/guia.md', 'docs/agents/visao.md', 'docs/agentes-e-comandos.md', 'notas/hookah.md', 'src/hooks/h.md', 'a/b/agents/x.md'];
  for (const f of [...codigo, ...documento]) escrever(repo, f, 'x');
  git(repo, 'add', '.'); git(repo, 'commit', '-q', '-m', 'mudancas');
  assert.deepEqual(soDocs(repo, base).sort(), [...codigo].sort());
});

test('P4: asserção cuja mensagem cita "no such file" é aceita; o erro ENOENT/ERR_MODULE_NOT_FOUND relatado pelo runner continua recusado', () => {
  const { repo, base } = repoComBug();
  const MSG = "import { test } from 'node:test';\nimport assert from 'node:assert/strict';\nimport { soma } from '../src/soma.mjs';\ntest('soma', () => assert.equal(soma(2, 3), 5, 'esperava 5, não um erro tipo no such file or directory, ENOENT ou Cannot find module'));\n";
  const r = provarReproducao({ repo, base, wt: pastaDoDev({ teste: 'tests/msg.test.mjs', conteudo: MSG }), teste: 'tests/msg.test.mjs', comando: CMD('tests/msg.test.mjs') });
  assert.equal(r.ok, true, JSON.stringify(r));
  const DINAMICO = "import { test } from 'node:test';\ntest('dinamico', async () => { await import('../src/nao-existe-na-base.mjs'); });\n";
  const wt = pastaDoDev({ teste: 'tests/dinamico.test.mjs', conteudo: DINAMICO });
  assert.match(provarReproducao({ repo, base, wt, teste: 'tests/dinamico.test.mjs', comando: CMD('tests/dinamico.test.mjs') }).motivo, /nem carrega.*ERR_MODULE_NOT_FOUND/);
});
