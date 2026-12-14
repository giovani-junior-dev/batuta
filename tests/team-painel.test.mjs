// O painel do Estúdio grava .agy-sdlc/team.json (e a impressão em team-origem.json) no repo do dono. Com a base aberta
// ali, a entrega local barrava por "alterações não commitadas" e o orquestrador não pode commitar na .agy-sdlc (hook).
// O hub commita sozinho o team.json quando ele é exatamente o que o painel gravou; fora disso, barra e diz o comando.
import './home-temp.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { mergear } from '../plugin/hub/lib/entrega.mjs';
import { registrarOrigem } from '../plugin/hub/lib/config-origem.mjs';
import { gravarJson } from '../plugin/hub/lib/util.mjs';

const MSG = 'chore(agy-sdlc): time salvo pelo painel do Estúdio';
const git = (cwd, ...a) => execFileSync('git', a, { cwd, encoding: 'utf8', windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const eventos = (repo) => { const a = join(repo, '.agy-sdlc', 'eventos.jsonl'); return existsSync(a) ? readFileSync(a, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)) : []; };

/** Repo com dev aberta na raiz, team.json versionado e feat/x com um commit. */
function projeto() {
  const repo = mkdtempSync(join(tmpdir(), 'agy-team-painel-'));
  execFileSync('git', ['init', '-q', '-b', 'dev', repo], { windowsHide: true, stdio: 'ignore' });
  git(repo, 'config', 'user.name', 'dono'); git(repo, 'config', 'user.email', 'dono@local');
  writeFileSync(join(repo, '.gitignore'), '.agy-sdlc/eventos.jsonl\n.agy-sdlc/team-origem.json\n.agy-sdlc/wt/\n');
  mkdirSync(join(repo, '.agy-sdlc'), { recursive: true });
  gravarJson(join(repo, '.agy-sdlc', 'team.json'), { pr_base: 'dev', motores: { padrao: 'agy' }, modelos: {} });
  writeFileSync(join(repo, 'base.txt'), 'base\n');
  git(repo, 'add', '.'); git(repo, 'commit', '-q', '-m', 'base');
  git(repo, 'branch', 'feat/x', 'dev');
  const wt = join(repo, '.agy-sdlc', 'wt', 'x');
  git(repo, 'worktree', 'add', '-q', wt, 'feat/x');
  writeFileSync(join(wt, 'feature.txt'), 'feature\n'); git(wt, 'add', '.'); git(wt, 'commit', '-q', '-m', 'feature');
  return { repo, sha: git(repo, 'rev-parse', 'feat/x') };
}

/** O que o painel faz ao salvar (salvarTime): registra a origem e grava o team.json. */
function salvarPeloPainel(repo, novo) {
  const arq = join(repo, '.agy-sdlc', 'team.json');
  const antes = JSON.parse(readFileSync(arq, 'utf8'));
  registrarOrigem(repo, novo, antes);
  gravarJson(arq, novo);
}
const timeNovo = { pr_base: 'dev', motores: { padrao: 'opencode', dev: 'claude' }, modelos: {}, estudio: { esforco_orq: 'high' } };

test('team.json salvo pelo painel: o hub commita só ele na base e a entrega segue', () => {
  const { repo, sha } = projeto();
  salvarPeloPainel(repo, timeNovo);
  const r = mergear(repo, { branch: 'feat/x', slug: 'x' }, 'dev', sha);
  assert.equal(r.via, 'local');
  assert.equal(git(repo, 'status', '--porcelain', '--untracked-files=no'), '');
  const msgs = git(repo, 'log', '--format=%s', 'dev').split('\n');
  assert.ok(msgs.includes(MSG), msgs.join(' | '));
  const commit = git(repo, 'log', '--format=%H', '--grep', MSG, '-F', 'dev');
  assert.equal(git(repo, 'show', '--name-only', '--format=', commit), '.agy-sdlc/team.json');
  assert.doesNotMatch(git(repo, 'log', '-1', '--format=%B', commit), /co-authored-by/i);
  assert.deepEqual(JSON.parse(git(repo, 'show', `${commit}:.agy-sdlc/team.json`)), timeNovo);
  const ev = eventos(repo).filter((e) => e.tipo === 'team_commit');
  assert.equal(ev.length, 1);
  assert.equal(ev[0].slug, 'x'); assert.equal(ev[0].base, 'dev'); assert.equal(ev[0].commit, commit);
});

test('team.json mudado à mão (sem registro do painel): barra e diz o comando exato', () => {
  const { repo, sha } = projeto();
  gravarJson(join(repo, '.agy-sdlc', 'team.json'), timeNovo);
  const antes = git(repo, 'rev-parse', 'dev');
  assert.throws(() => mergear(repo, { branch: 'feat/x', slug: 'x' }, 'dev', sha), (e) => {
    assert.match(e.message, /alterações não commitadas/);
    assert.match(e.message, /\.agy-sdlc\/team\.json/);
    assert.match(e.message, /não é o que o painel do Estúdio gravou/);
    assert.ok(e.message.includes(`git -C "${git(repo, 'rev-parse', '--show-toplevel')}" commit -m "${MSG}" -- .agy-sdlc/team.json`), e.message);
    return true;
  });
  assert.equal(git(repo, 'rev-parse', 'dev'), antes);
  assert.equal(eventos(repo).filter((e) => e.tipo === 'team_commit').length, 0);
});

test('painel salvou, mas depois mudou à mão um campo fora da impressão de config: barra', () => {
  const { repo, sha } = projeto();
  salvarPeloPainel(repo, timeNovo);
  gravarJson(join(repo, '.agy-sdlc', 'team.json'), { ...timeNovo, pr_base: 'main' });
  const antes = git(repo, 'rev-parse', 'dev');
  assert.throws(() => mergear(repo, { branch: 'feat/x', slug: 'x' }, 'dev', sha), /não é o que o painel do Estúdio gravou/);
  assert.equal(git(repo, 'rev-parse', 'dev'), antes);
});

test('team.json do painel com outro arquivo sujo na base: não commita nada e barra', () => {
  const { repo, sha } = projeto();
  salvarPeloPainel(repo, timeNovo);
  writeFileSync(join(repo, 'base.txt'), 'mexido\n');
  const antes = git(repo, 'rev-parse', 'dev');
  assert.throws(() => mergear(repo, { branch: 'feat/x', slug: 'x' }, 'dev', sha), (e) => /alterações não commitadas/.test(e.message) && /base\.txt/.test(e.message) && /é o do painel, mas há outros arquivos sujos/.test(e.message));
  assert.equal(git(repo, 'rev-parse', 'dev'), antes);
  assert.match(git(repo, 'status', '--porcelain', '--untracked-files=no'), /team\.json/);
});
