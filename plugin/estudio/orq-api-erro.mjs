// F22: o turno do orquestrador morre com "API Error: Connection lost mid-response" (a conexão caiu no meio da resposta).
// A conversa fica parada na mensagem de erro do assistente e nada a acorda. Este módulo olha o fim da transcrição do Claude
// Code: se a última entrada da conversa é uma mensagem do assistente que começa por "API Error:" e nenhum turno veio depois
// em mais de 2 min, manda UMA vez "continue de onde parou". Cada erro (identificado pela entrada da transcrição) recebe uma
// retomada só; e há um teto por janela, para uma queda que se repete não virar laço. Registra `orquestrador_retomado_api`.
import { closeSync, existsSync, fstatSync, openSync, readdirSync, readSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

export const ESPERA_MS = 2 * 60000; // o erro tem de estar parado há tanto tempo
export const TETO_RETOMADAS = 3; // por janela
export const JANELA_MS = 60 * 60000;
const LEITURA_MAX = 400000; // só o fim do arquivo

/** Caminho da transcrição da sessão (~/.claude/projects/<pasta>/<id>.jsonl), ou null. */
export function arquivoDaSessao(sessionId, raiz = join(homedir(), '.claude', 'projects')) {
  if (!/^[0-9a-f-]{36}$/i.test(sessionId || '')) return null;
  try { for (const d of readdirSync(raiz)) { const f = join(raiz, d, `${sessionId}.jsonl`); if (existsSync(f)) return f; } } catch { /* sem pasta */ }
  return null;
}

/** O fim do arquivo como texto (descarta a primeira linha, que pode vir cortada). */
export function fimDoArquivo(arq, max = LEITURA_MAX) {
  const fd = openSync(arq, 'r');
  try {
    const tam = fstatSync(fd).size; const n = Math.min(tam, max);
    const b = Buffer.alloc(n); readSync(fd, b, 0, n, tam - n);
    const t = b.toString('utf8');
    return tam > n ? t.slice(t.indexOf('\n') + 1) : t;
  } finally { closeSync(fd); }
}

const textoDe = (e) => {
  const c = e?.message?.content;
  return typeof c === 'string' ? c : Array.isArray(c) ? c.filter((p) => p?.type === 'text').map((p) => p.text).join('\n') : '';
};

/**
 * A última entrada da conversa (usuário ou assistente; metadados da transcrição não contam) é um erro de API do assistente?
 * @returns {{ chave: string, t: number, texto: string } | null}
 */
export function erroDeApiNoFim(textoJsonl) {
  const linhas = String(textoJsonl || '').split('\n').filter(Boolean);
  for (let i = linhas.length - 1; i >= 0; i--) {
    let e; try { e = JSON.parse(linhas[i]); } catch { continue; }
    if (e?.type !== 'user' && e?.type !== 'assistant') continue;
    if (e.type !== 'assistant') return null; // um turno do usuário (ou resultado de ferramenta) veio depois: já há trabalho
    const texto = textoDe(e).trim();
    if (!/^API Error:/i.test(texto)) return null;
    const t = Date.parse(e.timestamp);
    if (!Number.isFinite(t)) return null;
    return { chave: String(e.uuid || e.timestamp), t, texto: texto.slice(0, 200) };
  }
  return null;
}

/**
 * @param {object} o { lerFim(): string|null (fim da transcrição), enviar(texto): Promise, recusa(): string|null, registrar(obj), avisar(texto),
 *   relogio?, espera?, teto?, janela? }
 * `tocar()` devolve o que fez: 'sem_erro' | 'cedo' | 'ja_retomado' | 'recusado:<motivo>' | 'teto' | 'retomado' | 'falhou'.
 */
export function criarRetomadaApi({ lerFim, enviar, recusa = () => null, registrar = () => {}, avisar = () => {}, relogio = Date.now, espera = ESPERA_MS, teto = TETO_RETOMADAS, janela = JANELA_MS }) {
  const tratados = new Set();
  let envios = [];
  let avisouTeto = false;
  return {
    async tocar() {
      let fim = null;
      try { fim = lerFim(); } catch { return 'sem_erro'; }
      const erro = fim ? erroDeApiNoFim(fim) : null;
      if (!erro) return 'sem_erro';
      if (tratados.has(erro.chave)) return 'ja_retomado';
      if (relogio() - erro.t < espera) return 'cedo';
      const r = recusa();
      if (r) return `recusado:${r}`; // terminal ocupado, dono digitando...: tenta no próximo tique
      envios = envios.filter((x) => relogio() - x < janela);
      if (envios.length >= teto) {
        tratados.add(erro.chave);
        if (!avisouTeto) { avisouTeto = true; avisar(`o orquestrador caiu ${teto} vezes por erro de API na última hora e já foi retomado ${teto} vezes: não vou insistir. Último erro: ${erro.texto}`); }
        registrar({ tipo: 'orquestrador_retomado_api', resultado: 'teto', erro: erro.texto });
        return 'teto';
      }
      tratados.add(erro.chave); // uma vez por erro, mesmo que o envio falhe: o próximo erro (outra entrada) é outro caso
      envios.push(relogio());
      try {
        await enviar(`[agy-sdlc · retomada] Seu último turno terminou com "${erro.texto}" (a conexão com a API caiu no meio da resposta) e a conversa ficou parada. Continue de onde parou, sem perguntar.`);
        registrar({ tipo: 'orquestrador_retomado_api', resultado: 'enviado', erro: erro.texto, tentativa: envios.length });
        return 'retomado';
      } catch (e) {
        registrar({ tipo: 'orquestrador_retomado_api', resultado: 'falhou', erro: erro.texto, motivo: e.message });
        return 'falhou';
      }
    },
  };
}
