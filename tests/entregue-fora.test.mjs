// Demanda concluída cujo código já entrou por fora (PR do projeto, merge à mão): o hub reconhece e para de pedir "entregar".
import './home-temp.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { lerJson, lerJsonl } from '../plugin/hub/lib/util.mjs';
import { pendencias } from '../plugin/hub/lib/ausente.mjs';
import { conteudoContido, jaNaBase, registrarJaNaBase } from '../plugin/hub/lib/entregue-fora.mjs';
import { executar, passo } from '../plugin/hub/lib/laco.mjs';

const AQUI = dirname(fileURLToPath(import.meta.url));
const HUB = join(AQUI, '..', 'plugin', 'hub', 'agy-hub.mjs');
const git = (cwd, ...a) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...a], { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true }).trim();

/** Repo com base dev e a demanda `slug` concluída na branch feat/<slug> (um commit em `arquivo`), sem entrega. */
function projeto({ slug = 'x', arquivo = 'src/x.txt', time = {} } = {}) {
  const repo = mkdtempSync(join(tmpdir(), 'agy-fora-'));
  git(repo, 'init', '-q', '-b', 'main');
  writeFileSync(join(repo, '.gitignore'), '.agy-sdlc/\nspecs/\n');
  git(repo, 'add', '.'); git(repo, 'commit', '-q', '-m', 'init');
  git(repo, 'branch', 'dev');
  mkdirSync(join(repo, '.agy-sdlc'), { recursive: true });
  writeFileSync(join(repo, '.agy-sdlc', 'team.json'), JSON.stringify({ pr_base: 'dev', verify: { cmd: '' }, ...time }));
  const p = criarDemanda(repo, slug, arquivo);
  return { repo, ponta: p, ...ferramentas(repo, slug) };
}

function criarDemanda(repo, slug, arquivo) {
  git(repo, 'checkout', '-q', '-b', `feat/${slug}`, 'dev');
  mkdirSync(join(repo, dirname(arquivo)), { recursive: true });
  writeFileSync(join(repo, arquivo), slug);
  git(repo, 'add', arquivo); git(repo, 'commit', '-q', '-m', `feat: ${slug}`);
  const ponta = git(repo, 'rev-parse', 'HEAD');
  git(repo, 'checkout', '-q', 'main');
  mkdirSync(join(repo, 'specs', slug), { recursive: true });
  writeFileSync(join(repo, 'specs', slug, 'pipeline.json'), JSON.stringify({
    slug, adw: 'hotfix', estado: 'concluido', estagio: 'fim', tentativa_build: 1, estagios: ['build', 'review'], branch: `feat/${slug}`, base: 'dev',
    historico: [{ estagio: 'build', resultado: 'pass' }, { estagio: 'review', resultado: 'pass', commit_revisado: ponta }], commit_aprovado: ponta, atualizado: '2026-12-01T00:00:00.000Z',
  }, null, 2));
  return ponta;
}

function ferramentas(repo, slug) {
  const hub = (args, env = {}) => {
    let s;
    try { s = execFileSync(process.execPath, [HUB, ...args], { cwd: repo, encoding: 'utf8', env: { ...process.env, AGY_SDLC_ESTUDIO_AUTO: '0', AGY_SDLC_ESTUDIO_REGISTRAR: '0', ...env }, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true }); } catch (e) { s = String(e.stdout); }
    return JSON.parse(s.trim().split('\n').pop());
  };
  return {
    hub,
    p: (s = slug) => lerJson(join(repo, 'specs', s, 'pipeline.json')),
    eventos: () => lerJsonl(join(repo, '.agy-sdlc', 'eventos.jsonl')),
    mergearNaBase: (s = slug) => { git(repo, 'checkout', '-q', 'dev'); git(repo, 'merge', '-q', '--no-ff', '-m', `merge ${s} à mão`, `feat/${s}`); git(repo, 'checkout', '-q', 'main'); },
  };
}

