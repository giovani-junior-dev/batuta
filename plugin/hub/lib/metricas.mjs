// Métricas de confiança no time (a palestra "All Code Is Slop", de Lauren Tan: velocidade só vale se a qualidade
// não cai). Tudo sai do que já está gravado: pipeline.json de cada demanda e o histórico de git da base.
import { demandas } from './ausente.mjs';
import { git } from './git.mjs';

const horas = (a, b) => (a && b ? Math.max(0, (Date.parse(b) - Date.parse(a)) / 3600000) : null);
const mediana = (xs) => { const v = xs.filter((x) => x != null).sort((a, b) => a - b); if (!v.length) return null; const m = Math.floor(v.length / 2); return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2; };
const r1 = (x) => (x == null ? null : Math.round(x * 10) / 10);

/** Reversões na base nos últimos `dias`: commits "Revert ..." que citam a branch ou o slug de uma demanda. */
export function reversoes(repo, base, slugs, dias = 90) {
  const log = git(repo, ['log', base, `--since=${dias}.days`, '--pretty=%s'], { permitirFalha: true }) || '';
  const porSlug = {};
  for (const l of log.split('\n')) {
    if (!/^Revert\b/i.test(l)) continue;
    const s = slugs.find((x) => l.includes(`feat/${x}`) || l.includes(`(${x}`) || l.includes(` ${x} `));
    if (s) porSlug[s] = (porSlug[s] || 0) + 1;
  }
  return porSlug;
}

/** Resumo e uma linha por demanda. */
export function metricas(repo, team) {
  const ds = demandas(repo);
  const rev = reversoes(repo, team.pr_base, ds.map((d) => d.slug));
  const linhas = ds.map((d) => {
    const h = d.historico || [];
    const reprovacoes = h.filter((x) => x.resultado === 'fail' && x.estagio !== 'build').length;
    const fim = d.entrega?.quando || (d.estado === 'concluido' ? h[h.length - 1]?.fim : null);
    return {
      slug: d.slug, estado: d.estado, criado: d.criado || null, fim: fim || null,
      tentativas: d.tentativa_build || 1, reprovacoes, refeito: !!d.refeito_em,
      primeira: d.estado === 'concluido' && reprovacoes === 0 && (d.tentativa_build || 1) === 1,
      horas: r1(horas(d.criado, fim)), entregue: !!d.entrega, revertida: rev[d.slug] || 0,
    };
  }).sort((a, b) => String(b.criado).localeCompare(String(a.criado)));
  const concluidas = linhas.filter((l) => l.estado === 'concluido');
  const entregues = linhas.filter((l) => l.entregue);
  const revertidas = linhas.filter((l) => l.revertida > 0).length;
  return {
    resumo: {
      demandas: linhas.length, concluidas: concluidas.length, entregues: entregues.length,
      de_primeira: concluidas.length ? r1((concluidas.filter((l) => l.primeira).length / concluidas.length) * 100) : null,
      tentativas_media: concluidas.length ? r1(concluidas.reduce((s, l) => s + l.tentativas, 0) / concluidas.length) : null,
      horas_mediana: r1(mediana(concluidas.map((l) => l.horas))),
      revertidas, taxa_reversao: entregues.length ? r1((revertidas / entregues.length) * 100) : null,
    },
    demandas: linhas,
  };
}
