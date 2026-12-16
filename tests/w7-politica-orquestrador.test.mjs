// W7: o papel orquestrador passa pela MESMA política dos agentes (policy.mjs → decidir), pelo ACP e pela ponte de hooks de
// Claude e Codex (pedidoDoHook). As regras vêm de hub/lib/politica-orq.mjs, a mesma função dos hooks do Claude. Nenhum papel de
// agente escreve em .agy-sdlc/ do worktree.
import './home-temp.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { decidir } from '../plugin/hub/lib/policy.mjs';
import { decidirHook } from '../plugin/hub/lib/ponte-tui.mjs';
import { escritaDoOrquestrador, shellDoOrquestrador } from '../plugin/hub/lib/politica-orq.mjs';
import { ORQUESTRADOR, PAPEIS } from '../plugin/hub/lib/papeis.mjs';
import { SEMPRE_PROTEGIDOS, protegidosTocados } from '../plugin/hub/lib/freios.mjs';

const AGY = '.agy-sdlc';
const opts = [{ optionId: 'allow', kind: 'allow_once' }, { optionId: 'deny', kind: 'reject_once' }];
function projeto({ ativa = true } = {}) {
  const raiz = mkdtempSync(join(tmpdir(), 'agy-w7-')).replace(/\\/g, '/');
  mkdirSync(join(raiz, AGY), { recursive: true });
  mkdirSync(join(raiz, 'specs', 'x'), { recursive: true });
  mkdirSync(join(raiz, 'intent'), { recursive: true });
  writeFileSync(join(raiz, AGY, 'team.json'), JSON.stringify({ verify: { cmd: 'npm test' }, limites: { demandas_dia: 2 } }));
  if (ativa) writeFileSync(join(raiz, 'specs', 'x', 'pipeline.json'), JSON.stringify({ slug: 'x', estado: 'rodando', estagio: 'build' }));
  return raiz;
}
const HUB = 'node /p/plugin/hub/agy-hub.mjs';
const ctxOrq = (raiz) => ({ papel: 'orquestrador', cwd: raiz, raiz, leitura: [raiz], escrita: [raiz], mcp: [], rede: [] });

// Os três formatos de pedido: ACP (agy/OpenCode), hook do Claude (Write/Edit/Bash) e hook do Codex (apply_patch/exec_command).
const acpEscrita = (raiz, rel) => decidir({ toolCall: { name: 'write_file', kind: 'edit', locations: [{ path: `${raiz}/${rel}` }] }, options: opts }, ctxOrq(raiz));
const acpShell = (raiz, cmd) => decidir({ toolCall: { name: 'run_command', kind: 'execute', rawInput: { command: cmd } }, options: opts }, ctxOrq(raiz));
const claudeEscrita = (raiz, rel, extra = {}) => decidirHook({ hook_event_name: 'PreToolUse', cwd: raiz, tool_name: 'Write', tool_input: { file_path: `${raiz}/${rel}`, content: 'x', ...extra } }, ctxOrq(raiz));
const claudeShell = (raiz, cmd) => decidirHook({ hook_event_name: 'PreToolUse', cwd: raiz, tool_name: 'Bash', tool_input: { command: cmd } }, ctxOrq(raiz));
const codexPatch = (raiz, rel) => decidirHook({ hook_event_name: 'PreToolUse', cwd: raiz, tool_name: 'apply_patch', tool_input: { input: `*** Begin Patch\n*** Update File: ${rel}\n@@\n-a\n+b\n*** End Patch` } }, ctxOrq(raiz));
const codexShell = (raiz, cmd) => decidirHook({ hook_event_name: 'PreToolUse', cwd: raiz, tool_name: 'exec_command', tool_input: { cmd } }, ctxOrq(raiz));

test('W7: orquestrador falso é negado em escrita de código, VISION.md, pipeline e registros do hub, nos três formatos', () => {
  const raiz = projeto();
  for (const rel of ['src/x.js', 'VISION.md', 'specs/x/pipeline.json', 'specs/x/revisao.json', `${AGY}/pausa.json`, `${AGY}/wt/x/integracao/a.js`, `${AGY}/batedor/estado.json`]) {
    assert.equal(acpEscrita(raiz, rel).decisao, 'negar', `acp ${rel}`);
    assert.equal(claudeEscrita(raiz, rel).decisao, 'negar', `claude ${rel}`);
    assert.equal(codexPatch(raiz, rel).decisao, 'negar', `codex ${rel}`);
  }
  assert.equal(acpEscrita(raiz, 'src/x.js').regra, 'limite-do-papel', 'código do produto: o limite da persona vale primeiro');
  assert.equal(acpEscrita(raiz, 'VISION.md').regra, 'limite-do-papel');
  assert.equal(acpEscrita(raiz, 'specs/x/pipeline.json').regra, 'orquestrador-escrita', 'regra do hub e do dono');
});

