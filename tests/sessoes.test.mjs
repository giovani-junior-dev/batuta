// F4 (dev-1): sessões guardadas e retomada no worker. A1 = este arquivo inteiro; A2–A6 abaixo.
import './home-temp.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { appendFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { esquecer, guardar, lerSessoes, retomavel } from '../plugin/hub/lib/sessoes.mjs';
import { rodarAgente } from '../plugin/hub/lib/worker.mjs';
import { rodarAgenteTui } from '../plugin/hub/lib/worker-tui.mjs';
import { lerJson, lerJsonl } from '../plugin/hub/lib/util.mjs';
import { lerEstadoFake } from './estado-fake.mjs';

const FAKE = fileURLToPath(new URL('./fake-agy.mjs', import.meta.url));
const temp = (p = 'agy-sessoes-') => mkdtempSync(join(tmpdir(), p));
const H = 3600_000;

/** Roda `fn` com o agy falso e o cenário dado (variáveis de ambiente restauradas no fim). */
async function comFake(cenario, fn, { opencode = false } = {}) {
  const base = temp();
  const arqCenario = join(base, 'cenario.json');
  const estado = join(base, 'estado.json');
  writeFileSync(arqCenario, JSON.stringify(cenario));
  const chaves = ['AGY_SDLC_AGY_BIN', 'AGY_SDLC_OPENCODE_BIN', 'AGY_SDLC_OC_SERVIDOR', 'FAKE_AGY_CENARIO', 'FAKE_AGY_ESTADO'];
  const antes = Object.fromEntries(chaves.map((k) => [k, process.env[k]]));
  process.env[opencode ? 'AGY_SDLC_OPENCODE_BIN' : 'AGY_SDLC_AGY_BIN'] = `${process.execPath}|${FAKE}`;
  process.env.AGY_SDLC_OC_SERVIDOR = '0';
  process.env.FAKE_AGY_CENARIO = arqCenario; process.env.FAKE_AGY_ESTADO = estado;
  try { return await fn({ base, estado: () => lerEstadoFake(estado) }); } finally {
    for (const k of chaves) if (antes[k] === undefined) delete process.env[k]; else process.env[k] = antes[k];
  }
}

const opcoesDev = (base, nome, extra = {}) => {
  const cwd = join(base, 'wt'); const runDir = join(base, nome);
  mkdirSync(cwd, { recursive: true }); mkdirSync(runDir, { recursive: true });
  return { papel: 'dev', nome: 'dev-1', cwd, runDir, prompt: `# Tarefa de dev-1\nseu worktree git): ${cwd}\nfaça X`, permissoes: { leitura: [cwd], escrita: [cwd, runDir], mcp: [] }, watchdog: { sem_evento_min: 1, cutucadas: 0, relancamentos: 0, max_min: 2 }, ...extra };
};
const tarefaNova = (base) => `# Tarefa de dev-1
seu worktree git): ${join(base, 'wt')}
TAREFA COMPLETA + PASSAGEM`;
const texto = (runDir) => lerJsonl(join(runDir, 'eventos.jsonl')).filter((e) => e.tipo === 'texto').map((e) => e.trecho).join('\n');
const vivo = (pid) => { try { process.kill(pid, 0); return true; } catch { return false; } };

// ---------------------------------------------------------------- A1: sessoes.mjs
const sessaoBoa = (extra = {}) => ({ motor: 'agy', modelo: 'm', executor: 'acp', sessionId: 'abc', cwd: '/wt/dev-1', runDir: '/r', rodada: 1, aberta_em: new Date(0).toISOString(), fechada_em: new Date(1 * H).toISOString(), pode_retomar: true, ...extra });
const team = { sessoes: { retomar: true, retomar_ate_h: 24 } };

test('guardar, lerSessoes e esquecer: um agente por vez, sem perder os outros', () => {
  const repo = temp();
  assert.deepEqual(lerSessoes(repo, 'x'), {});
  assert.equal(guardar(repo, 'x', 'dev-1', sessaoBoa({ sessionId: 'a1' })), true);
  assert.equal(guardar(repo, 'x', 'reviewer', sessaoBoa({ sessionId: 'r1' })), true);
  assert.equal(guardar(repo, 'x', 'dev-2', { motor: 'agy' }), false, 'sem sessionId não grava');
  assert.deepEqual(Object.keys(lerSessoes(repo, 'x')).sort(), ['dev-1', 'reviewer']);
  guardar(repo, 'x', 'dev-1', sessaoBoa({ sessionId: 'a2' }));
  assert.equal(lerSessoes(repo, 'x')['dev-1'].sessionId, 'a2', 'o mesmo agente é regravado');
  esquecer(repo, 'x', 'dev-1');
  assert.deepEqual(Object.keys(lerSessoes(repo, 'x')), ['reviewer']);
  esquecer(repo, 'x');
  assert.deepEqual(lerSessoes(repo, 'x'), {});
  assert.ok(!existsSync(join(repo, 'specs', 'x', 'sessoes.json')));
  esquecer(repo, 'x'); esquecer(repo, 'outro', 'dev-1'); // sem arquivo: não quebra
});

