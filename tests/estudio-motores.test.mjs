// E4/E2 A1: o Estúdio recebe a lista de motores do servidor (configTime) e grava motor, modelo e teto por motor.
import './home-temp.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const AQUI = dirname(fileURLToPath(import.meta.url));
const PUBLIC = join(AQUI, '..', 'plugin', 'estudio', 'public');
const repoNovo = (team = {}) => {
  const repo = mkdtempSync(join(tmpdir(), 'agy-est-motores-'));
  mkdirSync(join(repo, '.agy-sdlc'), { recursive: true });
  writeFileSync(join(repo, '.agy-sdlc', 'team.json'), JSON.stringify(team));
  return repo;
};
const team = (repo) => JSON.parse(readFileSync(join(repo, '.agy-sdlc', 'team.json'), 'utf8'));

test('A1: configTime traz os quatro motores com nome e marca, os tetos e os padrões de claude e codex', async () => {
  const { configTime } = await import('../plugin/estudio/server.mjs');
  const repo = repoNovo({ limites: { agentes_por_motor: { claude: 2 } } });
  const c = configTime(repo);
  assert.deepEqual(c.motores, ['agy', 'opencode', 'claude', 'codex']);
  assert.deepEqual(Object.keys(c.infoMotores), c.motores);
  assert.equal(c.infoMotores.codex.marca, 'codex');
  assert.deepEqual(c.tetos, { claude: 2 });
  assert.equal(c.padrao.modelos.claude, 'sonnet');
  assert.equal(c.padrao.modelos.codex, 'gpt-6-luna');
  assert.ok(c.niveis.includes('ultra'));
});

test('A1: salvarTime aceita claude e codex por papel e como reserva; recusa motor desconhecido', async () => {
  const { salvarTime, configTime } = await import('../plugin/estudio/server.mjs');
  const repo = repoNovo();
  salvarTime(repo, { reserva: 'codex', porPapel: { dev: { motor: 'claude', modelo: 'opus', esforco: 'high' }, tester: { motor: 'codex', modelo: 'gpt-6-luna', esforco: 'ultra' } } });
  const t = team(repo);
  assert.equal(t.motores.reserva, 'codex');
  assert.equal(t.motores.dev, 'claude'); assert.equal(t.modelos.claude.dev, 'opus');
  assert.equal(t.motores.tester, 'codex'); assert.equal(t.modelos.codex.tester, 'gpt-6-luna');
  assert.deepEqual(t.esforco, { dev: 'high', tester: 'ultra' });
  const c = configTime(repo);
  assert.equal(c.reserva, 'codex');
  assert.deepEqual([c.porPapel.dev.motor, c.porPapel.dev.modelo], ['claude', 'opus']);
  assert.throws(() => salvarTime(repo, { reserva: 'gemini' }), /reserva inválido/);
  assert.throws(() => salvarTime(repo, { porPapel: { dev: { motor: 'xyz' } } }), /inválido/);
});

test('A9/C6: salvarTime grava e remove o teto por motor sem mexer nos outros limites', async () => {
  const { salvarTime } = await import('../plugin/estudio/server.mjs');
  const repo = repoNovo({ limites: { demandas_dia: 3 } });
  salvarTime(repo, { tetos: { claude: 2, codex: 1 } });
  assert.deepEqual(team(repo).limites, { demandas_dia: 3, agentes_por_motor: { claude: 2, codex: 1 } });
  salvarTime(repo, { tetos: { claude: 0 } });
  assert.deepEqual(team(repo).limites.agentes_por_motor, { codex: 1 });
  salvarTime(repo, { tetos: { codex: '' } });
  assert.deepEqual(team(repo).limites, { demandas_dia: 3 });
  assert.throws(() => salvarTime(repo, { tetos: { claude: 1.5 } }), /teto inválido/);
  assert.throws(() => salvarTime(repo, { tetos: { xyz: 1 } }), /motor inválido/);
});

test('A1: a tela não repete a lista de motores (seletores nascem da resposta do servidor)', () => {
  const html = readFileSync(join(PUBLIC, 'index.html'), 'utf8');
  for (const id of ['troca-motor', 'time-reserva']) {
    const m = new RegExp(`<select id="${id}"[^>]*>([\\s\\S]*?)</select>`).exec(html);
    assert.ok(m, id);
    assert.ok(!/value="(agy|opencode|claude|codex)"/.test(m[1]), `${id} sem motor fixo no HTML`);
  }
  assert.match(html, /id="time-tetos"/);
  const js = readFileSync(join(PUBLIC, 'estudio.js'), 'utf8');
  assert.match(js, /cfg\.infoMotores/);
  assert.ok(!/NOMES_MOTOR = \{ agy/.test(js));
});
