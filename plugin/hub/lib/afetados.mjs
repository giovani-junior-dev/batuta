// Quais testes um conjunto de arquivos mudados pode quebrar: mapa teste -> arquivos de que ele depende. O critério é errar
// para mais: o teste só fica de fora quando dá para provar que a mudança não chega nele. Dependências:
//   - import relativo estático e import() com literal (fecho transitivo); import de arquivo que não existe mais (apagado ou
//     renomeado) continua sendo dependência, pelo nome;
//   - caminhos citados como texto no teste e nos apoios de tests/ (join/resolve/new URL/literais): arquivo, pasta ou só o
//     nome de arquivo com extensão, em qualquer pasta do projeto (.md, .json, .html, hooks, plugin do agy, skills, public);
//   - o fecho das entradas que o teste sobe em processo filho (agy-hub, mcp-batuta, estudio/server).
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, posix } from 'node:path';

export const MARCA_LENTO = ' [estúdio real]';
// Mudou um destes: o apoio de todos os testes mudou, a suíte inteira roda.
export const GATILHOS_SUITE = ['package.json', 'tests/rodar.mjs', 'tests/home-temp.mjs', 'tests/projeto-hub.mjs', 'tests/fake-agy.mjs', 'plugin/hub/lib/util.mjs'];
const LIMITE_AFETADOS = 0.6;
// Entradas que um teste sobe em processo filho: citar o nome no texto do teste leva o fecho da entrada junto.
const ENTRADAS = ['plugin/hub/agy-hub.mjs', 'plugin/hub/mcp-batuta.mjs', 'plugin/estudio/server.mjs'];
const IMPORT = /(?:\b(?:import|export)\b[^'"`;]*?\bfrom\s*|\bimport\s*\(?\s*)['"](\.[^'"\n]*)['"]/g;
const LITERAL = /(['"`])((?:\\.|(?!\1)[^\\\n])*)\1/g;
const JUNTA = /\b(?:join|resolve)\(([^()]*)\)/g;
const EXTENSOES = ['', '.mjs', '.js', '.cjs', '/index.mjs', '/index.js'];
const PULAR = new Set(['node_modules', '.git', '.agy-sdlc', 'runs']);

const norm = (f) => String(f).replace(/\\/g, '/').replace(/^\.\//, '');
const arquivoReal = (raiz, rel) => { try { return statSync(join(raiz, rel)).isFile(); } catch { return false; } };
const ehJs = (rel) => /\.(mjs|js|cjs)$/.test(rel);

function resolverImport(raiz, de, alvo) {
  const base = posix.normalize(posix.join(posix.dirname(de), alvo));
  for (const ext of EXTENSOES) if (arquivoReal(raiz, base + ext)) return base + ext;
  return null;
}

/** Imports relativos do arquivo; o que não resolve (apagado, renomeado) entra pelo nome que o import usa. */
function importsDe(raiz, rel) {
  if (!ehJs(rel)) return [];
  let texto;
  try { texto = readFileSync(join(raiz, rel), 'utf8'); } catch { return []; }
  const achados = [];
  for (const m of texto.matchAll(IMPORT)) achados.push(resolverImport(raiz, rel, m[1]) || posix.normalize(posix.join(posix.dirname(rel), m[1])));
  return achados;
}

function fecho(raiz, inicio, memo) {
  const visto = new Set();
  const fila = [inicio];
  while (fila.length) {
    const f = fila.pop();
    if (visto.has(f)) continue;
    visto.add(f);
    if (!memo.has(f)) memo.set(f, importsDe(raiz, f));
    fila.push(...memo.get(f));
  }
  return visto;
}

/** Todos os arquivos do projeto (relativos), sem dependências, git nem pastas de execução. */
function listarArquivos(raiz) {
  const out = [];
  const ler = (dir, rel) => {
    let entradas;
    try { entradas = readdirSync(join(raiz, dir), { withFileTypes: true }); } catch { return; }
    for (const e of entradas) {
      if (PULAR.has(e.name)) continue;
      const r = rel ? `${rel}/${e.name}` : e.name;
      if (e.isDirectory()) ler(join(dir, e.name), r); else if (e.isFile()) out.push(r);
    }
  };
  ler('.', '');
  return out;
}

/** Caminhos que o texto cita: literais soltos e o que join/resolve/new URL juntam. Sem "../", sem ":" e sem expansão. */
function candidatos(texto) {
  const lista = new Set();
  const limpa = (s) => s.split('/').filter((p) => p && p !== '.' && p !== '..').join('/');
  const aceita = (s) => s.length > 1 && s.length < 200 && !/[:${}*\s]/.test(s) && !/^https?/i.test(s);
  for (const m of texto.matchAll(LITERAL)) { const c = limpa(m[2].replace(/\\/g, '/')); if (aceita(c)) lista.add(c); }
  for (const m of texto.matchAll(JUNTA)) {
    const partes = [...m[1].matchAll(LITERAL)].map((x) => x[2]);
    const c = limpa(partes.join('/'));
    if (partes.length > 1 && aceita(c)) lista.add(c);
  }
  return lista;
}

/** Arquivos do projeto que o caminho citado pode ser: o próprio, uma pasta, ou o nome com extensão em qualquer pasta. */
function acharCitados(c, indice) {
  const { arquivos, porNome, cache } = indice;
  if (cache.has(c)) return cache.get(c);
  const achados = [];
  if (c.includes('/')) {
    for (const f of arquivos) if (f === c || f.endsWith(`/${c}`) || f.startsWith(`${c}/`) || f.includes(`/${c}/`)) achados.push(f);
  } else if (/\.\w+$/.test(c)) achados.push(...(porNome.get(c) || []));
  cache.set(c, achados);
  return achados;
}

/** { 'tests/x.test.mjs': Set<arquivo relativo> } com tudo de que cada teste depende (inclui ele mesmo). */
export function mapaDeTestes(raiz) {
  const dir = join(raiz, 'tests');
  const testes = existsSync(dir) ? readdirSync(dir).filter((n) => n.endsWith('.test.mjs')).sort() : [];
  const arquivos = listarArquivos(raiz);
  const porNome = new Map();
  for (const f of arquivos) { const n = f.split('/').at(-1); porNome.set(n, [...(porNome.get(n) || []), f]); }
  const indice = { arquivos, porNome, cache: new Map() };
  const memo = new Map();
  const lido = new Map();
  const textoDe = (f) => { if (!lido.has(f)) { let t = ''; try { t = readFileSync(join(raiz, f), 'utf8'); } catch { /* sumiu */ } lido.set(f, t); } return lido.get(f); };
  const mapa = {};
  for (const nome of testes) {
    const rel = `tests/${nome}`;
    const deps = fecho(raiz, rel, memo);
    // O teste e os apoios de tests/ que ele importa citam arquivos por texto.
    const textos = [...deps].filter((f) => f.startsWith('tests/') && ehJs(f)).map(textoDe);
    for (const entrada of ENTRADAS) {
      if (textos.some((t) => t.includes(entrada.replace(/^plugin\/(hub\/)?/, ''))) && arquivoReal(raiz, entrada)) for (const f of fecho(raiz, entrada, memo)) deps.add(f);
    }
    for (const t of textos) {
      for (const c of candidatos(t)) {
        const achados = acharCitados(c, indice);
        if (!achados.length && (c.includes('/') || /\.\w+$/.test(c))) deps.add(c); // citado e sumido: apagado ou renomeado
        for (const f of achados) for (const d of fecho(raiz, f, memo)) deps.add(d);
      }
    }
    mapa[rel] = deps;
  }
  return mapa;
}

/** A raiz é o repositório do próprio Batuta (só ali os gatilhos da suíte dele valem por padrão). */
export const ehRepoDoBatuta = (raiz) => existsSync(join(raiz, 'plugin', 'hub', 'agy-hub.mjs'));

/**
 * { completo, arquivos, motivo, entendido }: o que rodar quando `mudados` mudou. completo: suíte inteira (arquivos = todos os testes).
 * entendido: o projeto tem `tests/*.test.mjs`, o único caso que o mapa conhece. Sem isso (Python, Go, testes em src/**),
 * `arquivos` vazio não quer dizer "nada a rodar": quem chama usa a suíte da story ou o verify completo.
 * opts.gatilhos: arquivos que pedem a suíte inteira; padrão GATILHOS_SUITE no repo do Batuta e nenhum nos outros projetos.
 */
export function testesAfetados(raiz, mudados, opts = {}) {
  const mud = new Set((mudados || []).map(norm));
  const mapa = mapaDeTestes(raiz);
  const todos = Object.keys(mapa);
  if (!todos.length) return { completo: false, entendido: false, arquivos: [], motivo: 'projeto sem tests/*.test.mjs: o mapa de afetados não se aplica' };
  const gatilhos = Array.isArray(opts.gatilhos) ? opts.gatilhos.map(norm) : ehRepoDoBatuta(raiz) ? GATILHOS_SUITE : [];
  const gatilho = gatilhos.find((g) => mud.has(g));
  if (gatilho) return { completo: true, entendido: true, arquivos: todos, motivo: `${gatilho} mudou: suíte completa` };
  const afeta = (t, f) => t === f || mapa[t].has(f);
  const arquivos = todos.filter((t) => [...mud].some((f) => afeta(t, f)));
  // Arquivo apagado ou renomeado que nenhum teste cita: não dá para provar que está fora de todos, roda tudo.
  const sumido = [...mud].find((f) => !arquivoReal(raiz, f) && !todos.some((t) => afeta(t, f)));
  if (sumido) return { completo: true, entendido: true, arquivos: todos, motivo: `${sumido} não existe mais e nenhum teste o cita: suíte completa` };
  if (arquivos.length / todos.length > LIMITE_AFETADOS) return { completo: true, entendido: true, arquivos: todos, motivo: `${arquivos.length} de ${todos.length} testes afetados (mais de 60%): suíte completa` };
  // Vazio só vale como "nada a rodar" no repo do Batuta (o mapa dele é completo); em projeto de outro dono, quem chama roda a suíte da story.
  if (!arquivos.length) return { completo: false, entendido: ehRepoDoBatuta(raiz), arquivos: [], motivo: 'sem testes afetados' };
  return { completo: false, entendido: true, arquivos, motivo: `${arquivos.length} de ${todos.length} testes afetados` };
}

/** Comando do verify por dev: o template `verify.isolado` (padrão `node tests/rodar.mjs {arquivos}` se o projeto tem esse executor, senão `node --test {arquivos}`) com os afetados. */
export function comandoDev(team, arquivos, pularLentos, raiz = null) {
  const lista = arquivos.map((a) => `"${String(a).replace(/"/g, '\\"')}"`).join(' ');
  // Padrão: o mesmo executor da suíte (TEMP isolado, OpenCode falso), quando o projeto tem tests/rodar.mjs.
  const runner = raiz && existsSync(join(raiz, 'tests', 'rodar.mjs')) ? 'node tests/rodar.mjs {arquivos}' : 'node --test {arquivos}';
  const template = team?.verify?.isolado || runner;
  const pula = pularLentos ? `--test-skip-pattern="${padraoLento()}" ` : '';
  return String(template).replaceAll('{arquivos}', `${pula}${lista}`);
}

const padraoLento = () => `\\[${MARCA_LENTO.trim().slice(1, -1)}\\]`;

/** Dev que não tocou plugin/estudio pode pular os testes marcados com MARCA_LENTO. */
export const pularLentosPara = (mudados) => !(mudados || []).some((f) => norm(f).startsWith('plugin/estudio/'));
