// Ticket 03: Codex como orquestrador com a sandbox ligada. Aprovação MCP, modo ausente, motivo da recusa e leitores da .agy-sdlc.
import './home-temp.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { montarComandoOrq } from '../plugin/estudio/orq-comando.mjs';
import { prepararHarness } from '../plugin/hub/lib/harness-tui.mjs';
import { shellDoOrquestrador } from '../plugin/hub/lib/politica-orq.mjs';
import { decidirHook, saidaDoHook } from '../plugin/hub/lib/ponte-tui.mjs';
import { explicarNegacao } from '../plugin/hub/lib/aviso-negacao.mjs';
import { comandoDoDono } from '../plugin/hooks/dono.mjs';

const HUB = fileURLToPath(new URL('../plugin/hub/agy-hub.mjs', import.meta.url));
const temp = (p) => mkdtempSync(join(tmpdir(), p));

function projeto(team = {}) {
  const repo = temp('agy-cx-').replace(/\\/g, '/');
  mkdirSync(join(repo, '.agy-sdlc'), { recursive: true });
  writeFileSync(join(repo, '.agy-sdlc', 'team.json'), JSON.stringify(team));
  return repo;
}

// Configs MCP do orquestrador no formato do Claude (o que gravarMcpDoCanal e o navegador escrevem).
function mcpFalso(repo) {
  const canal = join(repo, 'canal.json');
  writeFileSync(canal, JSON.stringify({ mcpServers: { batuta: { command: 'node', args: ['/p/mcp-batuta.mjs'], env: { BATUTA_PAPEL: 'orquestrador', BATUTA_CWD: repo, BATUTA_TOKEN: 't' } } } }));
  const nav = join(repo, 'nav.json');
  writeFileSync(nav, JSON.stringify({ mcpServers: { navegador: { url: 'http://127.0.0.1:9333/mcp' } } }));
  return [nav, canal];
}

test('REQ-1: o config.toml do orquestrador Codex traz default_tools_approval_mode = "approve" em cada servidor MCP', () => {
  const repo = projeto({ orquestrador: { motor: 'codex' } });
  const r = montarComandoOrq({
    repo, team: { orquestrador: { motor: 'codex' } }, nomeProj: 'proj', pluginInstalado: true, mcpArquivos: mcpFalso(repo),
    modeloPadrao: 'opus', sessaoClaudeExiste: () => false, sessaoCodexExiste: () => false, sondaSandbox: { ok: true }, plataforma: 'linux',
  });
  assert.equal(r.ok, true);
  const cfg = readFileSync(join(r.env.CODEX_HOME, 'config.toml'), 'utf8');
  for (const nome of ['batuta', 'navegador']) {
    const secao = new RegExp(`\\[mcp_servers\\.${nome}\\]\\n([\\s\\S]*?)(?=\\n\\[|$)`).exec(cfg);
    assert.ok(secao, `seção ${nome} no config.toml`);
    assert.match(secao[1], /^default_tools_approval_mode = "approve"$/m, `${nome} com aprovação approve`);
  }
});

test('REQ-2: o Codex TUI leva default_tools_approval_mode = "approve" nos MCPs; o mcp-config do Claude não ganha a chave', () => {
  const runDir = temp('agy-cx-run-'); const wt = temp('agy-cx-wt-');
  const mcps = [
    { name: 'batuta', command: 'node', args: ['b.mjs'], env: [{ name: 'BATUTA_TOKEN', value: 't' }] },
    { name: 'navegador', url: 'http://127.0.0.1:9333/mcp' },
  ];
  const permissoes = { leitura: [wt], escrita: [wt, runDir], mcp: [] };
  const claude = prepararHarness({ motor: 'claude', ptyId: 'cx.c', runDir, cwd: wt, papel: 'dev', permissoes, mcps, modelo: 'sonnet', nome: 'dev-1' });
  const mcpClaude = JSON.parse(readFileSync(join(claude.cfg, 'claude-mcp.json'), 'utf8'));
  assert.ok(mcpClaude.mcpServers.batuta && mcpClaude.mcpServers.navegador);
  assert.equal(JSON.stringify(mcpClaude).includes('default_tools_approval_mode'), false, 'o Claude não conhece a chave');
  const codex = prepararHarness({ motor: 'codex', ptyId: 'cx.x', runDir, cwd: wt, papel: 'dev', permissoes, mcps, nome: 'dev-1' });
  const args = codex.args(false, null);
  const cs = args.filter((_, i) => args[i - 1] === '-c');
  const mcpArg = cs.find((c) => c.startsWith('mcp_servers='));
  assert.ok(mcpArg, 'mcp_servers no -c do Codex');
  assert.ok(mcpArg.includes('batuta = {'), 'servidor batuta');
  assert.ok(mcpArg.includes('navegador = {'), 'servidor navegador');
  assert.equal((mcpArg.match(/default_tools_approval_mode = "approve"/g) || []).length, 2, 'um approve por servidor');
});

