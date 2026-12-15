// F19: lixo do e2e na integração (webm, trace, "=22.18") é movido para a pasta do run, nunca apagado.
import './home-temp.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { arquivosDasTarefas, criadosNaRaiz, ehArtefatoDeE2e, guardarArtefatosDeE2e, guardarSobras, naoRastreados } from '../plugin/hub/lib/sobras.mjs';

const git = (cwd, ...a) => execFileSync('git', a, { cwd, encoding: 'utf8', windowsHide: true }).trim();
function integracao() {
  const wt = mkdtempSync(join(tmpdir(), 'agy-f19-'));
  git(wt, 'init', '-q', '-b', 'feat/x'); git(wt, 'config', 'user.email', 't@t'); git(wt, 'config', 'user.name', 't');
  writeFileSync(join(wt, '.gitignore'), 'node_modules/\n');
  writeFileSync(join(wt, 'app.js'), 'a\n');
  git(wt, 'add', '.'); git(wt, 'commit', '-q', '-m', 'init');
  const w = (rel, txt = 'x') => { const f = join(wt, rel); mkdirSync(join(f, '..'), { recursive: true }); writeFileSync(f, txt); };
  w('video-1.webm', 'v'); w('=22.18', 'lixo'); w('test-results/a/trace.zip', 'z'); w('screen.png', 'p'); w('node_modules/x/i.js');
  return { wt, w, runDir: mkdtempSync(join(tmpdir(), 'agy-f19-run-')) };
}

test('F19: reconhece artefato de e2e', () => {
  for (const f of ['v.webm', 'test-results/a/b.png', 'playwright-report/index.html', 'a/trace.zip', 'shot.png']) assert.equal(ehArtefatoDeE2e(f), true, f);
  for (const f of ['src/img/logo.png', '=22.18', 'src/app.js']) assert.equal(ehArtefatoDeE2e(f), false, f);
});

test('F19: artefatos do e2e vão para o run do tester; o resto fica', () => {
  const { wt, runDir } = integracao();
  const r = guardarArtefatosDeE2e(wt, runDir);
  assert.deepEqual(r.movidos.sort(), ['screen.png', 'test-results/a/trace.zip', 'video-1.webm']);
  assert.equal(readFileSync(join(runDir, 'sobras', 'video-1.webm'), 'utf8'), 'v');
  assert.equal(existsSync(join(wt, 'video-1.webm')), false);
  assert.deepEqual(naoRastreados(wt), ['=22.18'], 'o lixo de comando segue até o guardarSobras');
});

test('F19: sobra solta (=22.18) vai para sobras/ sem apagar; rastreado, ignorado e do preparo ficam', () => {
  const { wt, w, runDir } = integracao();
  w('config-preparo.json', 'p');
  writeFileSync(join(wt, 'app.js'), 'mudado\n'); // rastreado e modificado: não é solto
  const r = guardarSobras(wt, ['=22.18', 'app.js', 'node_modules/x/i.js', 'config-preparo.json', '../fora.txt', 'nao-existe.txt'], runDir, { ignorar: (f) => f === 'config-preparo.json' });
  assert.deepEqual(r.movidos, ['=22.18']);
  assert.equal(readFileSync(join(runDir, 'sobras', '=22.18'), 'utf8'), 'lixo');
  assert.equal(readFileSync(join(wt, 'app.js'), 'utf8'), 'mudado\n');
  assert.equal(existsSync(join(wt, 'config-preparo.json')), true);
  assert.equal(existsSync(join(wt, 'node_modules', 'x', 'i.js')), true);
});

test('F19: nome repetido no run não sobrescreve', () => {
  const { wt, w, runDir } = integracao();
  guardarSobras(wt, ['=22.18'], runDir);
  w('=22.18', 'segundo');
  const r = guardarSobras(wt, ['=22.18'], runDir);
  assert.deepEqual(r.movidos, ['=22.18']);
  assert.equal(readFileSync(join(runDir, 'sobras', '=22.18'), 'utf8'), 'lixo');
  assert.equal(readFileSync(join(runDir, 'sobras', '=22.18.2'), 'utf8'), 'segundo');
});

test('F32: arquivo que o e2e criou na raiz (contraste.json) vai para o run; o que já estava, o ignorado e o de tarefa ficam', () => {
  const { wt, w, runDir } = integracao();
  w('antigo.json', 'a'); // já estava solto antes do e2e
  const antes = naoRastreados(wt);
  w('contraste.json', 'c'); w('notas-do-tester.txt', 'n'); w('src/gerado.json', 'sub'); w('tarefa-dev.mjs', 't'); w('node_modules/y/z.js'); // o último é ignorado pelo .gitignore
  const donos = arquivosDasTarefas(['# dev-1\n\nArquivos seus (só estes): tarefa-dev.mjs, src/x.mjs\n'], [{ arquivos: ['outro.mjs'] }]);
  assert.deepEqual(donos, ['tarefa-dev.mjs', 'src/x.mjs', 'outro.mjs']);
  const criados = criadosNaRaiz(antes, naoRastreados(wt), donos);
  assert.deepEqual(criados.sort(), ['contraste.json', 'notas-do-tester.txt'], 'só a raiz, só o novo, nada de tarefa nem ignorado');
  const r = guardarSobras(wt, criados, runDir);
  assert.deepEqual(r.movidos.sort(), ['contraste.json', 'notas-do-tester.txt']);
  assert.equal(readFileSync(join(runDir, 'sobras', 'contraste.json'), 'utf8'), 'c');
  assert.equal(existsSync(join(wt, 'contraste.json')), false);
  assert.equal(existsSync(join(wt, 'antigo.json')), true);
  assert.equal(existsSync(join(wt, 'src', 'gerado.json')), true);
  assert.equal(existsSync(join(wt, 'tarefa-dev.mjs')), true);
});