test('lerSessoes: arquivo ilegível ou que não é objeto vale como nenhuma sessão', () => {
  const repo = temp();
  mkdirSync(join(repo, 'specs', 'x'), { recursive: true });
  writeFileSync(join(repo, 'specs', 'x', 'sessoes.json'), '{quebrado');
  assert.deepEqual(lerSessoes(repo, 'x'), {});
  writeFileSync(join(repo, 'specs', 'x', 'sessoes.json'), '[1]');
  assert.deepEqual(lerSessoes(repo, 'x'), {});
});

test('retomavel: ok com o mesmo motor e cwd, sessão nova, sem refazer', () => {
  const s = sessaoBoa();
  assert.deepEqual(retomavel(s, team, 2 * H, { motor: 'agy', cwd: '/wt/dev-1', refeito: false }), { ok: true, motivo: 'ok' });
});

test('retomavel: motor diferente, cwd diferente, refazer, sessão velha, desligado e sessão suja não retomam', () => {
  const s = sessaoBoa();
  const agora = 2 * H;
  const r = (sessao, t, o) => retomavel(sessao, t, agora, { motor: 'agy', cwd: '/wt/dev-1', refeito: false, ...o });
  assert.equal(r(s, team, { motor: 'opencode' }).ok, false);
  assert.match(r(s, team, { motor: 'opencode' }).motivo, /motor/);
  assert.match(r(s, team, { cwd: '/outro' }).motivo, /pasta/);
  assert.match(r(s, team, { refeito: true }).motivo, /refeita/);
  assert.equal(r(s, team, { refeito: new Date(5 * H).toISOString() }).ok, false, 'refazer depois da sessão');
  assert.equal(r(s, team, { refeito: new Date(-1 * H).toISOString() }).ok, true, 'refazer antes da sessão não conta');
  assert.match(retomavel(s, team, 26 * H, { motor: 'agy', cwd: '/wt/dev-1' }).motivo, /velha/);
  assert.equal(retomavel(s, team, 25 * H, { motor: 'agy', cwd: '/wt/dev-1' }).ok, false, '24 h exatas já é velha');
  assert.equal(retomavel(s, team, 24 * H, { motor: 'agy', cwd: '/wt/dev-1' }).ok, true, 'um pouco antes de 24 h ainda vale');
  assert.match(r(s, { sessoes: { retomar: false } }).motivo, /desligado/);
  assert.equal(r(sessaoBoa({ pode_retomar: false }), team).ok, false);
  assert.equal(r(undefined, team).ok, false);
  assert.equal(r(sessaoBoa({ sessionId: undefined }), team).ok, false);
  assert.equal(r(sessaoBoa({ fechada_em: undefined }), team).ok, false);
  assert.equal(r(sessaoBoa({ motor: undefined }), team, { motor: 'agy' }).ok, true, 'sem motor guardado é agy');
});

test('retomavel: sem configuração usa os padrões (retomar ligado, 24 h)', () => {
  assert.equal(retomavel(sessaoBoa(), {}, 2 * H, { motor: 'agy', cwd: '/wt/dev-1' }).ok, true);
  assert.equal(retomavel(sessaoBoa(), {}, 30 * H, { motor: 'agy', cwd: '/wt/dev-1' }).ok, false);
  assert.equal(retomavel(sessaoBoa(), { sessoes: { retomar_ate_h: 1 } }, 3 * H, { motor: 'agy', cwd: '/wt/dev-1' }).ok, false, 'janela do team.json');
});

