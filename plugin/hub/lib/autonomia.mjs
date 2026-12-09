// E1: configuração de autonomia do team.json. `autonomia` é string ("manual" | "plano" | "escura") ou objeto
// { modo, retomadas_max, externos }. Só o objeto vale (é chave do dono); não há alias solto no topo do team.json. Fora da `escura` a retomada automática só liga com `retomadas_max` explícito.
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { exigirDono } from './dono-sessao.mjs';
export const RETOMADAS_PADRAO = 3;

const objeto = (t) => (t?.autonomia && typeof t.autonomia === 'object' ? t.autonomia : {});

export function modoAutonomia(team) {
  const m = typeof team?.autonomia === 'string' ? team.autonomia : objeto(team).modo;
  return m === 'manual' ? 'manual' : m === 'escura' ? 'escura' : 'plano';
}
export const ehEscura = (team) => modoAutonomia(team) === 'escura';
/** O orquestrador conduz o plano sem pedir licença (plano ou escura). */
export const autonomiaAtiva = (team) => modoAutonomia(team) !== 'manual';

export function configAutonomia(team) {
  const o = objeto(team);
  const escura = ehEscura(team);
  const explicito = Number.isInteger(o.retomadas_max) ? o.retomadas_max : null;
  return {
    modo: modoAutonomia(team),
    retomadas_max: explicito !== null ? Math.max(0, explicito) : escura ? RETOMADAS_PADRAO : 0,
    externos: escura && (o.externos === true),
  };
}

/** O dono troca o modo de autonomia (grava no team.json). Recusa dentro da sessão do orquestrador. */
export function gravarModoAutonomia(repo, modo, team) {
  exigirDono('`autonomia --modo`');
  if (!['plano', 'manual', 'escura'].includes(modo)) throw new Error('use: autonomia --modo plano|manual|escura');
  team.autonomia = modo;
  writeFileSync(join(repo, '.agy-sdlc', 'team.json'), JSON.stringify(team, null, 2) + '\n');
  return modo;
}
