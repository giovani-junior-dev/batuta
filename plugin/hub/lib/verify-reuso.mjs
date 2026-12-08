// Reaproveita o verify completo de um commit que já passou (build, aprovação, entrega): suíte inteira só para código novo.
import { git, head } from './git.mjs';
import { agora } from './util.mjs';
import { eventoVerify, rodarVerify } from './stages.mjs';

/** O HEAD do worktree é o commit que passou no verify completo e não há mudança solta (nem arquivo novo)? */
export function podeReaproveitar(wt, p) {
  const ok = p?.verify_ok;
  if (!ok?.commit) return false;
  try { return head(wt) === ok.commit && git(wt, ['status', '--porcelain']) === ''; } catch { return false; }
}

/**
 * Verify completo com reaproveitamento: mesmo commit e árvore limpa → { status: 'pass', reaproveitado: true, de }.
 * Senão roda `verify.cmd` inteiro e, passando, grava o novo `p.verify_ok` (quem chama persiste o pipeline).
 * `rotulo`: estágio do evento (aprovar | entrega | base).
 */
export function verifyComReuso({ repo, wt, p, team, log, rotulo }) {
  if (podeReaproveitar(wt, p)) {
    const v = { status: 'pass', reaproveitado: true, de: p.verify_ok.commit, duracao_s: 0, saida: `verify reaproveitado do commit ${p.verify_ok.commit.slice(0, 8)}` };
    eventoVerify(repo, p.slug, rotulo, v, { commit: v.de });
    return v;
  }
  // Árvore suja: o verify vê mais que o HEAD, então a árvore gravada não seria a que passou. Roda, mas não vira reaproveitável.
  let limpa = false;
  try { limpa = git(wt, ['status', '--porcelain']) === ''; } catch { /* sem status: não grava */ }
  const v = rodarVerify(wt, team.verify, log);
  let commit = null;
  try { commit = head(wt); } catch { /* sem commit legível: não grava verify_ok */ }
  eventoVerify(repo, p.slug, rotulo, v, { commit });
  if (v.status === 'pass' && commit && limpa) p.verify_ok = { commit, arvore: git(wt, ['rev-parse', 'HEAD^{tree}']), quando: agora(), duracao_s: v.duracao_s ?? 0, estagio: rotulo };
  return v;
}