const AUSENTE = { merge: true };
const faltaEntregar = (repo, slug) => pendencias(repo, AUSENTE).some((i) => i.slug === slug && /falta entregar/.test(i.situacao));

test('jaNaBase: só vale quando a ponta da branch da demanda é ancestral da base', () => {
  const t = projeto();
  assert.equal(jaNaBase(t.repo, t.p()), null);
  t.mergearNaBase();
  const r = jaNaBase(t.repo, t.p());
  assert.equal(r.commit, t.ponta);
  assert.equal(r.base, 'dev');
});

test('jaNaBase: branch apagada depois do merge usa o commit aprovado; entregue ou não concluída nunca vale', () => {
  const t = projeto();
  t.mergearNaBase();
  git(t.repo, 'branch', '-D', 'feat/x');
  assert.equal(jaNaBase(t.repo, t.p())?.commit, t.ponta);
  assert.equal(jaNaBase(t.repo, { ...t.p(), entrega: { via: 'local' } }), null);
  assert.equal(jaNaBase(t.repo, { ...t.p(), estado: 'bloqueado' }), null);
});

test('jaNaBase: o merge pode estar só no origin/<base> (PR mergeada no GitHub, base local atrasada)', () => {
  const t = projeto();
  const bare = mkdtempSync(join(tmpdir(), 'agy-fora-orig-'));
  git(bare, 'init', '-q', '--bare');
  git(t.repo, 'remote', 'add', 'origin', bare);
  git(t.repo, 'push', '-q', 'origin', 'dev', 'feat/x');
  // O merge acontece num clone (como a PR no GitHub) e a base local não anda.
  const clone = mkdtempSync(join(tmpdir(), 'agy-fora-clone-'));
  git(clone, 'clone', '-q', bare, '.');
  git(clone, 'checkout', '-q', 'dev'); git(clone, 'merge', '-q', '--no-ff', '-m', 'pr', 'origin/feat/x'); git(clone, 'push', '-q', 'origin', 'dev');
  assert.equal(jaNaBase(t.repo, t.p()), null, 'sem fetch, o hub não inventa');
  git(t.repo, 'fetch', '-q', 'origin');
  assert.equal(jaNaBase(t.repo, t.p())?.ref, 'origin/dev');
});

test('pendencias: concluída com o código já na base não aparece como "falta entregar"', () => {
  const t = projeto();
  assert.ok(faltaEntregar(t.repo, 'x'), 'antes do merge por fora, a entrega é pendência');
  t.mergearNaBase();
  assert.ok(!faltaEntregar(t.repo, 'x'), JSON.stringify(pendencias(t.repo, AUSENTE)));
  assert.ok(!pendencias(t.repo, null, { plano: true }).some((i) => i.slug === 'x'));
});

test('registrarJaNaBase: grava a entrega via ja_na_base uma vez só, com evento, e não toca a que não está na base', () => {
  const t = projeto();
  const yPonta = criarDemanda(t.repo, 'y', 'src/y.txt');
  t.mergearNaBase('x');
  const r = registrarJaNaBase(t.repo);
  assert.deepEqual(r.map((x) => x.slug), ['x']);
  const e = t.p('x').entrega;
  assert.equal(e.via, 'ja_na_base');
  assert.equal(e.commit, t.ponta);
  assert.equal(e.base, 'dev');
  assert.match(e.quando, /^\d{4}-/);
  assert.equal(t.p('y').entrega, undefined);
  assert.ok(yPonta);
  assert.deepEqual(registrarJaNaBase(t.repo), [], 'segunda volta não regrava');
  const ev = t.eventos().filter((x) => x.tipo === 'ja_na_base');
  assert.equal(ev.length, 1);
  assert.equal(ev[0].slug, 'x');
});

