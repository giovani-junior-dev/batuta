// F6, volta seletiva: depois de uma correção, a esteira repete só os estágios que a correção pode ter mudado.
// Regra de segurança: pular um estágio exige PROVA de que a correção não o afeta (aprovação gravada, commit ancestral do
// de hoje, diff legível que não toca o que o estágio cobria). Faltou prova, errou o git, ficou em dúvida: repete.
// A lógica fica aqui; pipeline.mjs só chama.
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { head } from './git.mjs';
import { itensDaFase } from './fases.mjs';
import { raizWorktrees } from './worktrees.mjs';
import { agora } from './util.mjs';

// Padrão de pasta de teste. Só vale para fonte (SRC_TESTE) e nunca para config/dado (SEMPRE_CODIGO): na dúvida é código.
export const TESTE_GLOBS = ['tests/**', 'test/**', '**/__tests__/**'];

// Fonte que roda como teste. JSON, SQL, snapshot, fixture de dados e afins dentro de tests/ podem alimentar o app.
const SRC_TESTE = /\.(?:m?[jt]sx?|cjs|cts|py|go|rb|rs|java|kt|php|cs)$/i;
// Mesmo dentro de pasta de teste, isto muda o que o app faz ou como sobe.
const SEMPRE_CODIGO = [
  /(?:^|\/)package\.json$/i, /(?:^|\/)(?:package-lock\.json|npm-shrinkwrap\.json|yarn\.lock|pnpm-lock\.yaml|bun\.lockb?|Cargo\.lock|poetry\.lock|uv\.lock|Gemfile\.lock|composer\.lock|go\.sum|go\.mod)$/i,
  /(?:^|\/)\.env(?:\.[^/]*)?$/i, /(?:^|\/)[^/]*\.config\.[^/]*$/i, /\.sql$/i, /(?:^|\/)Dockerfile[^/]*$/i, /(?:^|\/)docker-compose[^/]*$/i,
];

/** Estágios que a volta seletiva pode pular (review nunca; aprovar é o gate). */
export const PULAVEIS = ['e2e', 'document'];

// Extensões que o pipeline aceita em docs/ depois da revisão (git.mjs ehDocumento): o resto de docs/ pode ser código.
const DOCUMENTO = /\.(?:md|txt|png|jpe?g|gif|webp|mmd|pdf)$/i;

function globParaRegex(glob) {
  let re = '';
  const g = String(glob);
  for (let i = 0; i < g.length; i++) {
    const c = g[i];
    if (c === '*') {
      if (g[i + 1] === '*') { i++; if (g[i + 1] === '/') { i++; re += '(?:.*/)?'; } else re += '.*'; } else re += '[^/]*';
    } else if (c === '?') re += '[^/]';
    else re += c.replace(/[.+^${}()|[\]\\]/g, '\\$&');
  }
  return new RegExp(`^${re}$`);
}

/** Caminho normal de arquivo do git ("a/b.mjs")? Absoluto, com `..` ou barra invertida não é: conta como código. */
const caminhoLimpo = (f) => !!f && !f.startsWith('/') && !f.includes('\\') && !f.split('/').some((s) => s === '..' || s === '');

/**
 * O arquivo é código do app? Falso só para teste (`tests/**`, `team.teste_globs`) e texto/imagem de `docs/`.
 * Na dúvida (caminho estranho, docs/ com script, marca de modo) é código.
 */
