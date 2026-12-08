// F9: vagas de agente do projeto. `max_agentes` (padrão 3) é o teto de agentes vivos ao mesmo tempo em todas as demandas;
// quem decide quem usa a vaga é a PRIORIDADE: terminar vem antes de começar.
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { demandas, lerTrava as lerTravaReal } from './ausente.mjs';

export const PRIORIDADE = ['aprovar', 'review', 'correcao', 'e2e', 'document', 'build', 'batedor'];

const inteiro = (v, padrao, minimo = 1) => { const n = Math.floor(Number(v)); return Number.isFinite(n) && n >= minimo ? n : padrao; };
export const maxAgentes = (team) => inteiro(team?.max_agentes, 3);
export const maxDemandas = (team) => inteiro(team?.max_demandas, 1);

/** Categoria de prioridade de uma demanda (ou pedido): `correcao` é o build com gaps_pendentes; reproduzir conta como build. */
export function categoriaDe(d) {
  if (d.batedor) return 'batedor';
  if (d.estado === 'aguardando_aprovacao' || d.estagio === 'aprovar') return 'aprovar';
  if (d.estagio === 'build') return Array.isArray(d.gaps_pendentes) && d.gaps_pendentes.length ? 'correcao' : 'build';
  if (['review', 'e2e', 'document'].includes(d.estagio)) return d.estagio;
  return 'build';
}

/** Quantos devs tem a demanda (specs/<slug>/tarefas/dev-N.md no checkout principal). */
export function tarefasDe(repo, slug) {
  const dir = join(repo, 'specs', slug, 'tarefas');
  if (!existsSync(dir)) return [];
  try { return readdirSync(dir).map((f) => /^dev-(\d+)\.md$/.exec(f)).filter(Boolean).map((m) => Number(m[1])); } catch { return []; }
}

/**
 * Agentes que o estágio da demanda usa ao mesmo tempo. Build: um por dev (só os com gap numa correção), no máximo
 * `max_paralelo` (é o tamanho do lote do estágio) e nunca mais que `max_agentes`. Os outros estágios: um.
 */
export function agentesDoEstagio(repo, d, team) {
  const cat = categoriaDe(d);
  if (cat === 'aprovar') return 0;
  if (cat !== 'build' && cat !== 'correcao') return 1;
  let devs = tarefasDe(repo, d.slug);
  if (cat === 'correcao') {
    const donos = new Set((d.gaps_pendentes || []).map((g) => g?.dono));
    if (!donos.has('*') && devs.some((n) => donos.has(`dev-${n}`))) devs = devs.filter((n) => donos.has(`dev-${n}`));
  }
  return Math.max(1, Math.min(devs.length || 1, inteiro(team?.max_paralelo, 3), maxAgentes(team)));
}

/**
 * Agentes em uso agora: demandas rodando com a trava do slug viva × agentes do estágio. Trava morta (processo que
 * caiu, pid reusado antes do boot) não conta. `opts.lerTrava` é injetável nos testes.
 */
export function agentesEmUso(repo, opts = {}) {
  const lerTrava = opts.lerTrava || lerTravaReal;
  const team = opts.team || {};
  let total = 0;
  const contadas = new Set();
  for (const d of demandas(repo)) {
    if (d.estado !== 'rodando') continue;
    if (!lerTrava(join(repo, 'specs', d.slug, '.lock'))?.vivo) continue;
    contadas.add(d.slug);
    total += agentesDoEstagio(repo, d, team);
  }
  // Demanda em abertura (o init roda no filho, ainda sem estágio vivo): reserva a vaga do primeiro estágio.
  for (const slug of reservasAbrindo(repo, lerTrava)) if (!contadas.has(slug)) total += agentesDoEstagio(repo, { slug, estagio: 'build' }, team);
  return total;
}

/** Slugs com reserva `abrindo` viva (specs/<slug>/.lock): o laço está abrindo a demanda, o init ainda não terminou. */
export function reservasAbrindo(repo, lerTrava = lerTravaReal) {
  const dir = join(repo, 'specs');
  let nomes = [];
  try { nomes = readdirSync(dir); } catch { return []; }
  return nomes.filter((slug) => { const t = lerTrava(join(dir, slug, '.lock')); return !!(t?.vivo && t.abrindo); });
}

/**
 * Quem pode começar agora. `pedidos`: [{ slug, estagio, agentes, gaps_pendentes? }]; `emUso`: agentes já vivos.
 * Devolve [{ slug, estagio, agentes }] na ordem da PRIORIDADE (empate: a ordem recebida), somando no máximo
 * `max_agentes - emUso`. Pedido nunca é dividido; se o de maior prioridade não cabe, os de baixo esperam com ele
 * (não furam a fila).
 */
export function proximaVaga(pedidos, emUso, team) {
  let livre = maxAgentes(team) - (Number(emUso) || 0);
  const ordenados = (pedidos || []).map((d, i) => ({ d, i, p: PRIORIDADE.indexOf(categoriaDe(d)) })).sort((a, b) => a.p - b.p || a.i - b.i);
  const saida = [];
  for (const { d } of ordenados) {
    const agentes = Math.max(0, Number(d.agentes) || 0);
    if (agentes > livre) break;
    livre -= agentes;
    saida.push({ slug: d.slug, estagio: d.estagio, agentes });
  }
  return saida;
}
