// E6 / W4e (LB8): a base do projeto fica limpa. Arquivo de execução do hub não aparece no git status (.gitignore completo, e
// atualizado em projeto adotado numa versão antiga); planejamento que o orquestrador editou na base durante a demanda não
// trava a entrega: o hub o leva ao merge (F40 estendido).
import './home-temp.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { acrescentarIgnorados, LINHAS_IGNORADAS, linhasFaltando } from '../plugin/hub/lib/gitignore.mjs';
import { mergear } from '../plugin/hub/lib/entrega.mjs';
import { lerJsonl } from '../plugin/hub/lib/util.mjs';
import { projetoHub } from './projeto-hub.mjs';

const git = (cwd, ...a) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...a], { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true }).trim();
const ignorado = (repo, f) => { try { execFileSync('git', ['check-ignore', '-q', '--no-index', f], { cwd: repo, windowsHide: true, stdio: 'ignore' }); return true; } catch { return false; } };

test('o .gitignore do hub cobre todo arquivo de execução (inclusive os de fase e os que ainda não existem) e não esconde o planejamento', () => {
  const repo = mkdtempSync(join(tmpdir(), 'agy-gi-'));
  git(repo, 'init', '-q', '-b', 'main');
  acrescentarIgnorados(join(repo, '.gitignore'));
  for (const f of [
    '.agy-sdlc/ids-plano/run-1.json', '.agy-sdlc/motor-fora-do-ar.json', '.agy-sdlc/plano-hash.json', '.agy-sdlc/laco.json', '.agy-sdlc/pausa.json',
    '.agy-sdlc/arquivo-que-uma-versao-futura-grava.json', 'specs/s/pipeline.json', 'specs/s/revisao.json', 'specs/s/revisao-fase-2.json',
    'specs/s/rubrica-revisao.md', 'specs/s/rubrica-revisao-fase-3.md', 'specs/s/gaps-aprovacao-fase1.json', 'specs/s/runs/r1/x.log', 'specs/s/.lock',
  ]) assert.equal(ignorado(repo, f), true, `deveria ser ignorado: ${f}`);
  for (const f of [
    '.agy-sdlc/team.json', 'specs/s/SPEC.md', 'specs/s/tarefas/dev-1.md', 'specs/s/orientacao.md', 'specs/s/stories/stories.md', 'specs/s/fases/f1/tarefas/dev-1.md',
    'intent/s.md', 'docs/planos/s/plano.html', 'VISION.md',
  ]) assert.equal(ignorado(repo, f), false, `não pode ser ignorado: ${f}`);
});

test('acrescentarIgnorados não duplica: adotar de novo, ou um .gitignore antigo, só ganha o que falta', () => {
  const dir = mkdtempSync(join(tmpdir(), 'agy-gi2-'));
  const arq = join(dir, '.gitignore');
  writeFileSync(arq, 'node_modules\n.agy-sdlc/wt/\nspecs/*/runs/\n');
  const antes = acrescentarIgnorados(arq);
  assert.ok(antes.length > 0 && !antes.includes('.agy-sdlc/wt/') && !antes.includes('specs/*/runs/'));
  assert.deepEqual(acrescentarIgnorados(arq), [], 'segunda vez: nada a acrescentar');
  const linhas = readFileSync(arq, 'utf8').split(/\r?\n/).filter((l) => l && !l.startsWith('#'));
  assert.equal(new Set(linhas).size, linhas.length, 'nenhuma linha repetida');
  assert.deepEqual(linhasFaltando(readFileSync(arq, 'utf8')), []);
  assert.ok(LINHAS_IGNORADAS.includes('specs/*/revisao-fase-*.json'));
});

test('init em projeto adotado numa versão antiga: completa o .gitignore, commita só ele na base e não duplica no init seguinte', { timeout: 170000 }, () => {
  const t = projetoHub({ iniciar: false });
  git(t.repo, 'checkout', '-q', 'dev');
  writeFileSync(join(t.repo, '.gitignore'), '.agy-sdlc/wt/\n.agy-sdlc/eventos.jsonl\nspecs/*/runs/\nspecs/*/.lock\ncenario.json\nfake-estado.json\nfake-estado.json.d/\nrubrica.md\n');
  git(t.repo, 'add', '.gitignore'); git(t.repo, 'commit', '-q', '-m', 'gitignore antigo');
  const i = t.hub('init', 'todo', '--adw', 'hotfix');
  assert.equal(i.ok, true, JSON.stringify(i));
  assert.equal(i.gitignore_atualizado?.commit, 'commitado', JSON.stringify(i.gitignore_atualizado));
  const texto = readFileSync(join(t.repo, '.gitignore'), 'utf8');
  for (const l of ['specs/*/pipeline.json', 'specs/*/revisao-fase-*.json', '.agy-sdlc/ids-plano/', '.agy-sdlc/*', '!.agy-sdlc/team.json']) assert.ok(texto.split(/\r?\n/).includes(l), l);
  assert.equal(git(t.repo, 'status', '--porcelain', '--', '.gitignore'), '', '.gitignore commitado na base');
  assert.match(git(t.repo, 'log', '-3', '--format=%s'), /\.gitignore com os arquivos de execução/);
  t.demanda('outra');
  const j = t.hub('init', 'outra', '--adw', 'hotfix');
  assert.equal(j.ok, true, JSON.stringify(j));
  assert.equal(j.gitignore_atualizado, undefined, 'nada a acrescentar');
  const linhas = readFileSync(join(t.repo, '.gitignore'), 'utf8').split(/\r?\n/).filter((l) => l && !l.startsWith('#'));
  assert.equal(new Set(linhas).size, linhas.length);
});