test('hub: ausente --status percebe a demanda já na base, grava e não a lista', () => {
  const t = projeto();
  t.mergearNaBase();
  assert.equal(t.hub(['ausente']).ok, true);
  const s = t.hub(['ausente', '--status']);
  assert.ok(!s.pendencias.some((i) => i.slug === 'x'), JSON.stringify(s.pendencias));
  assert.equal(t.p().entrega.via, 'ja_na_base');
});

test('hub: entregar de demanda já na base registra ja_na_base em vez de refazer o merge', () => {
  const t = projeto();
  t.mergearNaBase();
  const antes = git(t.repo, 'rev-parse', 'dev');
  const r = t.hub(['entregar', 'x']);
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal(r.entrega.via, 'ja_na_base');
  assert.equal(git(t.repo, 'rev-parse', 'dev'), antes, 'nenhum merge novo');
});

test('laço: demanda concluída já na base vira a ação ja_na_base, e executar grava', async () => {
  const t = projeto({ time: { autonomia: 'escura' } });
  t.mergearNaBase();
  const acoes = passo(t.repo, Date.now(), { marcar: false });
  const a = acoes.find((x) => x.slug === 'x');
  assert.equal(a?.acao, 'ja_na_base', JSON.stringify(acoes));
  const r = await executar(t.repo, [a]);
  assert.equal(r[0].executado, true, JSON.stringify(r));
  assert.equal(t.p().entrega.via, 'ja_na_base');
});

test('entregar --fora: ref local que contém a ponta grava a entrega fora, com evento', () => {
  const t = projeto();
  git(t.repo, 'checkout', '-q', '-b', 'pr-237', 'dev'); git(t.repo, 'merge', '-q', '--no-ff', '-m', 'junta', 'feat/x'); git(t.repo, 'checkout', '-q', 'main');
  const r = t.hub(['entregar', 'x', '--fora', 'pr-237', '--motivo', 'integrada na PR 237']);
  assert.equal(r.ok, true, JSON.stringify(r));
  const e = t.p().entrega;
  assert.equal(e.via, 'fora');
  assert.equal(e.ref, 'pr-237');
  assert.equal(e.commit, git(t.repo, 'rev-parse', 'pr-237'));
  assert.equal(e.motivo, 'integrada na PR 237');
  assert.match(e.quando, /^\d{4}-/);
  const ev = t.eventos().filter((x) => x.tipo === 'entrega_fora');
  assert.equal(ev.length, 1);
  assert.equal(ev[0].ref, 'pr-237');
  assert.ok(!faltaEntregar(t.repo, 'x'));
  const de_novo = t.hub(['entregar', 'x', '--fora', 'pr-237', '--motivo', 'de novo']);
  assert.equal(de_novo.ok, false);
  assert.match(de_novo.erro, /já entregue/);
});

test('entregar --fora: recusa ref que não contém a ponta, ref inexistente e falta de motivo, sem gravar nada', () => {
  const t = projeto();
  git(t.repo, 'branch', 'outra', 'dev');
  const nao = t.hub(['entregar', 'x', '--fora', 'outra', '--motivo', 'm']);
  assert.equal(nao.ok, false);
  assert.match(nao.erro, /não contém a ponta de feat\/x/);
  assert.match(nao.erro, /1 commit/);
  const sem = t.hub(['entregar', 'x', '--fora', 'nao-existe', '--motivo', 'm']);
  assert.equal(sem.ok, false);
  assert.match(sem.erro, /não achei "nao-existe"/);
  const semMotivo = t.hub(['entregar', 'x', '--fora', 'outra']);
  assert.equal(semMotivo.ok, false);
  assert.match(semMotivo.erro, /--motivo/);
  const opcao = t.hub(['entregar', 'x', '--fora', '--upload-pack=x', '--motivo', 'm']);
  assert.equal(opcao.ok, false);
  for (const propria of ['feat/x', 'origin/feat/x', 'feat/x--dev-1']) {
    const r = t.hub(['entregar', 'x', '--fora', propria, '--motivo', 'm']);
    assert.equal(r.ok, false, propria);
    assert.match(r.erro, /própria branch da demanda/, propria);
  }
  assert.equal(t.p().entrega, undefined);
  assert.equal(t.eventos().filter((x) => x.tipo === 'entrega_fora').length, 0);
});

