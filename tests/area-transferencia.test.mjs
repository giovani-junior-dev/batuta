import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import vm from 'node:vm';

const src = readFileSync(join(import.meta.dirname, '..', 'plugin', 'estudio', 'public', 'area-transferencia.js'), 'utf8');
const ctx = { atob, TextDecoder, Uint8Array };
vm.runInNewContext(src, ctx);
const { textoOsc52 } = ctx.AreaTransferencia;
const b64 = (s) => Buffer.from(s, 'utf8').toString('base64');

test('OSC 52: decodifica o texto copiado pelo Claude Code, com acento', () => {
  assert.equal(textoOsc52(`c;${b64('cd apps/agent && npm run migrate — ação')}`), 'cd apps/agent && npm run migrate — ação');
});

test('OSC 52: aceita alvo vazio ou outro alvo antes do ;', () => {
  assert.equal(textoOsc52(`;${b64('x')}`), 'x');
  assert.equal(textoOsc52(`p;${b64('y')}`), 'y');
});

test('OSC 52: consulta (?) e dado inválido não copiam nada', () => {
  assert.equal(textoOsc52('c;?'), null);
  assert.equal(textoOsc52('c;'), null);
  assert.equal(textoOsc52('sem-separador'), null);
  assert.equal(textoOsc52('c;%%%não-base64'), null);
});
