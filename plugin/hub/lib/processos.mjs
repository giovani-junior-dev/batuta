// Processos esquecidos pelos agentes: servidores e smokes que o agente sobe em segundo plano e não encerra.
// Eles seguram arquivos do worktree abertos, e a escrita seguinte falha com EPERM / acesso negado
// (foi o que travou o dev-2 do Prumo: um "npm run smoke" com "next start" vivo dentro do worktree).
// O hub encerra tudo que roda de dentro do worktree ao fim de cada sessão e antes de um dev começar.
import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';

const ehClaude = (p) => /^claude(\.exe)?$/i.test(p?.Name || '');
// Hub e agy marcam processos do time (agentes, app do e2e): o que nasce deles não é do orquestrador.
const ehDoTime = (p) => /agy-hub\.mjs|[\\/]agy(\.exe)?["\s]|^"?agy(\.exe)?"?\s|\bagy acp\b/i.test(p?.CommandLine || '') || /^agy(\.exe)?$/i.test(p?.Name || '');

/**
 * Decide, numa lista de processos (ProcessId, ParentProcessId, Name, CommandLine), quais rodam de dentro da pasta
 * e não são do orquestrador. "Do orquestrador" = subindo pelos pais, chega ao Claude Code sem passar pelo hub
 * nem pelo agy (são as ferramentas que ele mesmo roda para conferir o trabalho). Exportada para teste.
 */
export function filtrarProcessos(lista, pasta) {
  // Caminho do Windows (C:\...) fica como está mesmo rodando no Linux (teste e listas vindas de outra máquina).
  const alvo = /^[A-Za-z]:[\\/]/.test(pasta) ? pasta : resolve(pasta);
  const variantes = [alvo, alvo.replace(/\\/g, '/')].map((v) => v.toLowerCase());
  const porPid = new Map(lista.map((p) => [p.ProcessId, p]));
  const doOrquestrador = (p) => {
    for (let a = porPid.get(p.ParentProcessId), n = 0; a && n < 40; a = porPid.get(a.ParentProcessId), n++) {
      if (ehDoTime(a)) return false;
      if (ehClaude(a)) return true;
    }
    return false;
  };
  return lista
    .filter((p) => p.CommandLine && variantes.some((v) => p.CommandLine.toLowerCase().includes(v)) && !ehClaude(p) && !doOrquestrador(p))
    .map((p) => ({ pid: p.ProcessId, pai: p.ParentProcessId, cmd: p.CommandLine }));
}

/** Lista de processos do sistema (ProcessId, ParentProcessId, Name, CommandLine). */
function listarProcessos() {
  if (process.platform === 'win32') {
    const ps = 'Get-CimInstance Win32_Process | Select-Object ProcessId,ParentProcessId,Name,CommandLine | ConvertTo-Json -Compress';
    const r = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', ps], { encoding: 'utf8', windowsHide: true, timeout: 30000, maxBuffer: 64 * 1024 * 1024 });
    // O PowerShell 5.1 não escapa caracteres de controle crus no JSON (basta um processo com um deles na linha de
    // comando para a lista inteira não abrir, e a limpeza não encontraria nada): troca-os por espaço antes do parse.
    const saida = String(r.stdout || '[]').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, ' ');
    let lista = [];
    try { lista = JSON.parse(saida); } catch { return []; }
    return Array.isArray(lista) ? lista : [lista];
  }
  const r = spawnSync('ps', ['-eo', 'pid=,ppid=,comm=,args='], { windowsHide: true, encoding: 'utf8', timeout: 15000 });
  return String(r.stdout || '').split('\n').map((l) => l.trim().match(/^(\d+)\s+(\d+)\s+(\S+)\s+(.*)$/)).filter(Boolean)
    .map((m) => ({ ProcessId: Number(m[1]), ParentProcessId: Number(m[2]), Name: m[3].split('/').pop(), CommandLine: m[4] }));
}

/** Processos rodando de dentro da pasta (o binário do node_modules dela, um script dela...), fora os do orquestrador. */
export function processosEm(pasta) {
  return filtrarProcessos(listarProcessos(), pasta);
}

/** Encerra (com a árvore) os processos rodando de dentro da pasta. Nunca o próprio hub. Devolve o que encerrou. */
export function encerrarProcessosEm(pasta) {
  const meus = new Set([process.pid, process.ppid]);
  const todos = listarProcessos();
  const achados = filtrarProcessos(todos, pasta).filter((p) => !meus.has(p.pid));
  // Só as raízes: encerrar a raiz com /T leva os filhos junto.
  const pids = new Set(achados.map((p) => p.pid));
  const raizes = achados.filter((p) => !pids.has(p.pai));
  if (process.platform === 'win32') {
    for (const p of raizes) spawnSync('taskkill', ['/T', '/F', '/PID', String(p.pid)], { windowsHide: true, timeout: 15000 });
  } else {
    // No Linux o kill não leva a árvore: junta os descendentes de cada raiz e encerra todos (filhos primeiro).
    const filhos = new Map();
    for (const p of todos) { if (!filhos.has(p.ParentProcessId)) filhos.set(p.ParentProcessId, []); filhos.get(p.ParentProcessId).push(p.ProcessId); }
    const alvo = [];
    const juntar = (pid) => { for (const f of filhos.get(pid) || []) if (!meus.has(f)) juntar(f); alvo.push(pid); };
    for (const p of raizes) juntar(p.pid);
    for (const pid of alvo) try { process.kill(pid, 'SIGKILL'); } catch { /* já saiu */ }
  }
  return achados.map((p) => ({ pid: p.pid, cmd: String(p.cmd).slice(0, 160) }));
}
