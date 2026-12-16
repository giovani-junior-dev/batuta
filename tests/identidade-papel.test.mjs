// Etapa 5 / T1: a persona de cada papel tem as seis seções de identidade e o Limite escrito tem par no frontmatter.
import './home-temp.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { limiteDoPapel, lerLimiteDoTexto, SECOES_IDENTIDADE } from '../plugin/hub/lib/limite-papel.mjs';

const RAIZ = fileURLToPath(new URL('..', import.meta.url));
const pastaAgy = join(RAIZ, 'plugin/agy-plugin/agents');
const personas = [...readdirSync(pastaAgy).filter((f) => /^sdlc-.*\.md$/.test(f)).map((f) => join(pastaAgy, f)), join(RAIZ, 'plugin/agents/orquestrador.md')];

const secoes = (t) => [...t.matchAll(/^## (.+?)\s*$/gm)].map((m) => m[1]);
function corpoDaSecao(t, nome) {
  const ini = t.search(new RegExp(`^## ${nome}\\s*$`, 'm'));
  if (ini < 0) return '';
  const resto = t.slice(ini).replace(/^## .*\n/, '');
  const fim = resto.search(/^## /m);
  return fim < 0 ? resto : resto.slice(0, fim);
}
const globsDaLinha = (corpo, rotulo) => {
  const l = corpo.split('\n').find((x) => new RegExp(`^- ${rotulo}:`, 'i').test(x)) || '';
  return [...l.matchAll(/`([^`]+)`/g)].map((m) => m[1]);
};

test('formato: há persona para os onze papéis atuais (o orquestrador existe no Claude e no agy)', () => {
  assert.equal(personas.length, 11);
});

for (const arq of personas) {
  const nome = arq.replace(/^.*[\\/]/, '');
  test(`formato: ${nome} tem as seis seções, na ordem, antes do fluxo`, () => {
    const t = readFileSync(arq, 'utf8');
    const s = secoes(t);
    const faltam = SECOES_IDENTIDADE.filter((x) => !s.includes(x));
    assert.deepEqual(faltam, [], `faltam seções: ${faltam.join(', ')}`);
    assert.deepEqual(s.slice(0, 6), SECOES_IDENTIDADE, 'as seis seções vêm primeiro e nesta ordem');
  });

  test(`formato: ${nome} tem o Limite escrito com par no frontmatter`, () => {
    const t = readFileSync(arq, 'utf8');
    const fm = lerLimiteDoTexto(t);
    assert.ok(fm && Array.isArray(fm.escreve) && Array.isArray(fm.nunca), 'frontmatter sem escreve: e nunca:');
    const corpo = corpoDaSecao(t, 'Limite');
    assert.deepEqual(globsDaLinha(corpo, 'Escreve'), fm.escreve, 'Escreve no texto difere do frontmatter');
    assert.deepEqual(globsDaLinha(corpo, 'Nunca'), fm.nunca, 'Nunca no texto difere do frontmatter');
  });
}

test('formato: o teste pega persona sem seção e Limite sem par', () => {
  const ruim = '---\nname: x\nescreve: [a/**]\nnunca: []\n---\n\n## Limite\n- Escreve: `b/**`\n- Nunca: nada\n';
  assert.ok(!SECOES_IDENTIDADE.every((x) => secoes(ruim).includes(x)));
  const fm = lerLimiteDoTexto(ruim);
  assert.deepEqual(fm, { escreve: ['a/**'], nunca: [] });
  assert.notDeepEqual(globsDaLinha(corpoDaSecao(ruim, 'Limite'), 'Escreve'), fm.escreve);
});

test('limiteDoPapel: lê o frontmatter da persona do papel, com cache', () => {
  const a = limiteDoPapel('dev');
  assert.ok(a.escreve.length && a.nunca.length);
  assert.equal(limiteDoPapel('dev'), a, 'mesma referência: carregou uma vez');
  assert.deepEqual(limiteDoPapel('reviewer').escreve, []);
  assert.equal(limiteDoPapel('papel-inexistente'), null);
});
