// E1: trava de verify por máquina. Suítes de demandas diferentes não disputam CPU (36 falhas de timeout de 5 s em testes
// alheios com 3 suítes juntas). Síncrono de propósito: rodarVerify é síncrono.
import { closeSync, linkSync, mkdirSync, openSync, readFileSync, renameSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

export const ESPERA_PADRAO_S = 900;
export const arqTrava = (dir) => join(dir || process.env.AGY_SDLC_VERIFY_TRAVA_DIR || tmpdir(), 'agy-sdlc-verify.lock');
const dormir = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
const vivo = (pid) => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } };
const lerBruto = (arq) => { try { return readFileSync(arq, 'utf8'); } catch { return null; } };

/** Trava de outro processo que ainda vale: pid vivo e mais nova que o teto. */
function viva(arq, tetoMs) {
  const txt = lerBruto(arq);
  if (txt === null) return false;
  let t; try { t = JSON.parse(txt); } catch { return Date.now() - (statSync(arq, { throwIfNoEntry: false })?.mtimeMs || 0) < 5000; } // sendo gravada
  return Number.isInteger(t.pid) && vivo(t.pid) && Date.now() - Number(t.inicio || 0) < tetoMs;
}

/** Texto de uma trava (ou da que estava sendo gravada) que vale: pid vivo e mais nova que o teto. */
function viveTexto(txt, mtimeMs, tetoMs) {
  let t; try { t = JSON.parse(txt); } catch { return Date.now() - mtimeMs < 5000; }
  return Number.isInteger(t.pid) && vivo(t.pid) && Date.now() - Number(t.inicio || 0) < tetoMs;
}

/**
 * Tira a trava velha sem corrida: renomeia para um nome só nosso (só um dos que esperam consegue) e confere o que
 * pegou. Se pegou uma trava nova que outro acabou de criar (a velha já tinha sido tirada), devolve-a ao lugar.
 */
function tirarVelha(arq, tetoMs) {
  const meu = `${arq}.velha.${process.pid}.${Math.random().toString(36).slice(2)}`;
  try { renameSync(arq, meu); } catch { return; } // outro já tirou
  try {
    const txt = lerBruto(meu);
    const mtime = statSync(meu, { throwIfNoEntry: false })?.mtimeMs || 0;
    if (txt !== null && viveTexto(txt, mtime, tetoMs)) { try { linkSync(meu, arq); } catch { /* alguém já criou outra: a nossa fica descartada */ } }
  } finally { try { unlinkSync(meu); } catch { /* já saiu */ } }
}

/**
 * Roda `fn` com a trava. opts: { dir, esperaMaxS, tetoS, log(texto), desligada }. Devolve { valor, esperouMs, semTrava? }.
 * Passou da espera máxima: roda mesmo assim (semTrava: 'espera'); a espera vai para `log`.
 */
export function comTravaDeVerify(fn, opts = {}) {
  if (opts.desligada || process.env.AGY_SDLC_VERIFY_COM_TRAVA === '1') return { valor: fn(), esperouMs: 0, semTrava: 'desligada' };
  const e = abrirEspera(opts);
  while (tentarPegar(e) === 'esperar') dormir(250);
  const f = fecharEspera(e, opts);
  try { return { valor: fn(), esperouMs: f.esperouMs, ...(e.semTrava ? { semTrava: e.semTrava } : {}) }; } finally { f.soltar(); }
}

/**
 * Igual à comTravaDeVerify, sem prender o event loop: espera a trava com setTimeout e fn é assíncrona. Quem tem batida
 * (o estágio do enxame) segue batendo durante a espera e durante o verify.
 */
export async function comTravaDeVerifyAsync(fn, opts = {}) {
  if (opts.desligada || process.env.AGY_SDLC_VERIFY_COM_TRAVA === '1') return { valor: await fn(), esperouMs: 0, semTrava: 'desligada' };
  const e = abrirEspera(opts);
  while (tentarPegar(e) === 'esperar') await new Promise((r) => setTimeout(r, 250));
  const f = fecharEspera(e, opts);
  try { return { valor: await fn(), esperouMs: f.esperouMs, ...(e.semTrava ? { semTrava: e.semTrava } : {}) }; } finally { f.soltar(); }
}

function abrirEspera(opts) {
  const arq = arqTrava(opts.dir);
  const ini = Date.now();
  const e = { arq, opts, ini, tetoMs: ((Number(opts.tetoS) || 660) + 60) * 1000, maxMs: (Number.isFinite(Number(opts.esperaMaxS)) ? Number(opts.esperaMaxS) : ESPERA_PADRAO_S) * 1000, meu: JSON.stringify({ pid: process.pid, inicio: ini }), tenho: false, semTrava: null, avisou: false };
  try { mkdirSync(dirname(arq), { recursive: true }); } catch { /* sem pasta: roda sem trava */ }
  return e;
}

/** Uma tentativa de pegar a trava: 'pegou', 'seguir' (roda sem ela) ou 'esperar'. */
function tentarPegar(e) {
  for (;;) {
    try { const fd = openSync(e.arq, 'wx'); writeFileSync(fd, e.meu); closeSync(fd); e.tenho = true; return 'pegou'; } catch (err) {
      if (err.code !== 'EEXIST') { e.semTrava = `erro: ${err.code || err.message}`; return 'seguir'; }
    }
    if (!viva(e.arq, e.tetoMs)) { tirarVelha(e.arq, e.tetoMs); continue; }
    if (Date.now() - e.ini >= e.maxMs) { e.semTrava = 'espera'; return 'seguir'; }
    if (!e.avisou) { e.avisou = true; e.opts.log?.(`verify: outra suíte está rodando nesta máquina; esperando a trava (até ${Math.round(e.maxMs / 1000)} s)`); }
    return 'esperar';
  }
}

/** Fim da espera: registra o tempo e devolve { esperouMs, soltar }. */
function fecharEspera(e, opts) {
  const esperouMs = Date.now() - e.ini;
  if (esperouMs > 1000 || e.semTrava) opts.log?.(`verify: esperou ${Math.round(esperouMs / 1000)} s pela trava${e.semTrava ? ` e rodou sem ela (${e.semTrava})` : ''}`);
  const soltar = () => { if (e.tenho) { try { if (lerBruto(e.arq) === e.meu) unlinkSync(e.arq); } catch { /* já saiu */ } } };
  return { esperouMs, soltar };
}
