// E6 / W4f (LB10): projeto existente adotado também recebe o bloco `qualidade` (pasta + cmd do executor de testes detectado), e a
// demanda cujo plano depende do aceite executável não abre sem `qualidade.cmd`: a falta de configuração volta ao orquestrador
// antes do build, em vez de o dev ficar sem como cumprir o plano.
import './home-temp.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { detectarProjeto } from '../plugin/hub/lib/detectar.mjs';
import { faltaQualidadeParaAceite } from '../plugin/hub/lib/aceite.mjs';
import { projetoHub } from './projeto-hub.mjs';

const HUB = join(dirname(fileURLToPath(import.meta.url)), '..', 'plugin', 'hub', 'agy-hub.mjs');
const git = (cwd, ...a) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...a], { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], windowsHide: true }).trim();
const escrever = (repo, rel, texto) => { mkdirSync(dirname(join(repo, rel)), { recursive: true }); writeFileSync(join(repo, rel), texto); };
const NODE_TEST = "import { test } from 'node:test';\nimport assert from 'node:assert/strict';\ntest('soma', () => assert.equal(1 + 1, 2));\n";

/** Repositório git existente (com código). `arquivos`: { caminho: texto }. */
function existente(arquivos) {
  const repo = mkdtempSync(join(tmpdir(), 'agy-qual-'));
  git(repo, 'init', '-q', '-b', 'dev');
  for (const [rel, texto] of Object.entries(arquivos)) escrever(repo, rel, texto);
  git(repo, 'add', '.'); git(repo, 'commit', '-q', '-m', 'init');
  return repo;
}
const adotar = (repo, ...extra) => {
  const r = spawnSync(process.execPath, [HUB, 'adopt', '--base', 'dev', '--repo', repo, ...extra], { cwd: repo, encoding: 'utf8', windowsHide: true, env: { ...process.env, AGY_SDLC_ESTUDIO_AUTO: '0' } });
  return { status: r.status, ...JSON.parse(String(r.stdout).trim().split('\n').pop()) };
};

test('detectar: node:test sem package.json (o caso do LB10) vira `node --test {arquivos}` na pasta padrão tests/aceite', () => {
  const repo = existente({ 'src/soma.js': 'exports.soma = (a, b) => a + b;\n', 'tests/soma.test.js': NODE_TEST });
  const d = detectarProjeto(repo);
  assert.deepEqual(d.sugestao.qualidade, { pasta: 'tests/aceite', cmd: 'node --test {arquivos}' });
  assert.ok(d.evidencias.some((e) => /qualidade/.test(e) && /node:test/.test(e)), JSON.stringify(d.evidencias));
});

test('detectar: jest, vitest e pytest; pasta de aceite que o projeto já tem; go e cargo (sem lista de arquivos) ficam vazios', () => {
  const jest = existente({ 'package.json': JSON.stringify({ devDependencies: { jest: '^29' }, scripts: { test: 'jest' } }), 'src/a.js': 'x', 'tests/a.test.js': 'x' });
  assert.equal(detectarProjeto(jest).sugestao.qualidade.cmd, 'npx jest {arquivos}');
  const vitest = existente({ 'package.json': JSON.stringify({ devDependencies: { vitest: '^1' } }), 'src/a.ts': 'x' });
  assert.equal(detectarProjeto(vitest).sugestao.qualidade.cmd, 'npx vitest run {arquivos}');
  const py = existente({ 'pytest.ini': '[pytest]\n', 'app/a.py': 'x', 'tests/test_a.py': 'def test_a():\n    assert True\n' });
  assert.equal(detectarProjeto(py).sugestao.qualidade.cmd, 'python -m pytest -q {arquivos}');
  const pasta = existente({ 'src/a.js': 'x', 'tests/acceptance/.gitkeep': '', 'tests/a.test.js': NODE_TEST });
  assert.equal(detectarProjeto(pasta).sugestao.qualidade.pasta, 'tests/acceptance');
  const go = existente({ 'go.mod': 'module x\n', 'a.go': 'package x\n' });
  assert.equal(detectarProjeto(go).sugestao.qualidade.cmd, '', 'go test ./... não recebe lista de arquivos');
});

