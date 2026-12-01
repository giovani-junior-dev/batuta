import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { lerChangelog } from '../scripts/site-changelog.mjs';

const ler = (arq) => lerChangelog(readFileSync(new URL(`../${arq}`, import.meta.url), 'utf8'));

test('changelog: o CHANGELOG.en.md tem as mesmas versões, datas e itens do CHANGELOG.md', () => {
  const pt = ler('CHANGELOG.md'), en = ler('CHANGELOG.en.md');
  assert.deepEqual(en.map((v) => `${v.versao} ${v.data}`), pt.map((v) => `${v.versao} ${v.data}`),
    'traduza a versão nova no CHANGELOG.en.md (o site em inglês lê dele)');
  pt.forEach((v, i) => {
    assert.equal(en[i].secoes.length, v.secoes.length, `${v.versao}: número de seções`);
    v.secoes.forEach((s, j) => assert.equal(en[i].secoes[j].itens.length, s.itens.length, `${v.versao} ${s.titulo}: número de itens`));
  });
});
