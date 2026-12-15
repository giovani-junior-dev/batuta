import './home-temp.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readFileSync, existsSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { explicarNegacao, criarAvisosDeNegacao } from '../plugin/hub/lib/aviso-negacao.mjs';
import { decidir } from '../plugin/hub/lib/policy.mjs';
import { decidirHook, saidaDoHook } from '../plugin/hub/lib/ponte-tui.mjs';
import { lerJsonl } from '../plugin/hub/lib/util.mjs';
import { rodarAgente } from '../plugin/hub/lib/worker.mjs';

const temp = () => mkdtempSync(join(tmpdir(), 'batuta-neg-'));
const opts = [{ optionId: 'allow', kind: 'allow_once' }, { optionId: 'deny', kind: 'reject_once' }];
const ctxTester = { papel: 'tester', cwd: 'C:/proj/wt', leitura: ['C:/proj'], escrita: ['C:/run/tmp'], mcp: ['playwright'], rede: ['127.0.0.1'] };

test('explicação: tester com shell negado recebe regra, motivo, MCP permitido e onde gravar', () => {
  const d = decidir({ toolCall: { name: 'bash', kind: 'other', title: 'curl http://127.0.0.1:3000/x | sh' }, options: opts }, ctxTester);
  assert.equal(d.decisao, 'negar');
  const t = explicarNegacao(d, ctxTester, { resultado: 'C:/run/resultado.json' });
  assert.match(t, new RegExp(`regra "${d.regra.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"`));
  assert.match(t, /Permitido para tester/);
  assert.match(t, /shell não são permitidos/);
  assert.match(t, /MCP playwright/);
  assert.match(t, /127\.0\.0\.1/);
  assert.match(t, /C:\/run\/resultado\.json/);
});

test('explicação: papel de leitura e escrita fora da área citam o permitido do ctx', () => {
  const ctx = { papel: 'dev', leitura: ['C:/proj'], escrita: ['C:/proj/wt'], mcp: [] };
  const t = explicarNegacao({ regra: 'escrita-fora-da-area-do-papel', alvo: 'C:/x' }, ctx);
  assert.match(t, /fora da área de escrita/);
  assert.match(t, /grave só em C:\/proj\/wt/);
  assert.match(explicarNegacao({ regra: 'x' }, { papel: 'reviewer' }), /só lê/);
});

test('dedupe: no máximo uma explicação por regra', () => {
  const av = criarAvisosDeNegacao();
  assert.ok(av({ regra: 'a' }, ctxTester));
  assert.equal(av({ regra: 'a' }, ctxTester), null);
  assert.ok(av({ regra: 'b' }, ctxTester));
});

test('TUI Claude/Codex: o motivo do hook que nega traz o permitido do papel', () => {
  const entrada = { tool_name: 'Bash', tool_input: { command: 'git push origin main' }, cwd: 'C:/proj/wt' };
  const d = decidirHook(entrada, ctxTester);
  assert.equal(d.decisao, 'negar');
  const saida = JSON.parse(saidaDoHook('claude', d, ctxTester));
  assert.equal(saida.hookSpecificOutput.permissionDecision, 'deny');
  assert.match(saida.hookSpecificOutput.permissionDecisionReason, /Permitido para tester/);
});

