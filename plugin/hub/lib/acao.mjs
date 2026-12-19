// Ação curta e segura do agente, a partir de um evento do hub (passo ou texto), para o balão da fábrica.
// O título do passo é dado do agente (comando inteiro, saída de ferramenta, caminho absoluto). Daqui só sai o que está
// em vocabulário fechado (programa e subcomando conhecidos), o nome de um arquivo ou o host de uma página; o resto vira
// um texto genérico. Argumento de comando nunca sai.
import { mascarar } from './mascarar.mjs';
import { nomeDiretoDoPedido } from './nome-mcp.mjs';

const MAX = 48;
/** Textos sem alvo (a tela traduz por eles). */
export const GENERICAS = {
  editar: 'Editar arquivo', rodar: 'Rodar comando', ler: 'Ler arquivo', buscar: 'Buscar no projeto', web: 'Abrir página', pensar: 'Pensando', ferramenta: 'Usar ferramenta',
};
const VERBO = { editar: 'Editar', rodar: 'Rodar', ler: 'Ler', web: 'Abrir' };

const SEM_ACAO = /^(prompt|user_input|system_message|error_message)$/;
// A ordem importa: "todowrite" não é edição, "web_search" não é busca no projeto.
const TIPOS = [
  ['pensar', /^(planner_response|think|thinking|todo|skill|manage_task|memory)/],
  ['web', /^(web|fetch|navigate|read_url)|browser_|web_?(fetch|search)|search_web/],
  ['buscar', /grep|glob|search|find|list_?dir|^list$|^ls$/],
  ['editar', /edit|write|create|patch|replace|code_action|delete|^move/],
  ['ler', /read|view|^cat$/],
  ['rodar', /execute|bash|shell|command|terminal|^run/],
];
const tipoDe = (nome) => TIPOS.find(([, re]) => re.test(nome))?.[0] || null;

// Programas com subcomando, subcomandos e programas simples conhecidos. Fora da lista, o comando não é mostrado.
const palavras = (s) => new Set(s.split(/\s+/));
const COM_SUB = palavras('git npm pnpm yarn bun deno docker docker-compose cargo go dotnet pip pip3 uv poetry composer gh kubectl terraform vercel supabase prisma playwright gradle gradlew mvn');
const SUBS = palavras('add apply audit blame branch build check checkout ci clean clone commit compose config create diff dev down exec fetch fmt format generate get grep help i info init install lint list log logs ls ls-files merge migrate mod outdated pack pr ps publish pull push rebase remove reset restore rev-parse rm run show start stash status stop switch sync tag test tidy uninstall up update upgrade version vet view worktree');
const PROGRAMAS = palavras('node python python3 py ruby php perl java bash sh zsh pwsh powershell cmd ls dir cat head tail echo type grep rg find findstr sed awk sort wc mkdir cp mv rm touch tsc vitest jest mocha eslint prettier tsx ts-node vite next webpack rollup esbuild make cmake gcc clang rustc curl wget ssh scp tar zip unzip sqlite3 psql mysql redis-cli jq ffmpeg pytest ruff mypy black flake8 phpunit rspec bundle sleep tree which where chmod agy opencode claude npx bunx uvx');
const CMDLET = /^(Get|Set|Test|Select|New|Remove|Copy|Move|Start|Stop|Invoke|Write|Out|Measure|Where|ForEach|ConvertTo|ConvertFrom|Join|Resolve|Add|Clear)-[A-Z][A-Za-z]{2,20}$/;
const ANTES = /^(sudo|env|cross-env|time|call|\w+=.*|\$env:.*)$/is;
const conhecido = (p) => COM_SUB.has(p) || PROGRAMAS.has(p);

