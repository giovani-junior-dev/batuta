// Limite de escrita por papel (etapa 5, T1). A persona declara no frontmatter `escreve:` (globs que o papel pode alterar) e
// `nunca:` (globs negados), relativos à pasta de trabalho do agente. A política soma isso aos freios que já existem.
import { lstatSync, readFileSync, realpathSync } from 'node:fs';
import { posix } from 'node:path';
import { fileURLToPath } from 'node:url';

export const SECOES_IDENTIDADE = ['Profissão e finalidade', 'Artefato', 'Decide e veta', 'Limite', 'Régua', 'Passagem'];

const AGENTES = new URL('../../agy-plugin/agents/', import.meta.url);
const ORQUESTRADOR = new URL('../../agents/orquestrador.md', import.meta.url);
const arquivoDoPapel = (papel) => (papel === 'orquestrador' ? ORQUESTRADOR : /^[a-z][a-z0-9-]*$/.test(papel) ? new URL(`sdlc-${papel}.md`, AGENTES) : null);

const lista = (v) => v.split(',').map((x) => x.trim().replace(/^(["'])(.*)\1$/, '$2')).filter(Boolean);

/** `{ escreve, nunca }` do frontmatter (listas em linha: `escreve: [a/**, b]`); null sem as duas chaves. */
export function lerLimiteDoTexto(texto) {
  const fm = /^---\r?\n([\s\S]*?)\r?\n---/.exec(String(texto));
  if (!fm) return null;
  const campo = (k) => { const m = new RegExp(`^${k}:\\s*\\[(.*)\\]\\s*$`, 'm').exec(fm[1]); return m ? lista(m[1]) : null; };
  const escreve = campo('escreve');
  const nunca = campo('nunca');
  return escreve && nunca ? { escreve, nunca } : null;
}

const cache = new Map();
/** Limite da persona do papel, carregado uma vez. Papel sem persona ou sem os campos: null (só valem os freios antigos). */
export function limiteDoPapel(papel) {
  const k = String(papel || '');
  if (cache.has(k)) return cache.get(k);
  let r = null;
  try { const u = arquivoDoPapel(k); if (u) r = lerLimiteDoTexto(readFileSync(fileURLToPath(u), 'utf8')); } catch { r = null; }
  cache.set(k, r);
  return r;
}

const reGlob = new Map();
/** Glob simples: `**` atravessa pastas, `*` e `?` ficam dentro de um nome. Caminho relativo com `/`, sem diferença de caixa. */
export function casaGlob(glob, caminho, semCaixa = true) {
  const chave = semCaixa ? glob : `=${glob}`;
  let re = reGlob.get(chave);
  if (!re) {
    let s = '';
    const g = String(glob);
    for (let i = 0; i < g.length; i++) {
      const c = g[i];
      if (c === '*' && g[i + 1] === '*') {
        i++;
        if (g[i + 1] === '/') { i++; s += '(?:.*/)?'; } else s += '.*';
      } else if (c === '*') s += '[^/]*';
      else if (c === '?') s += '[^/]';
      else s += c.replace(/[.+^${}()|[\]\\]/g, '\\$&');
    }
    // `docs/**` casa a pasta `docs` e tudo dentro dela.
    s = s.replace(/\/\.\*$/, '(?:/.*)?');
    re = new RegExp(`^${s}$`, semCaixa ? 'i' : '');
    reGlob.set(chave, re);
  }
  return re.test(caminho);
}

/** O caminho tem segmento `..` (travessia)? */
export function temTravessia(caminho) {
  return /(^|[\\/])\.\.([\\/]|$)/.test(String(caminho ?? ''));
}

// Relativo com `/` e `..` resolvido, preservando a caixa do nome (a comparação do prefixo é sem caixa só no Windows).
function relativoPreservandoCaixa(p, raiz) {
  const n = (x) => posix.normalize(String(x).split('\\').join('/')).replace(/\/+$/, '');
  const a = n(p); const r = n(raiz);
  const ca = process.platform === 'win32' ? a.toLowerCase() : a;
  const cr = process.platform === 'win32' ? r.toLowerCase() : r;
  if (ca === cr) return '';
  return ca.startsWith(`${cr}/`) ? a.slice(r.length + 1) : null;
}

function nomeResultadoValido(rel) {
  if (!rel || rel.includes(':') || /[.\s]$/.test(rel)) return false;
  const nome = process.platform === 'win32' ? rel.toLowerCase() : rel;
  return nome === 'resultado.json';
}

/** O caminho é o `<runDir>/resultado.json` exato (nome e caixa conforme o SO; sem `:` nem ponto/espaço no fim)? */
export function ehNomeDoResultadoDoRun(caminho, runDir) {
  if (!caminho || !runDir) return false;
  const c = String(caminho);
  // Barra no fim não é o arquivo; fora do Windows contrabarra também não é separador aqui.
  if (/[\\/]$/.test(c)) return false;
  if (process.platform !== 'win32' && c.includes('\\')) return false;
  const rel = relativoPreservandoCaixa(c, runDir);
  return rel !== null && rel !== '' && nomeResultadoValido(rel);
}

/**
 * O caminho é exatamente `<runDir>/resultado.json` (direto, sem `..` e sem link simbólico que leve a outro lugar)?
 * Usado pela exceção do resultado do próprio run; na dúvida, nega.
 */
export function ehResultadoDoProprioRun(caminho, runDir, { travessia = false } = {}) {
  if (!caminho || !runDir || travessia) return false;
  const c = String(caminho); const r = String(runDir);
  if (temTravessia(c) || temTravessia(r)) return false;
  if (!ehNomeDoResultadoDoRun(c, r)) return false;
  // A pasta do run e o próprio arquivo não podem ser links simbólicos (nem apontar para fora do run).
  try { if (lstatSync(r).isSymbolicLink()) return false; } catch { /* pasta ainda não existe */ }
  try {
    const st = lstatSync(c);
    if (st.isSymbolicLink() || !st.isFile()) return false;
    const realRun = (() => { try { return realpathSync(r); } catch { return r; } })();
    const realAlvo = realpathSync(c);
    const rr = relativoPreservandoCaixa(realAlvo, realRun);
    if (rr === null || !nomeResultadoValido(rr)) return false;
  } catch { /* arquivo ainda não existe: será criado no lugar certo */ }
  return true;
}

/** Caminho de `p` relativo a `raiz` (com `/`, `..` resolvido); null quando `p` não está dentro de `raiz`. */
export function relativoNaRaiz(p, raiz) {
  const n = (x) => posix.normalize(String(x).split('\\').join('/')).replace(/\/+$/, '');
  const a = n(p);
  const r = n(raiz);
  if (a.toLowerCase() === r.toLowerCase()) return '';
  return a.toLowerCase().startsWith(`${r.toLowerCase()}/`) ? a.slice(r.length + 1) : null;
}

/** Arquivos gerados que quem constrói mexe sem que seja defeito: lockfiles, snapshots e saída de gerador. team.json → limites.gerados soma. */
export const GERADOS_PADRAO = ['package-lock.json', '**/package-lock.json', 'yarn.lock', '**/yarn.lock', 'pnpm-lock.yaml', '**/pnpm-lock.yaml', 'poetry.lock', '**/poetry.lock', 'Cargo.lock', '**/Cargo.lock', 'go.sum', '**/go.sum', 'Gemfile.lock', '**/Gemfile.lock', 'composer.lock', '**/composer.lock', '**/__snapshots__/**', '**/*.snap', '**/generated/**', '**/*.generated.*'];
/** Papéis que constroem e podem receber a exceção de arquivo gerado. */
export const PAPEIS_QUE_CONSTROEM = ['dev', 'qualidade'];
/** Nunca entram na exceção, mesmo que o dono liste: visão, estado do hub, pipeline e suíte de aceite. */
const SEMPRE_NEGADOS = ['VISION.md', '**/VISION.md', '.agy-sdlc/**', '**/.agy-sdlc/**', '**/pipeline.json', 'tests/aceite/**'];

/** Globs de arquivo gerado de um team.json: o padrão mais `limites.gerados` (só texto). */
export function geradosDe(team) {
  const extra = Array.isArray(team?.limites?.gerados) ? team.limites.gerados.filter((g) => typeof g === 'string' && g.trim()).map((g) => g.trim()) : [];
  return [...new Set([...GERADOS_PADRAO, ...extra])];
}

/**
 * Julga um caminho de escrita contra o limite do papel. `null` = dentro do limite (ou fora da pasta de trabalho, onde vale
 * só a área do papel); senão `{ motivo, rel }`.
 */
export function violaLimite(papel, caminho, cwd, extraEscreve = [], gerados = []) {
  const lim = limiteDoPapel(papel);
  if (!lim || !cwd) return null;
  const rel = relativoNaRaiz(caminho, cwd);
  if (rel === null || rel === '') return null;
  if (lim.nunca.some((g) => casaGlob(g, rel))) return { motivo: 'nunca', rel };
  const geradoLiberado = PAPEIS_QUE_CONSTROEM.includes(papel) && !SEMPRE_NEGADOS.some((g) => casaGlob(g, rel)) && gerados.some((g) => casaGlob(g, rel));
  if (![...lim.escreve, ...extraEscreve].some((g) => casaGlob(g, rel)) && !geradoLiberado) return { motivo: 'fora-do-escreve', rel };
  return null;
}
