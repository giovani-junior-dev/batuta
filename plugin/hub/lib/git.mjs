// Operações git do hub. Só o hub mexe em git; os agy não commitam.
import { execFileSync } from 'node:child_process';
import { existsSync, lstatSync } from 'node:fs';
import { join } from 'node:path';

// Arquivos que nunca entram em commit automático.
const NUNCA_COMMITAR = [/(^|\/)\.env(\..*)?$/i, /\.(pem|key|p12|pfx)$/i, /(^|\/)(credentials|secrets?)\.(json|ya?ml|txt)$/i, /(^|\/)id_(rsa|ed25519)/i, /(^|\/)node_modules\//, /(^|\/)\.agy-sdlc\/wt\//, /(^|\/)\.playwright-mcp\//, /(^|\/)\.agy-sdlc\/segredos\//, /(^|\/)\.agy-sdlc\/licoes\.json(\.|$)/i, /(^|\/)specs\/[^/]+\/sugestoes\.json(\.|$)/i, /(^|\/)specs\/[^/]+\/(revisao\.json|rubrica-revisao\.md)(\.|$)/i,/(^|\/)sobra-entrega-[^/]*\.patch$/i];

/** Arquivo que o hub nunca commita (segredo, dependência, sobra de ferramenta)? */
export const proibido = (f) => NUNCA_COMMITAR.some((r) => r.test(f.replace(/\\/g, '/')));

export function git(cwd, args, { permitirFalha = false } = {}) {
  try {
    return execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true }).trim();
  } catch (e) {
    if (permitirFalha) return null;
    const msg = (e.stderr || e.message || '').toString().trim();
    throw new Error(`git ${args.join(' ')}: ${msg}`);
  }
}

export const raizRepo = (cwd) => git(cwd, ['rev-parse', '--show-toplevel']);
export const branchAtual = (cwd) => git(cwd, ['branch', '--show-current']);
export const existeBranch = (cwd, b) => git(cwd, ['rev-parse', '--verify', '--quiet', `refs/heads/${b}`], { permitirFalha: true }) !== null;
export const head = (cwd) => git(cwd, ['rev-parse', 'HEAD']);

/** Cria (ou reaproveita) um worktree em `dir` na branch `branch`, a partir de `base` se a branch não existir. */
export function garantirWorktree(repo, dir, branch, base) {
  if (existsSync(dir)) return { dir, criado: false };
  if (existeBranch(repo, branch)) git(repo, ['worktree', 'add', dir, branch]);
  else git(repo, ['worktree', 'add', '-b', branch, dir, base]);
  return { dir, criado: true };
}

/** Lista de arquivos mudados (porcelain), já filtrando os proibidos. */
export function mudancas(wt) {
  // -z: sem aspas nem trim; entradas separadas por NUL. Renomeação traz o nome antigo na entrada seguinte.
  const raw = execFileSync('git', ['status', '--porcelain=v1', '-z', '-uall'], { cwd: wt, encoding: 'utf8', windowsHide: true });
  const partes = raw.split('\0').filter(Boolean);
  const todos = [];
  const antigos = [];
  for (let i = 0; i < partes.length; i++) {
    const xy = partes[i].slice(0, 2);
    todos.push(partes[i].slice(3));
    if (/[RC]/.test(xy)) { antigos.push(partes[i + 1]); i++; } // o nome antigo vem na entrada seguinte
  }
  const barrados = todos.filter(proibido);
  const ok = todos.filter((f) => !barrados.includes(f));
  return { ok, barrados, antigos };
}

/** Nomes com maiúscula diferente são o mesmo arquivo neste repo? (Windows e macOS) */
const semCaixa = (repo) => git(repo, ['config', '--bool', 'core.ignorecase'], { permitirFalha: true }) === 'true';
// Sem .mdx (vira código no build da documentação) e sem .svg (pode levar script): esses passam pela revisão.
const DOCUMENTO = /\.(?:md|txt|png|jpe?g|gif|webp|mmd|pdf)$/i;

/** O que o pipeline pode commitar depois da revisão: texto e imagem dentro de docs/ (o caminho é o que o git mostra). */
export function ehDocumento(repo) {
  const pasta = new RegExp('^docs/', semCaixa(repo) ? 'i' : '');
  return (f) => pasta.test(f) && DOCUMENTO.test(f);
}

/** Só o cronograma, que o hub gera (approve). */
export function ehCronograma(repo) {
  const re = new RegExp('^docs/cronograma\\.md$', semCaixa(repo) ? 'i' : '');
  return (f) => re.test(f);
}

/** Arquivos SPEC que o approve copia e o gate posterior à revisão reconhece. */
export function ehSpecAprovada(repo, slug) {
  const caixa = semCaixa(repo) ? 'i' : '';
  const re = new RegExp(`^specs/${slug}/(?:SPEC\\.md|orientacao\\.md|tarefas/[^/]+\\.md)$`, caixa);
  return (f) => re.test(f);
}

