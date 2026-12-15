// F26: a nota de entrega vai para o projeto do .ai-memory.toml do repositório; sem ele, a pasta, com aviso.
import './home-temp.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { orientacaoDeMemoria, projetoDaMemoria } from '../plugin/hub/lib/memoria-projeto.mjs';

test('F26: lê project e workspace do .ai-memory.toml, também de uma pasta acima', () => {
  const raiz = mkdtempSync(join(tmpdir(), 'agy-mem-'));
  writeFileSync(join(raiz, '.ai-memory.toml'), 'workspace = "default"\nproject = "encurtador"\n');
  mkdirSync(join(raiz, 'sub'), { recursive: true });
  for (const d of [raiz, join(raiz, 'sub')]) {
    const m = projetoDaMemoria(d);
    assert.equal(m.projeto, 'encurtador');
    assert.equal(m.workspace, 'default');
    assert.equal(m.origem, 'toml');
    assert.equal(m.aviso, undefined);
  }
  const t = orientacaoDeMemoria(raiz, 'nucleo');
  assert.match(t, /project "encurtador"/);
  assert.match(t, /notes\/entrega-nucleo\.md/);
  assert.doesNotMatch(t, /Aviso/);
});

test('F26: sem TOML usa o nome da pasta e avisa', () => {
  const pasta = join(mkdtempSync(join(tmpdir(), 'agy-mem-')), 'meu-projeto');
  mkdirSync(pasta);
  const m = projetoDaMemoria(pasta);
  assert.equal(m.projeto, 'meu-projeto');
  assert.equal(m.origem, 'pasta');
  assert.match(m.aviso, /sem \.ai-memory\.toml/);
  assert.match(orientacaoDeMemoria(pasta, 'x'), /Aviso ao dono/);
  assert.notEqual(m.projeto, 'agy-sdlc');
});
