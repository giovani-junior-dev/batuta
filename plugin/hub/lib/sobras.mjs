// F19: o e2e deixa lixo solto na raiz da integração (vídeo .webm do Playwright, trace, screenshot e, às vezes, arquivo de um
// comando mal citado, como "=22.18" de `npm i x@>=22.18`). O hub detecta isso como "sobra" e, antes, só registrava; na fase
// seguinte o aceite bloqueava por árvore suja. Agora o hub MOVE (nunca apaga) o que é solto e não pertence a ninguém para a
// pasta do run: specs/<slug>/runs/<run>/sobras/<mesmo caminho relativo>.
import { copyFileSync, existsSync, lstatSync, mkdirSync, renameSync, unlinkSync } from 'node:fs';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { execFileSync } from 'node:child_process';

/** Arquivos não rastreados e não ignorados (caminhos relativos com /). Vazio se o git falhar. */
export function naoRastreados(wt) {
  try {
    const raw = execFileSync('git', ['ls-files', '--others', '--exclude-standard', '-z'], { cwd: wt, encoding: 'utf8', windowsHide: true });
    return raw.split('\0').filter(Boolean).map((f) => f.replace(/\\/g, '/'));
  } catch { return []; }
}

/** O que o Playwright e o e2e deixam: vídeo, trace, relatório e screenshot na raiz ou nas pastas padrão dele. */
const ARTEFATO_DE_E2E = [
  /^[^/]+\.(?:webm|mp4)$/i,
  /(^|\/)trace\.zip$/i,
  /^(?:test-results|playwright-report|\.playwright|screenshots?)\//i,
  /^[^/]+\.(?:png|jpe?g)$/i,
];
export const ehArtefatoDeE2e = (f) => ARTEFATO_DE_E2E.some((re) => re.test(String(f).replace(/\\/g, '/')));

/**
 * Lixo de comando: nome que começa por símbolo (`=22.18` de `npm i x@>=22.18`, `>`, `|`...). Nenhum arquivo de projeto nasce assim.
 * Código solto com nome normal (sobra.js) NÃO é movido: continua na integração e só é registrado, como antes.
 */
export const ehLixoDeComando = (f) => /^[^\p{L}\p{N}_.\-@$#~]/u.test(String(f).replace(/\\/g, '/').split('/').pop());
/** O que o hub move sozinho: artefato de e2e ou lixo de comando. */
export const ehSobraMovivel = (f) => ehArtefatoDeE2e(f) || ehLixoDeComando(f);

function livre(destino) {
  if (!existsSync(destino)) return destino;
  for (let i = 2; i < 1000; i++) { const d = `${destino}.${i}`; if (!existsSync(d)) return d; }
  return `${destino}.${Date.now()}`;
}

function mover(origem, destino) {
  mkdirSync(dirname(destino), { recursive: true });
  try { renameSync(origem, destino); } catch { copyFileSync(origem, destino); unlinkSync(origem); } // outro volume ou arquivo preso: copia e só então tira
}

/**
 * Move os arquivos soltos `arquivos` (relativos a `wt`) para `<runDir>/sobras/`, sem apagar nada. Só vale o que é arquivo comum,
 * não rastreado e dentro de `wt`; `ignorar` (sujosDoPreparo) e o `.git` ficam. Nunca lança: o que não deu para mover vai em `falhou`.
 * @returns {{ movidos: string[], falhou: string[], destino: string|null }}
 */
export function guardarSobras(wt, arquivos, runDir, { ignorar = null } = {}) {
  const soltos = new Set(naoRastreados(wt));
  const raiz = resolve(wt);
  const movidos = []; const falhou = [];
  for (const f of arquivos || []) {
    const rel = String(f).replace(/\\/g, '/');
    if (!soltos.has(rel) || (ignorar && ignorar(rel))) continue;
    const abs = resolve(raiz, rel);
    const dentro = relative(raiz, abs);
    if (!dentro || dentro.startsWith('..') || isAbsolute(dentro) || dentro.split(sep)[0] === '.git') continue;
    try {
      if (!lstatSync(abs).isFile()) continue;
      mover(abs, livre(join(runDir, 'sobras', ...rel.split('/'))));
      movidos.push(rel);
    } catch { falhou.push(rel); }
  }
  return { movidos, falhou, destino: movidos.length ? join(runDir, 'sobras') : null };
}

/**
 * F32: arquivo solto que o e2e CRIOU na raiz da integração (ex.: contraste.json do tester): não estava na lista de não rastreados
 * antes do e2e (`antes`), está agora (`depois`; o git já descarta o que o .gitignore cobre) e não é de nenhuma tarefa (`donos`).
 * Só a raiz: pasta do projeto ou arquivo em subpasta nunca é mexido por esta regra.
 */
export function criadosNaRaiz(antes, depois, donos = []) {
  const norm = (f) => String(f).replace(/\\/g, '/').replace(/^\.\//, '');
  const tinha = new Set((antes || []).map(norm));
  const deTarefa = new Set((donos || []).map(norm));
  return (depois || []).map(norm).filter((f) => !f.includes('/') && !tinha.has(f) && !deTarefa.has(f));
}

/** Arquivos que as tarefas dizem que são dos devs ("Arquivos seus (só estes): a, b" nos textos e `arquivos` dos itens do plano). */
export function arquivosDasTarefas(textosDeTarefa = [], itensDoPlano = []) {
  const doTexto = textosDeTarefa.flatMap((t) => [...String(t).matchAll(/Arquivos seus[^:\n]*:\s*([^\n]+)/gi)].flatMap((m) => m[1].split(/[,;]/)).map((s) => s.trim().replace(/[`'"]/g, '')).filter(Boolean));
  return [...doTexto, ...itensDoPlano.flatMap((i) => i?.arquivos || [])];
}

/** Artefatos de e2e soltos na integração (vídeo, trace, screenshot) vão para o run do tester. */
export function guardarArtefatosDeE2e(wt, runDir, { ignorar = null } = {}) {
  return guardarSobras(wt, naoRastreados(wt).filter(ehArtefatoDeE2e), runDir, { ignorar });
}
