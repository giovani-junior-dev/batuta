// Máquina de estados de uma demanda. Único escritor de specs/<slug>/pipeline.json.
import { join } from 'node:path';
import { agora, anexarJsonl, gravarJson, lerJson } from './util.mjs';
import { normalizarModelos } from './motores.mjs';
import { anexarAChecklist } from './rodadas.mjs';

export const ADW = {
  feature: ['build', 'review', 'e2e', 'document', 'aprovar'],
  hotfix: ['build', 'review', 'aprovar'],
};

export const TEAM_PADRAO = {
  versao: 1,
  pr_base: 'main',
  verify: { cmd: '', timeout_s: 600 },
  run: null,
  max_paralelo: 3,
  max_tentativas_build: 3,
  // Agente que termina sem resultado (caiu, travou, não gravou o resultado.json) é infra, não código:
  // o hub repete o mesmo estágio até N vezes sem gastar tentativa de build; esgotou → bloqueado (infra).
  max_repeticoes_infra: 2,
  // Jogar fora sai barato: depois de N reprovações seguidas (review/e2e/aprovação), o build descarta a abordagem e
  // recomeça do commit inicial da demanda, em vez de remendar de novo. 0 desliga.
  refazer_apos: 2,
  // Comentário de adiamento (TODO/FIXME/XXX/HACK) novo no código reprova o build do dev. false desliga.
  barrar_adiamentos: true,
  watchdog: { sem_evento_min: 8, cutucadas: 2, relancamentos: 2, max_min: 90 },
  mcp: { tester: ['playwright'], dev: [], reviewer: [], document: [] },
  rede_permitida: ['127.0.0.1', 'localhost'],
  modelos: { padrao: 'gemini-4-hydrogen-medium', reservas: ['gemini-4-hydrogen-high', 'gemini-3.8-flash-high'] },
  motores: { padrao: 'agy' },
  // Lições da revisão (licoes.mjs): o que a revisão aprende entra no prompt das próximas demandas. ativo: false desliga.
  licoes: { ativo: true, max: 20 },
  // Revisão (revisao.mjs): motor do reviewer diferente do build e, acima dos limites, várias lentes em paralelo.
  // max_rodadas: teto de rodadas de revisão por demanda (rodadas.mjs); esgotou com gap aberto → bloqueado, para o dono.
  // janela_serie_h: demanda nova que segue uma concluída há menos disso conta como rodada de ajustes em série (serie.mjs).
  revisao: { cruzada: true, enxame: 'auto', lentes: ['arquitetura', 'testes', 'seguranca'], limite_linhas: 400, limite_arquivos: 15, max_rodadas: 3, janela_serie_h: 24 },
  // Freios (freios.mjs): área protegida só o dono entrega (soma aos sempre protegidos); limites do dia, 0 = sem limite.
  protegidos: [],
  limites: { demandas_dia: 0, entregas_auto_dia: 0, sessoes_dia: 0, horas_agente_dia: 0 },
  // Batedor (batedor.mjs): propõe trabalho como intent em rascunho, guiado pela visão. Desligado por padrão.
  batedor: { ativo: false, fila_min: 2, intervalo_h: 6, areas_por_rodada: 2, max_por_rodada: 3 },
  // Conferência humana (batedor-caixa.mjs): fração das entregas automáticas que vai à caixa para o dono conferir.
  amostragem: 0.1,
};

export function lerTeam(repo) {
  const t = lerJson(join(repo, '.agy-sdlc', 'team.json'), {});
  return {
    ...TEAM_PADRAO, ...t,
    verify: { ...TEAM_PADRAO.verify, ...(t.verify || {}) },
    watchdog: { ...TEAM_PADRAO.watchdog, ...(t.watchdog || {}) },
    mcp: { ...TEAM_PADRAO.mcp, ...(t.mcp || {}) },
    modelos: normalizarModelos(t.modelos),
    motores: { padrao: 'agy', ...(t.motores || {}) },
    licoes: { ...TEAM_PADRAO.licoes, ...(t.licoes || {}) },
    revisao: { ...TEAM_PADRAO.revisao, ...(t.revisao || {}) },
    protegidos: Array.isArray(t.protegidos) ? t.protegidos : [],
    limites: { ...TEAM_PADRAO.limites, ...(t.limites || {}) },
    batedor: { ...TEAM_PADRAO.batedor, ...(t.batedor && typeof t.batedor === 'object' ? t.batedor : {}) },
  };
}

export const arqPipeline = (repo, slug) => join(repo, 'specs', slug, 'pipeline.json');
export const lerPipeline = (repo, slug) => lerJson(arqPipeline(repo, slug));

function salvar(repo, p) {
  p.atualizado = agora();
  gravarJson(arqPipeline(repo, p.slug), p);
}

