// Comando de teste/typecheck pesado disparado por agente: não roda enquanto um verify do hub tem a trava da máquina.
// O verify do hub não passa pela política (o hub é o dono da trava); aqui só entram os comandos dos agentes.
import { readFileSync } from 'node:fs';
import { arqTrava, travaOcupada } from './verify-trava.mjs';

// Posição de comando: início, ou depois de ; & | ( do then else. Aceita VAR=x e npx/pnpm exec/yarn/bunx antes do programa.
const INICIO = String.raw`(?:^|[;&|(]|\b(?:do|then|else))\s*(?:\w+=\S*\s+)*(?:(?:npx|bunx|pnpm\s+exec|pnpm\s+dlx|yarn)(?:\s+-\S+)*\s+)?`;
const PROGRAMA = String.raw`(?:vitest|jest|playwright\s+test|node\s+--test|tsc\s+(?:\S+\s+)*?--noEmit|(?:npm|pnpm|yarn)\s+(?:run\s+)?test(?::[\w-]+)?|(?:npm|pnpm|yarn)\s+run\s+test[:\w-]*|(?:(?:bash|sh)\s+)?\S*verify[-\w]*\.sh)(?=\s|$|[;&|)])`;
const PESADO = new RegExp(INICIO + PROGRAMA, 'i');
// Flag que limita a carga a 1-2 núcleos: não disputa CPU com o verify.
const LEVE = /--max-?workers[= ]\s*[12]\b|--poolOptions\S*|--no-file-parallelism|--runInBand|--test-concurrency[= ]1\b|--maxConcurrency[= ]1\b|(?:^|\s)-w[= ]?[12]\b/i;

/** Texto sem o que está entre aspas: `git commit -m "roda vitest"` não é um teste. */
const semAspas = (t) => String(t || '').replace(/\\\r?\n/g, ' ').replace(/"(?:[^"\\]|\\.)*"|'[^']*'/g, '""');

/** Comando de teste/typecheck que usa a máquina toda (sem flag que o limite a 1-2 workers). */
export function ehTestePesado(cmd) {
  const t = semAspas(cmd);
  return PESADO.test(t) && !LEVE.test(String(cmd || ''));
}

/** Verify do hub rodando (trava viva) e comando pesado: a regra que nega, ou null. */
export function regraDeTestePesado(cmd) {
  if (process.env.AGY_SDLC_VERIFY_COM_TRAVA === '1') return null;
  return ehTestePesado(cmd) && travaOcupada() ? 'teste-pesado-trava-ocupada' : null;
}

/** Minutos estimados até a trava soltar (resto do teto do dono), mínimo 1; null se não der para ler. */
export function minutosAteSoltar() {
  try {
    const t = JSON.parse(readFileSync(arqTrava(), 'utf8'));
    const resta = Number(t.inicio) + Number(t.teto_s) * 1000 - Date.now();
    return Number.isFinite(resta) ? Math.max(1, Math.ceil(resta / 60000)) : null;
  } catch { return null; }
}

export function textoDeTestePesado() {
  const min = minutosAteSoltar();
  return `Um verify do hub está rodando nesta máquina e usa todos os núcleos; um teste pesado agora faria os dois falharem por timeout. Espere ${min ? `até ~${min} min` : 'alguns minutos'} e rode de novo, ou rode só o arquivo do teste com --maxWorkers=1 (ex.: npx vitest run <arquivo> --maxWorkers=1), que passa sem espera. Não rode laço de testes, npm test, test:coverage, tsc --noEmit nem verify-*.sh enquanto isso.`;
}