// ---------------------------------------------------------------- A2: a mesma conversa volta com o histórico
test('A2: o prompt de correção reabre a mesma sessão do agy e ela lembra da rodada 1', { timeout: 60000 }, async () => {
  await comFake({ entrega: 'canal' }, async ({ base, estado }) => {
    const o1 = opcoesDev(base, 'build-1');
    const r1 = await rodarAgente(o1);
    assert.equal(r1.ok, true, JSON.stringify(r1));
    assert.equal(r1.retomada, false);
    const sid = r1.sessionId;
    assert.ok(sid);
    assert.ok(!/lembro/.test(texto(o1.runDir)), 'a rodada 1 não tem memória');

    const o2 = opcoesDev(base, 'build-2', { prompt: 'A revisão reprovou. Corrija só estes itens:\n- K1 (a.js:1) — x', promptNovo: 'TAREFA NOVA', retomar: { sessionId: sid } });
    const r2 = await rodarAgente(o2);
    assert.equal(r2.ok, true, JSON.stringify(r2));
    assert.equal(r2.retomada, true);
    assert.equal(r2.sessionId, sid, 'o retorno traz a mesma conversa');
    assert.equal(lerJson(join(o1.runDir, 'sessao.json')).sessionId, lerJson(join(o2.runDir, 'sessao.json')).sessionId, 'o mesmo sessionId nas duas rodadas');
    assert.match(texto(o2.runDir), new RegExp(`lembro r1:${sid}:# Tarefa de dev-1`), 'o agy falso responde com o marcador da rodada 1');
    assert.equal(readFileSync(join(o2.runDir, 'prompt.md'), 'utf8'), o2.prompt, 'o agente recebeu o prompt de correção, não a tarefa');
    const ev = lerJsonl(join(o2.runDir, 'eventos.jsonl'));
    assert.ok(ev.some((e) => e.tipo === 'sessao_retomada' && e.sessionId === sid));
    assert.ok(!ev.some((e) => e.tipo === 'sessao_nao_retomada'));
    assert.equal(lerJson(join(o2.runDir, 'sessao.json')).retomada, true);
    assert.equal(estado().load, 1, 'um session/load');
  });
});

test('A2: a conversa reaberta não reaproveita o resultado da rodada 1 nem a fala antiga', { timeout: 60000 }, async () => {
  // O ACP repete a conversa em session/update ao carregar: o que veio dela não pode virar fala desta sessão.
  await comFake({ entrega: 'resposta' }, async ({ base }) => {
    const o1 = opcoesDev(base, 'build-1');
    const r1 = await rodarAgente(o1);
    assert.equal(r1.ok, true);
    const o2 = opcoesDev(base, 'build-2', { retomar: { sessionId: r1.sessionId }, prompt: 'A revisão reprovou. Corrija só estes itens:\n- K1 — x' });
    const r2 = await rodarAgente(o2);
    assert.equal(r2.ok, true, JSON.stringify(r2));
    assert.equal(r2.retomada, true);
    assert.ok(existsSync(join(o2.runDir, 'resultado.json')), 'o resultado é desta rodada');
  });
});

// ---------------------------------------------------------------- A3: nenhum processo vivo depois de entregar
test('A3: terminada a sessão, nenhum processo do agente fica vivo (rodada 1 e rodada reaberta)', { timeout: 60000 }, async () => {
  await comFake({ entrega: 'canal' }, async ({ base, estado }) => {
    const o1 = opcoesDev(base, 'build-1');
    const r1 = await rodarAgente(o1);
    const pids1 = lerJson(join(o1.runDir, 'sessao.json')).pids;
    assert.ok(pids1.length >= 1);
    await new Promise((ok) => setTimeout(ok, 800));
    assert.deepEqual(pids1.filter(vivo), [], 'rodada 1: sem processo vivo esperando o veredito');
    const o2 = opcoesDev(base, 'build-2', { retomar: { sessionId: r1.sessionId }, prompt: 'A revisão reprovou.' });
    await rodarAgente(o2);
    const pids2 = lerJson(join(o2.runDir, 'sessao.json')).pids;
    await new Promise((ok) => setTimeout(ok, 800));
    assert.deepEqual(pids2.filter(vivo), [], 'rodada reaberta: sem processo vivo');
    const pidsFake = Object.keys(estado()).filter((k) => k.startsWith('pid:')).map((k) => Number(k.slice(4)));
    assert.deepEqual(pidsFake.filter(vivo), [], 'nenhum agy falso vivo');
  });
});

