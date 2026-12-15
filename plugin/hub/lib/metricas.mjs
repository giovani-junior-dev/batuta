// Métricas de confiança no time (a palestra "All Code Is Slop", de Lauren Tan: velocidade só vale se a qualidade
// não cai). Tudo sai do que já está gravado: pipeline.json de cada demanda e o histórico de git da base.
import { demandas } from './ausente.mjs';
import { git } from './git.mjs';
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { lerJsonl } from './util.mjs';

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

/** Motores do último estágio do tipo que passou ("agy", "agy+opencode"), ou null (demanda de versão anterior). */
const motoresDe = (h, estagio) => h.filter((x) => x.estagio === estagio && x.resultado === 'pass').pop()?.motores?.join('+') || null;

/** Corte por motor: aprovação de primeira, tentativas e reversões de quem construiu ou revisou nele. */
function corte(linhas, campo) {
  const grupos = new Map();
  for (const l of linhas.filter((x) => x[campo])) grupos.set(l[campo], [...(grupos.get(l[campo]) || []), l]);
  return Object.fromEntries([...grupos].sort().map(([motor, ls]) => {
    const fim = ls.filter((l) => l.estado === 'concluido');
    return [motor, {
      demandas: ls.length, concluidas: fim.length,
      de_primeira: fim.length ? r1((fim.filter((l) => l.primeira).length / fim.length) * 100) : null,
      tentativas_media: fim.length ? r1(fim.reduce((s, l) => s + l.tentativas, 0) / fim.length) : null,
      revertidas: ls.filter((l) => l.revertida > 0).length,
    }];
  }));
}

/** Entregas por motor e via registradas nos eventos dos runs (até quatro níveis abaixo de runs/). */
export function entregasPorVia(repo, slugs) {
  const porMotor = {};
  const vias = ['canal', 'resposta', 'arquivo'];
  const ler = (dir, nivel) => {
    let entradas;
    try { entradas = readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const entrada of entradas) {
      const caminho = join(dir, entrada.name);
      if (entrada.isFile() && entrada.name === 'eventos.jsonl') {
        for (const e of lerJsonl(caminho)) {
          if (e.tipo !== 'entrega' || !vias.includes(e.via) || typeof e.motor !== 'string' || !e.motor) continue;
          porMotor[e.motor] ||= { canal: 0, resposta: 0, arquivo: 0 };
          porMotor[e.motor][e.via]++;
        }
      } else if (entrada.isDirectory() && nivel < 4) ler(caminho, nivel + 1);
    }
  };
  for (const slug of slugs || []) {
    const runs = join(repo, 'specs', slug, 'runs');
    if (existsSync(runs)) ler(runs, 0);
  }
  return porMotor;
}

/** Tempo de verify por estágio (eventos `verify` de .agy-sdlc/eventos.jsonl): n, reaproveitados, soma e média em segundos. */
export function verifyPorEstagio(repo) {
  const out = Object.fromEntries(['build', 'aprovar', 'entrega', 'base'].map((e) => [e, { n: 0, reaproveitados: 0, total_s: 0, media_s: 0 }]));
  for (const e of lerJsonl(join(repo, '.agy-sdlc', 'eventos.jsonl'))) {
    const o = e.tipo === 'verify' ? out[e.estagio] : null;
    if (!o) continue;
    o.n++;
    if (e.reaproveitado) o.reaproveitados++;
    o.total_s = r1(o.total_s + (Number(e.duracao_s) || 0));
  }
  for (const o of Object.values(out)) o.media_s = o.n ? r1(o.total_s / o.n) : 0;
  return out;
}

/** Resumo e uma linha por demanda. */
export function metricas(repo, team) {
  const ds = demandas(repo);
  const rev = reversoes(repo, team.pr_base, ds.map((d) => d.slug));
  const linhas = ds.map((d) => {
    const h = d.historico || [];
    const reprovacoes = h.filter((x) => x.resultado === 'fail' && x.estagio !== 'build' && x.estagio !== 'reproduzir' && x.estagio !== 'aceite').length;
    const fim = d.entrega?.quando || (d.estado === 'concluido' ? h[h.length - 1]?.fim : null);
    return {
      slug: d.slug, estado: d.estado, criado: d.criado || null, fim: fim || null,
      tentativas: d.tentativa_build || 1, reprovacoes, refeito: !!d.refeito_em,
      primeira: d.estado === 'concluido' && reprovacoes === 0 && (d.tentativa_build || 1) === 1,
      horas: r1(horas(d.criado, fim)), entregue: !!d.entrega, revertida: rev[d.slug] || 0,
      motor_dev: motoresDe(h, 'build'), motor_reviewer: motoresDe(h, 'review'),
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
    por_motor: { dev: corte(linhas, 'motor_dev'), reviewer: corte(linhas, 'motor_reviewer') },
    verify_por_estagio: verifyPorEstagio(repo),
    demandas: linhas,
    entregas_por_via: entregasPorVia(repo, ds.map((d) => d.slug)),
  };
}