export function criarPipeline(repo, slug, adw, base, extra = {}) {
  if (!ADW[adw]) throw new Error(`adw desconhecido: ${adw}`);
  const p = {
    slug, adw, estado: 'rodando', estagio: ADW[adw][0], tentativa_build: 1,
    estagios: ADW[adw], historico: [], branch: `feat/${slug}`, base,
    criado: agora(), atualizado: agora(), ultimos_gaps: null, ...extra,
  };
  salvar(repo, p);
  evento(repo, { slug, tipo: 'init', adw, base });
  return p;
}

export function evento(repo, obj) {
  anexarJsonl(join(repo, '.agy-sdlc', 'eventos.jsonl'), obj);
}

const assinatura = (gaps) => JSON.stringify((gaps || []).map((g) => `${g.dono}|${String(g.descricao || '').trim().toLowerCase().slice(0, 120)}`).sort());

/**
 * Aplica o resultado de um estágio.
 * @param {object} r { resultado: 'pass'|'fail'|'erro', motivo, inicio, fim, run, gaps? }
 */
export function transicionar(repo, p, team, r) {
  const estagio = p.estagio;
  p.historico.push({ estagio, tentativa: p.tentativa_build, resultado: r.resultado, motivo: r.motivo || '', inicio: r.inicio, fim: r.fim || agora(), run: r.run || null, ...(r.commit_revisado ? { commit_revisado: r.commit_revisado } : {}), ...(r.motores?.length ? { motores: r.motores } : {}) });
  evento(repo, { slug: p.slug, tipo: 'estagio', estagio, tentativa: p.tentativa_build, resultado: r.resultado, motivo: r.motivo || '', inicio: r.inicio, fim: r.fim || agora() });

  if (r.resultado === 'erro') {
    p.estado = 'bloqueado';
    // "erro" cobre infra (agy/API/app/verify estourando) e agente bloqueado (SPEC ambígua): o orquestrador resolve.
    p.motivo = /bloqueado:/.test(r.motivo || '') ? `agente bloqueado em ${estagio}: ${r.motivo}` : `erro de infraestrutura em ${estagio}: ${r.motivo}`;
  } else if (r.resultado === 'pass') {
    const i = p.estagios.indexOf(estagio);
    const prox = p.estagios[i + 1];
    if (!prox) { p.estado = 'concluido'; p.estagio = 'fim'; }
    else { p.estagio = prox; p.estado = prox === 'aprovar' ? 'aguardando_aprovacao' : 'rodando'; }
    if (estagio !== 'build') p.ultimos_gaps = null;
    if (estagio === 'build') p.gaps_pendentes = [];
    delete p.motivo;
  } else if (r.teto) {
    // Teto de rodadas de revisão: não gira mais; a checklist aberta vai para o dono (caixa). retomar libera uma rodada.
    p.estado = 'bloqueado';
    p.motivo = r.motivo;
    p.revisao_teto = r.teto;
    p.gaps_pendentes = (r.gaps || []).map((g) => ({ ...g, origem: estagio }));
  } else {
    // Gaps do e2e e da aprovação entram na checklist da revisão: a próxima rodada confere se foram feitos.
    if ((estagio === 'e2e' || estagio === 'aprovar') && r.gaps?.length) { try { anexarAChecklist(repo, p.slug, r.gaps, estagio); } catch { /* checklist ilegível: o gap segue para o build */ } }
    const sig = r.gaps?.length ? assinatura(r.gaps) : null;
    // Mesmas falhas duas vezes: antes de bloquear, uma chance de recomeçar do zero (jogar fora sai barato).
    const podeRecomecar = !!p.commit_inicial && team.refazer_apos > 0 && !p.refeito_em && estagio !== 'build';
    if (sig && p.ultimos_gaps && sig === p.ultimos_gaps && !podeRecomecar) {
      p.estado = 'bloqueado';
      p.motivo = `thrash: as mesmas falhas em duas reprovacoes seguidas (${estagio})`;
    } else if (p.tentativa_build + 1 > team.max_tentativas_build + (p.tentativa_extra || 0)) {
      p.estado = 'esgotado';
      p.motivo = `passou de ${team.max_tentativas_build + (p.tentativa_extra || 0)} tentativas de build (ultima falha em ${estagio}: ${r.motivo})`;
      p.gaps_pendentes = (r.gaps || []).map((g) => ({ ...g, origem: estagio }));
    } else {
      p.tentativa_build++;
      p.estagio = 'build';
      p.estado = 'rodando';
      if (sig) p.ultimos_gaps = sig;
      // Gaps completos ficam para o prompt dos devs donos na próxima tentativa.
      p.gaps_pendentes = (r.gaps || []).map((g) => ({ ...g, origem: estagio }));
      if (r.motivo && !r.gaps?.length) p.gaps_pendentes = [{ dono: '*', descricao: r.motivo, origem: estagio }];
      delete p.motivo;
    }
  }
  if (p.estado !== 'rodando' && p.estado !== 'aguardando_aprovacao') evento(repo, { slug: p.slug, tipo: 'estado', estado: p.estado, motivo: p.motivo || '' });
  salvar(repo, p);
  return p;
}