// ---------------------------------------------------------------- A5: load falha → sessão nova com a tarefa
test('A5: session/load que falha cai na sessão nova com promptNovo e o evento sessao_nao_retomada', { timeout: 60000 }, async () => {
  await comFake({ entrega: 'canal', load_falha: true }, async ({ base, estado }) => {
    const o1 = opcoesDev(base, 'build-1');
    const r1 = await rodarAgente(o1);
    const o2 = opcoesDev(base, 'build-2', { retomar: { sessionId: r1.sessionId }, prompt: 'A revisão reprovou. Corrija só estes itens:\n- K1 — x', promptNovo: tarefaNova(base) });
    const r2 = await rodarAgente(o2);
    assert.equal(r2.ok, true, JSON.stringify(r2));
    assert.equal(r2.retomada, false);
    assert.notEqual(r2.sessionId, r1.sessionId, 'sessão nova');
    const ev = lerJsonl(join(o2.runDir, 'eventos.jsonl'));
    const e = ev.find((x) => x.tipo === 'sessao_nao_retomada');
    assert.ok(e, 'evento sessao_nao_retomada');
    assert.match(e.motivo, /sessao nao encontrada/);
    assert.ok(!ev.some((x) => x.tipo === 'sessao_retomada'));
    assert.equal(readFileSync(join(o2.runDir, 'prompt.md'), 'utf8'), tarefaNova(base), 'o prompt gravado é o da tarefa');
    assert.ok(!/lembro/.test(texto(o2.runDir)), 'sem memória da rodada 1');
    assert.equal(estado().load_falha, 1);
    assert.equal(lerJson(join(o2.runDir, 'sessao.json')).retomada, undefined);
  });
});

test('A5: sem promptNovo a sessão nova recebe o prompt dado (nunca fica sem tarefa)', { timeout: 60000 }, async () => {
  await comFake({ entrega: 'canal', load_falha: true }, async ({ base }) => {
    const r1 = await rodarAgente(opcoesDev(base, 'build-1'));
    const o2 = opcoesDev(base, 'build-2', { retomar: { sessionId: r1.sessionId } });
    const r2 = await rodarAgente(o2);
    assert.equal(r2.ok, true);
    assert.equal(r2.retomada, false);
    assert.equal(readFileSync(join(o2.runDir, 'prompt.md'), 'utf8'), o2.prompt);
  });
});

test('OpenCode: só reabre a sessão se o motor anunciar loadSession; a persona só vai na sessão nova', { timeout: 60000 }, async () => {
  await comFake({ entrega: 'canal' }, async ({ base }) => {
    const o1 = opcoesDev(base, 'build-1', { motor: 'opencode', modelo: 'opencode-go/test' });
    const r1 = await rodarAgente(o1);
    assert.equal(r1.ok, true, JSON.stringify(r1));
    assert.match(readFileSync(join(o1.runDir, 'prompt.md'), 'utf8'), /---/, 'a sessão nova leva a persona');
    const o2 = opcoesDev(base, 'build-2', { motor: 'opencode', modelo: 'opencode-go/test', retomar: { sessionId: r1.sessionId }, prompt: 'A revisão reprovou.' });
    const r2 = await rodarAgente(o2);
    assert.equal(r2.ok, true, JSON.stringify(r2));
    assert.equal(r2.retomada, true, 'o falso anuncia loadSession');
    assert.equal(readFileSync(join(o2.runDir, 'prompt.md'), 'utf8'), 'A revisão reprovou.', 'conversa reaberta: sem persona de novo');
  }, { opencode: true });
});

test('sem o.retomar o worker segue como antes e devolve retomada false', { timeout: 60000 }, async () => {
  await comFake({ entrega: 'canal' }, async ({ base }) => {
    const o = opcoesDev(base, 'build-1');
    const r = await rodarAgente(o);
    assert.equal(r.ok, true, JSON.stringify(r));
    assert.equal(r.retomada, false);
    assert.equal(readFileSync(join(o.runDir, 'prompt.md'), 'utf8'), o.prompt);
  });
});