test('entregar --fora: busca no origin a branch remota e a PR (#N)', () => {
  const t = projeto();
  const bare = mkdtempSync(join(tmpdir(), 'agy-fora-orig-'));
  git(bare, 'init', '-q', '--bare');
  git(t.repo, 'remote', 'add', 'origin', bare);
  git(t.repo, 'push', '-q', 'origin', 'dev', 'feat/x');
  const clone = mkdtempSync(join(tmpdir(), 'agy-fora-clone-'));
  git(clone, 'clone', '-q', bare, '.');
  git(clone, 'checkout', '-q', '-b', 'pr-remota', 'origin/dev'); git(clone, 'merge', '-q', '--no-ff', '-m', 'pr', 'origin/feat/x');
  git(clone, 'push', '-q', 'origin', 'pr-remota', 'HEAD:refs/pull/237/head');
  const sha = git(clone, 'rev-parse', 'HEAD');
  const r = t.hub(['entregar', 'x', '--fora', '#237', '--motivo', 'PR 237 do projeto']);
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal(t.p().entrega.ref, '#237');
  assert.equal(t.p().entrega.commit, sha);
  // A branch remota também serve (outra demanda, mesmo remoto).
  const yPonta = criarDemanda(t.repo, 'y', 'src/y.txt');
  git(t.repo, 'push', '-q', 'origin', 'feat/y');
  git(clone, 'fetch', '-q', 'origin'); git(clone, 'merge', '-q', '--no-ff', '-m', 'y', 'origin/feat/y'); git(clone, 'push', '-q', 'origin', 'pr-remota');
  const ry = t.hub(['entregar', 'y', '--fora', 'pr-remota', '--motivo', 'na mesma PR']);
  assert.equal(ry.ok, true, JSON.stringify(ry));
  assert.ok(yPonta);
});

test('entregar --fora: demanda que toca área protegida é do dono (--confirmado), recusada para o orquestrador', () => {
  const t = projeto({ arquivo: 'infra/deploy.yml', time: { protegidos: ['infra/**'] } });
  git(t.repo, 'branch', 'pr-1', 'feat/x');
  const r = t.hub(['entregar', 'x', '--fora', 'pr-1', '--motivo', 'm']);
  assert.equal(r.ok, false);
  assert.match(r.erro, /área protegida/);
  const orq = t.hub(['entregar', 'x', '--fora', 'pr-1', '--motivo', 'm', '--confirmado'], { AGY_SDLC_ORQ: '1' });
  assert.equal(orq.ok, false);
  assert.match(orq.erro, /dono/);
  assert.equal(t.p().entrega, undefined);
  const dono = t.hub(['entregar', 'x', '--fora', 'pr-1', '--motivo', 'm', '--confirmado']);
  assert.equal(dono.ok, true, JSON.stringify(dono));
  assert.equal(t.p().entrega.por, 'dono');
});

test('entregar --fora: pausa do hub também é do dono', () => {
  const t = projeto();
  git(t.repo, 'branch', 'pr-1', 'feat/x');
  writeFileSync(join(t.repo, '.agy-sdlc', 'pausa.json'), JSON.stringify({ itens: [{ tipo: 'manual', motivo: 'dono pausou', escopo: 'tudo', desde: new Date().toISOString() }] }));
  const r = t.hub(['entregar', 'x', '--fora', 'pr-1', '--motivo', 'm']);
  assert.equal(r.ok, false, JSON.stringify(r));
  assert.match(r.erro, /pausa|pausado/);
  assert.equal(readFileSync(join(t.repo, 'specs', 'x', 'pipeline.json'), 'utf8').includes('"entrega"'), false);
});