test('projeto sem o marcador do hub no .gitignore não é tocado pelo init', { timeout: 170000 }, () => {
  const t = projetoHub({ iniciar: false });
  git(t.repo, 'checkout', '-q', 'dev');
  writeFileSync(join(t.repo, '.gitignore'), 'node_modules\ncenario.json\nfake-estado.json\nfake-estado.json.d/\nrubrica.md\n.agy-sdlc/\n');
  git(t.repo, 'add', '.gitignore'); git(t.repo, 'commit', '-q', '-m', 'gi');
  const i = t.hub('init', 'todo', '--adw', 'hotfix');
  assert.equal(i.ok, true, JSON.stringify(i));
  assert.equal(i.gitignore_atualizado, undefined);
});

test('fluxo completo de uma demanda: o git status da base só mostra planejamento versionado (nada de execução)', { timeout: 170000 }, () => {
  const t = projetoHub({ iniciar: false });
  git(t.repo, 'checkout', '-q', 'dev');
  writeFileSync(join(t.repo, '.gitignore'), `${LINHAS_IGNORADAS.join('\n')}\ncenario.json\nfake-estado.json*\nrubrica.md\n`);
  git(t.repo, 'add', '.gitignore'); git(t.repo, 'commit', '-q', '-m', 'gitignore do hub');
  assert.equal(t.hub('init', 'todo', '--adw', 'hotfix').ok, true);
  for (let k = 0; k < 6; k++) { const r = t.hub('stage', 'todo'); if (r.estado !== 'rodando' || r.resultado !== 'pass') break; }
  const sujos = git(t.repo, 'status', '--porcelain', '--untracked-files=all').split('\n').filter(Boolean).map((l) => l.slice(3));
  const versionado = (f) => /^(\.agy-sdlc\/team\.json|intent\/[^/]+\.md|specs\/[^/]+\/(SPEC\.md|orientacao\.md|tarefas\/[^/]+\.md|stories\/.+|fases\/.+\/tarefas\/.+)|docs\/.+)$/.test(f);
  assert.deepEqual(sujos.filter((f) => !versionado(f)), [], `arquivo de execução fora do .gitignore: ${sujos.join(', ')}`);
});

// ---------------------------------------------------------------- planejamento editado na base (F40 estendido)
function cenario({ rastreadoNaBase = false, soltoNaBase = null, editadoNaBase = null, outro = null } = {}) {
  const repo = mkdtempSync(join(tmpdir(), 'agy-w4e-'));
  git(repo, 'init', '-q', '-b', 'dev');
  writeFileSync(join(repo, 'base.txt'), 'base');
  mkdirSync(join(repo, 'specs', 'x', 'tarefas'), { recursive: true });
  if (rastreadoNaBase) writeFileSync(join(repo, 'specs', 'x', 'tarefas', 'dev-1.md'), 'Arquivos seus (só estes): a.js\n');
  git(repo, 'add', '.'); git(repo, 'commit', '-q', '-m', 'base');
  git(repo, 'checkout', '-q', '-b', 'feat/x');
  writeFileSync(join(repo, 'specs', 'x', 'tarefas', 'dev-1.md'), 'Arquivos seus (só estes): a.js\n');
  writeFileSync(join(repo, 'feito.js'), 'ok\n');
  git(repo, 'add', '.'); git(repo, 'commit', '-q', '-m', 'feat');
  const sha = git(repo, 'rev-parse', 'HEAD');
  git(repo, 'checkout', '-q', 'dev');
  mkdirSync(join(repo, 'specs', 'x', 'tarefas'), { recursive: true });
  if (soltoNaBase !== null) writeFileSync(join(repo, 'specs', 'x', 'tarefas', 'dev-1.md'), soltoNaBase);
  if (editadoNaBase !== null) writeFileSync(join(repo, 'specs', 'x', 'tarefas', 'dev-1.md'), editadoNaBase);
  if (outro) writeFileSync(join(repo, outro.arquivo), outro.texto);
  return { repo, sha };
}
const entregar = (repo, sha) => mergear(repo, { branch: 'feat/x', slug: 'x' }, 'dev', sha);
const eventos = (repo) => lerJsonl(join(repo, '.agy-sdlc', 'eventos.jsonl'));

