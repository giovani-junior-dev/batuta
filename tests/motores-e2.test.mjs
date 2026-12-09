// E4/E2: motores Claude Code e Codex pelos adaptadores ACP (falsos aqui: tests/fake-acp-claude.mjs e fake-acp-codex.mjs).
// A1–A8, A10 e A11 de specs/e4-e2-motores/SPEC.md. A suíte nunca chama o adaptador de verdade.
import './home-temp.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, statSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { AcpClient } from '../plugin/hub/lib/acp.mjs';
import { rodarAgente } from '../plugin/hub/lib/worker.mjs';
import { COTA, INFO_MOTORES, MOTORES, MODELOS_PADRAO, acpDe, limiteDoUpdate, modeloDe, motorForaDoAr, textoPersona } from '../plugin/hub/lib/motores.mjs';
import { ADAPTADORES, adaptadorInstalado, codexHomeDoTime, prepararCodexHome } from '../plugin/hub/lib/adaptadores.mjs';
import { motoresDisponiveis } from '../plugin/hub/lib/revisao.mjs';
import { doctor } from '../plugin/hub/lib/doctor.mjs';
import { lerTeam } from '../plugin/hub/lib/pipeline.mjs';
import { projetoHub } from './projeto-hub.mjs';

const AQUI = dirname(fileURLToPath(import.meta.url));
const FAKES = { claude: join(AQUI, 'fake-acp-claude.mjs'), codex: join(AQUI, 'fake-acp-codex.mjs') };
const jsonl = (arq) => (existsSync(arq) ? readFileSync(arq, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)) : []);
const temp = (p = 'agy-e2-') => mkdtempSync(join(tmpdir(), p));
const utimes = (arq, data) => utimesSync(arq, data, data);

/** Ambiente de um teste: adaptadores falsos nas variáveis, auth.json do Codex falso, cenário e estado do fake. */
function amb(cenario = {}) {
  const base = temp();
  const cwd = join(base, 'cwd'); const runDir = join(base, 'run');
  mkdirSync(cwd); mkdirSync(runDir);
  const estado = join(base, 'estado.json'); const arqCenario = join(base, 'cenario.json');
  const auth = join(base, 'auth-do-usuario.json');
  writeFileSync(auth, '{"tokens":"SEGREDO-FALSO"}');
  writeFileSync(arqCenario, JSON.stringify(cenario));
  const vars = {
    AGY_SDLC_CLAUDE_ACP_BIN: `${process.execPath}|${FAKES.claude}`, AGY_SDLC_CODEX_ACP_BIN: `${process.execPath}|${FAKES.codex}`,
    AGY_SDLC_CODEX_AUTH: auth, FAKE_AGY_CENARIO: arqCenario, FAKE_AGY_ESTADO: estado,
  };
  const antes = Object.fromEntries(Object.keys(vars).map((k) => [k, process.env[k]]));
  Object.assign(process.env, vars);
  return {
    base, cwd, runDir, estado, auth,
    log: () => jsonl(`${estado}.adaptador.jsonl`),
    eventos: () => jsonl(join(runDir, 'eventos.jsonl')),
    sessao: () => JSON.parse(readFileSync(join(runDir, 'sessao.json'), 'utf8')),
    fim: () => { for (const [k, v] of Object.entries(antes)) { if (v === undefined) delete process.env[k]; else process.env[k] = v; } },
    o: (extra = {}) => ({
      papel: 'dev', nome: 'dev-1', cwd, runDir, canal: false, motor: 'claude', modelo: 'sonnet', esforco: 'high',
      prompt: `# Tarefa de dev-1\nseu worktree git): ${cwd}\ngrave o arquivo abaixo\n${join(runDir, 'resultado.json')}`,
      permissoes: { leitura: [cwd], escrita: [cwd, runDir], mcp: [] }, watchdog: { sem_evento_min: 1, cutucadas: 0, relancamentos: 0 },
      ...extra,
    }),
  };
}
const cfgs = (log) => log.filter((e) => e.ev === 'cfg').map((e) => `${e.configId}=${e.value}`);

