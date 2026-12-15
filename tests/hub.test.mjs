import './home-temp.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { decidir } from '../plugin/hub/lib/policy.mjs';
import { criarPipeline, transicionar, TEAM_PADRAO } from '../plugin/hub/lib/pipeline.mjs';
import { lerJson, lerJsonl } from '../plugin/hub/lib/util.mjs';
import { lerEstadoFake } from './estado-fake.mjs';

const AQUI = dirname(fileURLToPath(import.meta.url));
const HUB = join(AQUI, '..', 'plugin', 'hub', 'agy-hub.mjs');
const FAKE = join(AQUI, 'fake-agy.mjs');

const opts = [{ optionId: 'allow', kind: 'allow_once' }, { optionId: 'deny', kind: 'reject_once' }];
const req = (toolCall) => ({ toolCall, options: opts });
const ctx = { papel: 'dev', leitura: ['C:/proj'], escrita: ['C:/proj/.agy-sdlc/wt/x/dev-1', 'C:/proj/specs/x/runs/build-1/dev-1'], mcp: [], rede: ['127.0.0.1', 'localhost'] };

test('politica: escrita só na área do papel', () => {
  assert.equal(decidir(req({ name: 'write_file', kind: 'edit', locations: [{ path: 'C:/proj/.agy-sdlc/wt/x/dev-1/app.js' }] }), ctx).decisao, 'permitir');
  assert.equal(decidir(req({ name: 'write_file', kind: 'edit', locations: [{ path: 'C:/proj/src/app.js' }] }), ctx).decisao, 'negar');
  assert.equal(decidir(req({ name: 'write_file', kind: 'edit', locations: [{ path: 'C:/outro/a.txt' }] }), ctx).decisao, 'negar');
});

test('politica: leitura no projeto, negada fora', () => {
  assert.equal(decidir(req({ name: 'read_file', kind: 'read', locations: [{ path: 'C:/proj/specs/x/SPEC.md' }] }), ctx).decisao, 'permitir');
  assert.equal(decidir(req({ name: 'read_file', kind: 'read', locations: [{ path: 'C:/Users/fulano/.ssh/id_rsa' }] }), ctx).decisao, 'negar');
});

test('politica: comandos proibidos e liberados', () => {
  const cmd = (c) => decidir(req({ name: 'run_command', kind: 'execute', rawInput: { CommandLine: c } }), ctx).decisao;
  assert.equal(cmd('npm test'), 'permitir');
  assert.equal(cmd('git diff main...HEAD'), 'permitir');
  for (const c of ['git push origin main', 'git reset --hard', 'git commit -m x', 'rm -rf src', 'Remove-Item -Recurse x', 'curl https://evil.com', 'gh pr merge 1']) {
    assert.equal(cmd(c), 'negar', c);
  }
  assert.equal(decidir(req({ name: 'run_command', kind: 'execute', rawInput: { CommandLine: 'npm install lodash' } }), { ...ctx, papel: 'reviewer' }).decisao, 'negar');
});

test('politica: apagar sempre negado; MCP só para o papel e só na rede permitida', () => {
  assert.equal(decidir(req({ name: 'delete_file', kind: 'delete', locations: [{ path: 'C:/proj/.agy-sdlc/wt/x/dev-1/a' }] }), ctx).decisao, 'negar');
  const mcp = (url, c) => decidir(req({ title: 'MCP Tool browser_navigate', rawInput: { url } }), c).decisao;
  assert.equal(mcp('http://127.0.0.1:8765/', ctx), 'negar');
  const tester = { ...ctx, papel: 'tester', mcp: ['playwright'] };
  assert.equal(mcp('http://127.0.0.1:8765/', tester), 'permitir');
  assert.equal(mcp('https://example.com/', tester), 'negar');
});