// Squash merge: a ponta da demanda nunca vira ancestral da ref, mas o conteúdo entrou. Regra: mesclar o diff da demanda
// (merge-base(feat/<slug>, base)..feat/<slug>) na ref não muda a ref.
const squashEm = (repo, destino, origem = 'feat/x', msg = 'squash x') => {
  git(repo, 'checkout', '-q', destino); git(repo, 'merge', '-q', '--squash', origem); git(repo, 'commit', '-q', '-m', msg); git(repo, 'checkout', '-q', 'main');
};
const commitEm = (repo, branch, arquivo, conteudo, msg = `muda ${arquivo}`) => {
  git(repo, 'checkout', '-q', branch);
  mkdirSync(join(repo, dirname(arquivo)), { recursive: true });
  writeFileSync(join(repo, arquivo), conteudo);
  git(repo, 'add', arquivo); git(repo, 'commit', '-q', '-m', msg);
  git(repo, 'checkout', '-q', 'main');
};

test('squash na base: jaNaBase reconhece (modo squash) e registrarJaNaBase grava o modo', () => {
  const t = projeto();
  commitEm(t.repo, 'feat/x', 'src/b.txt', 'b');
  squashEm(t.repo, 'dev');
  assert.notEqual(git(t.repo, 'merge-base', 'dev', 'feat/x'), git(t.repo, 'rev-parse', 'feat/x'), 'squash: a ponta não é ancestral');
  const r = jaNaBase(t.repo, t.p());
  assert.equal(r?.modo, 'squash', JSON.stringify(r));
  assert.equal(r.base, 'dev');
  registrarJaNaBase(t.repo);
  const e = t.p().entrega;
  assert.equal(e.via, 'ja_na_base');
  assert.equal(e.modo, 'squash');
  assert.equal(t.eventos().find((x) => x.tipo === 'ja_na_base').modo, 'squash');
});

test('squash na branch de uma PR: entregar --fora aceita e grava via fora, modo squash', () => {
  const t = projeto();
  git(t.repo, 'branch', 'pr-9', 'dev');
  squashEm(t.repo, 'pr-9');
  const r = t.hub(['entregar', 'x', '--fora', 'pr-9', '--motivo', 'squash na PR 9']);
  assert.equal(r.ok, true, JSON.stringify(r));
  const e = t.p().entrega;
  assert.equal(e.via, 'fora');
  assert.equal(e.modo, 'squash');
  assert.equal(e.commit, git(t.repo, 'rev-parse', 'pr-9'));
  assert.equal(t.eventos().find((x) => x.tipo === 'entrega_fora').modo, 'squash');
});

test('squash parcial (falta um arquivo): --fora recusa dizendo o arquivo e jaNaBase não reconhece', () => {
  const t = projeto();
  commitEm(t.repo, 'feat/x', 'src/b.txt', 'b');
  git(t.repo, 'checkout', '-q', 'dev'); git(t.repo, 'checkout', 'feat/x', '--', 'src/x.txt'); git(t.repo, 'commit', '-q', '-m', 'só metade'); git(t.repo, 'checkout', '-q', 'main');
  assert.equal(jaNaBase(t.repo, t.p()), null);
  const r = t.hub(['entregar', 'x', '--fora', 'dev', '--motivo', 'm']);
  assert.equal(r.ok, false, JSON.stringify(r));
  assert.match(r.erro, /src\/b\.txt/);
  assert.doesNotMatch(r.erro, /src\/x\.txt/);
  assert.equal(t.p().entrega, undefined);
});

