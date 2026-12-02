import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { encerrarProcessosEm, filtrarProcessos, processosEm } from '../plugin/hub/lib/processos.mjs';

const vivo = (pid) => { try { process.kill(pid, 0); return true; } catch { return false; } };
const esperar = async (cond, ms = 15000) => { const fim = Date.now() + ms; while (Date.now() < fim) { if (cond()) return true; await new Promise((r) => setTimeout(r, 200)); } return false; };

test('regra: processo do time (via hub ou agy) sai; ferramenta do próprio orquestrador fica', () => {
  const wt = 'C:\\proj\\wt agy\\dev-2';
  const lista = [
    { ProcessId: 1, ParentProcessId: 0, Name: 'claude.exe', CommandLine: 'claude --session-id x' },
    // orquestrador -> bash -> next start no worktree (ele mesmo conferindo): fica
    { ProcessId: 2, ParentProcessId: 1, Name: 'bash.exe', CommandLine: 'bash -c cd "C:\\proj\\wt agy\\dev-2"' },
    { ProcessId: 3, ParentProcessId: 2, Name: 'node.exe', CommandLine: 'node C:\\proj\\wt agy\\dev-2\\node_modules\\next\\dist\\bin\\next start' },
    // orquestrador -> bash -> agy-hub stage -> agy acp -> npm run smoke no worktree (agente, modo ACP): sai
    { ProcessId: 10, ParentProcessId: 1, Name: 'bash.exe', CommandLine: 'bash -c node agy-hub.mjs stage x' },
    { ProcessId: 11, ParentProcessId: 10, Name: 'node.exe', CommandLine: 'node C:\\plugin\\hub\\agy-hub.mjs stage x' },
    { ProcessId: 12, ParentProcessId: 11, Name: 'agy.exe', CommandLine: '"C:\\agy\\agy.exe" acp --agent sdlc-dev' },
    { ProcessId: 13, ParentProcessId: 12, Name: 'node.exe', CommandLine: 'node C:\\proj\\wt agy\\dev-2\\scripts\\smoke.mjs' },
    // Estúdio -> agy (TUI) -> servidor no worktree: sai
    { ProcessId: 20, ParentProcessId: 0, Name: 'node.exe', CommandLine: 'node agy-hub.mjs estudio --repo x' },
    { ProcessId: 21, ParentProcessId: 20, Name: 'agy.exe', CommandLine: 'C:\\agy\\agy.exe --agent sdlc-dev' },
    { ProcessId: 22, ParentProcessId: 21, Name: 'node.exe', CommandLine: 'node "C:/proj/wt agy/dev-2/node_modules/.bin/vite"' },
    // fora do worktree: fica
    { ProcessId: 30, ParentProcessId: 21, Name: 'node.exe', CommandLine: 'node C:\\outro\\servidor.js' },
  ];
  assert.deepEqual(filtrarProcessos(lista, wt).map((p) => p.pid).sort((a, b) => a - b), [13, 22]);
});

// Igual ao dev-2 do Prumo: um "servidor" subido pelo time de dentro do worktree e esquecido, segurando um arquivo.
test('processos esquecidos no worktree são encerrados; os de fora ficam', { timeout: 60000 }, async () => {
  const base = mkdtempSync(join(tmpdir(), 'agy proc-'));
  const wt = join(base, 'wt agy', 'dev-2');
  const fora = join(base, 'outra');
  mkdirSync(wt, { recursive: true }); mkdirSync(fora, { recursive: true });
  const servidor = 'const fs=require("fs");const fd=fs.openSync(process.argv[2],"a");setInterval(()=>fs.writeSync(fd,"."),500);';
  writeFileSync(join(wt, 'servidor.js'), servidor);
  writeFileSync(join(fora, 'servidor.js'), servidor);
  // Lançado por um processo "agy-hub.mjs", como na vida real (o hub abre os agentes, que abrem os servidores).
  const hubFalso = join(base, 'agy-hub.mjs');
  writeFileSync(hubFalso, 'import { spawn } from "node:child_process"; spawn(process.execPath, process.argv.slice(2), { windowsHide: true, stdio: "ignore" }); setInterval(() => {}, 1000);');
  const time = spawn(process.execPath, [hubFalso, join(wt, 'servidor.js'), join(wt, 'smoke.log')], { windowsHide: true, stdio: 'ignore', detached: true });
  const outro = spawn(process.execPath, [hubFalso, join(fora, 'servidor.js'), join(fora, 'x.log')], { windowsHide: true, stdio: 'ignore', detached: true });
  try {
    let esquecido = null;
    assert.ok(await esperar(() => { esquecido = processosEm(wt).find((p) => /servidor\.js/.test(p.cmd)); return !!esquecido; }), 'acha o processo pela pasta (caminho com espaço)');
    const encerrados = encerrarProcessosEm(wt);
    assert.ok(encerrados.some((p) => p.pid === esquecido.pid));
    assert.ok(await esperar(() => !vivo(esquecido.pid)), 'o esquecido foi encerrado');
    assert.equal(processosEm(fora).length >= 1, true, 'processo de outra pasta continua');
    assert.equal(encerrarProcessosEm(wt).length, 0, 'nada mais na pasta');
  } finally {
    for (const p of processosEm(fora)) try { process.kill(p.pid); } catch { /* ok */ }
    for (const pr of [time, outro]) try { process.kill(pr.pid); } catch { /* ok */ }
  }
});