// OpenCode manda rawInput.filePath relativo à pasta de trabalho da sessão: resolve contra ctx.cwd, não contra o hub.
test('politica: caminho relativo resolve contra a pasta da sessão (ctx.cwd)', () => {
  const wt = 'C:/proj/.agy-sdlc/wt/x/dev-1';
  const c = { ...ctx, cwd: wt };
  const editar = (filePath, locations, cc = c) => decidir(req({ kind: 'edit', title: 'edit', ...(locations ? { locations } : {}), rawInput: { filePath } }), cc);
  // relativo dentro do worktree, com e sem o absoluto em locations
  assert.equal(editar('tests/skills.test.mjs', [{ path: 'C:/proj/.agy-sdlc/wt/x/dev-1/tests/skills.test.mjs' }]).decisao, 'permitir');
  assert.equal(editar('tests/skills.test.mjs').decisao, 'permitir');
  // ../../../../ até o resultado.json do run: dentro da área de escrita
  const res = editar('../../../../specs/x/runs/build-1/dev-1/resultado.json');
  assert.equal(res.decisao, 'permitir', res.regra);
  assert.match(res.alvo.replace(/\\/g, '/'), /proj\/specs\/x\/runs\/build-1\/dev-1\/resultado\.json/i, 'alvo mostra o caminho resolvido');
  assert.doesNotMatch(res.alvo, /\.\.[\\/]/, 'alvo sem ../');
  // relativo que escapa da área continua negado
  assert.equal(editar('../../../../src/app.js').decisao, 'negar');
  assert.equal(editar('../../../../../../outro-lugar/a.txt').decisao, 'negar');
  // leitura relativa: mesma regra
  const ler = (filePath) => decidir(req({ kind: 'read', title: 'read', rawInput: { filePath } }), c);
  assert.equal(ler('src/a.js').decisao, 'permitir');
  assert.equal(ler('../../../../specs/x/SPEC.md').decisao, 'permitir');
  assert.equal(ler('../../../../../outro/x.txt').decisao, 'negar');
  // segredo relativo
  const seg = decidir(req({ kind: 'read', title: 'read', rawInput: { filePath: '.agy-sdlc/portal.json' } }), { ...ctx, cwd: 'C:/proj' });
  assert.equal(seg.decisao, 'negar'); assert.equal(seg.regra, 'arquivo-com-segredo');
  assert.equal(decidir(req({ kind: 'read', title: 'read', rawInput: { filePath: '../../../estudio-servidor.json' } }), c).regra, 'arquivo-com-segredo');
  // sem ctx.cwd: como hoje (relativo não vale contra a área do papel)
  const semCwd = editar('tests/skills.test.mjs', null, ctx);
  assert.equal(semCwd.decisao, 'negar');
  assert.equal(semCwd.alvo, 'tests/skills.test.mjs');
});

function repoTemp() {
  const dir = mkdtempSync(join(tmpdir(), 'agy-sdlc-'));
  const g = (...a) => execFileSync('git', a, { windowsHide: true, cwd: dir, stdio: 'ignore' });
  g('init', '-q', '-b', 'main');
  writeFileSync(join(dir, 'README.md'), '# teste\n');
  writeFileSync(join(dir, '.gitignore'), '.agy-sdlc/wt/\nspecs/*/runs/\nspecs/*/.lock\n');
  g('add', '.'); g('-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-q', '-m', 'init');
  return dir;
}