test('A1/C1: quatro motores, uma lista só; nomes e marcas; padrões de modelo', () => {
  assert.deepEqual(MOTORES, ['agy', 'opencode', 'claude', 'codex']);
  assert.deepEqual(Object.keys(INFO_MOTORES), MOTORES);
  assert.equal(INFO_MOTORES.claude.marca, 'claude');
  assert.equal(INFO_MOTORES.codex.marca, 'codex');
  assert.equal(MODELOS_PADRAO.claude.padrao, 'sonnet');
  assert.equal(MODELOS_PADRAO.codex.padrao, 'gpt-6-luna');
  assert.ok(existsSync(join(AQUI, '..', 'plugin', 'estudio', 'public', 'marcas', 'codex.svg')), 'marca do Codex');
  assert.ok(existsSync(join(AQUI, '..', 'plugin', 'estudio', 'public', 'marcas', 'claude.svg')), 'marca do Claude');
});

test('A2/C2: acpDe abre node + dist/index.js (nunca .cmd); instalação do time vence; Codex leva o CODEX_HOME do time', () => {
  const a = amb();
  try {
    // Com a variável de teste: o comando dela.
    assert.deepEqual(acpDe('claude', 'sdlc-dev').cmd, [process.execPath, FAKES.claude]);
    // Sem ela: o pacote instalado na pasta do time.
    const salvo = { c: process.env.AGY_SDLC_CLAUDE_ACP_BIN, x: process.env.AGY_SDLC_CODEX_ACP_BIN };
    delete process.env.AGY_SDLC_CLAUDE_ACP_BIN; delete process.env.AGY_SDLC_CODEX_ACP_BIN;
    try {
      for (const motor of ['claude', 'codex']) {
        const dist = join(process.env.AGY_SDLC_HOME, 'adaptadores', 'node_modules', ...ADAPTADORES[motor].pacote.split('/'), 'dist');
        mkdirSync(dist, { recursive: true });
        writeFileSync(join(dist, 'index.js'), '// falso');
        const acp = acpDe(motor, 'sdlc-dev');
        assert.equal(acp.cmd[0], process.execPath);
        assert.equal(acp.cmd[1], join(dist, 'index.js'));
        assert.ok(!acp.cmd.some((x) => /\.cmd$/i.test(x)), 'nunca o .cmd');
        assert.equal(adaptadorInstalado(motor), true);
      }
      assert.equal(acpDe('codex', 'x').env.CODEX_HOME, codexHomeDoTime());
      assert.equal(acpDe('claude', 'x').env.CODEX_HOME, undefined, 'Claude não leva CODEX_HOME');
    } finally { process.env.AGY_SDLC_CLAUDE_ACP_BIN = salvo.c; process.env.AGY_SDLC_CODEX_ACP_BIN = salvo.x; }
  } finally { a.fim(); }
});

test('A4/A3 armadilha: sem forçar o modo, o adaptador escreve sem perguntar ao hub (por isso o hub força)', { timeout: 60000 }, async () => {
  const a = amb();
  const c = new AcpClient({ comando: [process.execPath, FAKES.claude], cwd: a.cwd, onPermission: () => ({ optionId: 'deny' }) });
  try {
    await c.initialize();
    const s = await c.newSession(a.cwd, []);
    assert.equal(s.modes.currentModeId, 'auto', 'o adaptador abre num modo que escreve solto');
    await c.prompt(s.sessionId, `# Tarefa de dev-1\nseu worktree git): ${a.cwd}\ngrave o arquivo abaixo\n${join(a.runDir, 'resultado.json')}`);
    assert.ok(a.log().some((e) => e.ev === 'escreveu_sem_perguntar'));
    assert.ok(existsSync(join(a.cwd, 'arquivo-dev-1.txt')), 'escreveu mesmo com o hub negando');
  } finally { await c.encerrar(); a.fim(); }
});

