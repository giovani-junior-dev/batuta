// Operações git do hub. Só o hub mexe em git; os agy não commitam.
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';

// Arquivos que nunca entram em commit automático.
const NUNCA_COMMITAR = [/(^|\/)\.env(\..*)?$/i, /\.(pem|key|p12|pfx)$/i, /(^|\/)(credentials|secrets?)\.(json|ya?ml|txt)$/i, /(^|\/)id_(rsa|ed25519)/i, /(^|\/)node_modules\//, /(^|\/)\.agy-sdlc\/wt\//, /(^|\/)\.playwright-mcp\//, /(^|\/)\.agy-sdlc\/licoes\.json(\.|$)/i];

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
  for (let i = 0; i < partes.length; i++) {
    const xy = partes[i].slice(0, 2);
    todos.push(partes[i].slice(3));
    if (/[RC]/.test(xy)) i++; // pula o nome antigo
  }
  const barrados = todos.filter((f) => NUNCA_COMMITAR.some((r) => r.test(f.replace(/\\/g, '/'))));
  const ok = todos.filter((f) => !barrados.includes(f));
  return { ok, barrados };
}

/** Commit explícito dos arquivos mudados (nunca `add -A`). Devolve o hash ou null se nada mudou. */
export function commitar(wt, mensagem) {
  const { ok, barrados } = mudancas(wt);
  if (!ok.length) return { hash: null, arquivos: [], barrados };
  git(wt, ['add', '--', ...ok]);
  // Só fim de linha diferente (CRLF do checkout × LF da cópia) aparece no status mas some no add: nada a commitar.
  if (git(wt, ['diff', '--cached', '--quiet'], { permitirFalha: true }) !== null) return { hash: null, arquivos: [], barrados };
  git(wt, ['-c', 'user.name=agy-sdlc', '-c', 'user.email=agy-sdlc@local', 'commit', '-q', '-m', mensagem]);
  return { hash: head(wt), arquivos: ok, barrados };
}

/** Atualiza o worktree do dev com a integração (para a nova tentativa começar do que já foi integrado). */
export function sincronizar(wtDev, branchIntegracao) {
  const r = git(wtDev, ['merge', '--no-edit', '-q', branchIntegracao], { permitirFalha: true });
  if (r === null) { git(wtDev, ['merge', '--abort'], { permitirFalha: true }); return false; }
  return true;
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
