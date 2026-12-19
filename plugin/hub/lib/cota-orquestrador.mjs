// Cota do orquestrador (etapa 6, R2). Quando o harness do orquestrador bate a cota, o hub:
//   1. decide (decidirCotaOrquestrador, pura): trocar para o harness reserva do team.json (orquestrador.reserva) ou esperar o reset;
//   2. agenda um despertar na hora em que a cota volta (despertador.mjs) e alerta o dono (alertas.mjs → `HUB alerta`).
// A troca em si (reabrir o terminal no outro harness) é do Estúdio, que lê a decisão. Aqui não há terminal nem sessão.
import { listar as listarDespertadores, criar as criarDespertador, MAX_DIAS } from './despertador.mjs';
import { alertarDono } from './alertas.mjs';
import { NOME_HARNESS, avaliarOrquestrador, orquestradorDoTeam } from './capacidades.mjs';

/** Prefixo da nota do despertar de cota: é como a mesma cota vista de novo não agenda duas vezes. */
export const MARCA_COTA = '[cota-orquestrador]';
const ESPERA_PADRAO_MS = 60 * 60000; // reset desconhecido
const MINIMO_MS = 60000; // o despertador não aceita hora que já passou

/**
 * @param {object} o { team, harness (o que bateu a cota; padrão o principal), resetMs (daqui a quanto a cota volta, se o harness disse), agora }
 * @returns {{ acao: 'reserva'|'esperar', harness, voltaEm, reserva?, despertar: { em, nota }, alerta: { tipo, texto } }}
 */
export function decidirCotaOrquestrador({ team, harness = null, resetMs = null, agora = Date.now() } = {}) {
  const o = orquestradorDoTeam(team);
  const quem = harness || o.harness;
  const nome = NOME_HARNESS[quem] || quem;
  const espera = Math.min(Math.max(Number.isFinite(resetMs) && resetMs > 0 ? resetMs : ESPERA_PADRAO_MS, MINIMO_MS), MAX_DIAS * 86400000 - MINIMO_MS);
  const voltaEm = new Date(agora + espera).toISOString();
  const reserva = o.reserva && o.reserva.harness !== quem && avaliarOrquestrador(o.reserva.harness).serve ? o.reserva : null;
  const eraReserva = !!o.reserva && o.reserva.harness === quem;
  const base = { harness: quem, voltaEm };
  if (reserva) {
    const nomeRes = NOME_HARNESS[reserva.harness] || reserva.harness;
    return {
      ...base, acao: 'reserva', reserva,
      despertar: null,
      alerta: { tipo: 'cota_orquestrador', texto: `A cota do ${nome} (orquestrador) acabou. O orquestrador passa para a reserva: ${nomeRes}${reserva.modelo ? ` (${reserva.modelo})` : ''}. A cota do ${nome} volta por volta de ${voltaEm}; o Estúdio volta ao ${nome} quando ela voltar.` },
    };
  }
  const explica = eraReserva
    ? `A cota da reserva ${nome} também acabou. O orquestrador espera o reset, por volta de ${voltaEm}; um despertar o acorda na hora.`
    : `A cota do ${nome} (orquestrador) acabou e o time está sem harness reserva (team.json → orquestrador.reserva). O orquestrador espera o reset, por volta de ${voltaEm}; um despertar o acorda na hora. Para não parar da próxima vez, configure uma reserva em outro harness.`;
  return {
    ...base, acao: 'esperar',
    despertar: { em: voltaEm, nota: `${MARCA_COTA} A cota do ${nome} deve ter voltado: retome o trabalho do orquestrador (agy-hub status).` },
    alerta: { tipo: 'cota_orquestrador', texto: explica },
  };
}

/**
 * Agenda o despertar e alerta o dono. Idempotente: se já há um despertar de cota pendente, não agenda nem alerta de novo (o
 * Estúdio enxerga a mensagem de limite em várias checagens seguidas). Falha de despertador (arquivo versionado, teto) não impede o alerta.
 * `avisar` (canal de push/webhook) só é injetado nos testes.
 */
export async function registrarCotaOrquestrador(repo, decisao, { agora = Date.now(), avisar = null } = {}) {
  if (listarDespertadores(repo).some((d) => String(d.nota).startsWith(MARCA_COTA))) return { repetido: true, despertador: null, alerta: null };
  let despertador = null;
  let erro = null;
  try { despertador = criarDespertador(repo, decisao.despertar, new Date(agora)).id; } catch (e) { erro = e.message; }
  const texto = erro ? `${decisao.alerta.texto} (não consegui agendar o despertar: ${erro})` : decisao.alerta.texto;
  const alerta = await alertarDono(repo, { tipo: decisao.alerta.tipo, texto, avisar });
  return { repetido: false, despertador, alerta, ...(erro ? { erro } : {}) };
}