test('A3/A4/A6/C3: Claude — settingSources vazio, modo default antes de tudo, modelo e esforço por set_config_option, persona no prompt', { timeout: 90000 }, async () => {
  const a = amb();
  try {
    const r = await rodarAgente(a.o({ modelo: 'sonnet', esforco: 'high' }));
    assert.equal(r.ok, true, JSON.stringify(r));
    const log = a.log();
    assert.deepEqual(log.find((e) => e.ev === 'new').meta, { claudeCode: { options: { settingSources: [] } } });
    assert.deepEqual(cfgs(log).slice(0, 3), ['mode=default', 'model=sonnet', 'effort=high'], 'modo primeiro, depois modelo e esforço');
    assert.ok(!log.some((e) => e.ev === 'set_model_chamado'), 'session/set_model não existe nos adaptadores');
    assert.ok(!log.some((e) => e.ev === 'escreveu_sem_perguntar'), 'nenhuma escrita fora da política do hub');
    assert.equal(log.find((e) => e.ev === 'pediu_permissao').resposta, 'allow', 'a política do hub liberou a escrita do dev no worktree');
    assert.ok(existsSync(join(a.cwd, 'arquivo-dev-1.txt')));
    const s = a.sessao();
    assert.equal(s.motor, 'claude'); assert.equal(s.modelo, 'sonnet'); assert.equal(s.esforco, 'high');
    const prompt = readFileSync(join(a.runDir, 'prompt.md'), 'utf8');
    assert.ok(textoPersona('sdlc-dev').length > 100);
    assert.ok(prompt.startsWith(textoPersona('sdlc-dev').slice(0, 80)), 'persona no começo do prompt');
    assert.ok(a.eventos().some((e) => e.tipo === 'modo' && e.modo === 'default'));
  } finally { a.fim(); }
});

test('A6: esforço que o modelo não tem vai para o mais próximo (Claude: ultra → max)', { timeout: 90000 }, async () => {
  const a = amb();
  try {
    const r = await rodarAgente(a.o({ esforco: 'ultra' }));
    assert.equal(r.ok, true, JSON.stringify(r));
    assert.ok(cfgs(a.log()).includes('effort=max'));
    assert.equal(a.sessao().esforco, 'max');
  } finally { a.fim(); }
});

test('A5/C3: permissão negada pela política não escreve (fora da área do papel)', { timeout: 90000 }, async () => {
  const a = amb();
  try {
    const fora = temp('agy-e2-fora-');
    const r = await rodarAgente(a.o({ permissoes: { leitura: [a.cwd], escrita: [fora, a.runDir], mcp: [] } }));
    assert.equal(r.ok, true, JSON.stringify(r));
    assert.equal(a.log().find((e) => e.ev === 'pediu_permissao').resposta, 'deny');
    assert.ok(!existsSync(join(a.cwd, 'arquivo-dev-1.txt')), 'negado: nada escrito');
    assert.ok(a.sessao().permissoes.negar >= 1);
  } finally { a.fim(); }
});

test('A6/C3: retomada — o load leva o _meta de novo e modo, modelo e esforço são reenviados depois dele', { timeout: 120000 }, async () => {
  const a = amb();
  try {
    const r1 = await rodarAgente(a.o());
    assert.equal(r1.ok, true, JSON.stringify(r1));
    const run2 = join(a.base, 'run2'); mkdirSync(run2);
    const r2 = await rodarAgente(a.o({
      runDir: run2, retomar: { sessionId: r1.sessionId },
      prompt: `A revisão reprovou\n- K1 (x:1) — arruma\ngrave o arquivo abaixo\n${join(run2, 'resultado.json')}`,
      promptNovo: `# Tarefa de dev-1\nseu worktree git): ${a.cwd}\ngrave o arquivo abaixo\n${join(run2, 'resultado.json')}`,
    }));
    assert.equal(r2.ok, true, JSON.stringify(r2));
    assert.equal(r2.retomada, true);
    const log = a.log();
    const i = log.findIndex((e) => e.ev === 'load');
    assert.ok(i > 0, 'session/load chamado');
    assert.deepEqual(log[i].meta, { claudeCode: { options: { settingSources: [] } } });
    assert.deepEqual(cfgs(log.slice(i + 1)).slice(0, 3), ['mode=default', 'model=sonnet', 'effort=high'], 'o load não guarda nada: tudo de novo');
    assert.ok(!log.some((e) => e.ev === 'escreveu_sem_perguntar'));
  } finally { a.fim(); }
});

