// F36: o vermelho do aceite é conferido teste a teste quando o runner é node:test. O hub roda cada arquivo novo sozinho com
// `--test-reporter=tap` na base e lê a saída: todo teste (folha) novo precisa falhar. Um arquivo com um teste que passa e outro
// que falha deixa de contar como vermelho inteiro. Runner que não é node:test, comando sem `{arquivos}` ou saída que não se
// interpreta: o hub mantém a conferência por arquivo e quem chama registra `aceite_por_arquivo` com o motivo.
// W1c: arquivo de aceite que já existia na base só exige vermelho do teste novo ou de corpo mudado (nome e hash do corpo); os
// inalterados são regressão e passam na base.
import { createHash } from 'node:crypto';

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

// ---------------------------------------------------------------- arquivo de aceite que já existia na base (W1c)
const ABRE_TESTE = /(?<![\w$.])(?:test|it)(?:\.(?:only|skip|todo))?\s*\(\s*(['"`])((?:\\.|(?!\1)[^\\\n])*)\1/g;

/** Posição logo depois do `)` que fecha a chamada aberta em `abre` (o `(`); considera string, template e comentário. */
function fimDaChamada(texto, abre) {
  let d = 0;
  for (let i = abre; i < texto.length; i++) {
    const c = texto[i];
    if (c === '"' || c === "'" || c === '`') { for (i++; i < texto.length && texto[i] !== c; i++) if (texto[i] === '\\') i++; continue; }
    if (c === '/' && texto[i + 1] === '/') { while (i < texto.length && texto[i] !== '\n') i++; continue; }
    if (c === '/' && texto[i + 1] === '*') { const f = texto.indexOf('*/', i + 2); i = f < 0 ? texto.length : f + 1; continue; }
    if (c === '(') d++;
    else if (c === ')' && --d === 0) return i + 1;
  }
  return -1;
}

/**
 * Testes do fonte (node:test ou it) com nome literal: Map nome → hash do corpo (a chamada depois do nome, sem espaço em branco).
 * Nome repetido no arquivo, ou sem nome literal (template com expressão, .each), não entra: quem chama o trata como novo.
 */
export function testesDoFonte(fonte) {
  return new Map(listarTestes(fonte).map((t) => [t.nome, t.hash]));
}

/** Como testesDoFonte, com o texto inteiro de cada teste: [{ nome, hash, texto }] (o test-guard consome as linhas do teste movido). */
export function listarTestes(fonte) {
  const texto = String(fonte || '');
  const vistos = new Map();
  for (const m of texto.matchAll(ABRE_TESTE)) {
    if (m[1] === '`' && m[2].includes('${')) continue;
    const fim = fimDaChamada(texto, texto.indexOf('(', m.index));
    if (fim < 0) continue;
    const corpo = texto.slice(m.index + m[0].length, fim).replace(/\s+/g, '');
    const nome = m[2].replace(/\\(['"`\\])/g, '$1');
    vistos.set(nome, vistos.has(nome) ? null : { nome, hash: createHash('sha1').update(corpo).digest('hex'), texto: texto.slice(m.index, fim) });
  }
  return [...vistos.values()].filter(Boolean);
}

/** Nomes dos testes que existem na base e na branch com o mesmo corpo (regressão). Base ausente (arquivo novo): nenhum. */
export function inalteradosDe(fonteBase, fonteNova) {
  if (fonteBase === null || fonteBase === undefined) return new Set();
  const antes = testesDoFonte(fonteBase);
  return new Set([...testesDoFonte(fonteNova)].filter(([nome, h]) => antes.get(nome) === h).map(([nome]) => nome));
}

/**
 * Confere teste a teste, na base: `rodar(comando)` devolve `{ saida, estourou, erro }`. `arquivos`: os testes novos (sem regressão).
 * `base` ({ arquivo: texto na base ou null }) e `textoDe(arquivo)` (o texto da branch): arquivo que já existia na base só exige
 * vermelho do teste novo ou de corpo mudado; os inalterados têm de PASSAR na base (`quebrados`: os que falham, critério errado).
 * @returns {{ modo: 'teste', verdes: Array<{ arquivo: string, nome: string }>, quebrados: Array<{ arquivo: string, nome: string }>, total: number, saidas: Record<string, string> } | { modo: 'arquivo', motivo: string }}
 */
export function conferirVermelhoPorTeste({ q, arquivos, comandoDeAceite, rodar, base = null, textoDe = null }) {
  if (!ehNodeTest(q.cmd)) return { modo: 'arquivo', motivo: 'o runner de qualidade.cmd não é node:test' };
  if (!q.cmd.includes('{arquivos}')) return { modo: 'arquivo', motivo: 'qualidade.cmd não tem {arquivos}: não dá para rodar cada arquivo novo sozinho' };
  const verdes = []; const quebrados = []; const saidas = {}; let total = 0;
  for (const arquivo of arquivos) {
    const r = rodar(comandoDeAceite({ ...q, cmd: comandoTap(q.cmd) }, [arquivo]));
    if (r.estourou || r.erro) return { modo: 'arquivo', motivo: `a rodada teste a teste de ${arquivo} ${r.estourou ? 'estourou o tempo' : `deu erro (${String(r.erro).slice(0, 120)})`}` };
    saidas[arquivo] = r.saida;
    const tap = folhasDoTap(r.saida);
    if (!tap) return { modo: 'arquivo', motivo: `a saída de ${arquivo} não é TAP interpretável` };
    const inalterados = base && base[arquivo] != null && textoDe ? inalteradosDe(base[arquivo], textoDe(arquivo)) : new Set();
    for (const t of tap.testes.filter((x) => !x.ignorado)) {
      if (inalterados.has(t.nome)) { if (!t.passou) quebrados.push({ arquivo, nome: t.nome }); continue; } // regressão: tem de passar na base
      total++; if (t.passou) verdes.push({ arquivo, nome: t.nome });
    }
  }
  if (!total && !quebrados.length) return { modo: 'arquivo', motivo: 'a saída TAP não trouxe nenhum teste novo ou alterado' };
  return { modo: 'teste', verdes, quebrados, total, saidas };
}