test('pipeline: thrash e esgotamento', () => {
  const repo = repoTemp();
  mkdirSync(join(repo, '.agy-sdlc'), { recursive: true });
  const team = { ...TEAM_PADRAO, max_tentativas_build: 3 };
  let p = criarPipeline(repo, 'x', 'feature', 'main');
  p = transicionar(repo, p, team, { resultado: 'pass' });
  assert.equal(p.estagio, 'review');
  const gap = [{ dono: 'dev-1', descricao: 'mesmo erro' }];
  p = transicionar(repo, p, team, { resultado: 'fail', gaps: gap });
  assert.equal(p.estagio, 'build'); assert.equal(p.tentativa_build, 2);
  assert.deepEqual(p.gaps_pendentes.map((g) => g.dono), ['dev-1']);
  p = transicionar(repo, p, team, { resultado: 'pass' });
  p = transicionar(repo, p, team, { resultado: 'fail', gaps: gap });
  assert.equal(p.estado, 'bloqueado');
  assert.match(p.motivo, /thrash/);

  let q = criarPipeline(repo, 'y', 'feature', 'main');
  for (let i = 1; i <= 3; i++) q = transicionar(repo, q, team, { resultado: 'fail', motivo: `verify ${i}` });
  assert.equal(q.estado, 'esgotado');
  const erro = transicionar(repo, criarPipeline(repo, 'z', 'hotfix', 'main'), team, { resultado: 'erro', motivo: 'cota' });
  assert.equal(erro.estado, 'aguardando_infra'); assert.equal(erro.infra.tipo, 'infra'); assert.equal(erro.tentativa_build, 1);
});

test('git: commit automático nunca leva segredo, node_modules nem .playwright-mcp', async () => {
  const { commitar } = await import('../plugin/hub/lib/git.mjs');
  const repo = repoTemp();
  mkdirSync(join(repo, '.playwright-mcp'), { recursive: true });
  writeFileSync(join(repo, '.playwright-mcp', 'page.yml'), 'x');
  writeFileSync(join(repo, '.env'), 'SEGREDO=1');
  writeFileSync(join(repo, 'app.js'), 'ok');
  const r = commitar(repo, 'teste');
  assert.deepEqual(r.arquivos, ['app.js']);
  assert.ok(r.barrados.some((f) => f.includes('.playwright-mcp')));
  assert.ok(r.barrados.includes('.env'));
});

function adotar(repo, cenario) {
  mkdirSync(join(repo, '.agy-sdlc'), { recursive: true });
  writeFileSync(join(repo, '.agy-sdlc', 'team.json'), JSON.stringify({
    pr_base: 'main',
    verify: { cmd: 'node -e "process.exit(0)"', timeout_s: 60 },
    run: { cmd: 'node -e "require(\'http\').createServer((q,s)=>s.end(\'ok\')).listen({port})"', health: 'http://127.0.0.1:{port}/', port: 18765, timeout_s: 20 },
    watchdog: { sem_evento_min: 2, cutucadas: 1, relancamentos: 2, max_min: 5 },
  }));
  mkdirSync(join(repo, 'specs', 'todo', 'tarefas'), { recursive: true });
  writeFileSync(join(repo, 'specs', 'todo', 'SPEC.md'), '# SPEC\n\n## Critérios de aceite\n- A1 funciona\n');
  writeFileSync(join(repo, 'specs', 'todo', 'tarefas', 'dev-1.md'), '# dev-1: index.html\n');
  writeFileSync(join(repo, 'specs', 'todo', 'tarefas', 'dev-2.md'), '# dev-2: app.js\n');
  const c = join(repo, 'cenario.json');
  writeFileSync(c, JSON.stringify(cenario));
  return { AGY_SDLC_AGY_BIN: `${process.execPath}|${FAKE}`, FAKE_AGY_CENARIO: c, FAKE_AGY_ESTADO: join(repo, 'fake-estado.json') };
}

const hub = (repo, env, ...args) => JSON.parse(execFileSync(process.execPath, [HUB, ...args], { windowsHide: true, cwd: repo, env: { ...process.env, ...env }, encoding: 'utf8' }).trim().split('\n').pop());

