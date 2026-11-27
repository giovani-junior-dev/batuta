// Perfis de LLM do orquestrador (Claude Code com outro provedor compatível com a API da Anthropic).
// Fonte: o claude-kit do usuário — ~/.claude-kit/profiles.json (endpoint, modelos, variáveis extras) e
// ~/.claude-kit/secrets.env (chaves <PERFIL>_API_KEY). Os mesmos perfis dos atalhos ccd, glm, cqwen, minimax.
// As chaves nunca saem daqui: o navegador recebe só id, rótulo e modelo.
import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const dirKit = () => process.env.CLAUDE_KIT_HOME || join(homedir(), '.claude-kit');
const ID = /^[a-z0-9][a-z0-9_-]{0,40}$/i;
const ROTULOS = { glm: 'GLM', deepseek: 'DeepSeek', qwen: 'Qwen', minimax: 'MiniMax', kimi: 'Kimi', 'opencode-go': 'OpenCode Go', mimo: 'MiMo' };
// Variáveis de provedor: saem do ambiente herdado antes de aplicar o perfil (senão um perfil vaza para outro,
// e o "Claude original" rodaria com o provedor do terminal que abriu o Estúdio).
const VARS_PROVEDOR = /^ANTHROPIC_|^CLAUDE_CODE_(SUBAGENT_MODEL|EFFORT_LEVEL|AUTO_COMPACT_WINDOW|DISABLE_1M_CONTEXT|MAX_CONTEXT_TOKENS|DISABLE_NONESSENTIAL_TRAFFIC)$|^API_TIMEOUT_MS$/;
const SLOTS = { default: 'ANTHROPIC_MODEL', opus: 'ANTHROPIC_DEFAULT_OPUS_MODEL', sonnet: 'ANTHROPIC_DEFAULT_SONNET_MODEL', haiku: 'ANTHROPIC_DEFAULT_HAIKU_MODEL', subagent: 'CLAUDE_CODE_SUBAGENT_MODEL' };

export function lerPerfis() {
  try { const p = JSON.parse(readFileSync(join(dirKit(), 'profiles.json'), 'utf8')); return p && typeof p === 'object' ? p : {}; } catch { return {}; }
}

function lerSegredos() {
  const s = {};
  let txt = '';
  try { txt = readFileSync(join(dirKit(), 'secrets.env'), 'utf8'); } catch { return s; }
  for (const linha of txt.split(/\r?\n/)) {
    const m = /^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/.exec(linha);
    if (!m) continue;
    let v = m[2];
    if (v.length >= 2 && ((v.startsWith("'") && v.endsWith("'")) || (v.startsWith('"') && v.endsWith('"')))) v = v.slice(1, -1);
    s[m[1]] = v;
  }
  return s;
}

/** Nome da chave no secrets.env: glm → GLM_API_KEY, opencode-go → OPENCODE_GO_API_KEY. */
export const chaveDe = (id) => `${String(id).toUpperCase().replace(/[^A-Z0-9]/g, '_')}_API_KEY`;
export const rotuloDe = (id) => (id ? ROTULOS[id] || id : 'Claude');

/** Perfis disponíveis, sem segredos. */
export function listarPerfis() {
  const segredos = lerSegredos();
  return Object.entries(lerPerfis())
    .filter(([id, c]) => ID.test(id) && typeof c?.base_url === 'string')
    .map(([id, c]) => ({ id, rotulo: rotuloDe(id), modelo: c.slots?.default || null, temChave: !!segredos[chaveDe(id)] }));
}

/** Variáveis do perfil (null = Claude original, sem variáveis). Erro claro se o perfil ou a chave faltarem. */
export function envDoPerfil(id) {
  if (!id) return {};
  if (!ID.test(id)) throw new Error('perfil inválido');
  const c = lerPerfis()[id];
  if (typeof c?.base_url !== 'string') throw new Error(`perfil "${id}" não existe em ~/.claude-kit/profiles.json`);
  const chave = lerSegredos()[chaveDe(id)];
  if (!chave) throw new Error(`falta ${chaveDe(id)} em ~/.claude-kit/secrets.env`);
  const env = { ANTHROPIC_BASE_URL: c.base_url, ANTHROPIC_AUTH_TOKEN: chave };
  if (c.auth_header) env.ANTHROPIC_CUSTOM_HEADERS = `${c.auth_header}: ${chave}`;
  for (const [slot, v] of Object.entries(SLOTS)) if (c.slots?.[slot]) env[v] = String(c.slots[slot]);
  for (const [k, v] of Object.entries(c.extra_env || {})) if (/^[A-Z_][A-Z0-9_]*$/.test(k)) env[k] = String(v);
  return env;
}

/** Ambiente sem nenhuma variável de provedor herdada. */
export function semProvedor(env) {
  const e = { ...env };
  for (const k of Object.keys(e)) if (VARS_PROVEDOR.test(k)) delete e[k];
  return e;
}

// Mensagens do Claude Code quando a cota acaba (assinatura). A TUI desenha espaços como movimentos do cursor, então
// a tela chega sem espaços ("You'vehityourlimit·resets3pm"): compara sem espaços e sem restos de escape.
const LIMITE = /(hityour(session|weekly|5-hour)?limit|usagelimitreached|(5-hour|weekly|session|opus)limitreached|limitreached[·∙•|-]?resets|outof(extra)?usage)/i;
export const ehLimite = (texto) => LIMITE.test(String(texto || '').replace(/\x1b\[[0-9;?<>=]*[ -/]*[@-~]/g, '').replace(/\s+/g, ''));
