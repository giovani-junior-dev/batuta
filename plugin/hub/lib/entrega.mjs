// Entrega de uma demanda concluída: confere os gates e faz o merge da branch feat/<slug> na base.
// Com remote no GitHub (origin + gh): push, PR e merge da PR. Sem remote: merge local --no-ff.
// Quem pode disparar: o dono (--confirmado, depois de dizer sim no chat) ou o modo ausente com merge liberado.
import { execFileSync } from 'node:child_process';
import { existsSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { git } from './git.mjs';
import { PROTEGIDAS } from './ausente.mjs';
import { raizWorktrees } from './worktrees.mjs';

/** Gates: tudo o que precisa ser verdade antes do merge. Devolve a lista do que falhou (vazia = pode). */
export function gates(p, { base, ausente, confirmado, plano = false }) {
  const falhas = [];
  if (p.estado !== 'concluido') falhas.push(`demanda não está concluída (estado: ${p.estado})`);
  if (p.entrega) falhas.push(`já entregue em ${p.entrega.quando} (${p.entrega.via})`);
  const passou = (e) => p.historico.some((h) => h.estagio === e && h.resultado === 'pass');
  for (const e of p.estagios) if (!passou(e)) falhas.push(`estágio ${e} sem aprovação no histórico`);
  // Depois do último build, toda revisão tem de ter passado de novo (nada mudou depois de revisado).
  const ultimoBuild = p.historico.map((h) => h.estagio).lastIndexOf('build');
  if (p.estagios.includes('review') && !p.historico.slice(ultimoBuild + 1).some((h) => h.estagio === 'review' && h.resultado === 'pass')) falhas.push('não há revisão aprovada depois do último build');
  if (!confirmado && !ausente?.merge && !plano) falhas.push('sem autorização: SPEC não aprovada; o dono precisa confirmar (--confirmado) ou ligar o modo ausente com merge');
  if (PROTEGIDAS.includes(base) && !(confirmado || ausente?.permitir_main)) falhas.push(`a base é ${base}: merge automático nunca vai para main/master`);
  return falhas;
}

const gh = (args, cwd) => execFileSync('gh', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true }).trim();
function temGh() { try { execFileSync('gh', ['--version'], { stdio: 'ignore', windowsHide: true }); return true; } catch { return false; } }

/** Faz o merge. Devolve { via, pr?, commit }. Lança erro com motivo claro se não der. */
export function mergear(repo, p, base) {
  const remoto = git(repo, ['remote', 'get-url', 'origin'], { permitirFalha: true });
  if (remoto && /github\.com/i.test(remoto) && temGh()) {
    git(repo, ['push', '-q', '-u', 'origin', p.branch]);
    let pr = null;
    try { pr = JSON.parse(gh(['pr', 'view', p.branch, '--json', 'number,url,state'], repo)); } catch { pr = null; }
    if (!pr || pr.state !== 'OPEN') {
      const corpo = `Demanda ${p.slug} entregue pelo agy-sdlc.\n\nEstágios aprovados: ${p.estagios.join(' → ')}.\nAprovação do orquestrador: specs/${p.slug}/aprovacao.md.`;
      const url = gh(['pr', 'create', '--base', base, '--head', p.branch, '--title', `feat(${p.slug}): entrega do agy-sdlc`, '--body', corpo], repo);
      pr = { url, number: Number(url.split('/').pop()) };
    }
    const estado = JSON.parse(gh(['pr', 'view', String(pr.number), '--json', 'mergeable'], repo));
    if (estado.mergeable === 'CONFLICTING') throw new Error(`a PR ${pr.url} tem conflito com ${base}: precisa de correção antes do merge`);
    gh(['pr', 'merge', String(pr.number), '--merge'], repo);
    return { via: 'github', pr: pr.url, commit: null };
  }

  // Sem GitHub: merge local. Se a base está aberta em algum worktree, faz lá (precisa estar limpo);
  // senão usa um worktree temporário e remove no fim.
  const linhas = (git(repo, ['worktree', 'list', '--porcelain']) || '').split(/\r?\n/);
  let onde = null;
  for (let i = 0; i < linhas.length; i++) if (linhas[i] === `branch refs/heads/${base}`) onde = linhas.slice(0, i).reverse().find((l) => l.startsWith('worktree '))?.slice(9);
  let temporario = null;
  if (!onde) {
    temporario = join(raizWorktrees(repo), `_entrega-${p.slug}`);
    if (existsSync(temporario)) { git(repo, ['worktree', 'remove', '--force', temporario], { permitirFalha: true }); rmSync(temporario, { recursive: true, force: true }); }
    git(repo, ['worktree', 'add', '-q', temporario, base]);
    onde = temporario;
  } else if (git(onde, ['status', '--porcelain', '--untracked-files=no'])) {
    throw new Error(`a base ${base} está aberta em ${onde} com alterações não commitadas: não faço merge por cima`);
  }
  try {
    const r = git(onde, ['-c', 'user.name=agy-sdlc', '-c', 'user.email=agy-sdlc@local', 'merge', '--no-ff', '-q', '-m', `merge ${p.branch} (${p.slug}, agy-sdlc)`, p.branch], { permitirFalha: true });
    if (r === null) { git(onde, ['merge', '--abort'], { permitirFalha: true }); throw new Error(`conflito ao juntar ${p.branch} em ${base}`); }
    return { via: 'local', pr: null, commit: git(onde, ['rev-parse', 'HEAD']) };
  } finally {
    if (temporario) git(repo, ['worktree', 'remove', '--force', temporario], { permitirFalha: true });
  }
}

/**
 * Antes do merge: junta a base atualizada na integração e roda o verify de novo. Duas demandas que passaram
 * sozinhas podem quebrar juntas (cupom em item em promoção): só a integração com a base de agora mostra isso.
 * Devolve { status: 'em_dia'|'atualizado'|'conflito'|'falhou'|'timeout', conflitos?, saida? }.
 */
export function atualizarComBase(wt, base, verificar) {
  const temRemote = (git(wt, ['remote'], { permitirFalha: true }) || '').split('\n').includes('origin');
  if (temRemote) git(wt, ['fetch', '-q', 'origin', base], { permitirFalha: true });
  const ref = temRemote && git(wt, ['rev-parse', '--verify', '-q', `origin/${base}`], { permitirFalha: true }) ? `origin/${base}` : base;
  if (git(wt, ['merge-base', '--is-ancestor', ref, 'HEAD'], { permitirFalha: true }) !== null) return { status: 'em_dia' };
  const m = git(wt, ['-c', 'user.name=agy-sdlc', '-c', 'user.email=agy-sdlc@local', 'merge', '--no-edit', '-q', ref], { permitirFalha: true });
  if (m === null) {
    const conflitos = (git(wt, ['diff', '--name-only', '--diff-filter=U'], { permitirFalha: true }) || '').split('\n').filter(Boolean);
    git(wt, ['merge', '--abort'], { permitirFalha: true });
    return { status: 'conflito', conflitos };
  }
  const v = verificar(wt);
  if (v.status === 'fail') return { status: 'falhou', saida: v.saida };
  if (v.status === 'timeout') return { status: 'timeout', saida: v.saida };
  return { status: 'atualizado' };
}
