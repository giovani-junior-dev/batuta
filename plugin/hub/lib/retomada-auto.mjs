// E1: o laço retoma sozinho o que parou por causa que não é do código: esgotado, infra esgotada e laço sem progresso.
// Teto por demanda (`autonomia.retomadas_max`, padrão 3 na fábrica escura). Causa de motor com `motores.reserva` troca o motor.
import { join } from 'node:path';
import { configAutonomia } from './autonomia.mjs';
import { marcarForaDoAr, modeloDe, motorDe, motorReserva } from './motores.mjs';
import { evento } from './pipeline.mjs';
import { retomarDemanda } from './retomar.mjs';
import { gravarJson, lerJson } from './util.mjs';

const CAUSA_MOTOR = /api do modelo|cota|nao abriu sessao|caiu|travado|nao retomou|tempo_maximo|fora do ar/i;
const INFRA_ESGOTADA = /^(infra esgotada|erro de infraestrutura|ambiente:)/i;
const PAPEL_DO_ESTAGIO = { build: 'dev', reproduzir: 'dev', review: 'reviewer', e2e: 'tester', document: 'document' };

/** Que retomada o laço faria nesta demanda? { causa, motor } ou null. Teto de revisão e bloqueio de agente são de outros. */
export function causaDeRetomada(d, { semProgresso = false } = {}) {
  if (d.revisao_teto) return null;
  if (semProgresso) return { causa: 'laco_sem_progresso', motor: false };
  if (d.estado === 'esgotado') return { causa: 'esgotado', motor: CAUSA_MOTOR.test(d.motivo || '') };
  if (d.estado === 'bloqueado' && INFRA_ESGOTADA.test(d.motivo || '')) return { causa: 'infra_esgotada', motor: CAUSA_MOTOR.test(d.motivo || '') };
  return null;
}

/** A demanda ainda tem retomada automática? */
export const temRetomada = (d, team) => (d.retomadas_auto || 0) < configAutonomia(team).retomadas_max;

/**
 * Executa a retomada: troca o motor se a causa é dele e há reserva, e devolve a demanda ao fluxo.
 * `semProgresso` (estado `rodando`): só conta a retomada; quem zera os lances é o laço.
 */
export function retomarAuto(repo, d, causa, team) {
  const cfg = configAutonomia(team);
  const n = d.retomadas_auto || 0;
  if (n >= cfg.retomadas_max) return { ok: false, motivo: `retomadas automáticas esgotadas (${n}/${cfg.retomadas_max})` };
  let troca = null;
  if (causa.motor) {
    const papel = PAPEL_DO_ESTAGIO[d.estagio] || 'dev';
    const motor = motorDe(team, papel);
    const reserva = motorReserva(team);
    if (reserva && reserva !== motor) {
      marcarForaDoAr(repo, motor, d.motivo || 'falha do motor', null, { modelo: modeloDe(team, papel).modelo, team });
      troca = { de: motor, para: reserva };
    }
  }
  const motivo = `retomada automática ${n + 1}/${cfg.retomadas_max}: ${causa.causa}`;
  if (d.estado === 'rodando') {
    // laço sem progresso: o pipeline não está parado, só o stage não anda; conta a retomada e deixa o laço rodar de novo
    const arq = join(repo, 'specs', d.slug, 'pipeline.json');
    const p = lerJson(arq, null);
    if (p) { p.retomadas_auto = n + 1; gravarJson(arq, p); }
    evento(repo, { slug: d.slug, tipo: 'retomado', de: 'rodando', estagio: d.estagio, motivo, auto: true, retomadas_auto: n + 1, ...(troca ? { troca } : {}) });
    return { ok: true, causa: causa.causa, retomadas_auto: n + 1, troca };
  }
  const r = retomarDemanda(repo, d.slug, { maisTentativas: d.estado === 'esgotado' ? 2 : 0, motivo, auto: true });
  if (troca) evento(repo, { slug: d.slug, tipo: 'retomada_troca_motor', ...troca });
  return { ok: true, causa: causa.causa, retomadas_auto: n + 1, troca, ...r };
}