/** Pedaços da primeira linha, em trechos separados por && || ; | fora de aspas. Null se a aspa não fecha (heredoc, texto partido). */
function trechosDe(texto) {
  const trechos = [[]]; let pedaco = ''; let tem = false; let aspa = null;
  const fechar = () => { if (tem) trechos[trechos.length - 1].push(pedaco); pedaco = ''; tem = false; };
  for (const c of String(texto).trim().split(/\r?\n/)[0]) {
    if (aspa) { if (c === aspa) aspa = null; else pedaco += c; } else if (c === '"' || c === "'") { aspa = c; tem = true; }
    else if (/\s/.test(c)) fechar();
    else if (/[;|&]/.test(c)) { if (c === '&' && !pedaco && !trechos[trechos.length - 1].length) continue; fechar(); if (trechos[trechos.length - 1].length) trechos.push([]); }
    else { pedaco += c; tem = true; }
  }
  if (aspa) return null;
  fechar();
  return trechos.filter((t) => t.length);
}

/**
 * Programa e subcomando do primeiro trecho que age ("cd x && npm test -- a" → "npm test"), ou null. O subcomando é só a
 * palavra logo depois do programa, e só se estiver na lista: qualquer outra posição é argumento. Programa desconhecido
 * encerra: o que vem depois dele pode ser argumento dele.
 */
function comandoCurto(texto) {
  for (const toks of trechosDe(texto) || []) {
    while (toks.length && ANTES.test(toks[0])) toks.shift();
    if (!toks.length || /^(cd|pushd|set-location)$/i.test(toks[0])) continue;
    const nome = toks[0].split(/[\\/]/).pop().replace(/\.(exe|cmd|bat|ps1|sh)$/i, '');
    if (CMDLET.test(nome)) return nome;
    const p = nome.toLowerCase();
    if (!conhecido(p)) return null;
    const prox = (toks[1] || '');
    const sub = COM_SUB.has(p) ? SUBS.has(prox) : /^(npx|bunx|uvx)$/.test(p) && conhecido(prox);
    return sub ? `${p} ${prox}` : p;
  }
  return null;
}

const EXT = /\.(?:[cm]?[jt]sx?|json[lc5]?|css|scss|less|html?|mdx?|txt|csv|ya?ml|toml|ini|conf|env|lock|log|xml|svg|png|jpe?g|webp|gif|ico|pdf|pyi?|rs|go|java|kts?|rb|php|cs|cpp|cc|hpp|[ch]|swift|dart|lua|ex|exs|vue|svelte|astro|prisma|sql|graphql|proto|sh|bash|ps1|bat|cmd|dockerfile|gitignore)$/i;
const barras = (s) => String(s || '').replace(/\\/g, '/').replace(/^\/(?=[A-Za-z]:\/)/, '').replace(/\/+$/, '');
// Um caminho e mais nada: espaço, atribuição ou sinal de comando depois do nome podem ser argumento.
const limpo = (c) => (/^[\w@.()[\]+-][\w@.()[\]+/-]*$/.test(c) && EXT.test(c) ? c : null);