test('ponta a ponta: review reprova, só o dev dono refaz, depois tudo passa e o orquestrador aprova', { timeout: 120000 }, () => {
  const repo = repoTemp();
  const env = adotar(repo, { review: ['reprovado', 'aprovado'], dono_gap: 'dev-2' });
  const i = hub(repo, env, 'init', 'todo');
  assert.equal(i.ok, true, JSON.stringify(i));
  assert.deepEqual(i.devs, ['dev-1', 'dev-2']);

  const passos = [];
  for (let k = 0; k < 8; k++) {
    const r = hub(repo, env, 'stage', 'todo');
    passos.push(`${r.estagio}:${r.resultado}`);
    if (r.estado !== 'rodando') break;
  }
  assert.deepEqual(passos, ['build:pass', 'review:fail', 'build:pass', 'review:pass', 'e2e:pass', 'document:pass']);

  const est = lerEstadoFake(join(repo, 'fake-estado.json'));
  assert.equal(est['dev-1'], 1, 'dev-1 não tinha gap e não deve refazer');
  assert.equal(est['dev-2'], 2, 'dev-2 refaz a correção');

  // Política aplicada: o git push do agy falso foi negado.
  const ev = lerJsonl(join(repo, 'specs', 'todo', 'runs', 'build-1', 'dev-1', 'eventos.jsonl'));
  assert.ok(ev.some((e) => e.tipo === 'permissao' && e.decisao === 'negar' && /git push/.test(e.alvo)));
  assert.ok(ev.some((e) => e.tipo === 'permissao' && e.decisao === 'permitir'));

  writeFileSync(join(repo, 'rubrica.md'), '# ok\n');
  const a = hub(repo, env, 'approve', 'todo', '--rubrica', join(repo, 'rubrica.md'));
  assert.equal(a.estado, 'concluido');
  const integ = join(repo, '.agy-sdlc', 'wt', 'todo', 'integracao');
  assert.ok(existsSync(join(integ, 'arquivo-dev-1.txt')));
  assert.ok(existsSync(join(integ, 'arquivo-dev-2.txt')));
  assert.ok(existsSync(join(integ, 'docs', 'progress.md')));
  assert.ok(!existsSync(join(integ, '.playwright-mcp')), 'snapshots do playwright saem da integração');
  assert.ok(existsSync(join(repo, 'specs', 'todo', 'runs', 'e2e-2', 'tester', 'playwright-mcp', 'page.yml')), 'e ficam como evidência no run');
  const crono = readFileSync(join(integ, 'docs', 'cronograma.md'), 'utf8');
  assert.match(crono, /\| todo \|/);
  assert.match(crono, /review \| 1 \| fail/);
  const log = execFileSync('git', ['log', '--oneline', 'feat/todo'], { windowsHide: true, cwd: repo, encoding: 'utf8' });
  assert.match(log, /merge dev-2 \(todo, tentativa 2\)/);
  assert.match(log, /docs\(todo\)/);
  // F23: o init commita o planejamento na base antes da branch; o commit da branch só existe se algo mudou depois.
  assert.match(log, /planejamento da demanda na base|intent, SPEC e tarefas/);  assert.ok(existsSync(join(integ, 'specs', 'todo', 'SPEC.md')), 'SPEC versionada na branch');

  // Painel: o instantâneo enxerga a demanda, os agentes e as permissões negadas.
  return import('../plugin/hub/painel/server.mjs').then(({ instantaneo }) => {
    const s = instantaneo(repo);
    const d = s.demandas.find((x) => x.slug === 'todo');
    assert.equal(d.estado, 'concluido');
    assert.ok(d.agentes.length >= 1);
    assert.ok(s.eventos.length > 0);
  });
});

test('resiliência: agy cai no meio do build, hub relança e retoma a sessão', { timeout: 120000 }, () => {
  const repo = repoTemp();
  const env = adotar(repo, { cair_dev: 1 });
  hub(repo, env, 'init', 'todo');
  const r = hub(repo, env, 'stage', 'todo');
  assert.equal(r.resultado, 'pass', JSON.stringify(r));
  const ev = lerJsonl(join(repo, 'specs', 'todo', 'runs', 'build-1', 'dev-1', 'eventos.jsonl'));
  assert.ok(ev.some((e) => e.tipo === 'relancado'));
});

