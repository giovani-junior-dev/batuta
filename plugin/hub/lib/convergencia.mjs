import { git, voltarPara } from './git.mjs';
import { baseDoDiff } from './base-remota.mjs';

export function reprovacoesSeguidas(p) {
  let n = 0;
  let gapsMaisAntigos;
  for (const h of [...(p.historico || [])].reverse()) {
    if (p.refeito_em && h.estagio === 'build' && h.tentativa === p.refeito_em) break;
    if (h.estagio === 'build' || h.estagio === 'reproduzir') continue; // reprodução sem prova não é reprovação do que foi construído
    if (h.resultado === 'pass') continue;
    if (h.resultado === 'erro') break;
    if (h.resultado === 'fail' && !h.ambiente) {
      const gaps = Number.isFinite(h.gaps_n) ? h.gaps_n : 0;
      if (n && gaps > gapsMaisAntigos) break;
      n++;
      gapsMaisAntigos = gaps;
    }
  }
  return n;
}

export function alvoDoRefazer(p) {
  return [...(p.historico || [])].reverse().find((h) => h.estagio === 'review' && h.resultado === 'pass' && h.commit_revisado)?.commit_revisado || p.commit_inicial;
}

export function refazerIntegracao(wt, p, base) {
  const alvo = alvoDoRefazer(p);
  if (!alvo || !voltarPara(wt, alvo)) return { ok: false, motivo: `não foi possível voltar para ${alvo || 'o commit inicial'}` };
  const ref = baseDoDiff(wt, base);
  if (git(wt, ['merge', '--no-ff', '--no-edit', '-q', ref], { permitirFalha: true }) === null) {
    git(wt, ['merge', '--abort'], { permitirFalha: true });
    return { ok: false, motivo: `conflito ao juntar ${ref} no refazer` };
  }
  return { ok: true, alvo, base: ref };
}
