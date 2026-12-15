// F25: o prompt do document recebe as lentes que rodaram por fase e proíbe afirmar as que não estão no registro.
import './home-temp.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { promptDocument, secaoLentes } from '../plugin/hub/lib/prompts.mjs';

const base = { slug: 'nucleo', wt: 'C:/wt', spec: 'C:/spec', base: 'dev', runsDir: 'C:/runs', resultado: 'C:/r.json' };
const ev = [
  { tipo: 'revisao_lente', lente: 'conformidade', fase: 1, veredito: 'aprovado' },
  { tipo: 'revisao_lente', lente: 'testes', fase: 1, veredito: 'aprovado' },
  { tipo: 'revisao_lente', lente: 'conformidade', fase: 2, veredito: 'aprovado' },
  { tipo: 'revisao_lente', lente: 'conformidade', fase: 3, veredito: 'reprovado' },
  { tipo: 'revisao_lente', lente: 'conformidade', fase: 3, veredito: 'aprovado' },
  { tipo: 'estado', estado: 'rodando' },
];

test('F25: lista as lentes por fase, com o último veredito', () => {
  const t = secaoLentes(ev);
  assert.match(t, /- fase 1: conformidade \(aprovado\), testes \(aprovado\)/);
  assert.match(t, /- fase 2: conformidade \(aprovado\)\n/);
  assert.match(t, /- fase 3: conformidade \(aprovado\)/);
  assert.doesNotMatch(t, /fase 2:[^\n]*testes/, 'testes não rodou na fase 2');
  assert.match(t, /não diga que participou/);
});

test('F25: o prompt do document traz a seção; sem eventos diz que nenhuma foi registrada', () => {
  assert.match(promptDocument({ ...base, lentes: ev }), /## Lentes de revisão que rodaram[\s\S]*fase 1: conformidade/);
  assert.match(promptDocument(base), /nenhuma lente registrada/);
});