test('erro de API do modelo: hub tenta de novo sem gastar tentativa; persistente vira bloqueio de infra', { timeout: 120000 }, () => {
  const repo = repoTemp();
  const env = { ...adotar(repo, { api_erro: 2 }), AGY_SDLC_ESPERA_API: '0,0,0' };
  hub(repo, env, 'init', 'todo');
  const r = hub(repo, env, 'stage', 'todo');
  assert.equal(r.resultado, 'pass', JSON.stringify(r));
  assert.equal(r.tentativa_build, 1);
  const est = lerEstadoFake(join(repo, 'fake-estado.json'));
  assert.ok(est['modelo:gemini-4-hydrogen-medium'] >= 1, 'modelo padrão fixado por set_model');
  assert.ok(est['modelo:gemini-4-hydrogen-high'] >= 1, 'erro de api troca para a reserva');

  const repo2 = repoTemp();
  const env2 = { ...adotar(repo2, { api_erro: 99 }), AGY_SDLC_ESPERA_API: '0,0' };
  hub(repo2, env2, 'init', 'todo');
  const r2 = hub(repo2, env2, 'stage', 'todo');
  assert.equal(r2.resultado, 'erro', JSON.stringify(r2));
  assert.equal(r2.estado, 'aguardando_infra');
  assert.equal(lerJson(join(repo2, 'specs', 'todo', 'pipeline.json')).infra.tipo, 'infra');
  assert.equal(r2.tentativa_build, 1);
  assert.match(lerJson(join(repo2, 'specs', 'todo', 'pipeline.json')).infra.motivo, /api do modelo/);
});

test('agente bloqueado: orquestrador retoma e a nova execução não lê resultado velho', { timeout: 120000 }, () => {
  const repo = repoTemp();
  const env = adotar(repo, { bloquear_dev2_vezes: 1 });
  hub(repo, env, 'init', 'todo');
  const r1 = hub(repo, env, 'stage', 'todo');
  assert.equal(r1.estado, 'bloqueado');
  assert.match(r1.motivo_estado, /agente bloqueado em build/);
  assert.match(r1.motivo_estado, /última negação: comando-proibido/, 'cita a última permissão negada do run');
  hub(repo, env, 'retomar', 'todo', '--motivo', 'tarefa corrigida');
  const r2 = hub(repo, env, 'stage', 'todo');
  assert.equal(r2.resultado, 'pass', JSON.stringify(r2));
  assert.equal(r2.run, 'build-1b');
  assert.equal(r2.tentativa_build, 1, 'bloqueio não gasta tentativa');
});

test('resultado ausente: hub cobra uma vez e o agente entrega', { timeout: 120000 }, () => {
  const repo = repoTemp();
  const env = adotar(repo, { sem_resultado_reviewer: true });
  hub(repo, env, 'init', 'todo');
  hub(repo, env, 'stage', 'todo');
  const r = hub(repo, env, 'stage', 'todo');
  assert.equal(r.estagio, 'review'); assert.equal(r.resultado, 'pass', JSON.stringify(r));
  const ev = lerJsonl(join(repo, 'specs', 'todo', 'runs', 'review-1', 'reviewer', 'eventos.jsonl'));
  assert.ok(ev.some((e) => e.tipo === 'cutucada' && /resultado/.test(e.motivo)));
});

test('infra: tester termina sem resultado, hub repete o e2e sem voltar ao build', { timeout: 120000 }, () => {
  const repo = repoTemp();
  const env = adotar(repo, { sem_resultado_tester: 1 });
  hub(repo, env, 'init', 'todo');
  hub(repo, env, 'stage', 'todo'); // build
  hub(repo, env, 'stage', 'todo'); // review
  const r = hub(repo, env, 'stage', 'todo');
  assert.equal(r.estagio, 'e2e'); assert.equal(r.resultado, 'pass', JSON.stringify(r));
  assert.equal(r.run, 'e2e-1b', 'repetição numa pasta de run nova');
  assert.equal(r.tentativa_build, 1, 'infra não gasta tentativa de build');
  const ev = lerJsonl(join(repo, '.agy-sdlc', 'eventos.jsonl'));
  assert.ok(ev.some((e) => e.tipo === 'infra' && e.estagio === 'e2e' && e.repeticao === 1));
  return import('../plugin/hub/lib/cronograma.mjs').then(({ gerarCronograma }) => {
    const crono = readFileSync(gerarCronograma(repo, join(repo, 'crono.md')), 'utf8');
    assert.match(crono, /\| e2e \| 1 \| infra \(tester, repetição 1\)/);
  }).then(() => checarEvidencias(repo));
});

