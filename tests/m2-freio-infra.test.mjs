// M2: o freio de bloqueios seguidos só conta o que é da demanda. Cota, infra e ambiente não contam; retomar ou começar um
// estágio de novo tira a demanda da sequência; o limite vem de team.json → freios.bloqueios_seguidos.
import './home-temp.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { BLOQUEIOS_PAUSA, bloqueioDeInfra, bloqueiosSeguidos, conferirBloqueios, limiteBloqueios } from '../plugin/hub/lib/freios.mjs';

const DIA = new Date(2026, 11, 3, 12, 0, 0).getTime();
const AGY = '.agy-sdlc';
function pasta(team = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'agy-m2-'));
  mkdirSync(join(dir, AGY), { recursive: true });
  writeFileSync(join(dir, AGY, 'team.json'), JSON.stringify(team));
  return dir;
}
const ev = (dir, ...l) => writeFileSync(join(dir, AGY, 'eventos.jsonl'), l.map((x) => JSON.stringify(x)).join('\n') + '\n');
const bloq = (slug, motivo = 'thrash: as mesmas falhas', extra = {}) => ({ tipo: 'estado', slug, estado: 'bloqueado', motivo, ...extra });

test('M2: bloqueio de cota, infra ou ambiente não conta no freio', () => {
  for (const m of ['erro de infraestrutura em build: agy caiu', 'infra esgotada: ambiente não voltou', 'ambiente: passou de 5 tentativas', 'dev-1: cota do agy esgotada', 'Individual quota reached', 'nao_retomou', 'sem_resultado']) assert.equal(bloqueioDeInfra({ motivo: m }), true, m);
  assert.equal(bloqueioDeInfra({ motivo: 'x', infra: true }), true);
  for (const m of ['thrash: as mesmas falhas em duas reprovacoes seguidas (review)', 'agente bloqueado em build: bloqueado: SPEC ambígua', 'conflito com a base']) assert.equal(bloqueioDeInfra({ motivo: m }), false, m);
  const dir = pasta({ freios: { bloqueios: 'pausa' } });
  ev(dir, bloq('a', 'dev-1: cota do agy esgotada'), bloq('b', 'infra esgotada: x', { infra: true }), bloq('c', 'erro de infraestrutura em e2e: agy caiu'), bloq('d'));
  assert.equal(bloqueiosSeguidos(dir), 1, 'só d é da demanda');
  assert.equal(conferirBloqueios(dir, DIA), false);
});

test('M2: bloqueio de infra no meio não quebra nem soma a sequência de bloqueios reais', () => {
  const dir = pasta();
  ev(dir, bloq('a'), bloq('b', 'Third-party quota reached'), bloq('c'));
  assert.equal(bloqueiosSeguidos(dir), 2);
});

test('M2: demanda retomada ou que começou um estágio sai da sequência', () => {
  const dir = pasta({ freios: { bloqueios: 'pausa' } });
  ev(dir, bloq('a'), bloq('b'), { tipo: 'retomado', slug: 'a', de: 'bloqueado' }, bloq('c'));
  assert.equal(bloqueiosSeguidos(dir), 2, 'b e c');
  ev(dir, bloq('a'), bloq('b'), { tipo: 'estagio_inicio', slug: 'b', estagio: 'build' }, bloq('c'));
  assert.equal(bloqueiosSeguidos(dir), 2, 'a e c');
  assert.equal(conferirBloqueios(dir, DIA), false);
});

test('M2: o limite do freio vem de freios.bloqueios_seguidos no team.json', () => {
  assert.equal(limiteBloqueios({}), BLOQUEIOS_PAUSA);
  assert.equal(limiteBloqueios({ freios: { bloqueios_seguidos: 5 } }), 5);
  for (const v of [0, -1, 1.5, 'x', null]) assert.equal(limiteBloqueios({ freios: { bloqueios_seguidos: v } }), BLOQUEIOS_PAUSA, String(v));
  const dir = pasta({ freios: { bloqueios: 'pausa', bloqueios_seguidos: 5 } });
  ev(dir, bloq('a'), bloq('b'), bloq('c'), bloq('d'));
  assert.equal(conferirBloqueios(dir, DIA), false, '4 < 5');
  ev(dir, bloq('a'), bloq('b'), bloq('c'), bloq('d'), bloq('e'));
  assert.equal(conferirBloqueios(dir, DIA), true, '5 pausa');
  const dois = pasta({ freios: { bloqueios: 'pausa', bloqueios_seguidos: 2 } });
  ev(dois, bloq('a'), bloq('b'));
  assert.equal(conferirBloqueios(dois, DIA), true, '2 pausa');
});