/** Arquivos que podem entrar no commit de approve. */
export function ehArquivoAprovacao(repo, slug) {
  const cronograma = ehCronograma(repo);
  const spec = ehSpecAprovada(repo, slug);
  return (f) => cronograma(f) || spec(f);
}

/**
 * O que os commits entre `de` e `ate` mudaram além de documento comum (modo 100644): misturado, desfeito depois, por
 * merge, renomeação, link, executável ou submódulo. diff-tree com opções explícitas: não depende da config do usuário.
 */
export function foraDeDocs(repo, de, ate, permitido = ehDocumento(repo)) {
  if (git(repo, ['--no-replace-objects', 'merge-base', '--is-ancestor', de, ate], { permitirFalha: true }) === null) return ['(o histórico não contém o commit revisado)'];
  let saida;
  try {
    const op = { cwd: repo, encoding: 'utf8', windowsHide: true, maxBuffer: 256 * 1024 * 1024 };
    const commits = execFileSync('git', ['--no-replace-objects', 'rev-list', `${de}..${ate}`], { ...op, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
    saida = execFileSync('git', ['--no-replace-objects', '-c', 'log.diffMerges=separate', '-c', 'diff.ignoreSubmodules=none', '-c', 'diff.relative=false', '-c', 'diff.orderFile=', 'diff-tree', '--stdin', '-m', '-r', '--root', '--raw', '--no-abbrev', '--no-renames', '--no-ext-diff', '--ignore-submodules=none', '--no-commit-id', '-z'], { ...op, windowsHide: true, input: commits, stdio: ['pipe', 'pipe', 'pipe'] });
  } catch { return ['(não consegui ler os commits)']; }
  const partes = saida.split('\0');
  const fora = new Set();
  for (let i = 0; i + 1 < partes.length; i += 2) {
    const modo = partes[i].split(' ')[1];
    const f = partes[i + 1];
    if (!permitido(f)) fora.add(f); else if (!['100644', '000000'].includes(modo)) fora.add(`${f} (modo ${modo})`);
  }
  return [...fora];
}

/** A integração está na branch da demanda? Devolve o motivo se não (senão o commit revisado não seria o da branch). */
export function foraDaBranch(wt, branch) {
  const atual = git(wt, ['symbolic-ref', '-q', '--short', 'HEAD'], { permitirFalha: true });
  return atual === branch ? null : `a pasta de integração (${wt}) está ${atual ? `na branch ${atual}` : 'com HEAD solto'}, e não em ${branch}: volte com git checkout ${branch}`;
}

/**
 * Commit explícito dos arquivos mudados (nunca `add -A`). Devolve o hash ou null se nada mudou.
 * `so`: função que diz o que pode entrar (depois da revisão, só documento); o resto volta em `fora`.
 * `permitidos`: função dos arquivos que a tarefa do dev lista; o resto não entra e volta em `alheios`. O commit feito é
 * conferido: se um hook do projeto pôs outra coisa nele, é desfeito (a mudança fica no disco) e o erro diz o quê.
 */
export function commitar(wt, mensagem, { so = null, permitidos = null, ignorar = null } = {}) {
  // `ignorar`: o que nunca entra e nem conta como alheio (o que o preparo do worktree sujou: worktrees.sujosDoPreparo).
  const m = mudancas(wt);
  const ignorado = (f) => !!ignorar && ignorar(f);
  const livres = m.ok.filter((f) => !ignorado(f)); const antigos = m.antigos.filter((f) => !ignorado(f)); const { barrados } = m;
  // `permitidos`: o que o dono da tarefa pode mexer; o resto não entra no commit e volta em `alheios`. Renomear arquivo
  // alheio (git mv) também conta: o nome antigo some do commit e aparece em `alheios`. O que o dev deixou no índice sai dele.
  const alheios = permitidos ? [...livres, ...antigos].filter((f) => !permitidos(f)) : [];
  if (alheios.length) git(wt, ['reset', '-q', '--', ...alheios], { permitirFalha: true });
  const todos = permitidos ? livres.filter((f) => !alheios.includes(f)) : livres;
  const comum = (f) => { try { const s = lstatSync(join(wt, f)); return s.isFile() && (process.platform === 'win32' || !(s.mode & 0o111)); } catch { return true; /* apagado */ } };
  // git mv entre arquivos permitidos: o nome antigo também entra, para a remoção ir no mesmo commit.
  const antigosOk = permitidos ? antigos.filter((f) => permitidos(f) && !todos.includes(f)) : [];
  const ok = [...(so ? todos.filter((f) => so(f) && comum(f)) : todos), ...antigosOk];
  const fora = todos.filter((f) => !ok.includes(f));
  if (!ok.length) return { hash: null, arquivos: [], barrados, fora, alheios };
  const aAdicionar = ok.filter((f) => !antigosOk.includes(f)); // o nome antigo já é remoção no índice: git add não o reconhece
  if (aAdicionar.length) git(wt, ['add', '--', ...aAdicionar]);
  const limite = so || permitidos || ignorar ? ['--', ...ok] : []; // com `so`, `permitidos` ou `ignorar`, nem o que já estava no índice entra
  // Só fim de linha diferente (CRLF do checkout × LF da cópia) aparece no status mas some no add: nada a commitar.
  if (git(wt, ['diff', '--cached', '--quiet', ...limite], { permitirFalha: true }) !== null) return { hash: null, arquivos: [], barrados, fora, alheios };
  const antes = so && head(wt);
  git(wt, ['-c', 'user.name=agy-sdlc', '-c', 'user.email=agy-sdlc@local', 'commit', '-q', '-m', mensagem, ...limite]);
  const intrusos = so ? foraDeDocs(wt, antes, 'HEAD', so) : [];
  if (intrusos.length) {
    if (git(wt, ['rev-list', '--count', `${antes}..HEAD`], { permitirFalha: true }) === '1') git(wt, ['reset', '--soft', '-q', antes], { permitirFalha: true });
    throw new Error(`o hook de commit do projeto (pre-commit) pôs no commit de documentação o que ninguém revisou: ${intrusos.slice(0, 5).join(', ')}. Ajuste o hook para não regravar esses arquivos neste commit e retome`);
  }
  return { hash: head(wt), arquivos: ok, barrados, fora, alheios };
}

/** Atualiza o worktree do dev com a integração (para a nova tentativa começar do que já foi integrado). */
export function sincronizar(wtDev, branchIntegracao) {
  const r = git(wtDev, ['merge', '--no-edit', '-q', branchIntegracao], { permitirFalha: true });
  if (r === null) { git(wtDev, ['merge', '--abort'], { permitirFalha: true }); return false; }
  return true;
}

/**
 * O dev não absorve a integração (conflito com o que outro dev já integrou): a pasta volta à integração atual para ele refazer a
 * parte dele em cima dela. Devolve { commit, wip } (o trabalho anterior, para consulta: o commit em que a pasta estava e, se havia
 * mudança rastreada não commitada, um commit solto com ela, de `git stash create`, sem arquivo novo) ou null se não deu.
 */
export function recomecarDaIntegracao(wtDev, branchIntegracao) {
  const commit = head(wtDev);
  const wip = (git(wtDev, ['stash', 'create'], { permitirFalha: true }) || '').trim() || null;
  if (git(wtDev, ['reset', '--hard', '-q', branchIntegracao], { permitirFalha: true }) === null) return null;
  return { commit, wip };
}

/** Merge da branch do dev na integração. Em conflito, aborta e devolve os arquivos. */
export function integrar(wtIntegracao, branchDev, mensagem) {
  const r = git(wtIntegracao, ['-c', 'user.name=agy-sdlc', '-c', 'user.email=agy-sdlc@local', 'merge', '--no-ff', '-q', '-m', mensagem, branchDev], { permitirFalha: true });
  if (r !== null) return { ok: true };
  const conflitos = (git(wtIntegracao, ['diff', '--name-only', '--diff-filter=U'], { permitirFalha: true }) || '').split('\n').filter(Boolean);
  git(wtIntegracao, ['merge', '--abort'], { permitirFalha: true });
  return { ok: false, conflitos };
}

export function diffStat(wt, base) {
  return git(wt, ['diff', '--stat', `${base}...HEAD`], { permitirFalha: true }) || '';
}

// Comentário de adiamento ("faço depois"): o agente estima mal o próprio tempo, deixa um TODO e o problema fica,
// e o próximo agente copia o padrão. Só linhas novas de código (não markdown) e só em comentário.
const ADIAMENTO = /(?:\/\/|#|\/\*|\*|<!--|--|;)\s*.*\b(TODO|FIXME|XXX|HACK)\b/;
const SEM_CODIGO = /\.(md|mdx|txt|rst|adoc)$|(^|\/)(docs|specs|intent)\//i;

/** Linhas adicionadas desde `base` com comentário de adiamento: [{ arquivo, linha, texto }]. */
export function adiamentos(wt, base) {
  const diff = git(wt, ['diff', '-U0', '--no-color', '--no-ext-diff', `${base}...HEAD`], { permitirFalha: true }) || '';
  const achados = [];
  let arquivo = null; let linha = 0;
  for (const l of diff.split('\n')) {
    if (l.startsWith('+++ ')) { arquivo = l.slice(4).replace(/^b\//, ''); continue; }
    const h = l.match(/^@@ -\d+(?:,\d+)? \+(\d+)/);
    if (h) { linha = Number(h[1]); continue; }
    if (l.startsWith('+') && !l.startsWith('+++')) {
      if (arquivo && arquivo !== '/dev/null' && !SEM_CODIGO.test(arquivo) && ADIAMENTO.test(l)) achados.push({ arquivo, linha, texto: l.slice(1).trim().slice(0, 160) });
      linha++;
    }
  }
  return achados;
}

/** Volta o worktree ao commit dado (descartar uma abordagem que não deu certo). Ignorados (node_modules, .env) ficam. */
export function voltarPara(wt, commit) {
  return git(wt, ['reset', '--hard', '-q', commit], { permitirFalha: true }) !== null
    && git(wt, ['clean', '-fdq'], { permitirFalha: true }) !== null;
}
