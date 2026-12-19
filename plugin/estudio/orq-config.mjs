// Configuração do orquestrador (W9): harness, modelo e esforço, como os outros papéis do painel Time.
//   team.json → "orquestrador": { "motor": "claude" | "codex" | "agy", "modelo": "...", "esforco": "..." }
// Sem a chave o orquestrador é o Claude Code de sempre: modelo de estudio.modelo_claude e esforço de estudio.esforco_orq
// (projeto antigo continua igual). O Antigravity sobe como orquestrador só com o canal MCP (persona sem shell nem escrita; E6-7).
import { NIVEIS_ORQ } from '../hub/lib/motores.mjs';
import { NIVEIS_HARNESS } from '../hub/lib/harness-tui.mjs';

export const MOTORES_ORQ = ['claude', 'codex', 'agy'];
/** Harness que o Estúdio já sabe subir como orquestrador. */
export const MOTORES_ORQ_SUPORTADOS = ['claude', 'codex', 'agy'];
export const NOME_HARNESS = { claude: 'Claude Code', codex: 'Codex', agy: 'Antigravity' };
export const MARCA_HARNESS = { claude: 'Claude', codex: 'Codex', agy: 'agy' }; // o que o card usa para a marca
const MODELO = /^[A-Za-z0-9][\w.[\]/:-]{0,119}$/;

/** Níveis de esforço que o harness aceita para o orquestrador. */
export const niveisDoOrq = (motor) => (motor === 'claude' ? NIVEIS_ORQ : motor === 'codex' ? NIVEIS_HARNESS.codex : []);

/**
 * `{ motor, modelo, esforco, legado }` do orquestrador. `motor` fora de MOTORES_ORQ fica como está (o comando recusa).
 * `legado`: a chave `orquestrador` não existe e valem as chaves antigas do Claude.
 */
export function configOrq(team) {
  const o = team?.orquestrador && typeof team.orquestrador === 'object' && !Array.isArray(team.orquestrador) ? team.orquestrador : null;
  const motor = typeof o?.motor === 'string' && o.motor ? o.motor : 'claude';
  const modeloProprio = typeof o?.modelo === 'string' && MODELO.test(o.modelo) ? o.modelo : null;
  const modeloLegado = motor === 'claude' && typeof team?.estudio?.modelo_claude === 'string' && MODELO.test(team.estudio.modelo_claude) ? team.estudio.modelo_claude : null;
  const niveis = niveisDoOrq(motor);
  const esforcoProprio = typeof o?.esforco === 'string' && niveis.includes(o.esforco) ? o.esforco : null;
  const esforcoLegado = motor === 'claude' && NIVEIS_ORQ.includes(team?.estudio?.esforco_orq) ? team.estudio.esforco_orq : null;
  return { motor, modelo: modeloProprio || modeloLegado, esforco: esforcoProprio || esforcoLegado, legado: !o };
}

/** Rótulos do card: `sub` (o harness) e `motor` (a marca). */
export function rotulosDoOrq(team) {
  const { motor } = configOrq(team);
  return { sub: NOME_HARNESS[motor] || String(motor), motor: MARCA_HARNESS[motor] || String(motor) };
}