test('adopt de projeto existente com node:test grava qualidade.cmd; sem executor de testes deixa vazio e lista em `falta`', () => {
  const com = existente({ 'src/soma.js': 'x', 'tests/soma.test.js': NODE_TEST });
  const a = adotar(com);
  assert.equal(a.status, 0, JSON.stringify(a));
  const team = JSON.parse(readFileSync(join(com, '.agy-sdlc', 'team.json'), 'utf8'));
  assert.deepEqual(team.qualidade, { pasta: 'tests/aceite', cmd: 'node --test {arquivos}' });
  assert.ok(!a.falta.includes('qualidade.cmd (aceite executável)'), JSON.stringify(a.falta));

  const sem = existente({ 'src/soma.js': 'x' });
  const b = adotar(sem);
  const t2 = JSON.parse(readFileSync(join(sem, '.agy-sdlc', 'team.json'), 'utf8'));
  assert.deepEqual(t2.qualidade, { pasta: 'tests/aceite', cmd: '' });
  assert.ok(b.falta.includes('qualidade.cmd (aceite executável)'), JSON.stringify(b.falta));
});

test('adopt com team.json já existente sem `qualidade`: acrescenta só o bloco que falta, sem tocar no resto', () => {
  const repo = existente({ 'src/soma.js': 'x', 'tests/soma.test.js': NODE_TEST, '.agy-sdlc/team.json': JSON.stringify({ pr_base: 'dev', verify: { cmd: 'npm test' }, max_paralelo: 2 }) });
  const a = adotar(repo);
  assert.equal(a.status, 0, JSON.stringify(a));
  const team = JSON.parse(readFileSync(join(repo, '.agy-sdlc', 'team.json'), 'utf8'));
  assert.equal(team.max_paralelo, 2);
  assert.equal(team.verify.cmd, 'npm test');
  assert.equal(team.qualidade.cmd, 'node --test {arquivos}');
  assert.equal(a.qualidade_acrescentada, true);
  const segunda = adotar(repo);
  assert.equal(segunda.qualidade_acrescentada, undefined, 'não mexe de novo');
});

// ---------------------------------------------------------------- init recusa antes do build
const EV = '<span class="evid" data-run=""></span>';
const li = (id, tipo, extra, texto) => `<li data-id="${id}" data-tipo="${tipo}"${extra}><code class="status">[ ]</code> ${texto} ${EV}</li>`;
const plano = (prova) => `<!doctype html>
<html lang="pt-BR"><body data-slug="todo" data-intent="intent/todo.md">
<h1>Soma</h1>
<section id="objetivo">Somar.</section><section id="contrato">C</section><section id="comportamento">B</section><section id="nao-fazer">N</section>
<div class="phase" data-fase="1" data-status="approved"><ul>
${li('T1', 'tarefa', ' data-dono="dev-1" data-arquivos="src/soma.js"', 'Soma')}
${li('A1', 'aceite', ` data-prova="${prova}"`, 'soma de 2 e 3 dá 5')}
</ul></div>
</body></html>
`;
const comPlano = (prova, time) => {
  const t = projetoHub({ iniciar: false, time, intent: '# Intent\nTipo: feature\n\nStatus: approved\n' });
  mkdirSync(join(t.repo, 'docs', 'planos', 'todo'), { recursive: true });
  writeFileSync(join(t.repo, 'docs', 'planos', 'todo', 'plano.html'), plano(prova));
  assert.equal(t.hub('plano', 'gerar', 'todo').ok, true);
  return t;
};

test('faltaQualidadeParaAceite: só quando feature/enxame tem aceite com prova "teste" e o team.json não tem qualidade.cmd', () => {
  const fases = (prova) => ({ tipoDemanda: 'feature', fases: [{ n: 1, itens: [{ tipo: 'aceite', id: 'A1', prova }] }] });
  assert.match(faltaQualidadeParaAceite(fases('teste'), 'feature', {}), /qualidade\.cmd/);
  assert.match(faltaQualidadeParaAceite(fases('teste'), 'feature', { qualidade: { pasta: 'tests/aceite', cmd: '' } }), /A1/);
  assert.equal(faltaQualidadeParaAceite(fases('teste'), 'feature', { qualidade: { pasta: 'tests/aceite', cmd: 'node --test {arquivos}' } }), null);
  assert.equal(faltaQualidadeParaAceite(fases('tela'), 'feature', {}), null, 'só prova de tela: não depende do aceite executável');
  assert.equal(faltaQualidadeParaAceite(fases('teste'), 'hotfix', {}), null, 'hotfix não tem o estágio aceite');
  assert.equal(faltaQualidadeParaAceite(null, 'feature', {}), null);
});

