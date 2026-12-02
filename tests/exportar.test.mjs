import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, writeFileSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { limpar } from '../scripts/exportar-publico.mjs';

test('exportar: limpa a cópia pública mas guarda .git e node_modules; link para pasta não é seguido', () => {
  const d = mkdtempSync(join(tmpdir(), 'agy-pub-'));
  const fora = mkdtempSync(join(tmpdir(), 'agy-fora-'));
  writeFileSync(join(fora, 'importante.txt'), 'x');
  mkdirSync(join(d, '.git')); writeFileSync(join(d, '.git', 'HEAD'), 'ref');
  mkdirSync(join(d, 'plugin', 'estudio', 'node_modules', 'ws'), { recursive: true }); writeFileSync(join(d, 'plugin', 'estudio', 'node_modules', 'ws', 'index.js'), '');
  writeFileSync(join(d, 'plugin', 'estudio', 'server.mjs'), '');
  mkdirSync(join(d, 'velho', 'sub'), { recursive: true }); writeFileSync(join(d, 'velho', 'sub', 'a.txt'), '');
  writeFileSync(join(d, 'README.md'), '');
  try { symlinkSync(fora, join(d, 'link'), 'junction'); } catch { /* sem permissão para link: o resto do teste vale */ }
  limpar(d, true);
  assert.ok(existsSync(join(d, '.git', 'HEAD')), '.git fica');
  assert.ok(existsSync(join(d, 'plugin', 'estudio', 'node_modules', 'ws', 'index.js')), 'node_modules fica');
  assert.ok(!existsSync(join(d, 'plugin', 'estudio', 'server.mjs')) && !existsSync(join(d, 'README.md')), 'arquivos saem');
  assert.ok(!existsSync(join(d, 'velho')), 'pasta vazia sai');
  assert.ok(existsSync(join(fora, 'importante.txt')), 'destino do link intacto');
  assert.ok(!existsSync(join(d, 'link')), 'o link sai');
});
