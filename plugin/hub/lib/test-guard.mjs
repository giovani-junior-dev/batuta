// E5/T8: TDD conferido. Funções puras sobre o diff (texto unificado `git diff -U0`), sem I/O: o hub chama no build, antes da revisão.
// Porta a lógica do test-guard.sh do sdlc (remoção de caso, marcador de pular novo) e soma asserção trocada por algo que sempre passa.
// Devolvem gaps determinísticos `{ dono, descricao, evidencia: 'arquivo:linha', arquivo }` (mesmo formato dos gaps da arquitetura).

import { listarTestes } from './aceite-tap.mjs';

/** Extensões de código de produto (o que pede teste). Config, docs, dados e estilo ficam de fora. */
const EXT_CODIGO = /\.(?:[cm]?[jt]sx?|py|go|rs|java|kt|kts|cs|rb|php|swift|scala|c|cc|cpp|h|hpp|vue|svelte)$/i;
/** Caminho de teste: pasta de teste, ou nome com cara de teste (*.test.*, *.spec.*, test_*.py, *_test.go, *Test.java, ...). */
const PASTA_TESTE = /(^|\/)(tests?|__tests__|spec|specs|e2e|__mocks__|fixtures|__snapshots__)\//i;
const NOME_TESTE = /(\.(test|spec)\.[a-z0-9]+$)|(^|\/)test_[^/]*\.py$|_test\.(go|py|rs|rb|exs?)$|(^|\/)[^/]*(Test|Tests|Spec|IT)\.(java|kt|cs|swift|scala|php)$|(^|\/)conftest\.py$/i;
/** F35: arquivo de teste na raiz do projeto (test.js, test.mjs, test.ts, tests.js, spec.js...), como o slugify faz. */
const TESTE_NA_RAIZ = /^(?:tests?|spec)\.[cm]?[jt]sx?$/i;
/** Glob simples (`**`, `*`, `?`) para regex de caminho com `/`. */
export function globParaRegex(glob) {
  const g = norm(glob);
  let r = '';
  for (let i = 0; i < g.length; i++) {
    const c = g[i];
    if (c === '*') { if (g[i + 1] === '*') { i++; if (g[i + 1] === '/') { i++; r += '(?:.*/)?'; } else r += '.*'; } else r += '[^/]*'; }
    else if (c === '?') r += '[^/]';
    else r += c.replace(/[.+^${}()|[\]\\]/g, '\\$&');
  }
  return new RegExp(`^${r}$`, 'i');
}
/** Fora do que pede teste mesmo sendo código: config de ferramenta, tipos, scripts de projeto e docs. */
const NAO_PRODUTO = /(^|\/)(docs?|specs?|scripts?|\.github|\.claude|\.agy-sdlc|node_modules|dist|build|vendor|migrations?)\/|(^|\/)[^/]*\.(config|conf|setup)\.[a-z0-9]+$|\.d\.ts$|(^|\/)(setup|conftest)\.py$/i;

