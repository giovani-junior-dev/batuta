// F8: casca do laço no Estúdio. Com team.laco === 'hub', roda `passo` a cada 30 s, logo depois do fim de cada estágio
// (evento "estagio"/"estado" em eventos.jsonl) e uma vez ao subir (retoma o que o restart interrompeu). Os estágios
// rodam como processo filho destacado, com a trava do slug criada aqui; acordar o orquestrador passa pela mesma rota do vigia.
import { closeSync, existsSync, openSync, readSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { executar as executarReal, passo as passoReal } from '../hub/lib/laco.mjs';

export const INTERVALO_PADRAO_MS = 30000;
const ev = (repo) => join(repo, '.agy-sdlc', 'eventos.jsonl');
const FIM_DE_ESTAGIO = /"tipo":"(estagio|estado)"/;

/**
 * `acordar(texto)` entra pelo mesmo caminho do vigia/despertador; `recusa()` diz por que não dá agora (null = pode).
 * `passo`/`executar` são injetáveis nos testes.
 */
export function criarLaco({ repo, lerTeam, acordar, recusa = () => null, passo = passoReal, executar = executarReal, intervaloMs = INTERVALO_PADRAO_MS, depsExecutar = {} }) {
  let emTick = false; let timer = null; let vigia = null; let tamanho = 0; let parado = false;
  const ativo = () => { try { return lerTeam(repo).laco === 'hub'; } catch { return false; } };

  /** Um passo. Nunca lança: erro no passo fica no retorno e o próximo tick tenta de novo. */
  async function tick() {
    if (emTick || parado || !ativo()) return null;
    emTick = true;
    try {
      const acoes = passo(repo, Date.now(), { team: lerTeam(repo), marcar: false });
      if (!acoes.some((a) => a.acao !== 'nada')) return [];
      return await executar(repo, acoes, {
        ...depsExecutar,
        acordar: async (texto) => { if (recusa()) return false; try { await acordar(texto); return true; } catch { return false; } },
      });
    } catch (e) {
      return { erro: e.message };
    } finally { emTick = false; }
  }

  function olharEventos() {
    let t; try { t = statSync(ev(repo)).size; } catch { return; }
    if (t < tamanho) { tamanho = t; return; } // arquivo trocado/truncado: recomeça daqui
    if (t === tamanho) return;
    let novo = '';
    try { const fd = openSync(ev(repo), 'r'); try { const n = Math.min(t - tamanho, 200000); const b = Buffer.alloc(n); readSync(fd, b, 0, n, t - n); novo = b.toString('utf8'); } finally { closeSync(fd); } } catch { return; }
    tamanho = t;
    if (FIM_DE_ESTAGIO.test(novo)) tick().catch(() => {});
  }

  return {
    tick,
    iniciar() {
      try { tamanho = existsSync(ev(repo)) ? statSync(ev(repo)).size : 0; } catch { tamanho = 0; }
      timer = setInterval(() => { tick().catch(() => {}); }, intervaloMs); timer.unref?.();
      vigia = setInterval(olharEventos, Math.max(200, Math.min(1000, intervaloMs))); vigia.unref?.();
      const ao = setTimeout(() => { tick().catch(() => {}); }, 1000); ao.unref?.();
    },
    parar() { parado = true; clearInterval(timer); clearInterval(vigia); },
  };
}