test('squash seguido de mudança em outro arquivo na ref: aceita', () => {
  const t = projeto();
  squashEm(t.repo, 'dev');
  commitEm(t.repo, 'dev', 'src/outro.txt', 'depois');
  assert.equal(jaNaBase(t.repo, t.p())?.modo, 'squash');
  const r = t.hub(['entregar', 'x', '--fora', 'dev', '--motivo', 'm']);
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal(t.p().entrega.modo, 'squash');
});

test('conflito: a ref tem outra versão do arquivo da demanda, recusa dizendo o arquivo', () => {
  const t = projeto();
  commitEm(t.repo, 'dev', 'src/x.txt', 'outra coisa');
  assert.equal(jaNaBase(t.repo, t.p()), null);
  const r = t.hub(['entregar', 'x', '--fora', 'dev', '--motivo', 'm']);
  assert.equal(r.ok, false, JSON.stringify(r));
  assert.match(r.erro, /src\/x\.txt/);
  assert.equal(t.p().entrega, undefined);
});

test('conteudoContido: merge-tree e checagem por blob concordam nos casos simples; blob é mais conservador', () => {
  const t = projeto();
  commitEm(t.repo, 'feat/x', 'src/b.txt', 'b');
  const ponta = git(t.repo, 'rev-parse', 'feat/x');
  const mb = git(t.repo, 'merge-base', 'feat/x', 'dev');
  git(t.repo, 'branch', 'cheia', 'dev'); squashEm(t.repo, 'cheia');
  git(t.repo, 'branch', 'parcial', 'dev'); git(t.repo, 'checkout', '-q', 'parcial'); git(t.repo, 'checkout', 'feat/x', '--', 'src/x.txt'); git(t.repo, 'commit', '-q', '-m', 'p'); git(t.repo, 'checkout', '-q', 'main');
  for (const metodo of ['merge-tree', 'blob']) {
    assert.equal(conteudoContido(t.repo, { ponta, ref: 'cheia', mb, metodo }).contido, true, metodo);
    const p = conteudoContido(t.repo, { ponta, ref: 'parcial', mb, metodo });
    assert.equal(p.contido, false, metodo);
    assert.deepEqual(p.arquivos, ['src/b.txt'], metodo);
    assert.equal(conteudoContido(t.repo, { ponta, ref: 'dev', mb: ponta, metodo }).contido, false, `${metodo}: diff vazio não prova nada`);
  }
  // Mudança posterior no MESMO arquivo, sem conflito: merge-tree aceita (mesclar não muda a ref), blob recusa.
  writeFileSync(join(t.repo, 'multi.txt'), 'a\n1\n2\n3\n4\n5\n6\nz\n');
  git(t.repo, 'checkout', '-q', '-b', 'feat/m', 'dev'); git(t.repo, 'add', 'multi.txt'); git(t.repo, 'commit', '-q', '-m', 'base m');
  git(t.repo, 'branch', 'base-m');
  writeFileSync(join(t.repo, 'multi.txt'), 'A\n1\n2\n3\n4\n5\n6\nz\n'); git(t.repo, 'commit', '-q', '-am', 'demanda m');
  git(t.repo, 'checkout', '-q', 'base-m'); git(t.repo, 'merge', '-q', '--squash', 'feat/m'); git(t.repo, 'commit', '-q', '-m', 'sq m');
  writeFileSync(join(t.repo, 'multi.txt'), 'A\n1\n2\n3\n4\n5\n6\nZ\n'); git(t.repo, 'commit', '-q', '-am', 'depois m');
  git(t.repo, 'checkout', '-q', 'main');
  const pm = git(t.repo, 'rev-parse', 'feat/m'); const mbm = git(t.repo, 'merge-base', 'feat/m', 'base-m');
  assert.equal(conteudoContido(t.repo, { ponta: pm, ref: 'base-m', mb: mbm, metodo: 'merge-tree' }).contido, true);
  assert.deepEqual(conteudoContido(t.repo, { ponta: pm, ref: 'base-m', mb: mbm, metodo: 'blob' }).arquivos, ['multi.txt']);
});