test('F40+: tarefa solta DIFERENTE na base (o orquestrador a editou) vai ao merge; nada se perde e a base fica limpa', () => {
  const { repo, sha } = cenario({ soltoNaBase: 'Arquivos seus (só estes): a.js, b.js\n' });
  const branchAntes = git(repo, 'rev-parse', 'feat/x');
  const r = entregar(repo, sha);
  assert.equal(r.via, 'local');
  assert.equal(git(repo, 'show', 'HEAD:specs/x/tarefas/dev-1.md'), 'Arquivos seus (só estes): a.js, b.js');
  assert.equal(git(repo, 'show', 'HEAD:feito.js'), 'ok');
  assert.equal(git(repo, 'status', '--porcelain', '--', 'specs'), '');
  assert.equal(git(repo, 'rev-parse', 'feat/x'), branchAntes, 'o commit revisado da branch não mexe');
  assert.ok(git(repo, 'merge-base', '--is-ancestor', sha, 'HEAD') === '', 'o commit conferido está na base');
  const ev = eventos(repo).find((e) => e.tipo === 'planejamento_base_commitado');
  assert.ok(ev, 'evento planejamento_base_commitado');
  assert.deepEqual(ev.arquivos, ['specs/x/tarefas/dev-1.md']);
});

test('F40+: tarefa RASTREADA e editada na base durante a demanda também não recusa a entrega: vale a versão mais nova', () => {
  const { repo, sha } = cenario({ rastreadoNaBase: true, editadoNaBase: 'Arquivos seus (só estes): a.js, b.js\n' });
  const r = entregar(repo, sha);
  assert.equal(r.via, 'local');
  assert.equal(git(repo, 'show', 'HEAD:specs/x/tarefas/dev-1.md'), 'Arquivos seus (só estes): a.js, b.js');
  assert.equal(git(repo, 'status', '--porcelain', '-uno'), '');
  assert.ok(eventos(repo).some((e) => e.tipo === 'planejamento_base_commitado'));
});

test('F40+: cópia da base igual à da branch é removida (sem commit extra), como antes', () => {
  const { repo, sha } = cenario({ soltoNaBase: 'Arquivos seus (só estes): a.js\n' });
  const antes = git(repo, 'rev-list', '--count', 'dev');
  entregar(repo, sha);
  assert.ok(eventos(repo).some((e) => e.tipo === 'planejamento_solto_removido'));
  assert.ok(!eventos(repo).some((e) => e.tipo === 'planejamento_base_commitado'));
  assert.equal(git(repo, 'rev-list', '--count', 'dev'), String(Number(antes) + 2), 'só o merge e o commit da branch entram');
});

test('F40+: arquivo sujo fora do planejamento continua recusando a entrega, dizendo qual', () => {
  const { repo, sha } = cenario({ rastreadoNaBase: true, editadoNaBase: 'Arquivos seus (só estes): a.js, b.js\n', outro: { arquivo: 'base.txt', texto: 'mudei à mão' } });
  assert.throws(() => entregar(repo, sha), /alterações não commitadas \(base\.txt\)/);
  assert.equal(readFileSync(join(repo, 'base.txt'), 'utf8'), 'mudei à mão');
  assert.equal(existsSync(join(repo, 'feito.js')), false, 'nada foi juntado');
  assert.equal(readFileSync(join(repo, 'specs', 'x', 'tarefas', 'dev-1.md'), 'utf8').replace(/\r/g, ''), 'Arquivos seus (só estes): a.js, b.js\n', 'o planejamento do orquestrador não foi tocado na recusa');
});

test('commitarIgnorados: base main/master nunca recebe commit do hub; o aviso manda o dono commitar', async () => {
  const { commitarIgnorados } = await import('../plugin/hub/lib/gitignore.mjs');
  for (const base of ['main', 'master', 'dev']) {
    const repo = mkdtempSync(join(tmpdir(), 'agy-gi-prot-'));
    git(repo, 'init', '-q', '-b', base);
    writeFileSync(join(repo, '.gitignore'), '.agy-sdlc/wt/\n');
    git(repo, 'add', '.'); git(repo, 'commit', '-q', '-m', 'init');
    acrescentarIgnorados(join(repo, '.gitignore')); // o init completou o arquivo: sujo na base
    const antes = git(repo, 'rev-parse', 'HEAD');
    const r = commitarIgnorados(repo, base);
    if (base === 'dev') { assert.equal(r.status, 'commitado'); continue; }
    assert.equal(r.status, 'protegida', base);
    assert.match(r.motivo, /commite|dono/i);
    assert.equal(git(repo, 'rev-parse', 'HEAD'), antes, `nenhum commit em ${base}`);
    assert.match(git(repo, 'status', '--porcelain', '--', '.gitignore'), /^ ?M/, 'o arquivo segue sujo para o dono commitar');
  }
});
