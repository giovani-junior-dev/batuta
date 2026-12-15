// F30: o adopt acrescenta markdown (docs/, intent/, VISION.md) que pode quebrar o lint ou os testes do projeto: só avisa, com o ignore de cada ferramenta.
import './home-temp.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ARQUIVOS_DO_BATUTA, avisosDeLint, detectarProjeto } from '../plugin/hub/lib/detectar.mjs';

const HUB = join(dirname(fileURLToPath(import.meta.url)), '..', 'plugin', 'hub', 'agy-hub.mjs');
const git = (cwd, ...a) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...a], { windowsHide: true, cwd, stdio: 'ignore' });

function projeto(pkg, extras = {}) {
  const repo = mkdtempSync(join(tmpdir(), 'agy-lint-'));
  git(repo, 'init', '-q', '-b', 'main');
  writeFileSync(join(repo, 'package.json'), JSON.stringify(pkg));
  for (const [arq, t] of Object.entries(extras)) { mkdirSync(dirname(join(repo, arq)), { recursive: true }); writeFileSync(join(repo, arq), t); }
  git(repo, 'add', '.'); git(repo, 'commit', '-q', '-m', 'init');
  return repo;
}

test('F30: projeto com xo e script test: o aviso cita xo.ignores e o caminho do npm test', () => {
  const repo = projeto({ name: 'slug', type: 'module', scripts: { test: 'xo && ava' }, devDependencies: { xo: '^0.60.0', ava: '^6.0.0' }, xo: { space: true } });
  const det = detectarProjeto(repo);
  const texto = det.avisos.join('\n');
  assert.match(texto, /arquivos do Batuta \(docs\/, intent\/, specs\/, VISION\.md, \.agy-sdlc\/\) podem entrar no lint ou nos testes/);
  assert.match(texto, /xo: "xo": \{ "ignores": \["docs\/\*\*","intent\/\*\*","specs\/\*\*","VISION\.md","\.agy-sdlc\/\*\*"\] \}/);
  assert.match(texto, /npm test roda "xo && ava": .*xo \(package\.json\)/);
  assert.deepEqual(det.lint.ferramentas.map((f) => f.nome), ['xo']);
});

test('F30: eslint e prettier sugerem .eslintignore e .prettierignore; script lint entra com o caminho de cada ferramenta', () => {
  const repo = projeto({ name: 'x', scripts: { lint: 'eslint . && prettier --check .' } }, { '.eslintrc.json': '{}', '.prettierrc': '{}' });
  const { lint } = detectarProjeto(repo);
  assert.deepEqual(lint.ferramentas.map((f) => [f.nome, f.onde]), [['eslint', '.eslintignore'], ['prettier', '.prettierignore']]);
  const texto = lint.avisos.join('\n');
  assert.match(texto, /npm run lint roda "eslint \. && prettier --check \.": .*eslint \(\.eslintignore\), prettier \(\.prettierignore\)/);
});

test('F30: só npm test sem ferramenta conhecida pede para conferir o alvo; sem lint nem teste não avisa', () => {
  const so = avisosDeLint(mkdtempSync(join(tmpdir(), 'agy-lint-')), { scripts: { test: 'node --test' } }, { test: 'node --test' }, {});
  assert.match(so.avisos.join('\n'), /npm test roda "node --test": confira se o comando varre docs\//);
  assert.equal(avisosDeLint(mkdtempSync(join(tmpdir(), 'agy-lint-')), {}, { test: 'echo "Error: no test specified" && exit 1' }, {}), null);
  assert.ok(ARQUIVOS_DO_BATUTA.includes('VISION.md'));
});

test('F30: adopt --simular e adopt real avisam e não alteram o package.json nem criam arquivos de ignore', () => {
  const pkg = { name: 'slug', scripts: { test: 'xo' }, devDependencies: { xo: '^0.60.0' } };
  const repo = projeto(pkg);
  const antes = readFileSync(join(repo, 'package.json'), 'utf8');
  const rodar = (...a) => JSON.parse(execFileSync(process.execPath, [HUB, 'adopt', ...a, '--repo', repo], { windowsHide: true, cwd: repo, encoding: 'utf8', env: { ...process.env, AGY_SDLC_ESTUDIO_AUTO: '0' } }).trim().split('\n').pop());
  const sim = rodar('--simular');
  assert.match(sim.avisos.join('\n'), /podem entrar no lint ou nos testes/);
  assert.equal(sim.lint.ferramentas[0].nome, 'xo');
  const real = rodar();
  assert.match(real.avisos.join('\n'), /xo: "xo": \{ "ignores"/);
  assert.equal(readFileSync(join(repo, 'package.json'), 'utf8'), antes, 'o projeto não é alterado');
  assert.throws(() => readFileSync(join(repo, '.eslintignore')), /ENOENT/);
});
