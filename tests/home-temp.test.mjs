// Os testes não leem o ambiente de quem roda: na VPS, o login exporta AGY_SDLC_PROJETOS e o vigia via os projetos reais.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const AQUI = dirname(fileURLToPath(import.meta.url));

test('home-temp: ignora AGY_SDLC_PROJETOS e AGY_SDLC_HOME de quem roda; o registro começa vazio', () => {
  const raiz = mkdtempSync(join(tmpdir(), 'agy-projetos-reais-'));
  mkdirSync(join(raiz, 'loja', '.agy-sdlc'), { recursive: true });
  writeFileSync(join(raiz, 'loja', '.agy-sdlc', 'team.json'), '{}');
  const homeReal = mkdtempSync(join(tmpdir(), 'agy-home-real-'));
  writeFileSync(join(homeReal, 'projetos.json'), JSON.stringify({ real: raiz }));
  const codigo = `import ${JSON.stringify(pathToFileURL(join(AQUI, 'home-temp.mjs')).href)};
const { listarProjetos } = await import(${JSON.stringify(pathToFileURL(join(AQUI, '..', 'plugin', 'hub', 'lib', 'projetos.mjs')).href)});
process.stdout.write(JSON.stringify({ projetos: process.env.AGY_SDLC_PROJETOS ?? null, home: process.env.AGY_SDLC_HOME, lista: listarProjetos() }));`;
  const r = JSON.parse(execFileSync(process.execPath, ['--input-type=module', '-e', codigo], { encoding: 'utf8', windowsHide: true, env: { ...process.env, AGY_SDLC_PROJETOS: raiz, AGY_SDLC_HOME: homeReal } }));
  assert.equal(r.projetos, null, 'AGY_SDLC_PROJETOS limpo');
  assert.notEqual(r.home, homeReal, 'AGY_SDLC_HOME próprio do teste');
  assert.deepEqual(r.lista, {}, 'nenhum projeto de quem roda');
});
