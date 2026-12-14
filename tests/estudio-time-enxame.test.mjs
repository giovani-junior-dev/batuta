// Painel Time do Estúdio: a seção Enxame lê e grava enxame.max_fases, enxame.devs_por_fase e max_agentes no team.json pelo
// mesmo caminho do resto do time (origem do painel, sem alerta de config fora), valida os números e avisa o que não cabe.
import './home-temp.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { conferirOrigem } from '../plugin/hub/lib/config-origem.mjs';
import { configEnxame } from '../plugin/hub/lib/enxame.mjs';
import { maxAgentes } from '../plugin/hub/lib/vagas.mjs';

function repoCom(team) {
  const repo = mkdtempSync(join(tmpdir(), 'agy-time-enxame-'));
  mkdirSync(join(repo, '.agy-sdlc'), { recursive: true });
  writeFileSync(join(repo, '.agy-sdlc', 'team.json'), JSON.stringify(team));
  return repo;
}
const ler = (repo) => JSON.parse(readFileSync(join(repo, '.agy-sdlc', 'team.json'), 'utf8'));

test('Time/enxame: configTime traz fases em paralelo, devs por fase e o total de agentes que o hub usa', async () => {
  const { configTime } = await import('../plugin/estudio/server.mjs');
  const padrao = configTime(repoCom({ motores: { padrao: 'agy' } })).enxame;
  assert.equal(padrao.max_fases, 3);
  assert.equal(padrao.devs_por_fase, 5);
  assert.equal(padrao.max_agentes, 3);
  const e = configTime(repoCom({ motores: { padrao: 'agy' }, max_agentes: 12, enxame: { max_fases: 2, devs_por_fase: 4 } })).enxame;
  assert.deepEqual([e.max_fases, e.devs_por_fase, e.max_agentes], [2, 4, 12]);
  assert.deepEqual(e.avisos, [], '2 fases x (4 devs + 1 gerente) = 10 cabem em 12');
});

test('Time/enxame: salvarTime grava as três chaves, preserva o resto do enxame e registra a origem do painel', async () => {
  const { salvarTime } = await import('../plugin/estudio/server.mjs');
  const repo = repoCom({ motores: { padrao: 'agy' }, max_agentes: 3, enxame: { vigia_espera_s: 30 } });
  salvarTime(repo, { enxame: { max_fases: 2, devs_por_fase: 3, max_agentes: 9 } });
  const t = ler(repo);
  assert.deepEqual(t.enxame, { vigia_espera_s: 30, max_fases: 2, devs_por_fase: 3 });
  assert.equal(t.max_agentes, 9);
  assert.equal(conferirOrigem(repo), null, 'veio do painel: sem alerta de config fora');
  assert.equal(existsSync(join(repo, '.agy-sdlc', 'alertas.jsonl')), false);
  // O hub lê exatamente essas chaves.
  assert.deepEqual([configEnxame(t).max_fases, configEnxame(t).devs_por_fase, maxAgentes(t)], [2, 3, 9]);
});

test('Time/enxame: salvarTime recusa número que não é inteiro, fora da faixa ou fase que não cabe no total', async () => {
  const { salvarTime } = await import('../plugin/estudio/server.mjs');
  const repo = repoCom({ motores: { padrao: 'agy' }, max_agentes: 6 });
  const antes = readFileSync(join(repo, '.agy-sdlc', 'team.json'), 'utf8');
  const recusa = (enxame, re) => assert.throws(() => salvarTime(repo, { enxame }), re);
  recusa({ max_fases: 1.5, devs_por_fase: 2, max_agentes: 6 }, /fases/);
  recusa({ max_fases: 0, devs_por_fase: 2, max_agentes: 6 }, /fases/);
  recusa({ max_fases: 2, devs_por_fase: 'x', max_agentes: 6 }, /devs/);
  recusa({ max_fases: 2, devs_por_fase: 2, max_agentes: 0 }, /agentes/);
  recusa({ max_fases: 2, devs_por_fase: 6, max_agentes: 6 }, /gerente/);
  assert.equal(readFileSync(join(repo, '.agy-sdlc', 'team.json'), 'utf8'), antes, 'nada gravado');
});

test('Time/enxame: avisa quando o teto do motor dos devs é menor que devs por fase e quando as fases não cabem juntas', async () => {
  const { configTime } = await import('../plugin/estudio/server.mjs');
  const e = configTime(repoCom({ motores: { padrao: 'agy', dev: 'opencode' }, max_agentes: 8, limites: { agentes_por_motor: { opencode: 2 } }, enxame: { max_fases: 3, devs_por_fase: 4 } })).enxame;
  assert.deepEqual(e.avisos.find((a) => a.codigo === 'tetoDev'), { codigo: 'tetoDev', motor: 'opencode', teto: 2, devs: 4 });
  assert.deepEqual(e.avisos.find((a) => a.codigo === 'fasesEsperam'), { codigo: 'fasesEsperam', cabem: 1, max_fases: 3 });
  // Gerente e devs no mesmo motor dividem o teto: 4 devs + 1 gerente não cabem em 4.
  const mesmo = configTime(repoCom({ motores: { padrao: 'agy' }, max_agentes: 20, limites: { agentes_por_motor: { agy: 4 } }, enxame: { max_fases: 1, devs_por_fase: 4 } })).enxame;
  assert.deepEqual(mesmo.avisos, [{ codigo: 'tetoDev', motor: 'agy', teto: 3, devs: 4 }]);
});
