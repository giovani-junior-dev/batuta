// Emenda do dono: navegador visível do tester no desktop (team.json -> e2e.navegador_visivel).
import './home-temp.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { lerTeam } from '../plugin/hub/lib/pipeline.mjs';
import { mcpServer, navegadorSemJanela } from '../plugin/hub/lib/acp.mjs';

const lerRepo = (rel) => readFileSync(new URL(`../${rel}`, import.meta.url), 'utf8');

test('emenda: navegador_visivel só abre janela com tela, e continua --isolated', () => {
  const args = (o) => mcpServer('playwright', o).args;
  assert.equal(args({ visivel: true, plat: 'win32' }).includes('--headless'), false);
  assert.equal(args({ visivel: true, plat: 'win32' }).includes('--isolated'), true);
  assert.equal(args({ visivel: true, plat: 'darwin' }).includes('--headless'), false);
  assert.equal(args({ visivel: false, plat: 'win32' }).includes('--headless'), true);
  assert.equal(args({ visivel: false, plat: 'win32' }).includes('--isolated'), true);
  assert.equal(args({ plat: 'win32' }).includes('--headless'), true, 'padrão: sem janela');
  assert.equal(args({ visivel: true, plat: 'linux', env: {} }).includes('--headless'), true, 'VPS: ignora');
  assert.equal(args({ visivel: true, plat: 'linux', env: { DISPLAY: ':0' } }).includes('--headless'), false);
  assert.equal(args({ visivel: true, plat: 'linux', env: { DISPLAY: ':0' } }).includes('--isolated'), true);
  assert.equal(navegadorSemJanela({ visivel: 'sim', plat: 'win32' }), true, 'só true liga');
  assert.equal(mcpServer('playwright', { visivel: true, plat: 'win32', saida: '/o', origens: ['http://127.0.0.1:1'] }).args.includes('--allowed-origins'), true);
});

test('emenda: team.json e2e.navegador_visivel (padrão false) e o painel Time o grava', async () => {
  const repo = mkdtempSync(join(tmpdir(), 'agy-navvis-'));
  mkdirSync(join(repo, '.agy-sdlc'), { recursive: true });
  assert.equal(lerTeam(repo).e2e.navegador_visivel, false);
  writeFileSync(join(repo, '.agy-sdlc', 'team.json'), JSON.stringify({ e2e: { navegador_visivel: true } }));
  assert.equal(lerTeam(repo).e2e.navegador_visivel, true);
  const { configTime, salvarTime } = await import('../plugin/estudio/server.mjs');
  assert.equal(configTime(repo).navegadorVisivel, true);
  salvarTime(repo, { navegadorVisivel: false });
  assert.equal(lerTeam(repo).e2e.navegador_visivel, false);
  assert.equal(configTime(repo).navegadorVisivel, false);
  salvarTime(repo, { navegadorVisivel: true });
  assert.equal(JSON.parse(readFileSync(join(repo, '.agy-sdlc', 'team.json'), 'utf8')).e2e.navegador_visivel, true);
  salvarTime(repo, { reserva: '' }); // outro campo do painel não mexe nele
  assert.equal(lerTeam(repo).e2e.navegador_visivel, true);
  const html = lerRepo('plugin/estudio/public/index.html');
  assert.match(html, /id="time-navegador-visivel"/);
  assert.match(html, /data-i18n="time\.ajudaNavegadorVisivel"/);
  assert.equal((lerRepo('plugin/estudio/public/i18n.js').match(/'time\.ajudaNavegadorVisivel':/g) || []).length, 3);
});
