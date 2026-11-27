// Uso da máquina para o portal e o monitor do Estúdio (estilo htop): CPU por núcleo, memória, swap, disco, carga,
// tempo ligado e os processos que mais consomem. Linux lê /proc; Windows usa os/tasklist (menos detalhe).
import { execFile } from 'node:child_process';
import { readFileSync, statfsSync } from 'node:fs';
import os from 'node:os';

const LINUX = process.platform === 'linux';
const lerProc = (arq) => { try { return readFileSync(arq, 'utf8'); } catch { return ''; } };

// CPU: diferença entre duas leituras (a primeira chamada compara com a anterior guardada).
let ultimaCpu = null;
function amostraCpu() { return os.cpus().map((c) => ({ ocioso: c.times.idle, total: Object.values(c.times).reduce((a, b) => a + b, 0) })); }
function usoCpu() {
  const agora = amostraCpu();
  const antes = ultimaCpu || agora.map((c) => ({ ocioso: 0, total: 0 }));
  ultimaCpu = agora;
  const nucleos = agora.map((c, i) => {
    const dt = c.total - (antes[i]?.total || 0); const di = c.ocioso - (antes[i]?.ocioso || 0);
    return dt > 0 ? Math.max(0, Math.min(100, Math.round((1 - di / dt) * 1000) / 10)) : 0;
  });
  return { nucleos, media: nucleos.length ? Math.round((nucleos.reduce((a, b) => a + b, 0) / nucleos.length) * 10) / 10 : 0 };
}

function memoria() {
  if (LINUX) {
    const m = Object.fromEntries(lerProc('/proc/meminfo').split('\n').map((l) => l.match(/^(\w+):\s+(\d+)/)).filter(Boolean).map((x) => [x[1], Number(x[2]) * 1024]));
    if (m.MemTotal) {
      return {
        total: m.MemTotal, usada: m.MemTotal - (m.MemAvailable ?? m.MemFree), cache: (m.Cached || 0) + (m.Buffers || 0),
        swap: { total: m.SwapTotal || 0, usada: (m.SwapTotal || 0) - (m.SwapFree || 0) },
      };
    }
  }
  return { total: os.totalmem(), usada: os.totalmem() - os.freemem(), cache: 0, swap: { total: 0, usada: 0 } };
}

function disco(caminho) {
  try {
    const s = statfsSync(caminho);
    const total = s.blocks * s.bsize; const livre = s.bavail * s.bsize;
    return { caminho, total, usado: total - s.bfree * s.bsize, livre };
  } catch { return null; }
}

const rodar = (cmd, args) => new Promise((ok) => execFile(cmd, args, { encoding: 'utf8', timeout: 5000, windowsHide: true, maxBuffer: 4 * 1024 * 1024 }, (e, out) => ok(e ? '' : out)));

/** Processos que mais consomem (CPU no Linux; memória no Windows). */
async function processos(n) {
  if (LINUX) {
    const out = await rodar('ps', ['-eo', 'pid,user:12,pcpu,pmem,rss,etimes,comm,args', '--sort=-pcpu', '--no-headers']);
    // O próprio `ps` aparece no topo (mede a si mesmo): fica de fora.
    return out.split('\n').filter((l) => l && !/\sps -eo pid,user/.test(l)).slice(0, n).map((l) => {
      const p = l.trim().split(/\s+/);
      const args = p.slice(7).join(' ');
      return { pid: Number(p[0]), usuario: p[1], cpu: Number(p[2]), mem: Number(p[3]), rss: Number(p[4]) * 1024, tempo: Number(p[5]), nome: p[6], comando: resumirComando(args) };
    });
  }
  const out = await rodar('tasklist', ['/fo', 'csv', '/nh']);
  return out.split(/\r?\n/).filter(Boolean).map((l) => { const c = l.split('","').map((x) => x.replace(/"/g, '')); return { pid: Number(c[1]), usuario: '', cpu: null, mem: null, rss: Number(String(c[4] || '').replace(/\D/g, '')) * 1024, tempo: null, nome: c[0], comando: c[0] }; })
    .sort((a, b) => b.rss - a.rss).slice(0, n);
}

/** Linha de comando legível e sem segredos: tira tokens (t=..., --token ...) e encurta caminhos longos. */
export function resumirComando(args) {
  return String(args || '')
    .replace(/([?&]t=|token[=: ]+)[0-9a-zA-Z_-]{12,}/gi, '$1…')
    .replace(/(\/[^\s/]+){4,}\/([^\s/]+)/g, '…/$2')
    .slice(0, 160);
}

/** Retrato da máquina. `raiz`: pasta para o disco (padrão a home). */
export async function sistema({ raiz = os.homedir(), nProcessos = 12 } = {}) {
  const cpu = usoCpu();
  const tarefas = LINUX ? (lerProc('/proc/loadavg').split(' ')[3] || '') : '';
  return {
    host: os.hostname(), so: `${os.type()} ${os.release()}`, plataforma: process.platform,
    nucleos: os.cpus().length, modeloCpu: os.cpus()[0]?.model?.trim() || '',
    cpu, carga: os.loadavg().map((x) => Math.round(x * 100) / 100), tarefas,
    memoria: memoria(), disco: disco(raiz), ligadoHa: Math.round(os.uptime()),
    processos: await processos(nProcessos), em: new Date().toISOString(),
  };
}

// Primeira leitura de CPU logo ao carregar: a próxima chamada já mede um intervalo real.
usoCpu();