const hub = (repo, ...args) => spawnSync(process.execPath, [HUB, ...args], { cwd: repo, encoding: 'utf8', env: { ...process.env, AGY_SDLC_ESTUDIO_AUTO: '0' }, windowsHide: true, timeout: 30000 });
const saidaDe = (r) => { try { return JSON.parse(String(r.stdout || '').trim().split('\n').pop()); } catch { return null; } };

test('REQ-3: ausente, autonomia e presente recusam argumento posicional sem mexer no disco; as formas sem extra continuam iguais', () => {
  const repo = projeto({});
  spawnSync('git', ['init', '-q'], { cwd: repo, windowsHide: true });
  const arqAusente = join(repo, '.agy-sdlc', 'ausente.json');
  const arqEventos = join(repo, '.agy-sdlc', 'eventos.jsonl');
  const estado = () => ({
    ausente: existsSync(arqAusente) ? readFileSync(arqAusente, 'utf8') : null,
    eventos: existsSync(arqEventos) ? readFileSync(arqEventos, 'utf8') : null,
    team: readFileSync(join(repo, '.agy-sdlc', 'team.json'), 'utf8'),
  });

  let antes = estado();
  let r = hub(repo, 'ausente', 'status');
  assert.notEqual(r.status, 0);
  let j = saidaDe(r);
  assert.equal(j?.ok, false);
  assert.match(j.erro, /ausente --status/);
  assert.match(j.erro, /ausente --parar --motivo/);
  assert.match(j.erro, /ausente.*ligar/);
  assert.deepEqual(estado(), antes, 'ausente status: nada gravado nem evento');

  r = hub(repo, 'autonomia', 'status');
  assert.notEqual(r.status, 0);
  j = saidaDe(r);
  assert.equal(j?.ok, false);
  assert.match(j.erro, /autonomia --status/);
  assert.match(j.erro, /autonomia --parar --motivo/);
  assert.match(j.erro, /autonomia --modo/);
  assert.deepEqual(estado(), antes, 'autonomia status: nada gravado nem evento');

  // Sem argumento extra: ligar, status e parar seguem funcionando.
  r = hub(repo, 'ausente');
  assert.equal(r.status, 0);
  assert.equal(saidaDe(r).ok, true);
  const ligado = JSON.parse(readFileSync(arqAusente, 'utf8'));
  assert.equal(ligado.merge, true);
  r = hub(repo, 'ausente', '--status');
  assert.equal(r.status, 0);
  j = saidaDe(r);
  assert.equal(j.ok, true);
  assert.equal(j.ausente.desde, ligado.desde);
  r = hub(repo, 'ausente', '--parar');
  assert.equal(r.status, 0);
  j = saidaDe(r);
  assert.equal(j.ok, true);
  assert.equal(j.parado.motivo, 'sem motivo');

  antes = estado();
  r = hub(repo, 'presente', 'agora');
  assert.notEqual(r.status, 0);
  j = saidaDe(r);
  assert.equal(j?.ok, false);
  assert.match(j.erro, /presente/);
  assert.deepEqual(estado(), antes, 'presente com posicional não desliga nem grava evento');

  r = hub(repo, 'presente');
  assert.equal(r.status, 0);
  assert.equal(saidaDe(r).ok, true);
  assert.equal(existsSync(arqAusente), false);
});

