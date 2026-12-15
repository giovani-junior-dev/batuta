// F3: pedido a outro papel no debate vira pendência do estágio visão do papel citado, não decisão convergida.
import './home-temp.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { juntarDebate, pedidoAOutroPapel } from '../plugin/hub/lib/fundacao.mjs';

test('F3: reconhece o pedido e o papel citado', () => {
  assert.deepEqual(pedidoAOutroPapel('Solicitar ao produto definições explícitas para os limites de cada plano'), { para: 'produto' });
  assert.deepEqual(pedidoAOutroPapel('pedir ao arquiteto o desenho do módulo de cobrança'), { para: 'arquiteto' });
  assert.deepEqual(pedidoAOutroPapel('Exigir que a qualidade defina o teto de lentidão'), { para: 'qualidade' });
  assert.deepEqual(pedidoAOutroPapel('Definir com o produto o idioma'), { para: 'produto' });
  assert.deepEqual(pedidoAOutroPapel('Solicitar definições explícitas'), { para: 'produto' }, 'sem papel citado vai ao produto');
  assert.equal(pedidoAOutroPapel('Usar SQLite como banco de dados'), null);
  assert.equal(pedidoAOutroPapel('Os testes pedem um banco limpo a cada rodada'), null, 'o verbo tem de abrir a frase');
});

test('F3: juntarDebate separa o pedido das decisões', () => {
  const pos = {
    produto: { decisoes: [{ tema: 'Idioma', escolha: 'pt-BR' }] },
    arquiteto: { decisoes: [{ tema: 'Idioma', escolha: 'pt-BR' }] },
    qualidade: { decisoes: [{ tema: 'Critérios de aceite', escolha: 'Solicitar ao produto definições explícitas para os critérios de aceite', motivo: 'faltam' }] },
  };
  const { convergidas, perguntas, pendencias } = juntarDebate(pos, {});
  assert.deepEqual(convergidas.map((c) => c.tema), ['Idioma']);
  assert.equal(perguntas.length, 0);
  assert.equal(pendencias.length, 1);
  assert.equal(pendencias[0].para, 'produto');
  assert.deepEqual(pendencias[0].de, ['qualidade']);
  assert.match(pendencias[0].pedido, /^Solicitar ao produto/);
});
