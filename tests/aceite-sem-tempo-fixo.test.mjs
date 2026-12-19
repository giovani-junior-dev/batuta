// Ticket 06: persona qualidade proíbe teste de aceite dependente de tempo fixo.
import './home-temp.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { textoPersona } from '../plugin/hub/lib/motores.mjs';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
const ARQ = join(RAIZ, 'plugin', 'agy-plugin', 'agents', 'sdlc-qualidade.md');

function secao(txt, nome) {
  const i = txt.search(new RegExp(`^## ${nome}\\s*$`, 'm'));
  if (i < 0) return '';
  const resto = txt.slice(i).replace(/^## .*\n/, '');
  const fim = resto.search(/^## /m);
  return fim < 0 ? resto : resto.slice(0, fim);
}

const regraTempo = [
  /espera pela condição/i,
  /repete a conferência até o valor aparecer/i,
  /prazo folgado/i,
  /nunca por um tempo fixo/i,
  /não exige tempo de resposta apertado/i,
  /a menos que o critério peça/i,
  /paralelo/i,
];

test('REQ-1: sdlc-qualidade proíbe teste que espera tempo fixo na Régua e confere no passo da suíte na base', () => {
  const persona = readFileSync(ARQ, 'utf8');
  const regua = secao(persona, 'Régua');
  for (const re of regraTempo) assert.match(regua, re, String(re));
  const ma = regua.slice(regua.search(/Má entrega/i));
  assert.match(ma, /tempo fixo/i);
  const fluxo = secao(persona, 'Fluxo');
  const passoBase = fluxo.split('\n').find((l) => /^\s*3\./.test(l)) || '';
  assert.match(passoBase, /tempo fixo/i);
  assert.match(passoBase, /espera/i);
});

test('REQ-4: a persona instalada pelo plugin traz a regra de esperar pela condição', () => {
  const instalada = textoPersona('sdlc-qualidade');
  assert.ok(instalada.length > 100);
  assert.match(instalada, /espera pela condição/i);
  assert.match(instalada, /nunca por um tempo fixo/i);
  assert.match(instalada, /prazo folgado/i);
});