// ---------------------------------------------------------------- A6: TUI com --conversation
test('A6: na TUI o pedido /api/pty da correção leva --conversation <sessionId>; falha cai na conversa nova', { timeout: 120000 }, async () => {
  const casa = temp(); const cwd = temp(); const base = temp();
  const sid = '11111111-2222-3333-4444-555555555555';
  const outra = '99999999-8888-7777-6666-555555555555';
  const transcript = (id) => join(casa, '.gemini', 'antigravity-cli', 'brain', id, '.system_generated', 'logs', 'transcript.jsonl');
  for (const id of [sid, outra]) { mkdirSync(join(casa, '.gemini', 'antigravity-cli', 'brain', id, '.system_generated', 'logs'), { recursive: true }); writeFileSync(transcript(id), ''); }
  const pedidos = [];
  let atual = sid;
  let abriuOutra = false; // o agy "abre outra conversa" quando não acha a pedida
  const srv = createServer((req, res) => {
    let corpo = ''; req.on('data', (d) => { corpo += d; });
    req.on('end', () => {
      const b = corpo ? JSON.parse(corpo) : {};
      if (req.url === '/api/pty') {
        pedidos.push(b.args);
        const conv = b.args.includes('--conversation') && abriuOutra ? outra : (b.args.includes('--conversation') ? b.args[b.args.indexOf('--conversation') + 1] : (abriuOutra ? outra : sid));
        atual = conv;
        appendFileSync(b.args[b.args.indexOf('--log-file') + 1], `Created conversation ${conv}\n`);
      }
      if (req.url === '/api/pty/escrever' && b.dados !== '\r') appendFileSync(transcript(atual), [{ type: 'USER_INPUT', content: b.dados }, { type: 'PLANNER_RESPONSE', content: 'ok', status: 'DONE' }].map((x) => JSON.stringify(x)).join('\n') + '\n');
      res.setHeader('content-type', 'application/json');
      res.end(JSON.stringify(req.url.startsWith('/api/pty/tela') ? { vivo: true, tela: '? for shortcuts' } : { ok: true }));
    });
  });
  await new Promise((ok) => srv.listen(0, '127.0.0.1', ok));
  const estudio = { base: `http://127.0.0.1:${srv.address().port}`, token: 't' };
  const antes = { USERPROFILE: process.env.USERPROFILE, HOME: process.env.HOME };
  process.env.USERPROFILE = casa; process.env.HOME = casa;
  try {
    const dir = (n) => { const d = join(base, n); mkdirSync(d, { recursive: true }); writeFileSync(join(d, 'resultado.json'), JSON.stringify({ papel: 'dev', status: 'ok', resumo: 'x' })); return d; };
    const mk = (n, extra = {}) => ({ papel: 'dev', nome: 'dev-1', cwd, runDir: dir(n), prompt: 'CORRECAO', promptNovo: 'TAREFA', ptyId: `x.${n}.dev-1`, permissoes: {}, canal: false, watchdog: { sem_evento_min: 1, max_min: 1 }, ...extra });

    const r1 = await rodarAgenteTui(mk('build-1', { prompt: 'TAREFA' }), estudio);
    assert.equal(r1.ok, true, JSON.stringify(r1));
    assert.equal(r1.retomada, false);
    assert.equal(r1.sessionId, sid);
    assert.ok(!pedidos[0].includes('--conversation'), 'a rodada 1 abre conversa nova');

    const o2 = mk('build-2', { retomar: { sessionId: sid } });
    const r2 = await rodarAgenteTui(o2, estudio);
    assert.equal(r2.ok, true, JSON.stringify(r2));
    assert.equal(r2.retomada, true, JSON.stringify(lerJsonl(join(o2.runDir, 'eventos.jsonl')).filter((e) => e.tipo === 'sessao_nao_retomada' || e.tipo === 'erro')));
    assert.equal(r2.sessionId, sid);
    const pedido2 = pedidos[1];
    assert.equal(pedido2[pedido2.indexOf('--conversation') + 1], sid, 'o pedido /api/pty da correção tem --conversation <sessionId>');
    assert.equal(readFileSync(join(o2.runDir, 'prompt.md'), 'utf8'), 'CORRECAO');
    assert.ok(lerJsonl(join(o2.runDir, 'eventos.jsonl')).some((e) => e.tipo === 'sessao_retomada'));
    assert.equal(lerJson(join(o2.runDir, 'sessao.json')).sessionId, sid);

    // O agy abre outra conversa no lugar da pedida: não é retomada. Cai na conversa nova, com a tarefa.
    abriuOutra = true;
    const n = pedidos.length;
    const o3 = mk('build-3', { retomar: { sessionId: sid } });
    abriuOutra = true;
    const r3 = await rodarAgenteTui(o3, estudio);
    assert.equal(r3.ok, true, JSON.stringify(r3));
    assert.equal(r3.retomada, false);
    assert.equal(pedidos.length, n + 2, 'tentou reabrir e depois abriu a nova');
    assert.ok(pedidos[n].includes('--conversation'));
    assert.ok(!pedidos[n + 1].includes('--conversation'));
    const ev3 = lerJsonl(join(o3.runDir, 'eventos.jsonl'));
    assert.match(ev3.find((e) => e.tipo === 'sessao_nao_retomada').motivo, /outra conversa/);
    assert.equal(readFileSync(join(o3.runDir, 'prompt.md'), 'utf8'), 'TAREFA', 'a conversa nova recebe a tarefa');
  } finally {
    srv.close();
    for (const [k, v] of Object.entries(antes)) if (v === undefined) delete process.env[k]; else process.env[k] = v;
  }
});

