// Sessões guardadas por agente (specs/<slug>/sessoes.json, gitignored, só o hub escreve): a correção do dev e a
// re-revisão reabrem a conversa da rodada anterior em vez de começar do zero. Funções síncronas: dois devs do mesmo
// hub gravam um depois do outro, sem perder o outro (ler-mudar-gravar sem await no meio).
import { existsSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { gravarJson, lerJson } from './util.mjs';

export const SESSOES_PADRAO = { retomar: true, retomar_ate_h: 24 };

export const arqSessoes = (repo, slug) => join(repo, 'specs', slug, 'sessoes.json');

/** Todas as sessões guardadas da demanda: { "<agente>": {...} }. Arquivo ausente ou ilegível = nenhuma. */
export function lerSessoes(repo, slug) {
  try {
    const s = lerJson(arqSessoes(repo, slug), {});
    return s && typeof s === 'object' && !Array.isArray(s) ? s : {};
  } catch { return {}; }
}

/**
 * Guarda a sessão de um agente (`dev-N` ou `reviewer`). Campos: motor, modelo, executor ('acp'|'tui'), sessionId, cwd,
 * runDir, rodada, aberta_em, fechada_em, pode_retomar. Sem sessionId não há o que retomar: não grava.
 */
export function guardar(repo, slug, agente, dados) {
  if (!dados?.sessionId) return false;
  const todas = lerSessoes(repo, slug);
  todas[agente] = { pode_retomar: true, ...dados };
  gravarJson(arqSessoes(repo, slug), todas);
  return true;
}

const epoch = (t) => (typeof t === 'number' ? t : Date.parse(t));

/**
 * A sessão guardada serve para a próxima rodada? { ok, motivo }. Só quando o motor e o cwd são os mesmos, não houve
 * refazer depois dela e ela fechou há menos de `sessoes.retomar_ate_h`. `refeito`: true, ou a hora (ISO/ms) do refazer.
 */
export function retomavel(sessao, team, agora, { motor, cwd, refeito, executor } = {}) {
  const cfg = { ...SESSOES_PADRAO, ...(team?.sessoes || {}) };
  if (cfg.retomar === false) return { ok: false, motivo: 'sessoes.retomar desligado' };
  if (!sessao?.sessionId) return { ok: false, motivo: 'sem sessão guardada' };
  // O id vai para a linha de comando da TUI (--conversation) ou para o session/load: só formato conhecido.
  const idOk = sessao.executor === 'tui' ? /^[0-9a-f-]{36}$/.test(sessao.sessionId) : /^[^\s\x00-\x1f\x7f]{1,200}$/.test(sessao.sessionId);
  if (typeof sessao.sessionId !== 'string' || !idOk) return { ok: false, motivo: 'sessionId com formato inválido' };
  if (executor && sessao.executor && sessao.executor !== executor) return { ok: false, motivo: `executor mudou (${sessao.executor} → ${executor})` };
  if (sessao.pode_retomar === false) return { ok: false, motivo: 'a sessão não terminou limpa' };
  if ((sessao.motor || 'agy') !== (motor || 'agy')) return { ok: false, motivo: `motor mudou (${sessao.motor || 'agy'} → ${motor || 'agy'})` };
  if (sessao.cwd !== cwd) return { ok: false, motivo: 'pasta de trabalho mudou' };
  const fechada = epoch(sessao.fechada_em);
  if (refeito === true || (refeito && !(epoch(refeito) < epoch(sessao.aberta_em)))) return { ok: false, motivo: 'a demanda foi refeita depois da sessão' };
  if (!Number.isFinite(fechada)) return { ok: false, motivo: 'sessão sem hora de fechamento' };
  const horas = Number.isFinite(Number(cfg.retomar_ate_h)) ? Number(cfg.retomar_ate_h) : SESSOES_PADRAO.retomar_ate_h;
  if (epoch(agora) - fechada >= horas * 3600_000) return { ok: false, motivo: `sessão velha (mais de ${horas} h)` };
  return { ok: true, motivo: 'ok' };
}

/** Esquece a sessão de um agente; sem agente, todas (refazer). */
export function esquecer(repo, slug, agente) {
  const arq = arqSessoes(repo, slug);
  if (!existsSync(arq)) return;
  if (!agente) { rmSync(arq, { force: true }); return; }
  const todas = lerSessoes(repo, slug);
  if (!(agente in todas)) return;
  delete todas[agente];
  gravarJson(arq, todas);
}
