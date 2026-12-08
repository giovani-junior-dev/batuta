// Junção F6 (volta seletiva) + F7 (tipos): a volta nunca reentra no reproduzir e correção de código refaz e2e.
import test from 'node:test';
import assert from 'node:assert/strict';
import { proximoEstagio } from '../plugin/hub/lib/rota.mjs';
import { ESTAGIOS } from '../plugin/hub/lib/stages.mjs';
import { reprovacoesSeguidas } from '../plugin/hub/lib/convergencia.mjs';

const lista = ['reproduzir', 'build', 'review', 'e2e', 'aprovar'];
const p = { estagios: lista, aprovados: { e2e: 'abc' } };

test('ESTAGIOS conhece reproduzir', () => assert.equal(typeof ESTAGIOS.reproduzir, 'function'));

test('volta seletiva depois do review nunca devolve reproduzir', () => {
  const prox = proximoEstagio(p, { origem: 'review', apos: 'review', lista, delta: { e2e: ['LEIAME.md'] }, team: {} });
  assert.notEqual(prox, 'reproduzir');
});

test('correção que tocou código refaz o e2e do bug', () => {
  const prox = proximoEstagio(p, { origem: 'review', apos: 'review', lista, delta: { e2e: ['src/app.js'] }, ehCodigo: (f) => f.startsWith('src/') });
  assert.equal(prox, 'e2e');
});

test('depois do build o estágio seguinte é sempre o review', () => {
  assert.equal(proximoEstagio(p, { origem: 'e2e', apos: 'build', lista }), 'review');
});

test('reproduzir reprovado não conta como reprovação seguida', () => {
  const h = [{ estagio: 'reproduzir', resultado: 'fail' }, { estagio: 'reproduzir', resultado: 'fail' }, { estagio: 'review', resultado: 'fail', gaps_n: 1 }];
  assert.equal(reprovacoesSeguidas({ historico: h }), 1);
});
