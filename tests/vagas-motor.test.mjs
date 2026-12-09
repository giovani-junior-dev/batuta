// E4/E2 A9: limites.agentes_por_motor (cota por motor) nas vagas, no passo do laço e no lote do build.
import './home-temp.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { agentesDoEstagio, agentesPorMotor, motorDoEstagio, proximaVaga, usoDoProjeto } from '../plugin/hub/lib/vagas.mjs';
import { loteDoPapel, tetoDoMotor } from '../plugin/hub/lib/motores.mjs';
import { passo } from '../plugin/hub/lib/laco.mjs';
import { lerTeam } from '../plugin/hub/lib/pipeline.mjs';

const AGORA = new Date(2026, 11, 8, 12, 0, 0).getTime();
const repoNovo = (team = {}) => {
  const repo = mkdtempSync(join(tmpdir(), 'agy-vagas-motor-'));
  mkdirSync(join(repo, '.agy-sdlc'), { recursive: true });
  writeFileSync(join(repo, '.agy-sdlc', 'team.json'), JSON.stringify(team));
  return repo;
};
const demanda = (repo, slug, p = {}, tarefas = 0) => {
  mkdirSync(join(repo, 'specs', slug, 'tarefas'), { recursive: true });
  writeFileSync(join(repo, 'specs', slug, 'pipeline.json'), JSON.stringify({ slug, estado: 'rodando', estagio: 'build', tentativa_build: 1, atualizado: '2026-12-08T10:00:00.000Z', base: 'main', ...p }));
  for (let i = 1; i <= tarefas; i++) writeFileSync(join(repo, 'specs', slug, 'tarefas', `dev-${i}.md`), `# dev-${i}\n`);
};
const TIME = { max_agentes: 5, max_paralelo: 3, motores: { padrao: 'claude', reviewer: 'agy' }, limites: { agentes_por_motor: { claude: 1 } } };
const livre = () => null;

test('tetoDoMotor: número ≥ 1 vale; o resto é sem teto; loteDoPapel limita o lote ao teto do motor do papel', () => {
  assert.equal(tetoDoMotor(TIME, 'claude'), 1);
  assert.equal(tetoDoMotor(TIME, 'agy'), Infinity);
  assert.equal(tetoDoMotor({ limites: { agentes_por_motor: { claude: 0 } } }, 'claude'), Infinity);
  assert.equal(tetoDoMotor({ limites: { agentes_por_motor: { claude: 'x' } } }, 'claude'), Infinity);
  assert.equal(tetoDoMotor({}, 'claude'), Infinity);
  assert.equal(loteDoPapel({ ...TIME, limites: { agentes_por_motor: { claude: 2 } } }, 'dev'), 2, 'dev no claude, teto 2, max_paralelo 3');
  assert.equal(loteDoPapel(TIME, 'reviewer'), 3, 'reviewer no agy: sem teto, vale o max_paralelo');
  assert.equal(loteDoPapel({ max_paralelo: 3 }, 'dev'), 3);
});

test('motorDoEstagio e agentesPorMotor: o papel do estágio decide o motor; build limitado pelo teto', () => {
  const repo = repoNovo(TIME);
  demanda(repo, 'a', { estagio: 'build' }, 3);
  const team = lerTeam(repo);
  assert.equal(motorDoEstagio(team, { estagio: 'build' }), 'claude');
  assert.equal(motorDoEstagio(team, { estagio: 'review' }), 'agy');
  assert.equal(motorDoEstagio(team, { estagio: 'aprovar' }), null);
  assert.equal(agentesDoEstagio(repo, { slug: 'a', estagio: 'build' }, team), 1, '3 devs, mas o teto do claude é 1');
  assert.deepEqual(agentesPorMotor(repo, { slug: 'a', estagio: 'build' }, team), { claude: 1 });
  assert.deepEqual(agentesPorMotor(repo, { slug: 'a', estagio: 'review' }, team), { agy: 1 });
  assert.equal(agentesDoEstagio(repo, { slug: 'a', estagio: 'build' }, { ...team, limites: {} }), 3, 'sem teto: como antes');
});

test('proximaVaga: o pedido que estoura o teto do motor espera; o de outro motor segue', () => {
  const pedidos = [
    { slug: 'a', estagio: 'build', agentes: 1, porMotor: { claude: 1 } },
    { slug: 'b', estagio: 'build', agentes: 1, porMotor: { claude: 1 } },
    { slug: 'c', estagio: 'build', agentes: 1, porMotor: { agy: 1 } },
  ];
  assert.deepEqual(proximaVaga(pedidos, 0, TIME).map((v) => v.slug), ['a', 'c'], 'b é o segundo claude');
  assert.deepEqual(proximaVaga(pedidos, 1, TIME, { claude: 1 }).map((v) => v.slug), ['c'], 'já tem um claude vivo');
  assert.deepEqual(proximaVaga(pedidos, 0, { ...TIME, limites: {} }).map((v) => v.slug), ['a', 'b', 'c'], 'sem teto');
  assert.deepEqual(proximaVaga(pedidos, 0, { ...TIME, max_agentes: 1 }).map((v) => v.slug), ['a'], 'max_agentes continua valendo');
});

test('usoDoProjeto: soma por motor das demandas com trava viva', () => {
  const repo = repoNovo({ ...TIME, limites: {} });
  demanda(repo, 'a', { estagio: 'build' }, 2);
  demanda(repo, 'r', { estagio: 'review' }, 1);
  demanda(repo, 'm', { estagio: 'build' }, 1); // sem trava viva: não conta
  const lt = (arq) => (/[\\/][ar][\\/]\.lock$/.test(arq) ? { vivo: true } : null);
  const uso = usoDoProjeto(repo, { lerTrava: lt, team: lerTeam(repo) });
  assert.deepEqual(uso, { total: 3, porMotor: { claude: 2, agy: 1 } });
});

test('A9 passo: com 1 claude vivo e teto 1, outro build do claude espera; review (agy) segue; sem teto os dois andam', () => {
  const montar = (team) => {
    const repo = repoNovo(team);
    demanda(repo, 'a', { estagio: 'build' }, 1);
    demanda(repo, 'b', { estagio: 'build' }, 1);
    demanda(repo, 'r', { estagio: 'review' }, 1);
    return repo;
  };
  const lt = (arq) => (/[\\/]a[\\/]\.lock$/.test(arq) ? { vivo: true } : null);
  const acoes = (repo) => Object.fromEntries(passo(repo, AGORA, { freios: livre, lerTrava: lt }).map((x) => [x.slug, x]));
  const com = acoes(montar(TIME));
  assert.equal(com.b.acao, 'nada');
  assert.match(com.b.motivo, /sem vaga de agente.*claude/);
  assert.equal(com.r.acao, 'stage', 'o review roda no agy: o teto do claude não o toca');
  const sem = acoes(montar({ ...TIME, limites: {} }));
  assert.equal(sem.b.acao, 'stage');
  assert.equal(sem.r.acao, 'stage');
});