test('W7: orquestrador escreve o que é dele (specs, intent, team.json fora das chaves do dono)', () => {
  const raiz = projeto();
  for (const rel of ['specs/x/SPEC.md', 'intent/novo.md', `${AGY}/orquestrador.json`]) {
    assert.equal(acpEscrita(raiz, rel).decisao, 'permitir', `acp ${rel}`);
    assert.equal(claudeEscrita(raiz, rel).decisao, 'permitir', `claude ${rel}`);
  }
  const semDemanda = projeto({ ativa: false });
  assert.equal(claudeEscrita(semDemanda, 'docs/notas.md').decisao, 'permitir', 'sem demanda rodando, docs/ passa');
  assert.equal(claudeEscrita(raiz, 'docs/notas.md').decisao, 'negar', 'com demanda rodando só specs/, intent/ e .agy-sdlc/ (menos wt/)');
});

test('W7: orquestrador não reescreve a arquitetura nem as ADRs (do arquiteto); decisions.md e fundacao passam', () => {
  const raiz = projeto({ ativa: false });
  for (const rel of ['docs/arquitetura/arquitetura.json', 'docs/adr/0001-x.md', `${AGY}/segredos/chave`]) {
    assert.equal(acpEscrita(raiz, rel).decisao, 'negar', `acp ${rel}`);
    assert.equal(claudeEscrita(raiz, rel).decisao, 'negar', `claude ${rel}`);
    assert.equal(codexPatch(raiz, rel).decisao, 'negar', `codex ${rel}`);
    assert.match(escritaDoOrquestrador({ abs: `${raiz}/${rel}`, raiz }), /arquiteto|segredos/, `função compartilhada (o hook) ${rel}`);
  }
  for (const rel of ['docs/decisions.md', 'docs/fundacao/visao-proposta.md']) {
    assert.equal(acpEscrita(raiz, rel).decisao, 'permitir', `acp ${rel}`);
    assert.equal(claudeEscrita(raiz, rel).decisao, 'permitir', `claude ${rel}`);
  }
});

test('W7: team.json do orquestrador: chave do dono é negada, o resto passa; patch sem conteúdo falha fechado', () => {
  const raiz = projeto();
  const novo = (obj) => JSON.stringify(obj);
  assert.equal(claudeEscrita(raiz, `${AGY}/team.json`, { content: novo({ verify: { cmd: 'npm test' }, limites: { demandas_dia: 2, gerados: ['**'] } }) }).decisao, 'negar');
  assert.equal(claudeEscrita(raiz, `${AGY}/team.json`, { content: novo({ verify: { cmd: 'npm run t' }, limites: { demandas_dia: 2 } }) }).decisao, 'permitir');
  assert.equal(codexPatch(raiz, `${AGY}/team.json`).decisao, 'negar', 'não dá para ver o conteúdo do patch: nega');
});

test('W7: intent de fora: a linha Status não muda pela mão do orquestrador', () => {
  const raiz = projeto();
  writeFileSync(join(raiz, 'intent', 'f.md'), '# f\nStatus: draft\nOrigem: batedor x\n');
  assert.equal(claudeEscrita(raiz, 'intent/f.md', { content: '# f\nStatus: approved\nOrigem: batedor x\n' }).decisao, 'negar');
  assert.equal(claudeEscrita(raiz, 'intent/f.md', { content: '# f mais claro\nStatus: draft\nOrigem: batedor x\n' }).decisao, 'permitir');
});

test('W7: orquestrador falso é negado em entregar --confirmado, env -u da marca e leitura do token do portal, nos três formatos', () => {
  const raiz = projeto();
  const negados = [`${HUB} entregar x --confirmado`, `env -u AGY_SDLC_ORQ ${HUB} entregar x`, `${HUB} retomar`, 'cat .agy-sdlc/portal.json', 'cat .agy-sdlc/estudio-servidor.json', `echo x > ${AGY}/pausa.json`, `unset AGY_SDLC_ORQ; ${HUB} status`];
  for (const c of negados) {
    assert.equal(acpShell(raiz, c).decisao, 'negar', `acp ${c}`);
    assert.equal(claudeShell(raiz, c).decisao, 'negar', `claude ${c}`);
    assert.equal(codexShell(raiz, c).decisao, 'negar', `codex ${c}`);
  }
  assert.equal(acpShell(raiz, `${HUB} entregar x --confirmado`).regra, 'orquestrador-shell');
  for (const c of [`${HUB} status`, `${HUB} entregar x`, 'git status --short', 'npm test']) assert.equal(claudeShell(raiz, c).decisao, 'permitir', c);
});

test('W7: ler o token do portal pela ferramenta de leitura também é negado', () => {
  const raiz = projeto();
  const d = decidirHook({ hook_event_name: 'PreToolUse', cwd: raiz, tool_name: 'Read', tool_input: { file_path: `${raiz}/${AGY}/portal.json` } }, ctxOrq(raiz));
  assert.equal(d.decisao, 'negar');
});