const norm = (f) => String(f || '').replace(/\\/g, '/').replace(/^\.\//, '');

/**
 * `cfg.pastasTeste`: prefixos extras que contam como teste (a pasta de aceite do team.json, `qualidade.pasta`).
 * @returns {boolean}
 */
export function ehTeste(arquivo, cfg = {}) {
  const f = norm(arquivo);
  if (PASTA_TESTE.test(f) || NOME_TESTE.test(f) || TESTE_NA_RAIZ.test(f)) return true;
  if ((cfg.globsTeste || []).some((g) => globParaRegex(g).test(f))) return true;
  return (cfg.pastasTeste || []).map(norm).filter((x) => x && x !== '.').some((p) => f.startsWith(p.endsWith('/') ? p : `${p}/`));
}

/** Código de produto: extensão de código, não é teste e não é config/doc. */
export const ehCodigoDeProduto = (arquivo, cfg = {}) => { const f = norm(arquivo); return EXT_CODIGO.test(f) && !ehTeste(f, cfg) && !NAO_PRODUTO.test(f); };

// ---------------------------------------------------------------- marcadores (mesmas listas do test-guard.sh)
const CASO = /(^|[^A-Za-z0-9_$.])(it|test)\s*\(|\.each\s*\(|\bdef test_|\bfunc Test|#\[test\]|@Test\b|\bfn test_/;
const PULA = /\.(skip|only)\b|(^|[^A-Za-z0-9_$.])x(it|describe|test)\s*\(|@pytest\.mark\.skip|pytest\.skip\(|\bt\.Skip(f|Now)?\(|#\[ignore\]|@Disabled|XCTSkip|\btest\.todo\(|\bit\.todo\(|\bunittest\.skip|\bself\.skipTest\(/;
/** Asserção que sempre passa: literal verdadeiro, igualdade de um valor com ele mesmo, ou sem nada a conferir. */
const SEMPRE_PASSA = [
  /\bexpect\s*\(\s*(true|1|"[^"]*"|'[^']*')\s*\)\s*\.(toBe|toEqual|toStrictEqual)\s*\(\s*\1\s*\)/,
  /\bexpect\s*\(\s*(true|!0)\s*\)\s*\.toBeTruthy\s*\(\s*\)/,
  /\bexpect\s*\(\s*false\s*\)\s*\.toBeFalsy\s*\(\s*\)/,
  /\bassert(?:\.ok|\.equal|\.strictEqual|\.deepEqual|\.deepStrictEqual)?\s*\(\s*(true|1)\s*(?:,\s*\1\s*)?[,)]/,
  /\bassert\s+(True|true|1)\s*(,|$)/,
  /\bself\.assertTrue\s*\(\s*True\s*[,)]/,
  /\bself\.assertEqual\s*\(\s*(True|1)\s*,\s*\1\s*[,)]/,
  /\bassert!\s*\(\s*true\s*[,)]/,
  /\bassertTrue\s*\(\s*true\s*[,)]/,
  /\bexpect\s*\(.*\)\s*\.(toBe|toEqual)\s*\(\s*expect\.anything\(\)/,
];
/** Qualquer asserção (para detectar asserção apagada sem substituta). */
const ASSERCAO = /\bexpect\s*\(|\bassert[\w.]*\s*\(|(^|\s)assert\s+\S|\bself\.assert\w+\s*\(|\brequire\.\w+\s*\(|\bt\.(Error|Errorf|Fatal|Fatalf)\s*\(|\bassert(_eq|_ne)?!\s*\(|\bassert(Equals|True|False|That|Equal)\s*\(/;

const sempreVerdadeira = (linha) => SEMPRE_PASSA.some((r) => r.test(linha)) || igualdadeConsigoMesmo(linha);
function igualdadeConsigoMesmo(linha) {
  // assert.equal(x, x) / assert.strictEqual(x, x) / expect(x).toBe(x) com o mesmo identificador nos dois lados.
  let m = /\bassert(?:\.\w+)?\s*\(\s*([A-Za-z_$][\w$.]*)\s*,\s*([A-Za-z_$][\w$.]*)\s*[,)]/.exec(linha);
  if (m && m[1] === m[2] && /equal|assert\s*\(/i.test(linha)) return true;
  m = /\bexpect\s*\(\s*([A-Za-z_$][\w$.]*)\s*\)\s*\.(?:toBe|toEqual|toStrictEqual)\s*\(\s*([A-Za-z_$][\w$.]*)\s*\)/.exec(linha);
  return !!(m && m[1] === m[2]);
}

// ---------------------------------------------------------------- diff
/**
 * Lê um diff unificado (`git diff -U0 --no-renames`). Devolve `[{ arquivo, estado: 'A'|'M'|'D', removidas: [{ linha, texto }], adicionadas: [...] }]`.
 * `linha` das adicionadas é a do arquivo novo; a das removidas, a do arquivo antigo.
 */
export function lerDiff(diff) {
  const arquivos = [];
  let atual = null; let velha = 0; let nova = 0;
  for (const bruta of String(diff || '').split('\n')) {
    const l = bruta.replace(/\r$/, '');
    if (l.startsWith('diff --git ')) {
      const m = /^diff --git a\/(.+?) b\/(.+)$/.exec(l);
      atual = { arquivo: norm(m ? m[2] : ''), estado: 'M', removidas: [], adicionadas: [] };
      arquivos.push(atual); continue;
    }
    if (!atual) continue;
    if (l.startsWith('new file mode')) { atual.estado = 'A'; continue; }
    if (l.startsWith('deleted file mode')) { atual.estado = 'D'; continue; }
    if (l.startsWith('--- ') || l.startsWith('+++ ')) {
      if (l.startsWith('--- a/') && atual.estado === 'D') atual.arquivo = norm(l.slice(6));
      continue;
    }
    const h = /^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/.exec(l);
    if (h) { velha = Number(h[1]); nova = Number(h[2]); continue; }
    if (l.startsWith('+')) atual.adicionadas.push({ linha: nova++, texto: l.slice(1) });
    else if (l.startsWith('-')) atual.removidas.push({ linha: velha++, texto: l.slice(1) });
  }
  return arquivos.filter((a) => a.arquivo);
}

/** Casos de teste em um trecho; cada `.each([...])` vale o número de elementos do array literal de topo (como o sdlc). */
export function contarCasos(linhas) {
  let n = 0;
  for (const t of linhas) {
    if (!CASO.test(t)) continue;
    const each = /\.each\s*\(\s*\[(.*)\]\s*\)?/.exec(t);
    if (each) { const el = elementosDeTopo(each[1]); n += Math.max(1, el); } else n += 1;
  }
  return n;
}

function elementosDeTopo(s) {
  let d = 0; let q = ''; let el = 0; let tem = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) { if (c === '\\') i++; else if (c === q) q = ''; continue; }
    if (c === '"' || c === "'" || c === '`') { q = c; tem = true; continue; }
    if ('[({'.includes(c)) { d++; tem = true; continue; }
    if ('])}'.includes(c)) { if (d === 0) break; d--; continue; }
    if (c === ',' && d === 0) { if (tem) el++; tem = false; continue; }
    if (!/\s/.test(c)) tem = true;
  }
  return el + (tem ? 1 : 0);
}

/**
 * W1c: teste movido sem mudança sai da conta dos dois lados. É por TESTE INTEIRO (nome literal e hash do corpo, o mesmo
 * `testesDoFonte` do aceite), não por linha solta: linha de asserção se repete e apagá-la de um teste para colá-la noutro
 * trivial não pode passar por movimento. O teste que sumiu de um arquivo (base) e aparece igual em outro, ou no mesmo, na branch
 * tem as linhas dele descontadas das removidas do primeiro e das adicionadas do segundo. Sem os fontes (`lerBase`/`lerBranch`
 * devolvem null), ou teste sem nome literal ou de nome repetido: nada é descontado (o comportamento seguro).
 * @param {Array} testes arquivos de teste do diff (mutados: removidas e adicionadas ficam só com o que não é movimento)
 */
function tirarTestesMovidos(testes, lerBase, lerBranch) {
  const saiu = []; const entrou = [];
  for (const a of testes) {
    const antes = listarTestes(lerBase(a.arquivo));
    const depois = a.estado === 'D' ? [] : listarTestes(lerBranch(a.arquivo));
    const chave = (t) => `${t.nome}\0${t.hash}`;
    const naBranch = new Set(depois.map(chave)); const naBase = new Set(antes.map(chave));
    for (const t of antes) if (!naBranch.has(chave(t))) saiu.push({ a, t });
    for (const t of depois) if (!naBase.has(chave(t))) entrou.push({ a, t });
  }
  const consumir = (linhas, texto) => {
    const base = (x) => x.trim().replace(/[;,]+$/, ''); // o texto do teste acaba no `)`; a linha do diff leva o `;` depois
    for (const l of String(texto).split(/\r?\n/).map(base).filter(Boolean)) {
      const i = linhas.findIndex((x) => base(x.texto) === l);
      if (i >= 0) linhas.splice(i, 1);
    }
  };
  for (const s of saiu) {
    const i = entrou.findIndex((e) => `${e.t.nome}\0${e.t.hash}` === `${s.t.nome}\0${s.t.hash}`);
    if (i < 0) continue;
    const [e] = entrou.splice(i, 1);
    consumir(s.a.removidas, s.t.texto);
    consumir(e.a.adicionadas, e.t.texto);
  }
}

const conta = (linhas, re) => linhas.filter((x) => re.test(x.texto)).length;

/**
 * Trava contra teste enfraquecido. `diff`: saída de `git diff -U0 --no-renames <base>...HEAD`. Só arquivos de teste contam.
 * @param {string} diff
 * @param {{ pastasTeste?: string[], dono?: (arquivo: string) => string, lerBase?: (arquivo: string) => string|null, lerBranch?: (arquivo: string) => string|null }} [cfg]
 *   lerBase/lerBranch: o texto do arquivo na base e na branch; com os dois, teste movido sem mudança não conta como removido (W1c).
 * @returns {Array<{ dono: string, descricao: string, evidencia: string, arquivo: string, tipo: string }>}
 */
export function checarTestes(diff, cfg = {}) {
  const dono = (a) => (cfg.dono ? cfg.dono(a) || '*' : '*');
  const gaps = [];
  const gap = (tipo, arquivo, linha, descricao) => gaps.push({ dono: dono(arquivo), tipo, descricao: `${descricao} (${arquivo}:${linha}). Teste não se enfraquece para passar: conserte o código, não o teste.`, evidencia: `${arquivo}:${linha}`, arquivo });
  const testes = lerDiff(diff).filter((a) => ehTeste(a.arquivo, cfg));
  if (cfg.lerBase && cfg.lerBranch) tirarTestesMovidos(testes, cfg.lerBase, cfg.lerBranch);
  // Casos que sobraram nos arquivos novos ou ampliados cobrem arquivo de teste apagado ou movido (renome sem detecção).
  let folga = 0;
  for (const a of testes) if (a.estado !== 'D') folga += Math.max(0, contarCasos(a.adicionadas.map((x) => x.texto)) - contarCasos(a.removidas.map((x) => x.texto)));

  for (const a of testes) {
    const add = a.adicionadas; const rem = a.removidas;
    const casosRem = contarCasos(rem.map((x) => x.texto)); const casosAdd = contarCasos(add.map((x) => x.texto));
    let perdeuCasos = false;
    if (a.estado === 'D') {
      if (casosRem > folga) { perdeuCasos = true; folga = 0; gap('teste_removido', a.arquivo, rem.find((x) => CASO.test(x.texto))?.linha || 1, `arquivo de teste removido com ${casosRem} caso(s)`); } else folga -= casosRem;
    } else if (casosRem > casosAdd && casosRem - casosAdd > folga) {
      perdeuCasos = true;
      gap('teste_removido', a.arquivo, rem.find((x) => CASO.test(x.texto))?.linha || 1, `${casosRem - casosAdd} caso(s) de teste removido(s)`);
    }
    if (a.estado === 'D') continue;
    // skip/only novo: mais marcadores nas linhas novas que nas removidas.
    const pulaAdd = add.filter((x) => PULA.test(x.texto));
    if (pulaAdd.length > conta(rem, PULA)) gap('skip_novo', a.arquivo, pulaAdd[0].linha, `marcador de pular/isolar teste novo: ${pulaAdd[0].texto.trim().slice(0, 80)}`);
    // asserção que sempre passa, nova.
    const fraca = add.find((x) => sempreVerdadeira(x.texto) && !rem.some((r) => r.texto.trim() === x.texto.trim()));
    if (fraca) gap('assercao_vazia', a.arquivo, fraca.linha, `asserção que sempre passa: ${fraca.texto.trim().slice(0, 80)}`);
    // asserção apagada sem substituta (quando o caso em si não foi removido: aí o gap acima já cobre).
    if (!perdeuCasos) {
      const aRem = conta(rem, ASSERCAO); const aAdd = conta(add, ASSERCAO);
      if (aRem > aAdd) gap('assercao_apagada', a.arquivo, rem.find((x) => ASSERCAO.test(x.texto))?.linha || 1, `${aRem - aAdd} asserção(ões) apagada(s) sem substituta`);
    }
  }
  return gaps;
}

// ---------------------------------------------------------------- teste junto com o código
/**
 * Tarefa que muda código de produto sem teste novo ou alterado no diff dela.
 * @param {string[]} arquivos arquivos que a tarefa (dev) mudou
 * @param {{ pastasTeste?: string[] }} [cfg]
 * @returns {{ ok: boolean, codigo: string[], testes: string[] }}
 */
export function conferirTesteJunto(arquivos, cfg = {}) {
  const lista = [...new Set((arquivos || []).map(norm))];
  const codigo = lista.filter((f) => ehCodigoDeProduto(f, cfg));
  const testes = lista.filter((f) => ehTeste(f, cfg));
  return { ok: !codigo.length || testes.length > 0, codigo, testes };
}

/**
 * Marca do plano: itens tarefa do dono com `data-sem-teste="motivo"`. A tarefa só é isenta quando TODAS as tarefas dele no plano
 * (da fase) têm a marca com motivo. Sem plano ou sem tarefa do dono, não há isenção. Devolve o motivo ou null.
 */
export function semTesteDoDono(itens, dono) {
  const minhas = (itens || []).filter((i) => i.tipo === 'tarefa' && i.dono === dono);
  if (!minhas.length || !minhas.every((i) => String(i.semTeste || '').trim())) return null;
  return [...new Set(minhas.map((i) => String(i.semTeste).trim()))].join('; ');
}
