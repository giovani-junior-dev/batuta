// LB9: o agy descarta persona com frontmatter YAML inválido ("unknown agent"). `*` no começo de item é alias em YAML.
import './home-temp.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { conferirPersonasInstaladas, errosDoFrontmatter } from '../plugin/hub/lib/persona-yaml.mjs';
import { lerLimiteDoTexto } from '../plugin/hub/lib/limite-papel.mjs';

const PLUGIN = join(fileURLToPath(new URL('..', import.meta.url)), 'plugin');
const pastas = [join(PLUGIN, 'agy-plugin', 'agents'), join(PLUGIN, 'agents')];
const personas = pastas.flatMap((p) => readdirSync(p).filter((f) => f.endsWith('.md')).map((f) => join(p, f)));

test('há personas para validar', () => assert.ok(personas.length >= 11));

for (const arq of personas) {
  test(`YAML estrito: ${arq.slice(PLUGIN.length + 1).replace(/\\/g, '/')}`, () => {
    assert.deepEqual(errosDoFrontmatter(readFileSync(arq, 'utf8')), []);
  });
}

test('validador: item de sequência começando por * & ! | > @ crase ou % sem aspas é inválido; com aspas, vale', () => {
  for (const c of ['*', '&', '!', '|', '>', '@', '`', '%']) {
    assert.equal(errosDoFrontmatter(`---\nescreve: [a/**, ${c}x]\n---\n`).length, 1, c);
    assert.deepEqual(errosDoFrontmatter(`---\nescreve: ["${c}x", '${c}y']\n---\n`), [], c);
  }
  assert.equal(errosDoFrontmatter('---\nnunca: [**]\n---\n').length, 1);
  assert.deepEqual(errosDoFrontmatter('---\nnunca: ["**"]\nescreve: []\nname: x\n---\n'), []);
  assert.equal(errosDoFrontmatter('---\nname: *x\n---\n').length, 1, 'escalar começando por *');
  assert.deepEqual(errosDoFrontmatter('---\ndescription: a * b, c & d\n---\n'), [], '* no meio é texto');
  assert.deepEqual(errosDoFrontmatter('---\nnunca: [a/**, "b, c"]\n---\n'), [], 'vírgula entre aspas');
  assert.equal(errosDoFrontmatter('sem frontmatter').length, 1);
});

test('o leitor do hub lê igual com aspas ou sem', () => {
  const a = lerLimiteDoTexto('---\nescreve: ["**"]\nnunca: ["VISION.md", "intent/**"]\n---\n');
  assert.deepEqual(a, { escreve: ['**'], nunca: ['VISION.md', 'intent/**'] });
  assert.deepEqual(lerLimiteDoTexto('---\nescreve: [**]\nnunca: [VISION.md, intent/**]\n---\n'), a);
});

function copia() {
  const base = mkdtempSync(join(tmpdir(), 'agy-personas-'));
  const origem = join(base, 'origem'); const destino = join(base, 'destino');
  cpSync(pastas[0].replace(/agents$/, ''), origem, { recursive: true });
  cpSync(origem, destino, { recursive: true });
  return { origem, destino };
}

test('conferirPersonasInstaladas: cópia igual e válida passa', () => {
  const { origem, destino } = copia();
  assert.deepEqual(conferirPersonasInstaladas({ origem, destino }), { ok: true, problemas: [] });
});

test('conferirPersonasInstaladas: cópia inválida ou diferente da do plugin aponta o arquivo', () => {
  const { origem, destino } = copia();
  const dev = join(destino, 'agents', 'sdlc-dev.md');
  writeFileSync(dev, readFileSync(dev, 'utf8').replace('escreve: ["**"]', 'escreve: [**]'));
  let r = conferirPersonasInstaladas({ origem, destino });
  assert.equal(r.ok, false);
  assert.ok(r.problemas.some((p) => /sdlc-dev\.md/.test(p) && /inválid/.test(p)), r.problemas.join('|'));
  assert.ok(r.problemas.some((p) => /sdlc-dev\.md/.test(p) && /difere/.test(p)));
  const rev = join(destino, 'agents', 'sdlc-reviewer.md');
  writeFileSync(rev, readFileSync(rev, 'utf8') + '\n');
  r = conferirPersonasInstaladas({ origem, destino });
  assert.ok(r.problemas.some((p) => /sdlc-reviewer\.md/.test(p) && /difere/.test(p)));
});

test('conferirPersonasInstaladas: persona que falta na cópia é problema; pasta ausente também', () => {
  const { origem, destino } = copia();
  writeFileSync(join(destino, 'agents', 'sdlc-dev.md'), '');
  assert.equal(existsSync(join(destino, 'agents')), true);
  assert.equal(conferirPersonasInstaladas({ origem, destino }).ok, false);
  mkdirSync(join(destino, '..', 'vazio'), { recursive: true });
  assert.equal(conferirPersonasInstaladas({ origem, destino: join(destino, '..', 'vazio') }).ok, false);
});
