// OpenCode falso (ACP por stdio) para os testes de agentes no mesmo cwd. Aberto com o terceiro argumento "agy-hub.mjs"
// (o hub reconhece o processo como do time, como o agy de verdade). O que ele faz vem do prompt: "MODO:rapido|lento|morre",
// "RES:<resultado.json>", "CWD:<pasta>". FAKE_OC_LOCK=N: as N primeiras aberturas morrem com "database is locked".
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { spawn } from 'node:child_process';

const dir = process.env.FAKE_OC_DIR;
const out = (o) => process.stdout.write(`${JSON.stringify(o)}\n`);
const espera = (ms) => new Promise((r) => setTimeout(r, ms));

let travado = false;
if (process.env.FAKE_OC_LOCK && dir) {
  const arq = join(dir, 'aberturas.log');
  appendFileSync(arq, 'x\n');
  if (readFileSync(arq, 'utf8').trim().split('\n').length <= Number(process.env.FAKE_OC_LOCK)) {
    process.stderr.write('Error: Unexpected error\n\ndatabase is locked\n');
    travado = true; // não responde ao initialize: morre ao abrir, como o OpenCode de verdade
    setTimeout(() => process.exit(1), 30);
  }
}

async function prompt(texto) {
  const modo = /MODO:(\w+)/.exec(texto)?.[1];
  const res = /RES:(\S+)/.exec(texto)?.[1];
  const cwd = /CWD:(\S+)/.exec(texto)?.[1];
  const entregar = () => { mkdirSync(dirname(res), { recursive: true }); writeFileSync(res, JSON.stringify({ papel: 'dev', status: 'ok', resumo: `fake ${modo}`, arquivos: [] })); };
  if (modo === 'morre') { setTimeout(() => process.exit(3), 50); return new Promise(() => {}); }
  if (modo === 'lento') {
    // Imita o canal MCP do agente (`--sessao <cwd>`): um processo filho cuja linha de comando cita a pasta.
    const canal = spawn(process.execPath, ['-e', 'setTimeout(() => {}, 30000)', cwd], { stdio: 'ignore', windowsHide: true });
    if (dir) appendFileSync(join(dir, 'canais.log'), `${canal.pid}\n`);
    await espera(Number(process.env.FAKE_OC_LENTO_MS) || 6000);
    const vivo = canal.exitCode === null && canal.signalCode === null;
    canal.kill();
    if (!vivo) return { stopReason: 'end_turn' }; // o canal foi derrubado: não consegue entregar
    entregar();
    return { stopReason: 'end_turn' };
  }
  await espera(1500);
  entregar();
  return { stopReason: 'end_turn' };
}

let buf = '';
process.stdin.on('data', (d) => {
  if (travado) return;
  buf += d.toString('utf8');
  let i;
  while ((i = buf.indexOf('\n')) >= 0) {
    const linha = buf.slice(0, i).trim();
    buf = buf.slice(i + 1);
    if (!linha) continue;
    const m = JSON.parse(linha);
    if (m.id === undefined) continue;
    const responder = (result) => out({ jsonrpc: '2.0', id: m.id, result });
    if (m.method === 'initialize') responder({ protocolVersion: 1, agentCapabilities: { loadSession: true } });
    else if (m.method === 'session/new') responder({ sessionId: `oc-${process.pid}` });
    else if (m.method === 'session/prompt') prompt(m.params.prompt.map((p) => p.text).join('\n')).then(responder);
    else responder({});
  }
});
