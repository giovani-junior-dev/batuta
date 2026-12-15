// Validação real da etapa 5: texto das tarefas com <code> (F9), dev preso à fase dele (F10) e preparo repetido do worktree (F11).
import './home-temp.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { arquivosDeFaseFutura, tarefaDaFase } from '../plugin/hub/lib/fases.mjs';
import { gapsDeFaseFutura, inicioDaFase } from '../plugin/hub/lib/barreira-fase.mjs';
import { gerarDoPlano, hashDoPlano, lerPlano } from '../plugin/hub/lib/plano.mjs';
import { impressaoDeDependencias, prepararWorktree, prepararWorktreeSync } from '../plugin/hub/lib/worktrees.mjs';
import { projetoHub } from './projeto-hub.mjs';

const EV = '<span class="evid" data-run=""></span>';
const li = (id, tipo, extra, texto) => `<li data-id="${id}" data-tipo="${tipo}"${extra}><code class="status">[]</code> ${texto} ${EV}</li>`;
const planoDe = (fases, slug = 'todo') => `<!doctype html>
<html lang="pt-BR"><body data-slug="${slug}" data-intent="intent/${slug}.md">
<h1>Plano</h1>
<section id="objetivo">Lista.</section><section id="contrato">C</section><section id="comportamento">B</section><section id="nao-fazer">N</section>
${fases.map((itens, i) => `<div class="phase" data-fase="${i + 1}" data-status="approved"><ul>\n${itens.join('\n')}\n</ul></div>`).join('\n')}
</body></html>
`;