/** Arquivo do título, relativo à pasta do agente; fora dela, só o nome. Null quando o título não é só um caminho de extensão conhecida. */
function arquivoCurto(texto, raiz) {
  const t = barras(String(texto).trim().replace(/^(file|write|read|edit|create|update)\s+/i, '').replace(/^[`"'](.*)[`"']$/, '$1').replace(/^file:\/\/+/i, ''));
  const r = barras(raiz);
  if (r && t.toLowerCase().startsWith(`${r.toLowerCase()}/`)) return limpo(t.slice(r.length + 1));
  if (/\s/.test(t)) return null;
  const solto = /^([A-Za-z]:)?\//.test(t) || t.split('/').includes('..');
  return limpo(solto ? t.split('/').pop() : t);
}

function hostCurto(texto) {
  const m = /^\S*?\bhttps?:\/\/[^\s"'`<>)]+$/i.exec(texto.trim());
  try { const h = m ? new URL(m[0].slice(m[0].search(/https?:/i))).hostname : ''; return /^localhost$|\./.test(h) ? h : null; } catch { return null; }
}

/** Corta pelo começo, para o nome do arquivo sobreviver. */
const caber = (alvo, n) => (alvo.length <= n ? alvo : `…${alvo.slice(-(n - 1))}`);

function montar(tipo, alvo) {
  const seguro = alvo ? mascarar(alvo).trim() : '';
  if (!seguro || !VERBO[tipo]) return { tipo, texto: GENERICAS[tipo] };
  return { tipo, texto: `${VERBO[tipo]} ${caber(seguro, MAX - VERBO[tipo].length - 1)}` };
}
const usarFerramenta = () => ({ tipo: 'rodar', texto: GENERICAS.ferramenta });

// A TUI do agy não diz a ferramenta: só a primeira linha do resultado.
function deResultado(titulo) {
  if (/^command/i.test(titulo)) return montar('rodar');
  if (/^(showing lines|file path)/i.test(titulo)) return montar('ler');
  if (/^(created file|edited|the following changes)/i.test(titulo)) return montar('editar');
  return usarFerramenta();
}

/** @returns {{ tipo: 'editar'|'rodar'|'ler'|'buscar'|'web'|'pensar', texto: string } | null} texto com no máximo 48 caracteres */
export function acaoDoEvento(e, raiz = '') {
  if (e?.tipo === 'texto') return montar('pensar');
  if (e?.tipo !== 'passo') return null;
  const ferramenta = String(e.ferramenta || '').toLowerCase();
  if (SEM_ACAO.test(ferramenta)) return null;
  const titulo = mascarar(String(e.titulo || '')).trim();
  if (ferramenta === 'generic') return deResultado(titulo);
  if (!ferramenta) { // sem nome nenhum, não dá para saber se o título é comando, caminho ou saída: só passa o vocabulário fechado
    const cmd = comandoCurto(titulo);
    return cmd ? montar('rodar', cmd) : usarFerramenta();
  }
  // MCP e ferramenta sem categoria: o nome está no título; o nome direto do agy usa o nome da ferramenta.
  const direto = nomeDiretoDoPedido(e.ferramenta, e.titulo).nome;
  const nome = direto?.ferramenta?.toLowerCase() || (/^(other|call_mcp_tool)$/.test(ferramenta) ? titulo.toLowerCase().replace(/^mcp tool\s+/, '').split(/\s/)[0] : ferramenta);
  const tipo = tipoDe(nome);
  if (nome !== ferramenta) return tipo ? montar(tipo) : usarFerramenta();
  if (tipo === 'rodar') return montar('rodar', /^(bash|shell|powershell|run_command)$/i.test(titulo) ? null : comandoCurto(titulo));
  if (tipo === 'editar' || tipo === 'ler') return montar(tipo, arquivoCurto(titulo, raiz));
  if (tipo === 'web') return montar('web', hostCurto(titulo));
  return tipo ? montar(tipo) : usarFerramenta();
}

// Nomes que o Claude Code usa; "Resumo: …" é fala, não ferramenta.
const FERRAMENTAS = /^(Bash|BashOutput|PowerShell|Read|Edit|MultiEdit|Write|NotebookEdit|Grep|Glob|LS|WebFetch|WebSearch|Task|Agent|TodoWrite|Skill|SendMessage|ToolSearch|navigate|computer|find|\w+_\w+)$/;

/** Ação do orquestrador a partir da `atividade` do SSE ("Bash: npm test", "Edit: C:\…", ou o começo de uma fala). */
export function acaoDaAtividade(atividade, raiz = '') {
  if (!atividade) return null;
  const m = /^([A-Za-z_][\w-]{1,60}): (.*)$/s.exec(atividade);
  return m && FERRAMENTAS.test(m[1]) ? acaoDoEvento({ tipo: 'passo', ferramenta: m[1], titulo: m[2] }, raiz) : montar('pensar');
}
