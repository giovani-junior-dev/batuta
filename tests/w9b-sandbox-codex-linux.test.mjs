// W9b: o Codex do orquestrador no Linux. Ubuntu 24.04 bloqueia o namespace sem privilégio (kernel.apparmor_restrict_unprivileged_userns=1) e o
// bubblewrap do Codex falha: em workspace-write o orquestrador nem lê o repositório. Sondagem com cache; sem sandbox, danger-full-access
// com a ponte como trava, aviso no card e evento; o doctor informa e mostra o perfil AppArmor (nada é aplicado).
import './home-temp.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { caminhoNativoCodex, instrucaoAppArmorCodex, perfilAppArmorCodex, sondarSandboxCodex, testarSandboxLinux } from '../plugin/hub/lib/sandbox-codex.mjs';
import { avisoSemSandbox, montarComandoOrq, sandboxDoOrq } from '../plugin/estudio/orq-comando.mjs';
import { capacidade } from '../plugin/hub/lib/capacidades.mjs';

const BWRAP = 'bwrap: setting up uid map: Permission denied';
// spawnSync falso: `respostas` mapeia "cmd arg1 arg2" (prefixo) para { status, stdout, stderr } ou { error }.
const falso = (respostas) => { const chamadas = []; const f = (cmd, args) => { const k = [cmd, ...args].join(' '); chamadas.push(k); const e = Object.entries(respostas).find(([pref]) => k.startsWith(pref)); return e ? e[1] : { error: Object.assign(new Error('ENOENT'), { code: 'ENOENT' }) }; }; f.chamadas = chamadas; return f; };
const pasta = () => mkdtempSync(join(tmpdir(), 'agy-w9b-')).replace(/\\/g, '/');

test('W9b: o próprio codex roda `true` na sandbox: falha de bwrap vira ok=false com a mensagem; sucesso vira ok', () => {
  const bwrap = 'bwrap: loopback: Failed RTM_NEWADDR: Operation not permitted';
  const execRuim = falso({ 'codex sandbox -- true': { status: 1, stderr: bwrap }, 'codex sandbox linux -- true': { status: 0 }, 'codex debug landlock -- true': { status: 0 }, 'unshare --user': { status: 0 } });
  const ruim = testarSandboxLinux({ bin: ['codex'], executar: execRuim });
  assert.deepEqual([ruim.ok, ruim.via], [false, 'codex-sandbox']);
  assert.equal(ruim.motivo, bwrap);
  assert.deepEqual(execRuim.chamadas, ['codex sandbox -- true'], 'depois de falha real de bwrap não tenta outra forma');
  const execOk = falso({ 'codex sandbox -- true': { status: 0 }, 'codex sandbox linux -- true': { status: 0 }, 'codex debug landlock -- true': { status: 0 } });
  assert.deepEqual(testarSandboxLinux({ bin: ['codex'], executar: execOk }), { ok: true, motivo: null, via: 'codex-sandbox' });
  assert.deepEqual(execOk.chamadas, ['codex sandbox -- true'], 'o sucesso para na primeira forma');
});

test('W9b: versão antiga sem `sandbox -- true` cai em `sandbox linux -- true` e volta ok', () => {
  const exec = falso({
    'codex sandbox -- true': { status: 2, stderr: "error: unrecognized subcommand 'true'\n\nUsage: codex sandbox [OPTIONS] [COMMAND]..." },
    'codex sandbox linux -- true': { status: 0 },
  });
  assert.deepEqual(testarSandboxLinux({ bin: ['codex'], executar: exec }), { ok: true, motivo: null, via: 'codex-sandbox' });
  assert.deepEqual(exec.chamadas, ['codex sandbox -- true', 'codex sandbox linux -- true']);
});

test('W9b: versão do codex sem o subcomando cai no namespace sem privilégio (unshare) e cita o sysctl do Ubuntu 24.04', () => {
  const semSub = { status: 2, stderr: "error: unrecognized subcommand 'linux'\n\nUsage: codex [OPTIONS]" };
  const exec = falso({ 'codex sandbox -- true': semSub, 'codex sandbox linux': semSub, 'codex debug landlock': semSub, 'unshare --user': { status: 1, stderr: 'unshare: write failed /proc/self/uid_map: Operation not permitted' } });
  const r = testarSandboxLinux({ bin: ['codex'], executar: exec, sysctl: (n) => (n === 'kernel.apparmor_restrict_unprivileged_userns' ? '1' : null) });
  assert.deepEqual([r.ok, r.via], [false, 'unshare']);
  assert.match(r.motivo, /apparmor_restrict_unprivileged_userns=1/);
  assert.deepEqual(exec.chamadas.slice(0, 3), ['codex sandbox -- true', 'codex sandbox linux -- true', 'codex debug landlock -- true'], 'tenta as três formas na ordem');
  const bom = testarSandboxLinux({ bin: ['codex'], executar: falso({ 'codex sandbox -- true': semSub, 'codex sandbox linux': semSub, 'codex debug landlock': semSub, 'unshare --user': { status: 0 } }) });
  assert.deepEqual([bom.ok, bom.via], [true, 'unshare']);
});

