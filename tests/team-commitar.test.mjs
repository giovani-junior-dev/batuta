// E6 / W4b: `team --commitar` e o item da caixa do dono. O orquestrador preenche o team.json; só o dono commita `.agy-sdlc/`.
import './home-temp.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { itensDoProjeto } from '../plugin/hub/lib/caixa.mjs';
import { validarTeam } from '../plugin/hub/lib/team-commit.mjs';
import { rotas } from '../plugin/estudio/rotas/caixa.mjs';
import { comandoDoDono } from '../plugin/hooks/dono.mjs';

const HUB = join(dirname(fileURLToPath(import.meta.url)), '..', 'plugin', 'hub', 'agy-hub.mjs');
const git = (cwd, ...a) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...a], { windowsHide: true, cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
const hub = (repo, args, env = {}) => {
  const r = spawnSync(process.execPath, [HUB, ...args, '--repo', repo], { windowsHide: true, cwd: repo, encoding: 'utf8', env: { ...process.env, AGY_SDLC_ESTUDIO_AUTO: '0', ...env } });
  let j = {};
  try { j = JSON.parse(String(r.stdout).trim().split('\n').pop()); } catch { /* sem JSON */ }
  return { status: r.status, saida: r.stdout + r.stderr, ...j };
};
const TEAM = { pr_base: 'main', verify: { cmd: 'npm test', timeout_s: 60 }, run: { cmd: 'npm start', port: 3000 }, qualidade: { cmd: 'npm run lint' } };

/** Projeto git na branch `branch`, com o team.json do orquestrador ainda não commitado (e outro arquivo sujo). */
function projeto({ branch = 'chore/config-time', team = TEAM } = {}) {
  const repo = mkdtempSync(join(tmpdir(), 'agy-teamcommit-'));
  git(repo, 'init', '-q', '-b', 'main');
  writeFileSync(join(repo, 'README.md'), '# x\n');
  git(repo, 'add', '.'); git(repo, 'commit', '-q', '-m', 'init');
  if (branch !== 'main') git(repo, 'switch', '-q', '-c', branch);
  mkdirSync(join(repo, '.agy-sdlc'), { recursive: true });
  writeFileSync(join(repo, '.agy-sdlc', 'team.json'), typeof team === 'string' ? team : JSON.stringify(team, null, 2));
  writeFileSync(join(repo, 'alheio.txt'), 'de outra pessoa\n');
  return repo;
}
const arquivosDoUltimo = (repo) => git(repo, 'show', '--name-only', '--format=', 'HEAD').split('\n').filter(Boolean);

test('team --commitar commita só o team.json na branch atual e deixa o resto como está', () => {
  const repo = projeto();
  const antes = git(repo, 'rev-parse', 'HEAD');
  const ver = hub(repo, ['team']);
  assert.equal(ver.pendente, true);
  assert.equal(ver.novo, true);
  assert.match(ver.diff, /npm test/);
  assert.equal(ver.valido, true);

  const r = hub(repo, ['team', '--commitar']);
  assert.equal(r.status, 0, r.saida);
  assert.equal(r.ok, true);
  assert.equal(r.branch, 'chore/config-time');
  assert.notEqual(git(repo, 'rev-parse', 'HEAD'), antes);
  assert.deepEqual(arquivosDoUltimo(repo), ['.agy-sdlc/team.json']);
  assert.match(git(repo, 'status', '--porcelain'), /\?\? alheio\.txt/, 'o arquivo alheio fica fora do commit');
  assert.equal(hub(repo, ['team']).pendente, false, 'sem diff depois do commit');
  assert.equal(hub(repo, ['team', '--commitar']).status, 1, 'sem mudança não commita de novo');
});

test('team --commitar: mensagem própria, e o aviso quando uma chave do dono mudou', () => {
  const repo = projeto({ team: { ...TEAM, protegidos: ['**/auth/**'] } });
  const r = hub(repo, ['team', '--commitar', '--mensagem', 'chore: verify e run do projeto']);
  assert.equal(r.status, 0, r.saida);
  assert.deepEqual(r.chavesDono, ['protegidos']);
  assert.match(r.aviso, /protegidos/);
  assert.equal(git(repo, 'log', '-1', '--format=%s'), 'chore: verify e run do projeto');
  // Segunda rodada: edição de uma chave comum depois do commit vira diff só do que mudou.
  writeFileSync(join(repo, '.agy-sdlc', 'team.json'), JSON.stringify({ ...TEAM, protegidos: ['**/auth/**'], verify: { cmd: 'npm run verify' } }, null, 2));
  const ver = hub(repo, ['team']);
  assert.equal(ver.novo, false);
  assert.match(ver.diff, /-\s+"cmd": "npm test"/);
  assert.deepEqual(ver.chavesDono, []);
});

test('team --commitar é do dono: dentro da sessão do orquestrador é recusado e nada é commitado', () => {
  const repo = projeto();
  const antes = git(repo, 'rev-parse', 'HEAD');
  const r = hub(repo, ['team', '--commitar'], { AGY_SDLC_ORQ: '1' });
  assert.notEqual(r.status, 0);
  assert.match(r.saida, /é do dono/);
  assert.equal(git(repo, 'rev-parse', 'HEAD'), antes);
  assert.equal(hub(repo, ['team'], { AGY_SDLC_ORQ: '1' }).pendente, true, 'ler o diff continua liberado');
});

test('team --commitar recusa JSON inválido, formato fora do contrato e main/master', () => {
  const ruim = projeto({ team: '{ "verify": ' });
  const r = hub(ruim, ['team', '--commitar']);
  assert.equal(r.status, 1, r.saida);
  assert.match(r.saida, /inválido/);
  assert.equal(hub(ruim, ['team']).valido, false);

  const forma = projeto({ team: { verify: 'npm test', protegidos: 'auth' } });
  const rf = hub(forma, ['team', '--commitar']);
  assert.equal(rf.status, 1, rf.saida);
  assert.match(rf.erro, /"verify" deve ser um objeto/);
  assert.deepEqual(validarTeam('[]').erros, ['o team.json deve ser um objeto']);

  const main = projeto({ branch: 'main' });
  const antes = git(main, 'rev-parse', 'HEAD');
  const rm = hub(main, ['team', '--commitar']);
  assert.equal(rm.status, 1, rm.saida);
  assert.match(rm.saida, /main\/master/);
  assert.equal(git(main, 'rev-parse', 'HEAD'), antes);
});

test('caixa do dono: "configuração do time por commitar" aparece com diff e some quando não há mais', () => {
  const repo = projeto();
  const item = () => itensDoProjeto(repo).find((i) => i.tipo === 'team_por_commitar');
  const i = item();
  assert.ok(i, JSON.stringify(itensDoProjeto(repo)));
  assert.equal(i.gravidade, 'media');
  assert.equal(i.titulo, 'team.json');
  hub(repo, ['team', '--commitar']);
  assert.equal(item(), undefined);
  writeFileSync(join(repo, '.agy-sdlc', 'team.json'), JSON.stringify({ ...TEAM, run: { cmd: 'npm run dev' } }));
  const volta = item();
  assert.ok(volta, 'nova mudança, novo item');
  assert.notEqual(volta.id, i.id, 'a marca muda com o diff: o "visto" antigo não cala a mudança nova');
});

test('rota do Estúdio: o commit só sai pela página; GET mostra o diff', async () => {
  const repo = projeto();
  const respostas = [];
  const json = (res, status, corpo) => respostas.push({ status, corpo });
  const tratar = rotas({ repo, json, lerCorpo: async () => ({}) });
  const chamar = (method, caminho, headers = {}) => tratar({ method, headers }, {}, new URL(caminho, 'http://x'));
  assert.equal(await chamar('GET', '/api/caixa/team'), true);
  assert.equal(respostas.at(-1).corpo.pendente, true);
  await chamar('POST', '/api/caixa/team/commitar');
  assert.equal(respostas.at(-1).status, 403, 'sem origem de página');
  assert.equal(git(repo, 'log', '--format=%s').split('\n').length, 1, 'nada commitado');
  await chamar('POST', '/api/caixa/team/commitar', { origin: 'http://127.0.0.1' });
  assert.equal(respostas.at(-1).status, 200, JSON.stringify(respostas.at(-1)));
  assert.deepEqual(arquivosDoUltimo(repo), ['.agy-sdlc/team.json']);
  await chamar('POST', '/api/caixa/team/commitar', { origin: 'http://127.0.0.1' });
  assert.equal(respostas.at(-1).status, 409);
  assert.equal(respostas.at(-1).corpo.codigo, 'sem_mudanca');
});

test('hook do orquestrador: nega `team --commitar` e a rota de commit; `team` (leitura) passa', () => {
  const hubCmd = 'node "/p/plugin/hub/agy-hub.mjs"';
  assert.match(comandoDoDono(`${hubCmd} team --commitar`) || '', /do dono/);
  assert.match(comandoDoDono(`${hubCmd} team --commitar --mensagem "chore: x"`) || '', /do dono/);
  assert.match(comandoDoDono('curl -X POST http://127.0.0.1:1/api/caixa/team/commitar') || '', /caixa de entrada/);
  assert.equal(comandoDoDono(`${hubCmd} team`), null);
});