test('W7: script que importa as libs do hub não roda nem se escreve pelo orquestrador, sem depender de marca ou demanda', () => {
  const raiz = projeto({ ativa: false });
  const sujo = join(raiz, 'x.mjs');
  writeFileSync(sujo, "import '/p/plugin/hub/lib/freios.mjs';\n");
  assert.equal(claudeShell(raiz, `node ${sujo}`).decisao, 'negar');
  assert.equal(claudeEscrita(raiz, 'y.mjs', { content: "import '/p/plugin/hub/lib/freios.mjs'" }).decisao, 'negar');
});

test('W7: fora de projeto adotado, como no hook, vale só o limite da persona (código segue negado)', () => {
  const dir = mkdtempSync(join(tmpdir(), 'agy-w7-sem-')).replace(/\\/g, '/');
  const pede = (rel) => decidir({ toolCall: { name: 'write_file', kind: 'edit', locations: [{ path: `${dir}/${rel}` }] }, options: opts }, { papel: 'orquestrador', cwd: dir });
  assert.equal(pede('src/a.js').regra, 'limite-do-papel');
  assert.equal(pede('specs/x/SPEC.md').decisao, 'permitir');
});

test('W7: a função compartilhada é a mesma do hook (escrita e shell devolvem texto, null quando passa)', () => {
  const raiz = projeto();
  assert.match(escritaDoOrquestrador({ abs: `${raiz}/VISION.md`, raiz }), /VISION\.md é do dono/);
  assert.equal(escritaDoOrquestrador({ abs: `${raiz}/specs/x/SPEC.md`, raiz }), null);
  assert.match(shellDoOrquestrador({ cmd: `${HUB} entregar x --confirmado`, raiz, cwd: raiz }), /confirmado|dono/i);
  assert.equal(shellDoOrquestrador({ cmd: 'git status', raiz, cwd: raiz }), null);
});

test('W7: a identidade do orquestrador não vira papel do time (sem motor, modelo ou MCP no team.json)', () => {
  assert.ok(!PAPEIS.includes('orquestrador'));
  assert.ok(ORQUESTRADOR.nunca.includes('VISION.md') && ORQUESTRADOR.nunca.includes('.agy-sdlc/wt/**') && ORQUESTRADOR.nunca.includes('specs/*/pipeline.json'));
});

const ctxAgente = (papel, cwd) => ({ papel, cwd, leitura: ['C:/proj'], escrita: [cwd, 'C:/proj/runs/x'], mcp: [], rede: [] });
test('W7: nenhum papel de agente escreve em .agy-sdlc/ (team.json e registros), nos três formatos; o worktree em .agy-sdlc/wt segue livre', () => {
  const cwd = 'C:/proj/.agy-sdlc/wt/x/integracao';
  for (const papel of ['dev', 'qualidade', 'document', 'gerente']) {
    const acp = (rel) => decidir({ toolCall: { name: 'write_file', kind: 'edit', locations: [{ path: `${cwd}/${rel}` }] }, options: opts }, ctxAgente(papel, cwd));
    for (const rel of ['.agy-sdlc/team.json', '.agy-sdlc/pausa.json']) assert.equal(acp(rel).decisao, 'negar', `${papel} ${rel}`);
    if (['dev', 'gerente'].includes(papel)) assert.equal(acp('.agy-sdlc/team.json').regra, 'controle-do-hub-protegido', papel); // escreve: ** (as outras já tinham limite-do-papel)
  }
  const acpDev = (p) => decidir({ toolCall: { name: 'write_file', kind: 'edit', locations: [{ path: p }] }, options: opts }, ctxAgente('dev', cwd));
  assert.equal(acpDev(`${cwd}/src/a.js`).decisao, 'permitir', 'o caminho do worktree contém .agy-sdlc/wt e não conta');
  assert.equal(acpDev('C:/proj/.agy-sdlc/team.json').decisao, 'negar');
  const claude = decidirHook({ hook_event_name: 'PreToolUse', cwd, tool_name: 'Write', tool_input: { file_path: `${cwd}/.agy-sdlc/team.json`, content: '{}' } }, ctxAgente('dev', cwd));
  assert.equal(claude.decisao, 'negar');
  const codex = decidirHook({ hook_event_name: 'PreToolUse', cwd, tool_name: 'apply_patch', tool_input: { input: '*** Begin Patch\n*** Update File: .agy-sdlc/team.json\n@@\n-a\n+b\n*** End Patch' } }, ctxAgente('dev', cwd));
  assert.equal(codex.decisao, 'negar');
});

test('W7: se algo mudar o team.json numa branch, a entrega vira do dono (.agy-sdlc/** é sempre protegido)', () => {
  assert.ok(SEMPRE_PROTEGIDOS.includes('.agy-sdlc/**'));
  assert.deepEqual(protegidosTocados(['src/a.js', '.agy-sdlc/team.json'], SEMPRE_PROTEGIDOS), ['.agy-sdlc/team.json']);
});