test('retomavel: executor diferente e sessionId de formato inválido abrem sessão nova', () => {
  const o = { motor: 'agy', cwd: '/wt/dev-1' };
  assert.match(retomavel(sessaoBoa(), team, 2 * H, { ...o, executor: 'tui' }).motivo, /executor/);
  assert.equal(retomavel(sessaoBoa(), team, 2 * H, { ...o, executor: 'acp' }).ok, true);
  assert.equal(retomavel(sessaoBoa(), team, 2 * H, o).ok, true, 'sem executor pedido não compara');
  const uuid = '11111111-2222-3333-4444-555555555555';
  assert.equal(retomavel(sessaoBoa({ executor: 'tui', sessionId: uuid }), team, 2 * H, { ...o, executor: 'tui' }).ok, true);
  for (const id of ['abc', `${uuid}\n--x`, 'zzzzzzzz-2222-3333-4444-555555555555', `${uuid} --yolo`]) assert.match(retomavel(sessaoBoa({ executor: 'tui', sessionId: id }), team, 2 * H, o).motivo, /formato/, id);
  for (const id of ['a b', 'x\ny', 'x\x00', '', 42]) assert.match(retomavel(sessaoBoa({ sessionId: id }), team, 2 * H, o).motivo, /formato|sem sessão/, String(id));
});

// ---------------------------------------------------------------- F1 (0545): motor real e auth na mensagem de queda
test('queda de infra nomeia o motor e o modelo do papel, não "agy"', async () => {
  await comFake({ erro_prompt: 'Connection reset by peer' }, async ({ base }) => {
    const o = opcoesDev(base, 'r-motor', { motor: 'opencode', modelo: 'openai/gpt-6-sol' });
    const r = await rodarAgente(o);
    assert.equal(r.ok, false);
    assert.match(r.erro, /opencode \(openai\/gpt-6-sol\) caiu e passou do teto de relancamentos: .*Connection reset/);
    assert.doesNotMatch(r.erro, /agy caiu/);
  }, { opencode: true });
});

test('token vencido no opencode vira falha de auth com o login certo, sem relançar', async () => {
  await comFake({ erro_prompt: 'Your authentication token has expired. Please try refreshing it.' }, async ({ base, estado }) => {
    const o = opcoesDev(base, 'r-auth', { motor: 'opencode', modelo: 'openai/gpt-6-sol', watchdog: { sem_evento_min: 1, cutucadas: 0, relancamentos: 3, max_min: 2 } });
    const r = await rodarAgente(o);
    assert.equal(r.ok, false);
    assert.match(r.erro, /opencode auth login/);
    assert.match(r.erro, /openai/);
    assert.doesNotMatch(r.erro, /agy caiu/);
    const ev = lerJsonl(join(o.runDir, 'eventos.jsonl'));
    assert.ok(ev.some((e) => e.tipo === 'erro' && e.fase === 'auth' && e.motor === 'opencode'), 'evento fase auth');
    assert.ok(!ev.some((e) => e.tipo === 'relancado'), 'não relança token vencido');
  }, { opencode: true });
});

test('mensagemQueda: login por motor', async () => {
  const { ehErroAuth, mensagemQueda } = await import('../plugin/hub/lib/motores.mjs');
  for (const t of ['authentication token has expired', 'Token expired', 'Unauthorized', 'HTTP 401', 'invalid api key', 'Not logged in', 'login required']) assert.ok(ehErroAuth(t), t);
  assert.ok(!ehErroAuth('falhou 401 de 2159 testes'), 'número solto não é auth');
  assert.ok(!ehErroAuth('Connection reset'));
  assert.match(mensagemQueda('claude', null, 'not logged in', true), /claude \/login/);
  assert.match(mensagemQueda('codex', 'gpt-5', 'unauthorized', true), /codex login/);
  assert.match(mensagemQueda('agy', null, 'HTTP 401', true), /login do agy/);
  assert.match(mensagemQueda('opencode', 'openai/gpt-6-sol', 'status 401 Unauthorized', true), /opencode auth login.*openai|openai.*opencode auth login/);
});
