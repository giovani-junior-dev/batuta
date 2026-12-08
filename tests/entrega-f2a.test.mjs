import './home-temp.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { traduzirErroGit } from '../plugin/hub/lib/erros-git.mjs';
import { mergear } from '../plugin/hub/lib/entrega.mjs';

const git = (cwd, ...args) => execFileSync('git', ['-c', 'user.name=teste', '-c', 'user.email=teste@local', ...args], { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true }).trim();

function ghFalso(dir, bare, mergeSha, sha) {
  const gh = join(dir, 'gh.cjs');
  writeFileSync(gh, `const cp=require('child_process');const a=process.argv.slice(2);if(a[0]==='--version')process.exit(0);if(a[0]==='pr'&&a[1]==='merge'&&a[2]==='--help'){console.log('--match-head-commit SHA');process.exit(0)}if(a[0]==='pr'&&a[1]==='view'&&a.includes('number,url,state,baseRefName')){console.log(JSON.stringify({number:7,url:'https://github.com/x/y/pull/7',state:'OPEN',baseRefName:'dev'}));process.exit(0)}if(a[0]==='pr'&&a[1]==='view'){console.log(JSON.stringify({mergeable:'MERGEABLE',headRefOid:${JSON.stringify(sha)}}));process.exit(0)}if(a[0]==='pr'&&a[1]==='merge'){cp.execFileSync('git',['update-ref','refs/heads/dev',${JSON.stringify(mergeSha)}],{cwd:${JSON.stringify(bare)}});process.exit(0)}process.exit(1)`);
  return gh;
}

test('traduzirErroGit reconhece erros de credencial e ignora outros erros', () => {
  assert.equal(traduzirErroGit("fatal: could not read Username for 'https://github.com'"), 'credencial do git ausente: rode "gh auth setup-git" (e confira "gh auth status") e entregue de novo');
  assert.equal(traduzirErroGit('merge conflict'), null);
  for (const msg of ['Authentication failed', 'terminal prompts disabled', 'could not read Password', 'Permission denied (publickey)']) assert.ok(traduzirErroGit(msg), msg);
});

test('mergear traduz falha de credencial no push do GitHub', () => {
  const dir = mkdtempSync(join(tmpdir(), 'agy-entrega-auth-'));
  const repo = join(dir, 'repo');
  const bare = join(dir, 'github.com', 'origin.git'); mkdirSync(join(dir, 'github.com'), { recursive: true });
   execFileSync('git', ['init', '-q', '-b', 'dev', repo], { windowsHide: true });
  git(repo, 'config', 'user.name', 'teste'); git(repo, 'config', 'user.email', 'teste@local');
  writeFileSync(join(repo, 'base.txt'), 'base'); git(repo, 'add', '.'); git(repo, 'commit', '-q', '-m', 'base');
  git(repo, 'checkout', '-q', '-b', 'feat/x'); writeFileSync(join(repo, 'feature.txt'), 'feature'); git(repo, 'add', '.'); git(repo, 'commit', '-q', '-m', 'feature');
  const sha = git(repo, 'rev-parse', 'HEAD');
   execFileSync('git', ['init', '-q', '--bare', bare], { windowsHide: true });
  git(repo, 'push', '-q', bare, 'HEAD^:refs/heads/dev');
  git(repo, 'remote', 'add', 'origin', bare);
  git(repo, 'config', 'remote.origin.pushurl', bare);
  const hook = join(repo, '.git', 'hooks', 'pre-push');
  writeFileSync(hook, '#!/bin/sh\nprintf "%s\\n" "fatal: could not read Username for https://github.com" >&2\nexit 1\n'); chmodSync(hook, 0o755);
  const gh = ghFalso(dir, bare, sha, sha);
  process.env.AGY_SDLC_GH_BIN = `${process.execPath}|${gh}`;
  try {
    assert.throws(() => mergear(repo, { branch: 'feat/x', slug: 'x' }, 'dev', sha), /credencial do git ausente: rode "gh auth setup-git"/);
  } finally { delete process.env.AGY_SDLC_GH_BIN; }
});

