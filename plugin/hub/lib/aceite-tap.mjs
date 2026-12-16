// F36: o vermelho do aceite é conferido teste a teste quando o runner é node:test. O hub roda cada arquivo novo sozinho com
// `--test-reporter=tap` na base e lê a saída: todo teste (folha) novo precisa falhar. Um arquivo com um teste que passa e outro
// que falha deixa de contar como vermelho inteiro. Runner que não é node:test, comando sem `{arquivos}` ou saída que não se
// interpreta: o hub mantém a conferência por arquivo e quem chama registra `aceite_por_arquivo` com o motivo.

const RUNNER_NODE_TEST = /(^|[\s;&|(])node(?:\.exe)?(?=\s)[^;&|]*?\s--test(?=[\s"']|$)/;

/** O comando é `node --test ...`? */
export const ehNodeTest = (cmd) => RUNNER_NODE_TEST.test(String(cmd || ''));

/** O mesmo comando com `--test-reporter=tap` (troca outro reporter), ou null se o runner não é node:test. */
export function comandoTap(cmd) {
  const c = String(cmd || '');
  if (!ehNodeTest(c)) return null;
  const limpo = c.replace(/\s--test-reporter(?:=|\s+)(?!--)\S+/g, '').replace(/\s--test-reporter-destination(?:=|\s+)(?!--)\S+/g, '');
  return limpo.replace(/(\s--test)(?=[\s"']|$)/, '$1 --test-reporter=tap');
}

/**
 * Testes (folhas) da saída TAP do node:test. Os subtestes saem indentados ANTES da linha do pai; o pai que tem filho não é folha.
 * @returns {{ testes: Array<{ nome: string, passou: boolean, ignorado: boolean }> } | null} null: saída sem TAP interpretável.
 */
export function folhasDoTap(saida) {
  const texto = String(saida || '').replace(/\x1b\[[0-9;]*[A-Za-z]/g, '');
  if (!/^TAP version \d+/m.test(texto) && !/^\s*(?:not )?ok \d+ - /m.test(texto)) return null;
  const pendentes = [];
  const todos = [];
  for (const linha of texto.split(/\r?\n/)) {
    const m = /^(\s*)(not )?ok \d+ - (.*)$/.exec(linha);
    if (!m) continue;
    const indent = m[1].length;
    const item = { indent, nome: m[3].replace(/\s+#\s*(SKIP|TODO)\b.*$/i, '').trim(), passou: !m[2], ignorado: /\s#\s*(SKIP|TODO)\b/i.test(m[3]), filhos: 0 };
    while (pendentes.length && pendentes[pendentes.length - 1].indent > indent) { pendentes.pop(); item.filhos++; }
    pendentes.push(item);
    todos.push(item);
  }
  if (!todos.length) return null;
  return { testes: todos.filter((t) => !t.filhos).map(({ nome, passou, ignorado }) => ({ nome, passou, ignorado })) };
}

/**
 * Confere teste a teste, na base: `rodar(comando)` devolve `{ saida, estourou, erro }`. `arquivos`: os testes novos (sem regressão).
 * @returns {{ modo: 'teste', verdes: Array<{ arquivo: string, nome: string }>, total: number, saidas: Record<string, string> } | { modo: 'arquivo', motivo: string }}
 */
export function conferirVermelhoPorTeste({ q, arquivos, comandoDeAceite, rodar }) {
  if (!ehNodeTest(q.cmd)) return { modo: 'arquivo', motivo: 'o runner de qualidade.cmd não é node:test' };
  if (!q.cmd.includes('{arquivos}')) return { modo: 'arquivo', motivo: 'qualidade.cmd não tem {arquivos}: não dá para rodar cada arquivo novo sozinho' };
  const verdes = []; const saidas = {}; let total = 0;
  for (const arquivo of arquivos) {
    const r = rodar(comandoDeAceite({ ...q, cmd: comandoTap(q.cmd) }, [arquivo]));
    if (r.estourou || r.erro) return { modo: 'arquivo', motivo: `a rodada teste a teste de ${arquivo} ${r.estourou ? 'estourou o tempo' : `deu erro (${String(r.erro).slice(0, 120)})`}` };
    saidas[arquivo] = r.saida;
    const tap = folhasDoTap(r.saida);
    if (!tap) return { modo: 'arquivo', motivo: `a saída de ${arquivo} não é TAP interpretável` };
    for (const t of tap.testes.filter((x) => !x.ignorado)) { total++; if (t.passou) verdes.push({ arquivo, nome: t.nome }); }
  }
  if (!total) return { modo: 'arquivo', motivo: 'a saída TAP não trouxe nenhum teste' };
  return { modo: 'teste', verdes, total, saidas };
}
