// E4/E1 A7–A10: retomada automática pelo laço (esgotado, infra esgotada, laço sem progresso) com teto por demanda.
import './home-temp.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { executar, lerLaco, MAX_LANCES, passo, registrarLance } from '../plugin/hub/lib/laco.mjs';
import { configAutonomia, modoAutonomia } from '../plugin/hub/lib/autonomia.mjs';
import { motorForaDoAr } from '../plugin/hub/lib/motores.mjs';
import { lerTeam } from '../plugin/hub/lib/pipeline.mjs';
import { lerJsonl } from '../plugin/hub/lib/util.mjs';

const AGORA = new Date(2026, 11, 8, 12, 0, 0).getTime();
const repoNovo = (team = {}) => {
  const repo = mkdtempSync(join(tmpdir(), 'agy-e4-ret-'));
  mkdirSync(join(repo, '.agy-sdlc'), { recursive: true });
  writeFileSync(join(repo, '.agy-sdlc', 'team.json'), JSON.stringify({ laco: 'hub', ...team }));
  return repo;
};
const demanda = (repo, slug, p) => {
  mkdirSync(join(repo, 'specs', slug), { recursive: true });
  writeFileSync(join(repo, 'specs', slug, 'pipeline.json'), JSON.stringify({ slug, estado: 'rodando', estagio: 'build', estagios: ['build', 'review', 'aprovar'], tentativa_build: 1, historico: [], atualizado: '2026-12-08T10:00:00.000Z', ...p }));
};
const lerP = (repo, slug) => JSON.parse(readFileSync(join(repo, 'specs', slug, 'pipeline.json'), 'utf8'));
const acoes = (repo) => passo(repo, AGORA, { freios: () => null, lerTrava: () => null });
const ESGOTADO = { estado: 'esgotado', estagio: 'build', tentativa_build: 3, motivo: 'passou de 3 tentativas de build (ultima falha em review: x)' };

test('autonomia: string ou objeto; retomadas_max padrão 3 só na escura', () => {
  assert.equal(modoAutonomia({}), 'plano');
  assert.equal(modoAutonomia({ autonomia: 'escura' }), 'escura');
  assert.equal(modoAutonomia({ autonomia: { modo: 'escura' } }), 'escura');
  assert.equal(modoAutonomia({ autonomia: 'manual' }), 'manual');
  assert.equal(configAutonomia({ autonomia: 'escura' }).retomadas_max, 3);
  assert.equal(configAutonomia({ autonomia: { modo: 'escura', retomadas_max: 5 } }).retomadas_max, 5);
  assert.equal(configAutonomia({ autonomia: 'plano' }).retomadas_max, 0);
  assert.equal(configAutonomia({ autonomia: { modo: 'plano', retomadas_max: 2 } }).retomadas_max, 2);
  assert.equal(configAutonomia({ autonomia: { modo: 'plano', externos: true } }).externos, false, 'externos só na escura');
  assert.equal(configAutonomia({ autonomia: { modo: 'escura', externos: true } }).externos, true);
  assert.equal(configAutonomia({ autonomia: 'escura', autonomia_externos: true }).externos, false, 'alias solto no topo não vale (não é chave do dono)');
  assert.equal(configAutonomia({ autonomia: 'plano', autonomia_retomadas_max: 5 }).retomadas_max, 0, 'alias solto de retomadas_max não vale');
});

test('A7: esgotado vira retomar_auto; a retomada conta, dá 2 tentativas e para no teto', async () => {
  const repo = repoNovo({ autonomia: 'escura' });
  demanda(repo, 'a', ESGOTADO);
  const a = acoes(repo);
  assert.deepEqual(a.map((x) => [x.acao, x.causa]), [['retomar_auto', 'esgotado']]);
  const r = await executar(repo, a, {});
  assert.equal(r[0].executado, true, JSON.stringify(r));
  const p = lerP(repo, 'a');
  assert.equal(p.estado, 'rodando');
  assert.equal(p.estagio, 'build');
  assert.equal(p.tentativa_build, 4);
  assert.equal(p.tentativa_extra, 2);
  assert.equal(p.retomadas_auto, 1);
  const ev = lerJsonl(join(repo, '.agy-sdlc', 'eventos.jsonl')).find((e) => e.tipo === 'retomado');
  assert.equal(ev.auto, true);

  demanda(repo, 'b', { ...ESGOTADO, retomadas_auto: 3 });
  const b = acoes(repo).find((x) => x.slug === 'b');
  assert.deepEqual([b.acao, b.motivo], ['acordar_orq', 'esgotado'], 'no teto, o orquestrador decide');
});