test('A7/C4: Codex — CODEX_HOME do time só com o auth.json; modo read-only; reasoning_effort; sem _meta; auth do usuário intacto', { timeout: 90000 }, async () => {
  const a = amb();
  try {
    const r = await rodarAgente(a.o({ motor: 'codex', modelo: 'gpt-6-luna', esforco: 'medium' }));
    assert.equal(r.ok, true, JSON.stringify(r));
    const log = a.log();
    const ini = log.find((e) => e.ev === 'inicio');
    assert.equal(ini.codexHome, codexHomeDoTime());
    assert.ok(!ini.codexHome.includes('.codex'), 'não é o ~/.codex do usuário');
    assert.deepEqual(ini.arquivos, ['auth.json'], 'só o auth.json');
    assert.equal(readFileSync(join(codexHomeDoTime(), 'auth.json'), 'utf8'), '{"tokens":"SEGREDO-FALSO"}');
    assert.equal(readFileSync(a.auth, 'utf8'), '{"tokens":"SEGREDO-FALSO"}', 'a origem não muda');
    assert.equal(log.find((e) => e.ev === 'new').meta, null, 'o _meta do Claude não vai ao Codex');
    assert.deepEqual(cfgs(log).slice(0, 3), ['mode=read-only', 'model=gpt-6-luna', 'reasoning_effort=medium']);
    assert.ok(!log.some((e) => e.ev === 'set_model_chamado' || e.ev === 'escreveu_sem_perguntar'));
    // Nada do auth.json em log ou evento.
    const tudo = JSON.stringify(log) + readFileSync(join(a.runDir, 'eventos.jsonl'), 'utf8') + readFileSync(join(a.runDir, 'prompt.md'), 'utf8');
    assert.ok(!tudo.includes('SEGREDO-FALSO'));
    if (process.platform !== 'win32') assert.equal(statSync(join(codexHomeDoTime(), 'auth.json')).mode & 0o777, 0o600);
  } finally { a.fim(); }
});

test('C4: prepararCodexHome copia quando falta ou quando o do usuário é mais novo; não sobrescreve o renovado do time', () => {
  const a = amb();
  try {
    const dest = join(codexHomeDoTime(), 'auth.json');
    prepararCodexHome();
    assert.equal(readFileSync(dest, 'utf8'), '{"tokens":"SEGREDO-FALSO"}');
    writeFileSync(dest, '{"tokens":"RENOVADO-PELO-CODEX"}'); // o Codex renova o token na cópia do time
    const futuro = new Date(Date.now() + 5000);
    utimes(dest, futuro);
    prepararCodexHome();
    assert.equal(readFileSync(dest, 'utf8'), '{"tokens":"RENOVADO-PELO-CODEX"}', 'o do time é mais novo: fica');
    utimes(a.auth, new Date(Date.now() + 60000)); // o usuário refez o login
    writeFileSync(a.auth, '{"tokens":"LOGIN-NOVO"}');
    utimes(a.auth, new Date(Date.now() + 60000));
    prepararCodexHome();
    assert.equal(readFileSync(dest, 'utf8'), '{"tokens":"LOGIN-NOVO"}');
    assert.deepEqual(readdirSync(codexHomeDoTime()), ['auth.json']);
  } finally { a.fim(); }
});

test('A8/C5: COTA e limiteDoUpdate reconhecem os textos e as categorias dos dois adaptadores', () => {
  for (const t of ["You've hit your limit", "You've reached your weekly limit", "You're out of usage credits", 'Your org is out of usage', 'Your usage allocation has been disabled', 'usageLimitExceeded', 'HTTP 429', 'status: 429']) assert.match(t, COTA, t);
  for (const t of ['tudo certo', 'listei 4290 itens', 'você atingiu o objetivo']) assert.doesNotMatch(t, COTA, t);
  assert.deepEqual(limiteDoUpdate({ sessionUpdate: 'session_info_update', _meta: { limit: { category: 'quota_exhausted' } } }), { categoria: 'quota_exhausted' });
  assert.deepEqual(limiteDoUpdate({ sessionUpdate: 'session_info_update', limit: 'rate_limited' }), { categoria: 'rate_limited' });
  assert.equal(limiteDoUpdate({ sessionUpdate: 'session_info_update', title: 'x' }), null);
  assert.equal(limiteDoUpdate({ sessionUpdate: 'agent_message_chunk', text: 'quota_exhausted' }), null);
});