// ------------------------------------------------------------------ F9
test('F9: <code> do texto da tarefa vira crase; só a caixa de status e a evidência saem', () => {
  const html = planoDe([[
    li('T1.1', 'tarefa', ' data-dono="dev-1" data-arquivos="package.json"', 'criar <code>package.json</code> com o script <code>npm start</code> e a rota <code>GET /a&amp;b</code>'),
    li('A1', 'aceite', '', 'rodar <code>npm start</code> sobe'),
  ]]);
  const p = lerPlano(html);
  const t = p.fases[0].itens[0];
  assert.equal(t.texto, 'criar `package.json` com o script `npm start` e a rota `GET /a&b`');
  assert.equal(t.status, '[]');
  assert.equal(p.fases[0].itens[1].texto, 'rodar `npm start` sobe');
  const { spec, tarefas } = gerarDoPlano(p, hashDoPlano(html));
  assert.match(spec, /\| package\.json \| dev-1 \| criar `package\.json` com o script `npm start`/);
  assert.match(tarefas['dev-1'], /^# dev-1: criar `package\.json` com o script `npm start`/m);
});

// ------------------------------------------------------------------ F10
const dois = () => lerPlano(planoDe([
  [li('T1', 'tarefa', ' data-dono="dev-1" data-arquivos="src/a.mjs src/dir/"', 'Primeiro'), li('T9', 'tarefa', ' data-dono="dev-2" data-arquivos="src/b.mjs"', 'Do outro')],
  [li('T2', 'tarefa', ' data-dono="dev-1" data-arquivos="src/futuro.mjs src/a.mjs src/f2/**"', 'Segundo'), li('T3', 'tarefa', ' data-dono="dev-2" data-arquivos="src/outro.mjs"', 'Do outro 2')],
]));

test('F10: arquivosDeFaseFutura barra só o que é de tarefa futura do mesmo dev', () => {
  const p = dois();
  const r = arquivosDeFaseFutura(p, 1, 'dev-1', ['src/a.mjs', 'src/futuro.mjs', 'src/helper.mjs', 'src/dir/x.mjs', 'src/f2/n/y.mjs', 'src/outro.mjs']);
  assert.deepEqual(r.map((x) => [x.arquivo, x.tarefa, x.fase]), [['src/futuro.mjs', 'T2', 2], ['src/f2/n/y.mjs', 'T2', 2]]);
  assert.deepEqual(arquivosDeFaseFutura(p, 2, 'dev-1', ['src/futuro.mjs', 'src/a.mjs']), [], 'na última fase nada é futuro');
});

test('F10: o texto da tarefa no prompt do dev lista só as tarefas da fase', () => {
  const p = dois();
  const html = planoDe([[li('T1', 'tarefa', ' data-dono="dev-1" data-arquivos="src/a.mjs"', 'Primeiro')], [li('T2', 'tarefa', ' data-dono="dev-1" data-arquivos="src/futuro.mjs"', 'Segundo')]]);
  const { tarefas } = gerarDoPlano(lerPlano(html), 'h');
  assert.match(tarefas['dev-1'], /tarefas T1, T2/);
  const f1 = tarefaDaFase(tarefas['dev-1'], lerPlano(html), 1, 'dev-1');
  assert.match(f1, /tarefas T1$/m); assert.doesNotMatch(f1, /T2|futuro|Segundo/);
  assert.match(f1, /^# dev-1: Primeiro$/m); assert.match(f1, /Arquivos seus \(só estes\): src\/a\.mjs$/m);
  assert.equal(tarefaDaFase(tarefas['dev-1'], p, 1, 'dev-9'), tarefas['dev-1'], 'dono sem tarefa na fase: texto intacto');
});

const SPEC_PLANO = (hash) => `<!-- gerado de docs/planos/todo/plano.html em ${hash}; não edite -->\n# SPEC\n`;
function demandaDeFases(plano, cenario = {}) {
  const t = projetoHub({ cenario, time: { verify: { cmd: 'node -e "process.exit(0)"', timeout_s: 60 } }, iniciar: false });
  mkdirSync(join(t.repo, 'docs', 'planos', 'todo'), { recursive: true });
  writeFileSync(join(t.repo, 'docs', 'planos', 'todo', 'plano.html'), plano);
  writeFileSync(join(t.repo, 'specs', 'todo', 'SPEC.md'), SPEC_PLANO(hashDoPlano(plano)));
  for (const [dono, texto] of Object.entries(gerarDoPlano(lerPlano(plano), hashDoPlano(plano)).tarefas)) writeFileSync(join(t.repo, 'specs', 'todo', 'tarefas', `${dono}.md`), texto);
  const i = t.hub('init', 'todo', '--adw', 'hotfix');
  assert.equal(i.ok, true, JSON.stringify(i));
  return t;
}
const planoDoDev = (arqFase1, arqFase2) => planoDe([
  [li('T1', 'tarefa', ` data-dono="dev-1" data-arquivos="${arqFase1}"`, 'Primeiro'), li('A1', 'aceite', '', 'Primeiro funciona')],
  [li('T2', 'tarefa', ` data-dono="dev-1" data-arquivos="${arqFase2}"`, 'Segundo'), li('A2', 'aceite', '', 'Segundo funciona')],
]);

test('F10: dev que commita na fase 1 arquivo só da tarefa da fase 2 recebe o gap; o arquivo da fase 1 passa', { timeout: 300000 }, () => {
  const t = demandaDeFases(planoDoDev('arquivo-dev-1.txt', 'so-fase-2.txt'));
  const ok = t.hub('stage', 'todo');
  assert.equal(ok.resultado, 'pass', JSON.stringify(ok));
  assert.match(readFileSync(t.run('build-1', 'dev-1', 'prompt.md'), 'utf8'), /tarefas T1\n/);
  assert.doesNotMatch(readFileSync(t.run('build-1', 'dev-1', 'prompt.md'), 'utf8'), /T2|so-fase-2/);

  const ruim = demandaDeFases(planoDoDev('so-fase-1.txt', 'arquivo-dev-1.txt'));
  const r = ruim.hub('stage', 'todo');
  assert.equal(r.resultado, 'fail', JSON.stringify(r));
  const gaps = ruim.p().gaps_pendentes || [];
  assert.ok(gaps.some((g) => g.dono === 'dev-1' && /^arquivo de fase futura na integração: arquivo-dev-1\.txt \(tarefa T2, fase 2\)\. Remova-o \(git rm arquivo-dev-1\.txt\)/.test(g.descricao)), JSON.stringify(gaps));
});

// ------------------------------------------------------------------ F10b
// O diff é o da fase inteira na integração: o que a tentativa 1 levou fica barrado na 2, e apagar nunca é barrado.
test('F10b: arquivo de fase futura que a tentativa 1 levou à integração segue barrado na 2; só apagar passa', () => {
  const repo = mkdtempSync(join(tmpdir(), 'agy-f10b-'));
  const g = (...a) => execFileSync('git', ['-c', 'user.email=t@t', '-c', 'user.name=t', ...a], { cwd: repo, windowsHide: true, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  const wtDev = join(repo, '.dev1');
  const grava = (dir, nome, txt = 'x\n') => { mkdirSync(join(dir, nome, '..'), { recursive: true }); writeFileSync(join(dir, nome), txt); };
  g('init', '-q', '-b', 'main');
  grava(repo, 'base.txt'); g('add', 'base.txt'); g('commit', '-q', '-m', 'base');
  const inicio = g('rev-parse', 'HEAD').trim();
  g('worktree', 'add', '-q', '-b', 'feat/dev-1', wtDev, 'main');
  const plano = lerPlano(planoDe([
    [li('T1', 'tarefa', ' data-dono="dev-1" data-arquivos="src/a.mjs"', 'Primeiro')],
    [li('T2', 'tarefa', ' data-dono="dev-1" data-arquivos="src/futuro.mjs"', 'Segundo')],
  ]));
  const checar = () => gapsDeFaseFutura({ wt: repo, inicio, plano, fase: 1, devs: [{ dono: 'dev-1', branch: 'feat/dev-1' }] });
  const commitaDev = (msg, ...args) => { g('-C', wtDev, ...args); g('-C', wtDev, 'commit', '-q', '-m', msg); };
  try {
    // tentativa 1: o dev leva a.mjs e o arquivo da fase 2; o hub integra
    grava(wtDev, 'src/a.mjs'); grava(wtDev, 'src/futuro.mjs');
    commitaDev('dev-1 tentativa 1', 'add', 'src/a.mjs', 'src/futuro.mjs');
    g('merge', '--no-ff', '-q', '-m', 'merge dev-1 t1', 'feat/dev-1');
    assert.equal(checar().length, 1);
    // tentativa 2: o dev absorve a integração e não toca em futuro.mjs (só mexe em a.mjs); o merge traz de novo o que já estava
    g('-C', wtDev, 'merge', '--no-edit', '-q', 'main');
    grava(wtDev, 'src/a.mjs', 'y\n');
    commitaDev('dev-1 tentativa 2', 'add', 'src/a.mjs');
    g('merge', '--no-ff', '-q', '-m', 'merge dev-1 t2', 'feat/dev-1');
    const gaps = checar();
    assert.equal(gaps.length, 1, JSON.stringify(gaps));
    assert.equal(gaps[0].dono, 'dev-1');
    assert.match(gaps[0].descricao, /src\/futuro\.mjs \(tarefa T2, fase 2\)\. Remova-o \(git rm src\/futuro\.mjs\)/);
    // tentativa 3: um commit que só apaga o arquivo passa (remoção nunca é barrada), e o arquivo da fase 1 também
    g('-C', wtDev, 'merge', '--no-edit', '-q', 'main');
    commitaDev('dev-1 tentativa 3', 'rm', '-q', 'src/futuro.mjs');
    g('merge', '--no-ff', '-q', '-m', 'merge dev-1 t3', 'feat/dev-1');
    assert.deepEqual(checar(), []);
    // sem o começo da fase no histórico, a barreira não decide (null) e sem fase não faz nada
    assert.equal(gapsDeFaseFutura({ wt: repo, inicio: '0'.repeat(40), plano, fase: 1, devs: [] }), null);
    assert.deepEqual(gapsDeFaseFutura({ wt: repo, inicio, plano, fase: null, devs: [] }), []);
  } finally { rmSync(repo, { recursive: true, force: true }); }
});

test('F10b: o começo da fase é o commit do aceite dela, senão o da fase, senão o inicial', () => {
  assert.equal(inicioDaFase({ aceite: { chave: '2', commit: 'ac2' }, commit_fase: 'cf', commit_inicial: 'ci' }, 2), 'ac2');
  assert.equal(inicioDaFase({ aceite: { chave: '1', commit: 'ac1' }, commit_fase: 'cf', commit_inicial: 'ci' }, 2), 'cf');
  assert.equal(inicioDaFase({ commit_inicial: 'ci' }, 1), 'ci');
  assert.equal(inicioDaFase({}, 1), null);
});

// ------------------------------------------------------------------ F11
const gitRepo = () => {
  const repo = mkdtempSync(join(tmpdir(), 'agy-dep-'));
  const g = (...a) => execFileSync('git', ['-c', 'user.email=t@t', '-c', 'user.name=t', ...a], { cwd: repo, windowsHide: true, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  g('init', '-q', '-b', 'main');
  writeFileSync(join(repo, 'README.md'), 'x\n'); g('add', 'README.md'); g('commit', '-q', '-m', 'init');
  mkdirSync(join(repo, '.agy-sdlc'), { recursive: true });
  return { repo, g };
};

test('F11: o preparo roda de novo quando package.json/lockfile aparecem depois da marca', async () => {
  const { repo, g } = gitRepo();
  const wt = repo; // o próprio checkout serve de worktree: o que importa é a marca por caminho
  const marca = join(repo, 'preparou.txt');
  const cmd = `"${process.execPath}" -e "require('fs').appendFileSync(process.argv[1],'x')" "${marca.replace(/\\/g, '/')}"`;
  const team = { preparar: { cmd, timeout_s: 60 } };
  const conta = () => (existsSync(marca) ? readFileSync(marca, 'utf8').length : 0);

  assert.equal((await prepararWorktree(repo, wt, team)).ok, true);
  assert.equal(conta(), 1);
  assert.equal((await prepararWorktree(repo, wt, team)).ja, true, 'nada mudou: não repete');
  assert.equal(conta(), 1);

  writeFileSync(join(repo, 'package.json'), '{"name":"x"}'); g('add', 'package.json'); g('commit', '-q', '-m', 'feat: package');
  assert.equal((await prepararWorktree(repo, wt, team)).ja, undefined);
  assert.equal(conta(), 2, 'package.json novo: prepara de novo');
  assert.equal(prepararWorktreeSync(repo, wt, team).ja, true);
  assert.equal(conta(), 2);

  writeFileSync(join(repo, 'package-lock.json'), '{}');
  assert.equal(prepararWorktreeSync(repo, wt, team).ok, true);
  assert.equal(conta(), 3, 'lockfile novo: prepara de novo');
  assert.equal(prepararWorktreeSync(repo, wt, team).ja, true);
});

test('F11: sem preparar.cmd nada muda; a impressão cobre os arquivos de dependência', async () => {
  const { repo } = gitRepo();
  assert.equal(impressaoDeDependencias(repo), '');
  writeFileSync(join(repo, 'requirements-dev.txt'), 'a\n');
  const a = impressaoDeDependencias(repo);
  assert.notEqual(a, '');
  writeFileSync(join(repo, 'go.sum'), 'z\n');
  assert.notEqual(impressaoDeDependencias(repo), a);
  assert.deepEqual(await prepararWorktree(repo, repo, {}), { ok: true, feito: [] });
  assert.deepEqual(await prepararWorktree(repo, repo, { preparar: null }), { ok: true, feito: [] });
});

test('F11: marca antiga (sem impressão) num worktree que hoje tem dependências prepara uma vez a mais', async () => {
  const { repo } = gitRepo();
  const marca = join(repo, 'preparou.txt');
  const cmd = `"${process.execPath}" -e "require('fs').appendFileSync(process.argv[1],'x')" "${marca.replace(/\\/g, '/')}"`;
  const team = { preparar: { cmd, timeout_s: 60 } };
  const conta = () => (existsSync(marca) ? readFileSync(marca, 'utf8').length : 0);
  writeFileSync(join(repo, '.agy-sdlc', 'preparados.json'), JSON.stringify({ [join(repo).toLowerCase()]: { quando: 'x', feito: [] } }));
  assert.equal((await prepararWorktree(repo, repo, team)).ja, true, 'sem dependências: a marca antiga vale');
  assert.equal(conta(), 0);
  writeFileSync(join(repo, 'package.json'), '{"name":"x"}');
  assert.equal((await prepararWorktree(repo, repo, team)).ja, undefined);
  assert.equal(conta(), 1, 'com package.json: prepara uma vez');
  assert.equal((await prepararWorktree(repo, repo, team)).ja, true);
});
