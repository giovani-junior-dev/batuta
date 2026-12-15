import { git, voltarPara } from './git.mjs';
import { baseDoDiff } from './base-remota.mjs';

export function reprovacoesSeguidas(p) {
  let n = 0;
  let gapsMaisAntigos;
  for (const h of [...(p.historico || [])].reverse()) {
    if (p.refeito_em && h.estagio === 'build' && h.tentativa === p.refeito_em) break;
    if (h.estagio === 'build' || h.estagio === 'reproduzir' || h.estagio === 'aceite') continue; // reprodução sem prova não é reprovação do que foi construído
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
  const h = [...(p.historico || [])];
  const revisado = h.reverse().findIndex((x) => x.estagio === 'review' && x.resultado === 'pass' && x.commit_revisado);
  // E5/T7: o aceite provado depois da última revisão aprovada é o piso: o "jogar fora" não perde os testes de aceite da story.
  const aceite = h.findIndex((x) => x.estagio === 'aceite' && x.resultado === 'pass');
  if (p.aceite?.commit && aceite !== -1 && (revisado === -1 || aceite < revisado)) return p.aceite.commit;
  return revisado === -1 ? p.commit_inicial : h[revisado].commit_revisado;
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
