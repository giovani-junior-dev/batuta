// F8: casca do laço no Estúdio. Com team.laco === 'hub', roda `passo` a cada 30 s, logo depois do fim de cada estágio
// (evento "estagio"/"estado" em eventos.jsonl) e uma vez ao subir (retoma o que o restart interrompeu). Os estágios
// rodam como processo filho destacado, com a trava do slug criada aqui; acordar o orquestrador passa pela mesma rota do vigia.
import { closeSync, existsSync, openSync, readSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { executar as executarReal, passo as passoReal } from '../hub/lib/laco.mjs';

export const INTERVALO_PADRAO_MS = 30000;
const ev = (repo) => join(repo, '.agy-sdlc', 'eventos.jsonl');

/** Leitura incremental do eventos.jsonl: cada olhar() devolve só o que foi acrescentado desde o anterior. */
export function criarLeitorEventos(repo) {
  const arq = ev(repo);
  let tamanho = 0; let pendente = Buffer.alloc(0);
  return {
    iniciar() {
      try { tamanho = existsSync(arq) ? statSync(arq).size : 0; } catch { tamanho = 0; }
      pendente = Buffer.alloc(0);
    },
    olhar() {
      let t; try { t = statSync(arq).size; } catch { return []; }
      if (t < tamanho) { tamanho = t; pendente = Buffer.alloc(0); return []; } // arquivo trocado/truncado: recomeça daqui
      if (t === tamanho) return [];
      let novo;
      try { const fd = openSync(arq, 'r'); try { const n = Math.min(t - tamanho, 200000); novo = Buffer.alloc(n); const lidos = readSync(fd, novo, 0, n, t - n); novo = novo.subarray(0, lidos); } finally { closeSync(fd); } } catch { return []; }
      tamanho = t;
      const buf = pendente.length ? Buffer.concat([pendente, novo]) : novo;
      const corte = buf.lastIndexOf(0x0a);
      if (corte < 0) { pendente = Buffer.from(buf); return []; } // linha escrita pela metade: espera o resto no próximo olhar
      const completo = buf.subarray(0, corte).toString('utf8');
      pendente = Buffer.from(buf.subarray(corte + 1));
      const out = [];
      for (const l of completo.split('\n')) {
        const s = l.trim();
        if (!s) continue;
        try { out.push(JSON.parse(s)); } catch { /* linha quebrada: ignora */ }
      }
      return out;
    },
  };
}

/**
 * `acordar(texto)` entra pelo mesmo caminho do vigia/despertador; `recusa()` diz por que não dá agora (null = pode).
 * `passo`/`executar` são injetáveis nos testes.
 */
export function criarLaco({ repo, lerTeam, acordar, recusa = () => null, passo = passoReal, executar = executarReal, intervaloMs = INTERVALO_PADRAO_MS, depsExecutar = {} }) {
  let emTick = false; let timer = null; let vigia = null; let parado = false;
  const leitor = criarLeitorEventos(repo);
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
    if (leitor.olhar().some((e) => e && (e.tipo === 'estagio' || e.tipo === 'estado'))) tick().catch(() => {});
  }

  return {
    tick,
    iniciar() {
      leitor.iniciar();
      timer = setInterval(() => { tick().catch(() => {}); }, intervaloMs); timer.unref?.();
      vigia = setInterval(olharEventos, Math.max(200, Math.min(1000, intervaloMs))); vigia.unref?.();
      const ao = setTimeout(() => { tick().catch(() => {}); }, 1000); ao.unref?.();
    },
    parar() { parado = true; clearInterval(timer); clearInterval(vigia); },
  };
}