export function codigoDoApp(arquivo, team = {}) {
  const f = String(arquivo ?? '').replace(/^\.\//, '');
  if (!caminhoLimpo(f) || f.startsWith('(')) return true; // "(modo N) caminho" é marca de link/submódulo, nunca teste
  if (f.startsWith('docs/') && DOCUMENTO.test(f)) return false;
  if (SEMPRE_CODIGO.some((re) => re.test(f))) return true;
  const custom = Array.isArray(team?.teste_globs) && team.teste_globs.length && JSON.stringify(team.teste_globs) !== JSON.stringify(TESTE_GLOBS);
  if (custom) return !team.teste_globs.some((g) => typeof g === 'string' && globParaRegex(g).test(f)); // lista do dono: vale como está
  if (!SRC_TESTE.test(f)) return true;
  return !TESTE_GLOBS.some((g) => globParaRegex(g).test(f));
}

const emPastaDeTeste = (f) => TESTE_GLOBS.some((g) => globParaRegex(g).test(f));

/** Algum arquivo versionado fora das pastas de teste cita o nome deste (import, require, caminho)? Erro do git = sim. */
export function importadoFora(wt, arquivo) {
  const nome = String(arquivo).split('/').pop();
  const semExt = nome.replace(/\.[^.]+$/, '');
  try {
    const saida = execFileSync('git', ['--no-replace-objects', 'grep', '-l', '-F', '-I', '-e', nome, ...(semExt && semExt !== nome ? ['-e', semExt] : []), 'HEAD', '--', '.', ':(exclude)tests', ':(exclude)test', ':(exclude,glob)**/__tests__/**', ':(exclude,glob)**/*.test.*', ':(exclude,glob)**/*.spec.*'], { cwd: wt, encoding: 'utf8', windowsHide: true, maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] });
    return saida.split(String.fromCharCode(10)).some((l) => l.trim() && l.replace(/^HEAD:/, '') !== arquivo);
  } catch (e) { return e.status === 1 ? false : true; } // status 1 = nenhuma ocorrência; outro erro, na dúvida, sim
}

/** Função "este caminho é código?" para um worktree: a regra por caminho + arquivo de pasta de teste que código de fora usa. */
export function ehCodigoEm(wt, team) {
  return (f) => codigoDoApp(f, team) || (emPastaDeTeste(String(f)) && wt && importadoFora(wt, f));
}

/** O arquivo é de docs/? (sem distinguir caixa: em disco que ignora caixa, Docs/ é docs/) */
export const tocaDocs = (arquivo) => /^docs\//i.test(String(arquivo ?? '').replace(/^\.\//, ''));

const HASH = /^[0-9a-f]{7,64}$/i;

/**
 * Arquivos que mudaram entre o commit `de` e `ate` (padrão HEAD), sem renomeação (renomear = apagar o velho + criar o
 * novo: os dois caminhos entram). Link simbólico e submódulo entram também como `(modo N) caminho`, que nunca é teste nem doc.
 * `null` quando não dá para provar: `de` inválido ou fora do histórico, não é ancestral de `ate`, git falhou.
 */
export function deltaDesde(wt, de, ate = 'HEAD') {
  if (!HASH.test(String(de || '')) || !/^[\w./@^~]+$/.test(String(ate)) || String(ate).startsWith('-')) return null;
  const op = { cwd: wt, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] };
  try {
    execFileSync('git', ['--no-replace-objects', 'merge-base', '--is-ancestor', de, ate], { ...op, windowsHide: true });
    const saida = execFileSync('git', ['--no-replace-objects', '-c', 'diff.ignoreSubmodules=none', '-c', 'diff.relative=false', 'diff', '--raw', '-z', '--no-renames', '--no-ext-diff', '--no-textconv', '--ignore-submodules=none', '--no-abbrev', de, ate, '--'], { ...op, windowsHide: true });
    const partes = saida.split('\0');
    const arquivos = new Set();
    for (let i = 0; i + 1 < partes.length; i += 2) {
      const [antigo, novo] = partes[i].replace(/^:/, '').split(' ');
      const f = partes[i + 1];
      arquivos.add(f);
      for (const modo of [antigo, novo]) if (modo === '120000' || modo === '160000') arquivos.add(`(modo ${modo}) ${f}`);
    }
    return [...arquivos];
  } catch { return null; }
}

/** Itens do plano da fase que só o e2e fecha (A de tela e V `e2e`) e ainda estão abertos: pular o e2e deixaria a caixa sem dono. */
export function e2eEmAberto(plano, fase) {
  if (!plano) return false;
  return itensDaFase(plano, fase).some((i) => i.por === 'e2e' && ['aceite', 'validacao'].includes(i.tipo) && !(i.status === '[x]' && i.evid?.some((e) => e.texto)));
}

const deltaDoEstagio = (delta, estagio) => (Array.isArray(delta) ? delta : delta?.[estagio]);