test('mergear atualiza a base local após o merge no GitHub e avisa se estiver suja', () => {
  for (const suja of [false, true]) {
    const dir = mkdtempSync(join(tmpdir(), 'agy-entrega-base-'));
    const repo = join(dir, 'repo'); const bare = join(dir, 'github.com', 'origin.git'); mkdirSync(join(dir, 'github.com'), { recursive: true });
     execFileSync('git', ['init', '-q', '-b', 'dev', repo], { windowsHide: true });
    git(repo, 'config', 'user.name', 'teste'); git(repo, 'config', 'user.email', 'teste@local');
    writeFileSync(join(repo, 'base.txt'), 'base'); git(repo, 'add', '.'); git(repo, 'commit', '-q', '-m', 'base');
    const inicio = git(repo, 'rev-parse', 'HEAD');
    git(repo, 'checkout', '-q', '-b', 'feat/x'); writeFileSync(join(repo, 'feature.txt'), 'feature'); git(repo, 'add', '.'); git(repo, 'commit', '-q', '-m', 'feature');
    const sha = git(repo, 'rev-parse', 'HEAD');
     execFileSync('git', ['init', '-q', '--bare', bare], { windowsHide: true }); git(repo, 'push', '-q', bare, 'dev');
    git(repo, 'remote', 'add', 'origin', bare); git(repo, 'config', 'remote.origin.pushurl', bare);
    const wt = join(dir, 'base-wt'); git(repo, 'worktree', 'add', '-q', wt, 'dev');
    const tree = git(repo, 'read-tree', '-m', 'dev', 'feat/x');
    const mergeTree = git(repo, 'write-tree');
    const mergeSha = git(repo, 'commit-tree', mergeTree, '-p', 'dev', '-p', 'feat/x', '-m', 'merge');
    git(repo, 'reset', '-q', 'feat/x');
    git(repo, 'push', '-q', bare, `${mergeSha}:refs/heads/staged-merge`);
    if (suja) writeFileSync(join(wt, 'nao-rastreado.txt'), 'local');
    const gh = ghFalso(dir, bare, mergeSha, sha);
    process.env.AGY_SDLC_GH_BIN = `${process.execPath}|${gh}`;
    try {
      const resultado = mergear(repo, { branch: 'feat/x', slug: 'x' }, 'dev', sha);
      if (suja) {
        assert.equal(resultado.base_local, 'nao_atualizada'); assert.match(resultado.aviso_base, /alterações locais/);
        assert.equal(git(wt, 'rev-parse', 'HEAD'), inicio);
      } else {
        assert.equal(resultado.base_local, 'atualizada', resultado.aviso_base);
        assert.equal(git(wt, 'rev-parse', 'HEAD'), git(repo, 'rev-parse', 'origin/dev'));
      }
    } finally { delete process.env.AGY_SDLC_GH_BIN; }
  }
});

test('mergear atualiza a base local sem worktree aberto usando o refspec da branch remota', () => {
  const dir = mkdtempSync(join(tmpdir(), 'agy-entrega-sem-wt-'));
  const repo = join(dir, 'repo'); const bare = join(dir, 'github.com', 'origin.git'); mkdirSync(join(dir, 'github.com'), { recursive: true });
  execFileSync('git', ['init', '-q', '-b', 'dev', repo], { windowsHide: true });
  git(repo, 'config', 'user.name', 'teste'); git(repo, 'config', 'user.email', 'teste@local');
  writeFileSync(join(repo, 'base.txt'), 'base'); git(repo, 'add', '.'); git(repo, 'commit', '-q', '-m', 'base');
  git(repo, 'checkout', '-q', '-b', 'feat/x'); writeFileSync(join(repo, 'feature.txt'), 'feature'); git(repo, 'add', '.'); git(repo, 'commit', '-q', '-m', 'feature');
  const sha = git(repo, 'rev-parse', 'HEAD');
  execFileSync('git', ['init', '-q', '--bare', bare], { windowsHide: true }); git(repo, 'push', '-q', bare, 'dev');
  git(repo, 'remote', 'add', 'origin', bare); git(repo, 'config', 'remote.origin.pushurl', bare);
  git(repo, 'read-tree', '-m', 'dev', 'feat/x');
  const tree = git(repo, 'write-tree');
  const mergeSha = git(repo, 'commit-tree', tree, '-p', 'dev', '-p', 'feat/x', '-m', 'merge');
  git(repo, 'push', '-q', bare, `${mergeSha}:refs/heads/staged-merge`);
  const gh = ghFalso(dir, bare, mergeSha, sha);
  process.env.AGY_SDLC_GH_BIN = `${process.execPath}|${gh}`;
  try {
    const resultado = mergear(repo, { branch: 'feat/x', slug: 'x' }, 'dev', sha);
    assert.equal(resultado.base_local, 'atualizada', resultado.aviso_base);
    assert.equal(git(repo, 'rev-parse', 'dev'), git(repo, 'rev-parse', 'origin/dev'));
  } finally { delete process.env.AGY_SDLC_GH_BIN; }
});

test('freios.js implementa confirmação em dois cliques e textos em pt/en/es', () => {
  const js = readFileSync(new URL('../plugin/estudio/public/mod/freios.js', import.meta.url), 'utf8');
  assert.doesNotMatch(js, /confirm\(/);
  for (const chave of ['freios.confirmar', 'freios.entregando']) assert.equal((js.match(new RegExp(`'${chave.replace('.', '\\.')}':`, 'g')) || []).length, 3, chave);
});