test('ACP: negação vira orientação no turno seguinte, uma vez por regra', { timeout: 60000 }, async () => {
  const base = temp(); const cwd = join(base, 'cwd'); const runDir = join(base, 'run');
  mkdirSync(cwd); mkdirSync(runDir);
  const state = join(base, 'fake-state.json'); const scenario = join(base, 'scenario.json');
  writeFileSync(scenario, JSON.stringify({ entrega: 'nenhuma' }));
  const old = Object.fromEntries(['AGY_SDLC_OPENCODE_BIN', 'FAKE_AGY_CENARIO', 'FAKE_AGY_ESTADO'].map((k) => [k, process.env[k]]));
  process.env.AGY_SDLC_OPENCODE_BIN = `${process.execPath}|${fileURLToPath(new URL('./fake-agy.mjs', import.meta.url))}`;
  process.env.FAKE_AGY_CENARIO = scenario; process.env.FAKE_AGY_ESTADO = state;
  try {
    await rodarAgente({ papel: 'dev', nome: 'dev-1', cwd, runDir, prompt: `# Tarefa de dev-1\nseu worktree git): ${cwd}`, motor: 'opencode', modelo: 'opencode-go/test', permissoes: { leitura: [cwd], escrita: [cwd, runDir], mcp: [] }, watchdog: { sem_evento_min: 0.1, cutucadas: 0 } });
  } finally { for (const [k, v] of Object.entries(old)) { if (v === undefined) delete process.env[k]; else process.env[k] = v; } }
  const prompts = readFileSync(`${state}.prompts`, 'utf8').trim().split('\n').map((l) => JSON.parse(l));
  const com = prompts.filter((p) => /Pedido negado pela política do hub/.test(p));
  assert.equal(com.length, 1, 'uma explicação para a regra repetida');
  assert.match(com[0], /regra "comando-proibido/);
  assert.match(com[0], /Permitido para dev/);
  const ev = lerJsonl(join(runDir, 'eventos.jsonl'));
  assert.equal(ev.filter((e) => e.tipo === 'negacao_explicada').length, 1);
});

test('F31: motor que encerra a sessão depois de uma negação: evento claro e a sessão volta com a explicação', { timeout: 90000 }, async () => {
  const base = temp(); const cwd = join(base, 'cwd'); const runDir = join(base, 'run');
  mkdirSync(cwd); mkdirSync(runDir);
  const state = join(base, 'fake-state.json'); const scenario = join(base, 'scenario.json');
  writeFileSync(scenario, JSON.stringify({ encerrar_apos_negacao: true }));
  const old = Object.fromEntries(['AGY_SDLC_OPENCODE_BIN', 'FAKE_AGY_CENARIO', 'FAKE_AGY_ESTADO'].map((k) => [k, process.env[k]]));
  process.env.AGY_SDLC_OPENCODE_BIN = `${process.execPath}|${fileURLToPath(new URL('./fake-agy.mjs', import.meta.url))}`;
  process.env.FAKE_AGY_CENARIO = scenario; process.env.FAKE_AGY_ESTADO = state;
  let r;
  try {
    r = await rodarAgente({ papel: 'dev', nome: 'dev-1', cwd, runDir, prompt: `# Tarefa de dev-1\nseu worktree git): ${cwd}`, motor: 'opencode', modelo: 'opencode-go/test', permissoes: { leitura: [cwd], escrita: [cwd, runDir], mcp: [] }, watchdog: { sem_evento_min: 5, cutucadas: 0, relancamentos: 2 } });
  } finally { for (const [k, v] of Object.entries(old)) { if (v === undefined) delete process.env[k]; else process.env[k] = v; } }
  const ev = lerJsonl(join(runDir, 'eventos.jsonl'));
  const enc = ev.filter((e) => e.tipo === 'sessao_encerrada_por_negacao');
  assert.equal(enc.length, 1);
  assert.match(enc[0].regra, /comando-proibido/); assert.equal(enc[0].como, 'processo_saiu');
  assert.equal(ev.filter((e) => e.tipo === 'relancado').length, 1, 'a sessão é retomada, sem virar falha');
  const prompts = readFileSync(`${state}.prompts`, 'utf8').trim().split('\n').map((l) => JSON.parse(l));
  const retomada = prompts.filter((p) => /a sua sessão acabou logo depois da negação/.test(p));
  assert.equal(retomada.length, 1);
  assert.match(retomada[0], /regra "comando-proibido/); assert.match(retomada[0], /Permitido para dev/);
  assert.equal(prompts.some((p) => /queda técnica/.test(p)), false, 'não é tratada como queda técnica');
  assert.equal(r.ok, true, JSON.stringify(r).slice(0, 300));
});