test('REQ-4: a recusa de shellDoOrquestrador leva o motivo específico na mensagem, sem segredo', () => {
  const repo = projeto({});
  const ctx = { papel: 'orquestrador', cwd: repo, raiz: repo, leitura: [repo], escrita: [repo], mcp: [], rede: [] };
  const cmd = `node "${HUB.replace(/\\/g, '/')}" entregar x --confirmado`;
  const motivo = shellDoOrquestrador({ cmd, raiz: repo, cwd: repo, sempre: true });
  assert.ok(motivo, 'comando do dono é negado');
  assert.match(motivo, /confirmado/);
  const d = decidirHook({ hook_event_name: 'PreToolUse', cwd: repo, tool_name: 'Bash', tool_input: { command: cmd } }, ctx);
  assert.equal(d.decisao, 'negar');
  assert.equal(d.regra, 'orquestrador-shell');
  const texto = explicarNegacao(d, ctx);
  assert.match(texto, /Negado pela política do hub: regra "orquestrador-shell"/);
  assert.ok(texto.includes(motivo.replace(/\s+/g, ' ').trim()), 'motivo específico chega ao agente');
  assert.match(texto, /o que é do hub e do dono/, 'texto genérico pode continuar depois');
  const hook = saidaDoHook('codex', d, ctx);
  assert.ok(hook.includes('entregar --confirmado'), 'saída do hook também leva o motivo');

  // Nenhum segredo entra na mensagem: URL com credencial sai mascarada.
  const d2 = decidirHook({ hook_event_name: 'PreToolUse', cwd: repo, tool_name: 'Bash', tool_input: { command: 'git push https://exemplo:t@exemplo.com/repo' } }, ctx);
  assert.equal(d2.decisao, 'negar');
  const t2 = explicarNegacao(d2, ctx);
  assert.equal(t2.includes('exemplo:t@'), false);
  assert.match(t2, /https:\/\/\*\*\*@exemplo\.com\/repo/);
});

test('REQ-5: true e : simples são inofensivos na regra da .agy-sdlc; o primeiro comando do fato 3 passa; escrever continua negado', () => {
  const repo = projeto({});
  const plugin = '/p/plugin';
  const c1 = `cat "${plugin}/procedimentos/intent.md" && cat intent/TEMPLATE.md && cat intent/x.md && cat .agy-sdlc/ausente.json 2>/dev/null || true && cat "${plugin}/CONTRATO.md" | head -50`;
  assert.equal(shellDoOrquestrador({ cmd: c1, raiz: repo, cwd: repo, sempre: true }), null, 'primeiro comando passa');
  for (const cmd of ['cat .agy-sdlc/team.json && true', 'cat .agy-sdlc/team.json && :', 'cat .agy-sdlc/team.json 2>/dev/null || true']) {
    assert.equal(comandoDoDono(cmd), null, cmd);
  }
  for (const cmd of ['cat x > .agy-sdlc/y', 'true > .agy-sdlc/y', 'cat .agy-sdlc/a; rm .agy-sdlc/a', 'rm ausente.json', 'echo {} > ausente.json']) {
    assert.notEqual(comandoDoDono(cmd), null, `continua negado: ${cmd}`);
  }
});

test('REQ-6: o segundo comando do fato 3 (leitura + init pelo hub) passa por não haver regra do dono ofendida', () => {
  const repo = projeto({});
  const plugin = '/p/plugin';
  const c2 = `cat intent/TEMPLATE.md && cat intent/x.md && cat .agy-sdlc/ausente.json && node "${plugin}/hub/agy-hub.mjs" init resumo-anual`;
  assert.equal(shellDoOrquestrador({ cmd: c2, raiz: repo, cwd: repo, sempre: true }), null, 'segundo comando passa');
});
