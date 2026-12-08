// Junção F7 (modo de teste só leitura) + F8 (casca do laço): o laço não roda no modo de teste.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

test('server.mjs só inicia o laço fora do modo de teste', () => {
  const src = readFileSync(new URL('../plugin/estudio/server.mjs', import.meta.url), 'utf8');
  const chamadas = src.match(/^.*laco\.iniciar\(\).*$/gm) || [];
  assert.equal(chamadas.length, 1);
  assert.match(chamadas[0], /if \(!modoTeste\(\)\)/);
});

test('server.mjs só arma o relógio do despertador/retomadas fora do modo de teste', () => {
  const src = readFileSync(new URL('../plugin/estudio/server.mjs', import.meta.url), 'utf8');
  const linhas = src.split('\n').filter((l) => /setInterval\(\(\) => \{/.test(l) && !/^\s*(timer|vigia)/.test(l) && /tocarDespertador|modoTeste/.test(l + ''));
  const i = src.indexOf('try { tocarDespertador();');
  const abre = src.lastIndexOf('setInterval(', i);
  assert.match(src.slice(src.lastIndexOf('\n', abre) + 1, abre), /if \(!modoTeste\(\)\) $/);
  assert.ok(linhas.length >= 1);
});