test('A8: infra esgotada e laço sem progresso viram retomar_auto', async () => {
  const repo = repoNovo({ autonomia: 'escura' });
  demanda(repo, 'infra', { estado: 'bloqueado', estagio: 'build', motivo: 'infra esgotada: agente sem resultado', infra: { tipo: 'infra', tentativas: 4 } });
  demanda(repo, 'agente', { estado: 'bloqueado', estagio: 'build', motivo: 'agente bloqueado em build: contradição', bloqueio_tipo: 'spec' });
  const a = acoes(repo);
  assert.deepEqual(a.find((x) => x.slug === 'infra').acao, 'retomar_auto');
  assert.deepEqual(a.find((x) => x.slug === 'agente').acao, 'acordar_orq', 'bloqueio do agente continua do orquestrador');
  await executar(repo, [a.find((x) => x.slug === 'infra')], {});
  const p = lerP(repo, 'infra');
  assert.equal(p.estado, 'rodando');
  assert.equal(p.infra, undefined, 'a conta de infra recomeça');
  assert.equal(p.retomadas_auto, 1);

  // laço sem progresso: o stage rodou MAX_LANCES vezes sem o pipeline.json mudar
  demanda(repo, 'preso', {});
  for (let i = 0; i < MAX_LANCES; i++) registrarLance(repo, 'preso', '2026-12-08T10:00:00.000Z');
  const c = acoes(repo).find((x) => x.slug === 'preso');
  assert.deepEqual([c.acao, c.causa], ['retomar_auto', 'laco_sem_progresso']);
  const r = await executar(repo, [c], {});
  assert.equal(r[0].executado, true);
  assert.equal(lerP(repo, 'preso').retomadas_auto, 1);
  assert.equal(lerLaco(repo).lances.preso, undefined, 'os lances recomeçam');
  assert.equal(acoes(repo).find((x) => x.slug === 'preso').acao, 'stage');
});

test('A9: causa de motor com reserva marca o motor fora do ar antes de retomar', async () => {
  const repo = repoNovo({ autonomia: 'escura', motores: { padrao: 'agy', reserva: 'opencode' } });
  demanda(repo, 'a', { ...ESGOTADO, motivo: 'passou de 3 tentativas de build (ultima falha em build: api do modelo falhou 3x)' });
  const a = acoes(repo);
  assert.equal(a[0].motor, true);
  const r = await executar(repo, a, {});
  assert.deepEqual(r[0].troca, { de: 'agy', para: 'opencode' });
  const team = lerTeam(repo);
  assert.ok(motorForaDoAr(repo, 'agy', null, team), 'agy fora do ar: a próxima sessão abre no reserva');

  // sem reserva: retoma, mas não marca nada
  const repo2 = repoNovo({ autonomia: 'escura' });
  demanda(repo2, 'a', { ...ESGOTADO, motivo: 'api do modelo falhou' });
  const r2 = await executar(repo2, acoes(repo2), {});
  assert.equal(r2[0].executado, true);
  assert.equal(r2[0].troca, undefined);
  assert.equal(motorForaDoAr(repo2, 'agy', null, lerTeam(repo2)), null);
});

test('A10: sem a escura e sem retomadas_max o laço se comporta como antes', () => {
  const repo = repoNovo();
  demanda(repo, 'a', ESGOTADO);
  demanda(repo, 'b', { estado: 'bloqueado', estagio: 'build', motivo: 'infra esgotada: x' });
  const a = acoes(repo);
  assert.deepEqual(a.find((x) => x.slug === 'a'), { slug: 'a', atualizado: '2026-12-08T10:00:00.000Z', acao: 'acordar_orq', motivo: 'esgotado' });
  assert.equal(a.find((x) => x.slug === 'b').acao, 'nada');
  // opt-in explícito no modo plano
  const repo2 = repoNovo({ autonomia: { modo: 'plano', retomadas_max: 2 } });
  demanda(repo2, 'a', ESGOTADO);
  assert.equal(acoes(repo2)[0].acao, 'retomar_auto');
  demanda(repo2, 'a', { ...ESGOTADO, retomadas_auto: 2 });
  assert.equal(acoes(repo2)[0].acao, 'acordar_orq');
});

test('teto de revisão nunca é retomado pelo laço', () => {
  const repo = repoNovo({ autonomia: 'escura' });
  demanda(repo, 'a', { estado: 'bloqueado', estagio: 'build', motivo: 'infra esgotada: x', revisao_teto: { rodada: 3, max: 3 } });
  assert.equal(acoes(repo)[0].acao, 'nada');
});