test('W9b: subcomando ou argumento inexistente (mesmo citando landlock ou sandbox) e execvp linux passam para a próxima forma', () => {
  const landlock = { status: 2, stderr: "error: unrecognized subcommand 'landlock'\n\nUsage: codex debug [OPTIONS] <COMMAND>" };
  const exec = falso({ 'codex sandbox -- true': landlock, 'codex sandbox linux -- true': landlock, 'codex debug landlock -- true': landlock, 'unshare --user': { status: 0 } });
  assert.deepEqual(testarSandboxLinux({ bin: ['codex'], executar: exec }), { ok: true, motivo: null, via: 'unshare' });
  assert.deepEqual(exec.chamadas, ['codex sandbox -- true', 'codex sandbox linux -- true', 'codex debug landlock -- true', 'unshare --user --map-root-user true']);
  const execvp = "thread 'main' (2) panicked at linux-sandbox/src/linux_run_main.rs:1391:5:\nFailed to execvp linux: No such file or directory (os error 2)";
  const exec2 = falso({ 'codex sandbox -- true': { status: 101, stderr: execvp }, 'codex sandbox linux -- true': { status: 0 } });
  assert.deepEqual(testarSandboxLinux({ bin: ['codex'], executar: exec2 }), { ok: true, motivo: null, via: 'codex-sandbox' });
  assert.deepEqual(exec2.chamadas, ['codex sandbox -- true', 'codex sandbox linux -- true']);
  for (const erro of ["error: unexpected argument '--' found", "error: unknown command 'landlock'", "error: no such command 'sandbox'"]) {
    const ex = falso({ 'codex sandbox -- true': { status: 2, stderr: erro }, 'codex sandbox linux -- true': { status: 0 } });
    assert.deepEqual(testarSandboxLinux({ bin: ['codex'], executar: ex }), { ok: true, motivo: null, via: 'codex-sandbox' }, erro);
    assert.equal(ex.chamadas.length, 2, erro);
  }
});

test('W9b: sem como testar (codex e unshare ausentes) vale o comportamento de antes: ok', () => {
  assert.deepEqual(testarSandboxLinux({ bin: ['codex'], executar: falso({}) }), { ok: true, motivo: null, via: 'nenhuma' });
});

test('W9b: a sondagem tem cache por versão, kernel e sysctl; falha expira em 10 min, sucesso em 1 dia; env força', () => {
  const arq = join(pasta(), 'codex-sandbox.json');
  let n = 0; let resultado = { ok: false, motivo: BWRAP, via: 'codex-sandbox' };
  const testar = () => { n++; return resultado; };
  const exec = falso({ 'codex --version': { status: 0, stdout: 'codex-cli 0.175.0\n' } });
  const base = { plataforma: 'linux', bin: ['codex'], executar: exec, sysctl: () => '1', arq, testar, env: {} };
  const t0 = Date.parse('2026-12-16T10:00:00Z');
  assert.equal(sondarSandboxCodex({ ...base, agora: t0 }).ok, false);
  const de = sondarSandboxCodex({ ...base, agora: t0 + 5 * 60000 });
  assert.deepEqual([n, de.deCache, de.ok], [1, true, false], 'dentro de 10 min vem do cache');
  resultado = { ok: true, motivo: null, via: 'codex-sandbox' }; // o dono aplicou o perfil AppArmor
  assert.equal(sondarSandboxCodex({ ...base, agora: t0 + 11 * 60000 }).ok, true);
  assert.equal(n, 2, 'a falha vale só 10 min');
  assert.equal(sondarSandboxCodex({ ...base, agora: t0 + 3 * 3600000 }).deCache, true, 'o sucesso vale mais');
  // versão nova do codex: testa de novo
  const exec2 = falso({ 'codex --version': { status: 0, stdout: 'codex-cli 0.176.0\n' } });
  sondarSandboxCodex({ ...base, executar: exec2, agora: t0 + 3 * 3600000 });
  assert.equal(n, 3);
  // sysctl mudou: testa de novo
  sondarSandboxCodex({ ...base, executar: exec2, sysctl: () => '0', agora: t0 + 3 * 3600000 });
  assert.equal(n, 4);
  assert.equal(sondarSandboxCodex({ ...base, env: { AGY_SDLC_CODEX_SANDBOX: 'sem' } }).ok, false);
  assert.equal(sondarSandboxCodex({ ...base, env: { AGY_SDLC_CODEX_SANDBOX: 'ok' } }).ok, true);
});