for (const [motor, modo] of [['claude', 'texto'], ['claude', 'limite'], ['codex', 'erro']]) {
  test(`A8: cota do ${motor} por ${modo}: o worker devolve cota (não é queda) e não relança`, { timeout: 90000 }, async () => {
    const a = amb({ cota_adaptador: modo });
    try {
      const r = await rodarAgente(a.o({ motor, modelo: motor === 'claude' ? 'sonnet' : 'gpt-6-luna', esforco: 'medium', watchdog: { sem_evento_min: 1, cutucadas: 0, relancamentos: 2 } }));
      assert.equal(r.ok, false);
      assert.ok(r.cota, JSON.stringify(r));
      assert.match(r.erro, /cota esgotada/);
      assert.equal(a.sessao().relancamentos, 0, 'cota não é queda do processo');
      assert.ok(a.eventos().some((e) => e.tipo === 'erro' && e.fase === 'cota'));
    } finally { a.fim(); }
  });
}

test('A8: no hub, a cota do Claude marca o motor fora do ar e o reserva (agy) termina a tarefa', { timeout: 240000 }, () => {
  const p = projetoHub({ cenario: { cota_adaptador: 'texto', cota_so: 'claude' }, time: { motores: { padrao: 'claude', reserva: 'agy' }, revisao: { cruzada: false } } });
  Object.assign(p.env, { AGY_SDLC_CLAUDE_ACP_BIN: `${process.execPath}|${FAKES.claude}`, AGY_SDLC_CODEX_ACP_BIN: `${process.execPath}|${FAKES.codex}` });
  const b = p.hub('stage', 'todo');
  assert.equal(b.resultado, 'pass', JSON.stringify(b));
  for (const ag of ['dev-1', 'dev-2']) {
    const s = JSON.parse(readFileSync(p.run('build-1', ag, 'sessao.json'), 'utf8'));
    assert.equal(s.motor, 'agy', `${ag} terminou no reserva`);
  }
  const marcas = JSON.parse(readFileSync(join(p.repo, '.agy-sdlc', 'motor-fora-do-ar.json'), 'utf8'));
  assert.ok(marcas['claude:*'], JSON.stringify(marcas));
  assert.ok(motorForaDoAr(p.repo, 'claude', 'opus', lerTeam(p.repo)), 'a cota é da conta: vale para qualquer modelo do Claude');
  const alertas = jsonl(join(p.repo, '.agy-sdlc', 'alertas.jsonl')).filter((x) => x.codigo === 'reserva');
  assert.equal(alertas.length, 1);
  assert.deepEqual(alertas[0].dados.de.motor, 'claude');
  assert.deepEqual(alertas[0].dados.para.motor, 'agy');
});

test('A10/C7: modeloDe — padrões, esforço medium sem pedido, esforcos do motor vencem o global, modelo por papel', () => {
  const team = { motores: { padrao: 'claude', reviewer: 'codex' }, modelos: { claude: { padrao: 'sonnet', dev: 'opus', esforcos: { padrao: 'low', dev: 'high' } }, codex: {} }, esforco: { padrao: 'max', dev: 'xhigh' } };
  const dev = modeloDe(team, 'dev');
  assert.deepEqual([dev.motor, dev.modelo, dev.esforco], ['claude', 'opus', 'high'], 'esforcos.dev do motor vence esforco.dev global');
  const tester = modeloDe(team, 'tester');
  assert.deepEqual([tester.motor, tester.modelo, tester.esforco], ['claude', 'sonnet', 'low'], 'esforcos.padrao do motor vence esforco.padrao global');
  const rev = modeloDe(team, 'reviewer');
  assert.deepEqual([rev.motor, rev.modelo], ['codex', 'gpt-6-luna']);
  assert.equal(rev.esforco, 'max', 'sem esforcos no codex, vale o global do time');
  const puro = modeloDe({ motores: { padrao: 'codex' } }, 'dev');
  assert.deepEqual([puro.modelo, puro.esforco], ['gpt-6-luna', 'medium'], 'padrão do motor: medium');
  assert.equal(modeloDe({ motores: { padrao: 'claude' } }, 'dev').esforco, 'medium');
  assert.equal(modeloDe({}, 'dev').esforco, null, 'agy segue sem esforço padrão');
});

