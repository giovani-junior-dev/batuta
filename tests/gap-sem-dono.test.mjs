// F18: gap da integração sem dono (`*`) com arquivo vai ao dono do arquivo; sem arquivo vai a todos e avisa que pode não ser deles.
import './home-temp.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { atribuirGapsSemDono } from '../plugin/hub/lib/stages.mjs';

const detalhes = [{ dev: 'dev-1', arquivos: ['src/a.mjs'] }, { dev: 'dev-2', arquivos: ['src/b.mjs'] }];
const plano = { fases: [{ n: 1, itens: [{ tipo: 'tarefa', dono: 'dev-2', arquivos: ['src/c/'] }] }] };
const tarefas = [{ n: 1, texto: 'Arquivos seus (só estes): src/a.mjs, src/x.mjs' }, { n: 2, texto: 'Arquivos seus: src/b.mjs' }];

test('arquivo no gap: dono pelo commit, depois pelo plano, depois pela lista da tarefa', () => {
  const [a, b, c, d] = atribuirGapsSemDono([
    { dono: '*', arquivo: 'src/a.mjs', descricao: 'falhou' },
    { dono: '*', evidencia: 'src/c/z.mjs:12', descricao: 'falhou' },
    { dono: '*', evidencia: 'src/x.mjs:3', descricao: 'falhou' },
    { dono: 'dev-2', arquivo: 'src/a.mjs', descricao: 'já tem dono' },
  ], { detalhes, plano, tarefas });
  assert.equal(a.dono, 'dev-1');
  assert.equal(b.dono, 'dev-2');
  assert.equal(b.arquivo, 'src/c/z.mjs');
  assert.equal(c.dono, 'dev-1');
  assert.equal(d.dono, 'dev-2');
  assert.doesNotMatch(a.descricao, /pode não ser seu/i);
});

test('sem arquivo, ou arquivo sem dono único: segue para todos e diz que pode não ser seu (uma vez)', () => {
  const [a, b, c] = atribuirGapsSemDono([
    { dono: '*', descricao: 'a suíte falhou' },
    { dono: '*', arquivo: 'tests/aceite/x.test.mjs', descricao: 'quebrou' },
    { dono: '*', descricao: 'já diz: Pode não ser seu' },
  ], { detalhes, plano, tarefas });
  for (const g of [a, b, c]) assert.equal(g.dono, '*');
  assert.match(a.descricao, /Pode não ser seu/);
  assert.match(b.descricao, /Pode não ser seu/);
  assert.equal(c.descricao, 'já diz: Pode não ser seu');
});

test('arquivo que dois devs commitaram não escolhe um dono', () => {
  const [g] = atribuirGapsSemDono([{ dono: '*', arquivo: 'src/a.mjs', descricao: 'x' }], { detalhes: [{ dev: 'dev-1', arquivos: ['src/a.mjs'] }, { dev: 'dev-2', arquivos: ['src/a.mjs'] }], plano: null, tarefas: [] });
  assert.equal(g.dono, '*');
  assert.match(g.descricao, /Pode não ser seu/);
});