test('W9b: só o Linux é sondado (Windows e macOS não rodam teste)', () => {
  let n = 0;
  for (const plataforma of ['win32', 'darwin']) assert.equal(sondarSandboxCodex({ plataforma, testar: () => { n++; return { ok: false }; }, env: {}, arq: join(pasta(), 'x.json') }).ok, true);
  assert.equal(n, 0);
});

test('W9b: Linux com a sandbox falhando abre em danger-full-access, com aviso e rótulo; sandbox ok mantém workspace-write', () => {
  const repo = pasta();
  mkdirSync(join(repo, '.agy-sdlc'), { recursive: true });
  const team = { orquestrador: { motor: 'codex' } };
  const mcp = join(repo, 'canal.json');
  writeFileSync(mcp, JSON.stringify({ mcpServers: { batuta: { command: 'node', args: ['x'], env: { BATUTA_TOKEN: 't' } } } }));
  const monta = (extra) => montarComandoOrq({ repo, team, nomeProj: 'p', mcpArquivos: [mcp], plataforma: 'linux', ...extra });
  const ruim = monta({ sondaSandbox: { ok: false, motivo: BWRAP } });
  assert.equal(ruim.ok, true);
  assert.equal(ruim.semSandbox, true);
  assert.equal(ruim.sandbox, 'danger-full-access');
  assert.ok(ruim.args.join('\n').includes('sandbox_mode="danger-full-access"'));
  assert.ok(!ruim.args.join('\n').includes('sandbox_mode="workspace-write"'));
  assert.match(ruim.avisoSandbox, /Codex sem sandbox do sistema/);
  assert.match(ruim.avisoSandbox, /bwrap: setting up uid map/);
  assert.match(ruim.avisoSandbox, /a trava é a política do hub/);
  assert.match(ruim.rotulo, /sem sandbox \(política do hub\)/);
  assert.ok(ruim.args.join('\n').includes('ponte-tui.mjs'), 'a ponte (política do orquestrador) segue valendo');
  const bom = monta({ sondaSandbox: { ok: true } });
  assert.equal(bom.semSandbox, false);
  assert.equal(bom.sandbox, 'workspace-write');
  assert.ok(bom.args.join('\n').includes('sandbox_mode="workspace-write"'));
  assert.equal(bom.avisoSandbox, null);
  assert.ok(!bom.rotulo.includes('sem sandbox'));
  // Windows como hoje: sem sandbox, com o aviso do Windows; a sondagem do Linux não é consultada
  const win = monta({ plataforma: 'win32', sondaSandbox: { ok: true } });
  assert.equal(win.sandbox, 'danger-full-access');
  assert.equal(win.semSandbox, true);
  assert.match(win.avisoSandbox, /Windows/);
  // macOS e Claude não mudam
  assert.equal(monta({ plataforma: 'darwin', sondaSandbox: { ok: false } }).sandbox, 'workspace-write');
  const claude = montarComandoOrq({ repo, team: {}, nomeProj: 'p', mcpArquivos: [mcp], modeloPadrao: 'opus', plataforma: 'linux', sondaSandbox: { ok: false } });
  assert.equal(claude.semSandbox, false);
});

test('W9b: sandboxDoOrq por plataforma e sonda; o aviso do Linux cita o motivo', () => {
  assert.equal(sandboxDoOrq('linux'), 'workspace-write', 'sem sonda vale como antes');
  assert.equal(sandboxDoOrq('linux', { ok: true }), 'workspace-write');
  assert.equal(sandboxDoOrq('linux', { ok: false }), 'danger-full-access');
  assert.equal(sandboxDoOrq('win32'), 'danger-full-access');
  assert.equal(sandboxDoOrq('darwin', { ok: false }), 'workspace-write');
  assert.match(avisoSemSandbox('linux', { motivo: 'bwrap: x' }), /bwrap: x/);
});