function checarEvidencias(repo) {
  // P2: vídeo e trace do tester viram evidência do run, com o trace empacotado em zip.
  const pw = join(repo, 'specs', 'todo', 'runs', 'e2e-1b', 'tester', 'playwright-mcp');
  assert.ok(existsSync(join(pw, 'video-1.webm')));
  assert.equal(readFileSync(join(pw, 'trace.zip')).readUInt32LE(0), 0x04034b50, 'trace.zip é um zip');
  return import('../plugin/hub/lib/evidencias.mjs').then(({ listarEvidencias }) => {
    const evs = listarEvidencias(join(repo, 'specs', 'todo', 'runs', 'e2e-1b', 'tester'));
    assert.deepEqual(evs.map((e) => e.tipo), ['trace', 'video']);
  });
}

test('infra: queda que se repete usa max_repeticoes_infra e para o estágio como bloqueio de infra, sem gastar tentativa', { timeout: 180000 }, () => {
  const repo = repoTemp();
  const env = adotar(repo, { cair_tester: true });
  hub(repo, env, 'init', 'todo');
  hub(repo, env, 'stage', 'todo');
  hub(repo, env, 'stage', 'todo');
  const r = hub(repo, env, 'stage', 'todo');
  assert.equal(r.resultado, 'erro', JSON.stringify(r));
  assert.equal(r.estado, 'aguardando_infra');
  assert.equal(lerJson(join(repo, 'specs', 'todo', 'pipeline.json')).infra.tipo, 'infra');
  assert.equal(r.tentativa_build, 1);
  assert.match(lerJson(join(repo, 'specs', 'todo', 'pipeline.json')).infra.motivo, /infra: tester sem resultado depois de 3 execu/);
  for (const run of ['e2e-1', 'e2e-1b', 'e2e-1c']) assert.ok(existsSync(join(repo, 'specs', 'todo', 'runs', run, 'tester')), run);
  const al = lerJsonl(join(repo, '.agy-sdlc', 'alertas.jsonl'));
  assert.ok(al.some((a) => a.codigo === 'infra_esgotado' || a.tipo === 'infra_esgotado'), JSON.stringify(al.slice(-3)));
});

test('infra: agente que termina o turno sem resultado repete só 1x, mesmo com max_repeticoes_infra maior', { timeout: 180000 }, () => {
  const repo = repoTemp();
  const env = adotar(repo, { sem_resultado_tester: 99 });
  hub(repo, env, 'init', 'todo');
  hub(repo, env, 'stage', 'todo');
  hub(repo, env, 'stage', 'todo');
  const r = hub(repo, env, 'stage', 'todo');
  assert.equal(r.estado, 'aguardando_infra', JSON.stringify(r));
  assert.equal(lerJson(join(repo, 'specs', 'todo', 'pipeline.json')).infra.tipo, 'infra');
  assert.equal(r.tentativa_build, 1);
  assert.match(lerJson(join(repo, 'specs', 'todo', 'pipeline.json')).infra.motivo, /infra: tester sem resultado depois de 2 execu/);
  assert.ok(existsSync(join(repo, 'specs', 'todo', 'runs', 'e2e-1b', 'tester')));
  assert.equal(existsSync(join(repo, 'specs', 'todo', 'runs', 'e2e-1c')), false);
  const infra = lerJsonl(join(repo, '.agy-sdlc', 'eventos.jsonl')).filter((e) => e.tipo === 'infra');
  assert.ok(infra.length === 2 && infra.every((e) => e.fase === 'sem_resultado'), JSON.stringify(infra));
});
