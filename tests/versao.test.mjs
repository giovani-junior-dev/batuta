import { test } from 'node:test';
import assert from 'node:assert/strict';
import { notas, versoes } from '../scripts/versao.mjs';

test('versão: a versão atual tem notas no CHANGELOG.md', () => {
  const v = versoes()['package.json'];
  const n = notas(v);
  assert.ok(n.trim().length > 40, `seção ## [${v}] vazia no CHANGELOG.md`);
  assert.doesNotMatch(n, /^## \[/m, 'as notas não podem trazer a seção de outra versão');
});

test('versão: igual em todos os pacotes do projeto', () => {
  const v = versoes();
  const unicas = new Set(Object.values(v));
  assert.equal(unicas.size, 1, `versões divergentes: ${JSON.stringify(v)} (use npm run versao X.Y.Z)`);
  assert.match([...unicas][0], /^\d+\.\d+\.\d+$/);
});
