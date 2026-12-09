// Token de acesso do portal e do Estúdio: gerar um novo e regravar o registro (portal.json, estudio-servidor.json),
// derrubar as conexões que o token antigo já tinha aberto e segurar trocas em rajada.
import { randomBytes } from 'node:crypto';
import { comTrava, gravarJson, lerJson } from './util.mjs';

export const TOKEN_RE = /^[0-9a-f]{48}$/;
export const gerarToken = () => randomBytes(24).toString('hex');
export const INTERVALO_TROCA_MS = 1000;

/**
 * Troca o `?t=` da `url` do registro pelo token novo e grava na hora (rename atômico, modo 0600), sob a mesma trava que
 * o hub usa nesses arquivos. Sem registro: com `padrao` ({ url, porta, pid, … }) cria o arquivo, para o token novo
 * sobreviver a um reinício; sem `padrao` lança erro (a troca não deve parecer feita quando não ficou gravada).
 */
export function regravarToken(arq, token, padrao = null) {
  const feito = comTrava(arq, () => {
    let r = lerJson(arq, null);
    if (!r?.url) {
      if (!padrao?.url) throw new Error(`registro de acesso ausente (${arq}): o token novo não ficaria gravado`);
      r = padrao;
    }
    const u = new URL(r.url);
    u.searchParams.set('t', token);
    gravarJson(arq, { ...r, url: u.toString() }, { privado: true });
    return true;
  }, { esperar: true });
  if (feito !== true) throw new Error('não consegui travar o registro de acesso');
  return true;
}

/** Conjunto de conexões longas (SSE, WebSocket, VNC, proxy) que a troca de token derruba. Itens têm `destroy()`. */
export function criarConexoes() {
  const s = new Set();
  return {
    adicionar(c) { s.add(c); c.once?.('close', () => s.delete(c)); return c; },
    fecharTodas() { for (const c of [...s]) { try { c.destroy(); } catch { /* já fechou */ } } s.clear(); },
    get tamanho() { return s.size; },
  };
}

/** Limite de ritmo da troca: devolve false quando a anterior foi há menos de `minimoMs`. */
export function criarLimiteTroca(minimoMs = INTERVALO_TROCA_MS) {
  let ultimo = 0;
  return () => { const t = Date.now(); if (ultimo && t - ultimo < minimoMs) return false; ultimo = t; return true; };
}