/**
 * Próximo estágio depois de `apos` (padrão o estágio atual).
 * `origem`: estágio de onde veio a reprovação que voltou ao build (sem ela não é volta: segue a lista).
 * `delta`: arquivos alterados desde a aprovação de cada estágio, `{ e2e: [...], document: [...] }` (ou uma lista só, para todos).
 *   Sem lista (null/ausente) para o estágio = sem prova = repete.
 * `lista`: ordem dos estágios (padrão `p.estagios`; a fase que não é a última tira o document).
 * Devolve 'build' | 'review' | 'e2e' | 'document' | 'aprovar', ou null no fim da lista.
 */
export function proximoEstagio(p, { origem, delta, apos = p.estagio, lista, team = {}, e2eAberto = false, ehCodigo = (f) => codigoDoApp(f, team) } = {}) {
  const l = lista || p.estagios || [];
  const i = l.indexOf(apos);
  const seguintes = i < 0 ? [] : l.slice(i + 1);
  // Depois do build vem sempre o review (só a checklist + delta); o gate e o fim da lista não pulam nada.
  if (!origem || apos === 'build' || apos === 'aprovar') return seguintes[0] || null;
  for (const s of seguintes) {
    if (s === 'e2e' && podePularE2e(p, { origem, delta: deltaDoEstagio(delta, 'e2e'), ehCodigo, e2eAberto })) continue;
    if (s === 'document' && podePularDocument(p, { delta: deltaDoEstagio(delta, 'document'), ehCodigo })) continue;
    return s;
  }
  return null;
}

function podePularE2e(p, { origem, delta, ehCodigo, e2eAberto }) {
  if (origem === 'e2e') return false; // o e2e reprovou: repete (em modo delta)
  if (!p.aprovados?.e2e || !Array.isArray(delta) || e2eAberto) return false;
  return !delta.some(ehCodigo);
}

// O document descreve docs/ e o que mudou no app: só pula se nada disso mudou desde que ele foi aprovado.
function podePularDocument(p, { delta, ehCodigo }) {
  if (!p.aprovados?.document || !Array.isArray(delta)) return false;
  return !delta.some((f) => tocaDocs(f) || ehCodigo(f));
}

export const integracaoDe = (repo, p, team) => join(raizWorktrees(repo, team), p.slug, 'integracao');

/** HEAD da integração, ou null (sem worktree, sem git). */
function headDaIntegracao(repo, p, team) {
  try { const wt = integracaoDe(repo, p, team); return existsSync(wt) ? head(wt) : null; } catch { return null; }
}

/**
 * Registro do resultado de um estágio no pipeline (aprovados, critérios do e2e, marca de pulados). Chamada por `transicionar`.
 * - `pass` de review/e2e/document grava o commit aprovado em `p.aprovados`; `fail` de e2e/document apaga a aprovação dele
 *   (a última palavra do estágio foi a reprovação: nunca vale como prova).
 * - e2e: `fail` guarda os critérios que falharam (para o modo delta); `pass` apaga.
 * - rodar um estágio invalida a marca "pulado" dele; o `pass` do aprovar encerra a volta.
 */
export function registrarResultado(repo, p, team, estagio, r) {
  if (p.pulados) { delete p.pulados[estagio]; if (!Object.keys(p.pulados).length) delete p.pulados; }
  if (r.resultado === 'pass' && ['review', 'e2e', 'document'].includes(estagio)) {
    // O commit que o estágio olhou (review: commit_revisado; e2e: lido ao começar; document: o do próprio commit de docs).
    // Só estágio que não informa (legado) cai no HEAD de agora.
    const commit = (estagio === 'review' ? r.commit_revisado : r.commit) || headDaIntegracao(repo, p, team);
    if (commit) p.aprovados = { ...(p.aprovados || {}), [estagio]: commit };
    else if (p.aprovados) delete p.aprovados[estagio];
  } else if (r.resultado === 'fail' && PULAVEIS.includes(estagio) && p.aprovados) {
    delete p.aprovados[estagio];
  }
  if (estagio === 'e2e') {
    if (r.resultado === 'pass') { delete p.ultimos_criterios_falhos; delete p.ultimos_criterios_ok; }
    else if (r.resultado === 'fail' && !r.so_ambiente && Array.isArray(r.criterios_falhos) && r.criterios_falhos.length) {
      p.ultimos_criterios_falhos = r.criterios_falhos.map(String);
      p.ultimos_criterios_ok = Array.isArray(r.criterios_ok) ? r.criterios_ok.map(String) : [];
    }
  }
  if (estagio === 'aprovar' && r.resultado === 'pass') { delete p.origem_volta; delete p.ultimos_criterios_falhos; delete p.ultimos_criterios_ok; }
}

