// E4 enxame: o que o gerente pode mudar na integração da fase nos modos conflito e correção.
// A política (policy.mjs) usa a mesma regra na hora do pedido; o hub a confere de novo no diff depois da sessão
// (enxame-estagios.mjs), porque a política só enxerga o que o motor pede por ferramenta de arquivo.
import { cruzam } from './freios.mjs';

const norm = (f) => String(f ?? '').replace(/\\/g, '/').replace(/^\.\//, '');
/** SPEC, tarefas e a pasta specs/ são do orquestrador. */
export const ehDaSpec = (f) => /(^|\/)specs\//i.test(norm(f)) || /(^|\/)SPEC\.md$/i.test(norm(f)) || /(^|\/)tarefas\//i.test(norm(f));
/** Arquivo de teste (pasta de teste ou nome .test./.spec.). */
export const ehTeste = (f) => /(^|\/)(tests?|__tests__)\//i.test(norm(f)) || /\.(test|spec)\.[a-z0-9]+$/i.test(norm(f));

/**
 * Motivo para o gerente não mexer em "arquivo" (relativo à integração da fase), ou null.
 * g: { modo, conflitos?: [], arquivos?: [], compartilhados?: [] } (ctx.gerente). Sem a lista de conflitos o modo conflito não filtra.
 */
export function motivoDeNegar(arquivo, g = {}) {
  const f = norm(arquivo);
  if (ehDaSpec(f)) return 'a SPEC, as tarefas e specs/ são do orquestrador';
  if (g.modo === 'conflito' && Array.isArray(g.conflitos)) return g.conflitos.map(norm).includes(f) ? null : 'no conflito só os arquivos em conflito mudam';
  if (ehTeste(f)) {
    const donos = [...(g.arquivos || []), ...(g.compartilhados || [])];
    if (!donos.some((a) => cruzam(f, a))) return 'arquivo de teste que a SPEC não dá a esta fase';
  }
  return null;
}

/** Violações num conjunto de arquivos mudados: [{ arquivo, motivo }]. */
export function violacoesDoGerente(arquivos, g) {
  return [...new Set(arquivos.map(norm))].map((arquivo) => ({ arquivo, motivo: motivoDeNegar(arquivo, g) })).filter((x) => x.motivo);
}