test('init de feature com stories de prova "teste" e sem qualidade.cmd recusa antes do build, com o motivo, e não abre a demanda', { timeout: 170000 }, () => {
  const t = comPlano('teste', {});
  const i = t.hub('init', 'todo');
  assert.equal(i.ok, false, JSON.stringify(i));
  assert.match(i.erro, /qualidade\.cmd/);
  assert.match(i.erro, /A1/);
  assert.match(i.erro, /node --test \{arquivos\}/, 'dá o exemplo do comando');
  assert.equal(existsSync(join(t.repo, 'specs', 'todo', 'pipeline.json')), false, 'nenhuma demanda aberta');
  assert.ok(t.eventos().some((e) => e.tipo === 'config_faltando' && e.slug === 'todo'), 'evento config_faltando');
});

test('init com qualidade.cmd, ou com plano só de prova de tela, abre normalmente', { timeout: 170000 }, () => {
  const ok = comPlano('teste', { qualidade: { pasta: 'tests/aceite', cmd: 'node --test {arquivos}' } });
  const i = ok.hub('init', 'todo');
  assert.equal(i.ok, true, JSON.stringify(i));
  assert.equal(i.estagio, 'aceite');
  const tela = comPlano('tela', {});
  const j = tela.hub('init', 'todo');
  assert.equal(j.ok, true, JSON.stringify(j));
});

// ---------------------------------------------------------------- verify de projeto node:test sem package.json
test('detectar: node:test sem package.json sugere verify.cmd com o glob que casa os testes achados', () => {
  const um = existente({ 'src/soma.js': 'x', 'tests/soma.test.js': NODE_TEST, 'tests/sub/sub.test.js': NODE_TEST });
  const d = detectarProjeto(um);
  assert.deepEqual(d.sugestao.verify, { cmd: 'node --test "tests/**/*.test.js"', timeout_s: 1500 });
  assert.ok(d.evidencias.some((e) => /verify = node --test/.test(e)), JSON.stringify(d.evidencias));
  const dois = existente({ 'src/a.js': 'x', 'tests/a.test.js': NODE_TEST, 'src/b.spec.mjs': NODE_TEST });
  const globs = detectarProjeto(dois).sugestao.verify.cmd.replace(/^node --test /, '').split(' ').sort();
  assert.deepEqual(globs, ['"src/**/*.spec.mjs"', '"tests/**/*.test.js"']);
});

test('detectar: com script de teste no package.json o verify vem dele; sem testes node:test não inventa verify', () => {
  const comScript = existente({ 'package.json': JSON.stringify({ scripts: { test: 'node --test tests/' } }), 'tests/a.test.js': NODE_TEST });
  assert.equal(detectarProjeto(comScript).sugestao.verify.cmd, 'npm test');
  const jest = existente({ 'package.json': JSON.stringify({ devDependencies: { jest: '1' } }), 'tests/a.test.js': "test('x', () => {});\n" });
  assert.equal(detectarProjeto(jest).sugestao.verify, undefined, 'jest sem script test: o verify não é adivinhado');
  const nada = existente({ 'src/a.js': 'x' });
  assert.equal(detectarProjeto(nada).sugestao.verify, undefined);
});

test('adopt do projeto node:test sem package.json grava verify.cmd e não o lista em `falta`', () => {
  const repo = existente({ 'src/soma.js': 'x', 'tests/soma.test.js': NODE_TEST });
  const a = adotar(repo);
  assert.equal(a.status, 0, JSON.stringify(a));
  const team = JSON.parse(readFileSync(join(repo, '.agy-sdlc', 'team.json'), 'utf8'));
  assert.equal(team.verify.cmd, 'node --test "tests/**/*.test.js"');
  assert.ok(!a.falta.includes('verify.cmd'), JSON.stringify(a.falta));
});

test('plano gerar avisa cedo (aviso_config) quando o plano depende do aceite e falta qualidade.cmd', { timeout: 170000 }, () => {
  const t = projetoHub({ iniciar: false, intent: '# Intent\nTipo: feature\n\nStatus: approved\n' });
  mkdirSync(join(t.repo, 'docs', 'planos', 'todo'), { recursive: true });
  writeFileSync(join(t.repo, 'docs', 'planos', 'todo', 'plano.html'), plano('teste'));
  const g = t.hub('plano', 'gerar', 'todo');
  assert.equal(g.ok, true, JSON.stringify(g));
  assert.match(g.aviso_config, /qualidade\.cmd/);
});