/** A reprovação devolveu a demanda ao build: guarda de onde veio e descarta as marcas "pulado" da rodada anterior. */
export function marcarVolta(p, estagio) {
  p.origem_volta = estagio;
  delete p.pulados;
}

/** Fase nova: aprovações, marcas e critérios eram da fase que fechou. */
export function limparVolta(p) {
  for (const k of ['aprovados', 'pulados', 'origem_volta', 'ultimos_criterios_falhos', 'ultimos_criterios_ok']) delete p[k];
}

/**
 * Decide o estágio que segue `apos` na volta e registra o que foi pulado em `p.pulados[estagio] = { commit, ate, em }`.
 * `commitRevisado`: o commit que o review olhou; se não for o HEAD da integração, o delta não vale (sem prova, repete).
 * Devolve o próximo (null = fim da lista).
 */
export function seguirNaVolta(repo, p, team, { apos, lista, plano = null, fase = null, commitRevisado = null }) {
  const wt = integracaoDe(repo, p, team);
  const ate = headDaIntegracao(repo, p, team);
  const delta = {};
  if (ate && (!commitRevisado || commitRevisado === ate)) for (const s of PULAVEIS) if (p.aprovados?.[s]) delta[s] = deltaDesde(wt, p.aprovados[s], ate);
  const prox = proximoEstagio(p, { origem: p.origem_volta, apos, lista, delta, team, e2eAberto: e2eEmAberto(plano, fase), ehCodigo: ehCodigoEm(wt, team) });
  const i = lista.indexOf(apos);
  const fim = prox ? lista.indexOf(prox) : lista.length;
  for (const s of lista.slice(i + 1, fim)) {
    if (!PULAVEIS.includes(s)) continue;
    p.pulados = { ...(p.pulados || {}), [s]: { commit: p.aprovados[s], ate, em: agora() } };
  }
  return prox;
}

/**
 * Gate do approve: todo estágio pulado tem de ter aprovação gravada, ligada a um commit que é ancestral do HEAD da
 * integração, e o diff desde esse commit não pode tocar o que o estágio cobria. Devolve `[{ estagio, motivo }]` (vazio = pode).
 */
export function conferirPulados(wt, p, team) {
  const problemas = [];
  for (const [estagio, marca] of Object.entries(p.pulados || {})) {
    const aprovado = p.aprovados?.[estagio];
    if (!aprovado) { problemas.push({ estagio, motivo: `${estagio} pulado sem aprovação gravada` }); continue; }
    if (marca?.commit && marca.commit !== aprovado) { problemas.push({ estagio, motivo: `${estagio} pulado com a aprovação de ${String(marca.commit).slice(0, 8)}, mas a gravada é ${aprovado.slice(0, 8)}` }); continue; }
    const delta = deltaDesde(wt, aprovado, 'HEAD');
    if (!delta) { problemas.push({ estagio, motivo: `${estagio} pulado: o commit aprovado ${aprovado.slice(0, 8)} não é ancestral do HEAD ou o diff não pôde ser lido` }); continue; }
    const ehCodigo = ehCodigoEm(wt, team);
    const toca = delta.filter((f) => (estagio === 'e2e' ? ehCodigo(f) : tocaDocs(f) || ehCodigo(f)));
    if (toca.length) problemas.push({ estagio, motivo: `${estagio} pulado, mas desde ${aprovado.slice(0, 8)} mudou ${toca.slice(0, 5).join(', ')}${toca.length > 5 ? ` e mais ${toca.length - 5}` : ''}` });
  }
  return problemas;
}
