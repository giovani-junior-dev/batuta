// F35: test.js na raiz e os globs `testes` do team.json contam como teste.
import './home-temp.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { conferirTesteJunto, ehCodigoDeProduto, ehTeste, globParaRegex } from '../plugin/hub/lib/test-guard.mjs';
import { configDeTeste } from '../plugin/hub/lib/tdd-build.mjs';

test('F35: arquivo de teste na raiz é teste, não código de produto', () => {
  for (const f of ['test.js', 'test.mjs', 'test.ts', 'tests.js', 'spec.js', './test.js']) {
    assert.equal(ehTeste(f), true, f);
    assert.equal(ehCodigoDeProduto(f), false, f);
  }
  for (const f of ['index.js', 'src/test.js-util.js', 'latest.js', 'contest.js']) assert.equal(ehTeste(f), false, f);
  assert.equal(ehTeste('src/test.js'), false, 'só na raiz, sem glob declarado');
});

test('F35: globs do team.json (testes) valem para o TDD conferido', () => {
  const cfg = configDeTeste({ testes: ['check/**/*.js', 'spec-*.mjs', 'src/**/__t__.js'] });
  assert.deepEqual(cfg.globsTeste, ['check/**/*.js', 'spec-*.mjs', 'src/**/__t__.js']);
  for (const f of ['check/a.js', 'check/x/y.js', 'spec-um.mjs', 'src/__t__.js', 'src/a/b/__t__.js']) assert.equal(ehTeste(f, cfg), true, f);
  for (const f of ['checker/a.js', 'x/spec-um.mjs', 'src/a.js']) assert.equal(ehTeste(f, cfg), false, f);
  assert.equal(globParaRegex('a/*.js').test('a/b/c.js'), false);
});

test('F35: mudar index.js junto com test.js na raiz satisfaz o teste junto com o código', () => {
  const r = conferirTesteJunto(['index.js', 'test.js'], configDeTeste({}));
  assert.equal(r.ok, true);
  assert.deepEqual(r.testes, ['test.js']);
  assert.equal(conferirTesteJunto(['index.js'], configDeTeste({})).ok, false);
});