test('W9b: semCache ignora a falha guardada, testa de novo e regrava o cache como ok', () => {
  const arq = join(pasta(), 'codex-sandbox.json');
  const exec = falso({ 'codex --version': { status: 0, stdout: 'codex-cli 0.175.0\n' } });
  const testar = () => { n++; return resultado; };
  let n = 0; let resultado = { ok: false, motivo: BWRAP, via: 'codex-sandbox' };
  const base = { plataforma: 'linux', bin: ['codex'], executar: exec, sysctl: () => '1', arq, testar, env: {} };
  const t0 = Date.parse('2026-12-16T10:00:00Z');
  assert.equal(sondarSandboxCodex({ ...base, agora: t0 }).ok, false);
  resultado = { ok: true, motivo: null, via: 'codex-sandbox' };
  const cacheado = sondarSandboxCodex({ ...base, agora: t0 + 60000 });
  assert.deepEqual([cacheado.ok, cacheado.deCache, n], [false, true, 1], 'o Estúdio continua no cache');
  const novo = sondarSandboxCodex({ ...base, agora: t0 + 60000, semCache: true });
  assert.deepEqual([novo.ok, novo.via, n], [true, 'codex-sandbox', 2], 'semCache testa de novo');
  assert.equal(JSON.parse(readFileSync(arq, 'utf8')).ok, true, 'o cache passa a dizer ok');
  assert.equal(sondarSandboxCodex({ ...base, agora: t0 + 120000 }).ok, true);
  const doctorFonte = readFileSync(new URL('../plugin/hub/lib/doctor.mjs', import.meta.url), 'utf8');
  assert.match(doctorFonte, /sondarSandboxCodex\(\{\s*semCache:\s*true\s*\}\)/);
  const orqFonte = readFileSync(new URL('../plugin/estudio/orq-comando.mjs', import.meta.url), 'utf8');
  assert.match(orqFonte, /sondarSandboxCodex\(\{\s*plataforma\s*\}\)/);
});

test('W9b: caminhoNativoCodex acha vendor/<alvo>/bin/codex e vendor/<alvo>/codex/codex; bin/codex vence; x64 e arm64', () => {
  const norm = (p) => p.replace(/\\/g, '/');
  for (const [arq, alvo] of [['x64', 'x86_64-unknown-linux-musl'], ['arm64', 'aarch64-unknown-linux-musl']]) {
    const raiz = pasta();
    const pacote = join(raiz, 'lib', 'node_modules', '@openai', 'codex');
    mkdirSync(join(pacote, 'bin'), { recursive: true });
    const script = join(pacote, 'bin', 'codex.js');
    writeFileSync(script, '#!/usr/bin/env node\n');
    const vendor = join(pacote, 'node_modules', '@openai', `codex-linux-${arq}`, 'vendor', alvo);
    mkdirSync(join(vendor, 'bin'), { recursive: true });
    mkdirSync(join(vendor, 'codex'), { recursive: true });
    writeFileSync(join(vendor, 'bin', 'codex'), '');
    writeFileSync(join(vendor, 'codex', 'codex'), '');
    assert.equal(norm(caminhoNativoCodex([script])), norm(join(vendor, 'bin', 'codex')), `bin/codex vence (${arq})`);
  }
  const raiz = pasta();
  const pacote = join(raiz, 'lib', 'node_modules', '@openai', 'codex');
  mkdirSync(join(pacote, 'bin'), { recursive: true });
  const script = join(pacote, 'bin', 'codex.js');
  writeFileSync(script, '#!/usr/bin/env node\n');
  const vendor = join(pacote, 'node_modules', '@openai', 'codex-linux-x64', 'vendor', 'x86_64-unknown-linux-musl');
  mkdirSync(join(vendor, 'codex'), { recursive: true });
  const nativo = join(vendor, 'codex', 'codex');
  writeFileSync(nativo, '');
  assert.equal(norm(caminhoNativoCodex([script])), norm(nativo), 'codex/codex continua achando');
});

test('W9b: caminhoNativoCodex devolve null para script sem nativo e para caminho relativo; nativo absoluto volta como está', () => {
  const raiz = pasta();
  const pacote = join(raiz, 'lib', 'node_modules', '@openai', 'codex');
  mkdirSync(join(pacote, 'bin'), { recursive: true });
  for (const nome of ['codex.js', 'codex.mjs', 'codex.cjs']) {
    const script = join(pacote, 'bin', nome);
    writeFileSync(script, '#!/usr/bin/env node\n');
    assert.equal(caminhoNativoCodex([script]), null, nome);
  }
  assert.equal(caminhoNativoCodex(['codex']), null, 'sem caminho absoluto');
  assert.equal(caminhoNativoCodex(['plugin/hub/lib/codex']), null, 'relativo com barra');
  const direto = join(raiz, 'vendor', 'codex');
  assert.equal(caminhoNativoCodex([direto]).replace(/\\/g, '/'), direto.replace(/\\/g, '/'), 'nativo instalado direto');
  assert.equal(caminhoNativoCodex(['/nao-existe-w9b/binario/codex']), '/nao-existe-w9b/binario/codex', 'caminho Linux absoluto no Windows');
  const instrucao = instrucaoAppArmorCodex(null);
  assert.match(instrucao, /binário nativo do codex não foi encontrado/i);
  assert.match(instrucao, /perfil.*precisa do caminho/i);
  assert.ok(!instrucao.includes('profile codex-agy'));
});

