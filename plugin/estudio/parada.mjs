// Parada geral no Estúdio (freios, F7). Quem tem relógio é o Estúdio: a cada volta ele lê .agy-sdlc/parada.json.
//   dreno com trabalho em andamento → espera; terminou → para o Estúdio; prazo vencido ou "parar agora" → encerra os
//   estágios que ficaram no meio (agy-hub parar <slug>), avisa o dono e para o Estúdio.
// A parada fica gravada como "parado": o Estúdio reiniciado mantém o dreno, e só o dono retoma (agy-hub retomar).
import { execFile } from 'node:child_process';
import { concluirParada, passoDaParada } from '../hub/lib/freios.mjs';
import { evento } from '../hub/lib/pipeline.mjs';

/** Roda o hub em outro processo (o Estúdio segue atendendo o próprio hub, que fecha as TUIs pela API). */
const rodarHub = (hubArq, repo, args) => new Promise((ok) => {
  execFile(process.execPath, [hubArq, ...args, '--repo', repo], { cwd: repo, windowsHide: true, timeout: 60000 }, () => ok());
});

/**
 * @param {{ repo: string, hubArq: string, pararOrq: () => void, encerrar: () => void, intervaloMs?: number, relogio?: () => number, hub?: Function }} o
 * Devolve { passo(): Promise<string|null>, parar() }. `passo` faz uma volta e diz o que fez ('esperar', 'parar', 'vencida' ou null).
 */
export function vigiarParada({ repo, hubArq, pararOrq, encerrar, intervaloMs = Number(process.env.AGY_SDLC_PARADA_MS) || 15000, relogio = Date.now, hub = rodarHub }) {
  let rodando = null;
  let feito = false;
  async function volta() {
    if (feito) return null;
    let s;
    try { s = passoDaParada(repo, relogio()); } catch { return null; }
    if (!s || s.acao === 'esperar') return s?.acao || null;
    feito = true;
    const ficou = s.acao === 'vencida' ? s.restam : [];
    for (const d of ficou) await hub(hubArq, repo, ['parar', d.slug, '--motivo', 'parada geral']);
    try { concluirParada(repo, ficou, relogio()); } catch { /* o Estúdio para mesmo assim */ }
    try { evento(repo, { tipo: 'estudio_parado', motivo: s.acao === 'vencida' ? 'parada imediata' : 'dreno concluído' }); } catch { /* sem eventos */ }
    try { pararOrq(); } catch { /* já parado */ }
    encerrar();
    return s.acao;
  }
  const passo = () => { rodando ||= volta().finally(() => { rodando = null; }); return rodando; };
  const timer = setInterval(() => { passo().catch(() => {}); }, intervaloMs);
  timer.unref?.();
  return { passo, parar: () => clearInterval(timer) };
}