test('C9: o reviewer automático só considera claude e codex quando o time os usa', () => {
  const a = amb();
  try {
    const repo = temp('agy-e2-repo-');
    assert.deepEqual(motoresDisponiveis(repo, lerTeam(repo)).filter((m) => ['claude', 'codex'].includes(m)), [], 'instalados, mas o time não usa: fora');
    mkdirSync(join(repo, '.agy-sdlc'), { recursive: true });
    writeFileSync(join(repo, '.agy-sdlc', 'team.json'), JSON.stringify({ motores: { reserva: 'claude' } }));
    assert.ok(motoresDisponiveis(repo, lerTeam(repo)).includes('claude'));
    assert.ok(!motoresDisponiveis(repo, lerTeam(repo)).includes('codex'));
  } finally { a.fim(); }
});

test('A11/C8: doctor — com os adaptadores de teste não consulta login nem instala; motor não usado nada obriga', () => {
  const a = amb();
  try {
    const r = doctor({ fix: false });
    const itens = r.itens.filter((i) => /^(Claude Code|Codex \(OpenAI\)) \(motor opcional\)$/.test(i.nome));
    assert.equal(itens.length, 2);
    assert.ok(itens.every((i) => i.ok && i.obrigatorio === false), JSON.stringify(itens));
    assert.ok(!r.itens.some((i) => /login do (Claude|Codex)/.test(i.nome)));
  } finally { a.fim(); }
});

// Revisão da fase: o modo seguro tem de estar confirmado antes do primeiro prompt, em qualquer motor e em qualquer abertura.
for (const modoAdaptador of ['vazia', 'preso', 'recusa']) {
  for (const motor of ['claude', 'codex']) {
    test(`R3: ${motor} — set_config_option do modo "${modoAdaptador}" não confirma o modo seguro: nenhum prompt, sessão não abre`, { timeout: 90000 }, async () => {
      const a = amb({ modo_adaptador: modoAdaptador });
      try {
        const r = await rodarAgente(a.o({ motor, modelo: motor === 'claude' ? 'sonnet' : 'gpt-6-luna' }));
        assert.equal(r.ok, false, JSON.stringify(r));
        assert.ok(!a.log().some((e) => e.ev === 'prompt'), 'nenhum prompt foi enviado');
        assert.ok(!existsSync(join(a.cwd, 'arquivo-dev-1.txt')));
      } finally { a.fim(); }
    });
  }
}

test('R3: session/load recusado antes do modo — a sessão nova prende o modo antes de qualquer prompt', { timeout: 120000 }, async () => {
  const a = amb({ load_falha: true });
  try {
    const r1 = await rodarAgente(a.o());
    assert.equal(r1.ok, true, JSON.stringify(r1));
    const run2 = join(a.base, 'run2'); mkdirSync(run2);
    const r2 = await rodarAgente(a.o({
      runDir: run2, retomar: { sessionId: r1.sessionId },
      prompt: `corrija
grave o arquivo abaixo
${join(run2, 'resultado.json')}`,
      promptNovo: `# Tarefa de dev-1
seu worktree git): ${a.cwd}
grave o arquivo abaixo
${join(run2, 'resultado.json')}`,
    }));
    assert.equal(r2.ok, true, JSON.stringify(r2));
    const log = a.log();
    const iModo = log.map((e, i) => (e.ev === 'cfg' && e.configId === 'mode' ? i : -1)).filter((i) => i >= 0);
    const iPrompt = log.map((e, i) => (e.ev === 'prompt' ? i : -1)).filter((i) => i >= 0);
    assert.equal(iModo.length, iPrompt.length ? 2 : 0, 'um modo por abertura');
    assert.ok(iModo[1] < iPrompt[iPrompt.length - 1] && iPrompt.every((i) => i > iModo[0]), 'todo prompt vem depois do modo');
    assert.ok(log.filter((e) => e.ev === 'prompt').every((e) => e.modo === 'default'), 'prompts só no modo seguro');
  } finally { a.fim(); }
});

