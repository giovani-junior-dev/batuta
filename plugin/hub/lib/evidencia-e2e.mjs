// F5: o e2e só vale se o tester executou o app. A evidência é o que o hub já registra no run do tester
// (eventos.jsonl): pedido de permissão liberado de uma ferramenta MCP do papel (playwright/navegador) ou de um comando de
// teste, e, para motores que nem pedem permissão, o passo da ferramenta MCP. Ler arquivo, gravar o resultado e chamar o
// canal do hub (entregar_resultado, reportar_bloqueio) não contam.
import { join } from 'node:path';
import { lerJsonl } from './util.mjs';

export const MOTIVO_SEM_EXECUCAO = 'e2e sem execução: o tester não rodou nenhuma ferramenta de teste';

const CANAL = /(?:^|[_/:.\s])(entregar_resultado|reportar_bloqueio|remover_arquivos|reportar_reproducao)$/i;
const COMANDO_DE_TESTE = /\b(npm\s+(run\s+)?test|node\s+--test|npx|playwright|vitest|jest|mocha|pytest|curl)\b/i;
const MCP_TITULO = /^MCP Tool\s+(\S+)/i;

/** O passo/permissão é uma chamada real de ferramenta de teste? */
export function eEvidenciaDeExecucao(e) {
  if (e?.tipo === 'permissao') {
    if (e.decisao !== 'permitir') return false;
    if (e.regra === 'mcp-do-papel') return !CANAL.test(String(e.alvo || e.ferramenta || ''));
    if (e.regra === 'comando-liberado' || e.regra === 'rede-local' || String(e.regra).startsWith('tester-shell')) return COMANDO_DE_TESTE.test(String(e.alvo || ''));
    return false;
  }
  if (e?.tipo === 'passo' && e.status !== 'failed') {
    const nome = String(e.ferramenta || '');
    const titulo = String(e.titulo || '');
    const mcp = MCP_TITULO.exec(titulo)?.[1] || (/^mcp__/i.test(nome) ? nome : /^mcp__/i.test(titulo) ? titulo : '');
    if (!mcp) return false;
    return !CANAL.test(mcp) && !/^mcp__batuta__/i.test(mcp);
  }
  return false;
}

/** Quantas chamadas de ferramenta de teste o run do tester registrou. */
export function execucoesDoTester(runDirTester) {
  return lerJsonl(join(runDirTester, 'eventos.jsonl')).filter(eEvidenciaDeExecucao).length;
}