test('W9b: caminhoNativoCodex devolve binário nativo direto em bin/codex como está (Windows e Linux)', () => {
  assert.equal(caminhoNativoCodex(['/usr/local/bin/codex']), '/usr/local/bin/codex');
  assert.equal(caminhoNativoCodex(['/nao-existe-w9b/bin/codex']), '/nao-existe-w9b/bin/codex');
  const raiz = pasta();
  mkdirSync(join(raiz, 'bin'), { recursive: true });
  const real = join(raiz, 'bin', 'codex');
  writeFileSync(real, '');
  assert.equal(caminhoNativoCodex([real]).replace(/\\/g, '/'), real.replace(/\\/g, '/'));
});

test('W9b: bin/codex relativo é null; bin/codex sem extensão de pacote npm com vendor acha o nativo', () => {
  const norm = (p) => p.replace(/\\/g, '/');
  assert.equal(caminhoNativoCodex(['bin/codex']), null);
  const raiz = pasta();
  const pacote = join(raiz, 'lib', 'node_modules', '@openai', 'codex');
  mkdirSync(join(pacote, 'bin'), { recursive: true });
  const semExt = join(pacote, 'bin', 'codex');
  writeFileSync(semExt, '#!/usr/bin/env node\n');
  const vendor = join(pacote, 'node_modules', '@openai', 'codex-linux-x64', 'vendor', 'x86_64-unknown-linux-musl');
  mkdirSync(join(vendor, 'bin'), { recursive: true });
  const nativo = join(vendor, 'bin', 'codex');
  writeFileSync(nativo, '');
  assert.equal(norm(caminhoNativoCodex([semExt])), norm(nativo));
});

test('W9b: o contrato do item Sandbox do Codex no Linux (W9b) traz as formas novas, o binário nativo e o doctor sem cache', () => {
  const texto = readFileSync(new URL('../plugin/CONTRATO.md', import.meta.url), 'utf8');
  const linha = texto.split(/\r?\n/).find((l) => l.includes('**Sandbox do Codex no Linux (W9b).**')) || '';
  for (const trecho of ['codex sandbox -- true', 'codex sandbox linux -- true', 'codex debug landlock -- true', 'vendor/<alvo>/bin/codex', 'semCache']) assert.ok(linha.includes(trecho), trecho);
});

test('W9b: o doctor mostra o perfil AppArmor do binário nativo do codex (nada é aplicado); a capacidade vira condicional', () => {
  const perfil = perfilAppArmorCodex('/opt/codex/vendor/codex');
  for (const trecho of ['abi <abi/4.0>,', 'include <tunables/global>', 'profile codex-agy /opt/codex/vendor/codex flags=(unconfined) {', '  userns,', '}']) assert.ok(perfil.includes(trecho), trecho);
  const instrucao = instrucaoAppArmorCodex('/opt/codex/vendor/codex');
  assert.match(instrucao, /\/etc\/apparmor\.d\/codex-agy/);
  assert.match(instrucao, /sudo apparmor_parser -r \/etc\/apparmor\.d\/codex-agy/);
  assert.match(instrucao, /não aplica nada no sistema/);
  assert.equal(capacidade('codex', 'sandbox_so'), 'condicional');
  // caminho exato: o binário nativo do pacote npm, não o script `codex`
  const raiz = pasta();
  const pacote = join(raiz, 'lib', 'node_modules', '@openai', 'codex');
  mkdirSync(join(pacote, 'bin'), { recursive: true });
  writeFileSync(join(pacote, 'bin', 'codex.js'), '#!/usr/bin/env node\n');
  const nativo = join(pacote, 'node_modules', '@openai', 'codex-linux-x64', 'vendor', 'x86_64-unknown-linux-musl', 'codex');
  mkdirSync(nativo, { recursive: true });
  writeFileSync(join(nativo, 'codex'), '');
  assert.equal(caminhoNativoCodex([join(pacote, 'bin', 'codex.js')]).replace(/\\/g, '/'), join(nativo, 'codex').replace(/\\/g, '/'));
});
