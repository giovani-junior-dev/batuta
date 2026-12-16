// F40: orientacao.md solta (não rastreada) na base não bloqueia o merge local quando é idêntica à da branch.
import './home-temp.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { mergear } from '../plugin/hub/lib/entrega.mjs';

const git = (cwd, ...a) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...a], { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true }).trim();

function cenario(textoSolto) {
  const repo = mkdtempSync(join(tmpdir(), 'agy-f40-'));
  git(repo, 'init', '-q', '-b', 'dev');
  writeFileSync(join(repo, 'base.txt'), 'base'); git(repo, 'add', '.'); git(repo, 'commit', '-q', '-m', 'base');
  git(repo, 'checkout', '-q', '-b', 'feat/x');
  mkdirSync(join(repo, 'specs', 'x'), { recursive: true });
  writeFileSync(join(repo, 'specs', 'x', 'orientacao.md'), 'use a API nova\n');
  writeFileSync(join(repo, 'feito.js'), 'ok\n');
  git(repo, 'add', '.'); git(repo, 'commit', '-q', '-m', 'feat');
  const sha = git(repo, 'rev-parse', 'HEAD');
  git(repo, 'checkout', '-q', 'dev');
  mkdirSync(join(repo, 'specs', 'x'), { recursive: true });
  writeFileSync(join(repo, 'specs', 'x', 'orientacao.md'), textoSolto);
  return { repo, sha };
}

test('F40: cópia solta idêntica à da branch é removida e o merge local passa', () => {
  const { repo, sha } = cenario('use a API nova\n');
  const r = mergear(repo, { branch: 'feat/x', slug: 'x' }, 'dev', sha);
  assert.equal(r.via, 'local');
  assert.equal(git(repo, 'show', 'HEAD:specs/x/orientacao.md'), 'use a API nova');
  assert.equal(git(repo, 'status', '--porcelain', '--', 'specs'), '');
  assert.match(readFileSync(join(repo, '.agy-sdlc', 'eventos.jsonl'), 'utf8'), /planejamento_solto_removido/);
});

test('F40: cópia solta diferente (planejamento mais novo do orquestrador) não bloqueia: vai ao merge, sem perder nada', () => {
  const { repo, sha } = cenario('texto do dono, outro\n');
  const r = mergear(repo, { branch: 'feat/x', slug: 'x' }, 'dev', sha);
  assert.equal(r.via, 'local');
  assert.equal(git(repo, 'show', 'HEAD:specs/x/orientacao.md'), 'texto do dono, outro');
  assert.equal(existsSync(join(repo, 'feito.js')), true);
  assert.equal(git(repo, 'status', '--porcelain', '--', 'specs'), '');
  assert.match(readFileSync(join(repo, '.agy-sdlc', 'eventos.jsonl'), 'utf8'), /planejamento_base_commitado/);
});