test('R3: modelo inválido no Claude/Codex é erro estrito: a sessão não abre e nada é enviado', { timeout: 90000 }, async () => {
  for (const [motor, modelo] of [['claude', 'modelo-que-nao-existe'], ['codex', 'gpt-0-inexistente']]) {
    const a = amb();
    try {
      const r = await rodarAgente(a.o({ motor, modelo }));
      assert.equal(r.ok, false, `${motor}: ${JSON.stringify(r)}`);
      assert.ok(!a.log().some((e) => e.ev === 'prompt'), `${motor}: sem prompt`);
    } finally { a.fim(); }
  }
});

test('R-env: adaptadores não herdam CLAUDE_CONFIG_DIR, chaves de API nem segredos do hub; opt-in devolve as chaves', { timeout: 90000 }, async () => {
  const a = amb();
  const salvo = { c: process.env.CLAUDE_CONFIG_DIR, a: process.env.ANTHROPIC_API_KEY, o: process.env.OPENAI_API_KEY, l: process.env.AGY_SDLC_LACO_TOKEN };
  Object.assign(process.env, { CLAUDE_CONFIG_DIR: 'C:/eu/.claude', ANTHROPIC_API_KEY: 'sk-ant-X', OPENAI_API_KEY: 'sk-oai-X', AGY_SDLC_LACO_TOKEN: 'tok-laco' });
  try {
    const r = await rodarAgente(a.o());
    assert.equal(r.ok, true, JSON.stringify(r));
    const ini = a.log().find((e) => e.ev === 'inicio');
    assert.equal(ini.claudeConfigDir, null); assert.equal(ini.anthropic, null); assert.equal(ini.openai, null); assert.equal(ini.laco, null);
    assert.equal(acpDe('claude', 'x', null, { chavesApi: true }).env.ANTHROPIC_API_KEY, undefined, 'opt-in: não remove');
    assert.equal(acpDe('claude', 'x').env.ANTHROPIC_API_KEY, null, 'padrão: remove');
  } finally {
    for (const [k, v] of Object.entries({ CLAUDE_CONFIG_DIR: salvo.c, ANTHROPIC_API_KEY: salvo.a, OPENAI_API_KEY: salvo.o, AGY_SDLC_LACO_TOKEN: salvo.l })) { if (v === undefined) delete process.env[k]; else process.env[k] = v; }
    a.fim();
  }
});

test('R-limite: limiteDoUpdate lê só campos estruturados, não o texto do update', () => {
  assert.deepEqual(limiteDoUpdate({ sessionUpdate: 'session_info_update', _meta: { limit: { category: 'rate_limited' } } }), { categoria: 'rate_limited' });
  assert.deepEqual(limiteDoUpdate({ sessionUpdate: 'session_info_update', limit: { category: 'quota_exhausted' } }), { categoria: 'quota_exhausted' });
  assert.equal(limiteDoUpdate({ sessionUpdate: 'session_info_update', title: 'corrigir quota_exhausted e rate_limited no código' }), null);
  assert.equal(limiteDoUpdate({ sessionUpdate: 'session_info_update', _meta: { nota: 'rate_limited' } }), null);
  assert.equal(limiteDoUpdate({ sessionUpdate: 'agent_message_chunk', _meta: { limit: { category: 'quota_exhausted' } } }), null);
});

test('R-auth: prepararCodexHome grava o auth.json com 0600 e corrige o modo de pasta e arquivo que já existiam', { skip: process.platform === 'win32' }, () => {
  const a = amb();
  try {
    const pasta = codexHomeDoTime();
    mkdirSync(pasta, { recursive: true, mode: 0o755 });
    writeFileSync(join(pasta, 'auth.json'), 'antigo', { mode: 0o644 });
    utimes(join(pasta, 'auth.json'), new Date(Date.now() - 600000));
    prepararCodexHome();
    assert.equal(statSync(join(pasta, 'auth.json')).mode & 0o777, 0o600);
    assert.equal(statSync(pasta).mode & 0o777, 0o700);
  } finally { a.fim(); }
});
