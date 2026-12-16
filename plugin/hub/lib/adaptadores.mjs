// Adaptadores ACP dos motores Claude Code e Codex (E2): onde estão instalados, como abrir, o CODEX_HOME isolado do time,
// as versões fixadas e a conferência de login. Nada aqui lê ou grava ~/.claude ou ~/.codex, exceto COPIAR o auth.json do Codex.
import { chmodSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { delimiter, dirname, join } from 'node:path';
import { spawnSync } from 'node:child_process';

/** Pacotes npm dos adaptadores e a versão fixada (o setup instala exatamente esta). */
export const ADAPTADORES = {
  claude: { pacote: '@agentclientprotocol/claude-agent-acp', versao: '0.115.1', env: 'AGY_SDLC_CLAUDE_ACP_BIN' },
  codex: { pacote: '@agentclientprotocol/codex-acp', versao: '2.13.0', env: 'AGY_SDLC_CODEX_ACP_BIN' },
};

const homeAgy = () => process.env.AGY_SDLC_HOME || join(homedir(), '.agy-sdlc');
/** Instalação própria do time (npm install --prefix): não mexe no npm global do usuário. */
export const pastaAdaptadores = () => join(homeAgy(), 'adaptadores');
/** CODEX_HOME do time: só o auth.json copiado (o ~/.codex/AGENTS.md, skills e config do usuário ficam de fora). */
export const codexHomeDoTime = () => join(homeAgy(), 'codex-home');

function raizesNpm() {
  const r = [join(pastaAdaptadores(), 'node_modules')];
  if (process.env.APPDATA) r.push(join(process.env.APPDATA, 'npm', 'node_modules'));
  const bin = dirname(process.execPath);
  r.push(join(bin, 'node_modules'), join(bin, '..', 'lib', 'node_modules'), '/usr/local/lib/node_modules', '/usr/lib/node_modules');
  if (process.env.npm_config_prefix) r.push(join(process.env.npm_config_prefix, 'lib', 'node_modules'), join(process.env.npm_config_prefix, 'node_modules'));
  return r;
}

let raizGlobalCache;
/** `npm root -g`, uma vez por processo (lento). */
function raizGlobalNpm() {
  if (raizGlobalCache !== undefined) return raizGlobalCache;
  try {
    const r = spawnSync('npm', ['root', '-g'], { encoding: 'utf8', timeout: 20000, windowsHide: true, shell: process.platform === 'win32' });
    raizGlobalCache = r.status === 0 ? String(r.stdout).trim().split(/\r?\n/).pop() : null;
  } catch { raizGlobalCache = null; }
  return raizGlobalCache;
}

/** Caminho do dist/index.js do adaptador instalado (instalação do time, depois npm global), ou null. */
export function pacoteInstalado(motor) {
  const a = ADAPTADORES[motor];
  if (!a) return null;
  const acha = (raiz) => { const arq = join(raiz, ...a.pacote.split('/'), 'dist', 'index.js'); return existsSync(arq) ? arq : null; };
  for (const r of raizesNpm()) { const x = acha(r); if (x) return x; }
  const g = raizGlobalNpm();
  return g ? acha(g) : null;
}

/** Versão do adaptador instalado (package.json ao lado do dist), ou null. */
export function versaoInstalada(motor) {
  const arq = pacoteInstalado(motor);
  if (!arq) return null;
  try { return JSON.parse(readFileSync(join(dirname(arq), '..', 'package.json'), 'utf8')).version || null; } catch { return null; }
}

/**
 * Comando para abrir o adaptador: AGY_SDLC_CLAUDE_ACP_BIN / AGY_SDLC_CODEX_ACP_BIN (testes; "cmd|arg|arg"), senão
 * `node <pacote>/dist/index.js` (nunca o .cmd: no Windows ele não abre sem shell). Sem instalação, um comando que falha
 * dizendo o que fazer: o worker trata como "não abriu a sessão" e alerta.
 */
export function comandoDoAdaptador(motor) {
  const a = ADAPTADORES[motor];
  if (process.env[a.env]) return process.env[a.env].split('|');
  const arq = pacoteInstalado(motor);
  if (arq) return [process.execPath, arq];
  return [process.execPath, '-e', `console.error(${JSON.stringify(`adaptador ${a.pacote} não instalado: rode agy-hub doctor --fix`)});process.exit(2)`];
}

/** Origem do auth.json do Codex (AGY_SDLC_CODEX_AUTH só nos testes). */
export const authDoCodex = () => process.env.AGY_SDLC_CODEX_AUTH || join(homedir(), '.codex', 'auth.json');

/**
 * Prepara o CODEX_HOME do time: pasta com SÓ o auth.json copiado (0600). Copia quando falta ou quando o do usuário é mais
 * novo (login refeito); o do time, que o Codex renova sozinho, não é sobrescrito por um mais velho. Nunca no repo, nunca em log.
 * @returns {{ pasta: string, ok: boolean, motivo?: string }}
 */
/**
 * Windows: sem `windows.sandbox` no config, a primeira abertura do Codex para num menu ("Couldn't set up your sandbox with
 * Administrator permissions"). `unelevated` é a sandbox de token restrito, sem administrador: continua sendo sandbox.
 * Devolve o texto do config.toml com a seção `[windows]`, sem mexer no que o arquivo já define (`sandbox` existente vale).
 * Só o CODEX_HOME do orquestrador usa (o do time guarda só o auth.json); os agentes em TUI recebem `-c windows.sandbox` (argsCodex).
 */
export function comSandboxWindows(texto) {
  const t = String(texto || '');
  const i = t.search(/^\s*\[windows\]/m);
  if (i >= 0) {
    if (/^\s*sandbox\s*=/m.test(t.slice(i).split(/\n\s*\[/)[0])) return t;
    return t.replace(/^(\s*\[windows\][^\n]*\n)/m, '$1sandbox = "unelevated"\n');
  }
  return `${t}${t && !t.endsWith('\n') ? '\n' : ''}${t ? '\n' : ''}[windows]\nsandbox = "unelevated"\n`;
}
export function prepararCodexHome() {
  const pasta = codexHomeDoTime();
  mkdirSync(pasta, { recursive: true, mode: 0o700 });
  const origem = authDoCodex();
  const destino = join(pasta, 'auth.json');
  if (!existsSync(origem)) return { pasta, ok: existsSync(destino), ...(existsSync(destino) ? {} : { motivo: 'sem ~/.codex/auth.json: rode `codex login`' }) };
  if (!existsSync(destino) || statSync(origem).mtimeMs > statSync(destino).mtimeMs) {
    // Grava com 0600 desde a criação (sem janela com o modo padrão); o chmod abaixo corrige arquivo que já existia.
    writeFileSync(destino, readFileSync(origem), { mode: 0o600 });
  }
  try { chmodSync(pasta, 0o700); chmodSync(destino, 0o600); } catch { /* Windows, ou sem auth ainda */ }
  return { pasta, ok: true };
}

/** O CODEX_HOME do time só tem o auth.json (e o que o próprio Codex cria ao rodar)? Usado pelo doctor. */
export const conteudoDoCodexHome = () => { try { return readdirSync(codexHomeDoTime()); } catch { return []; } };

/**
 * Variáveis que o adaptador NÃO herda do hub (valor null = removida do ambiente do processo): a pasta de config pessoal do
 * Claude, as chaves de API (quem autentica é o login do usuário; a chave só com opt-in explícito do time: `chavesApi`) e os
 * segredos do próprio hub (AGY_SDLC_*, como o token do laço). O isolamento do ~/.claude em si depende do
 * `settingSources: []` no _meta do session/new (SESSAO_ACP), não do ambiente.
 */
export function envRemovidoDoAdaptador(chavesApi = false, base = process.env) {
  const fora = ['CLAUDE_CONFIG_DIR', ...(chavesApi ? [] : ['ANTHROPIC_API_KEY', 'ANTHROPIC_AUTH_TOKEN', 'OPENAI_API_KEY', 'CODEX_API_KEY'])];
  for (const k of Object.keys(base)) if (k.startsWith('AGY_SDLC_')) fora.push(k);
  return Object.fromEntries(fora.map((k) => [k, null]));
}

/** Ambiente do adaptador do motor (Codex: o CODEX_HOME do time). */
export function envDoAdaptador(motor) {
  if (motor !== 'codex') return {};
  return { CODEX_HOME: prepararCodexHome().pasta };
}

/**
 * Como o hub abre e prende a sessão de cada motor ACP novo:
 * - `meta`: o _meta do session/new (Claude: não carrega ~/.claude: CLAUDE.md, plugins e hooks do usuário);
 * - `modo`: o `mode` que obriga o adaptador a pedir permissão ao hub (o padrão dos dois escreve sem perguntar);
 * - `esforco`: o id da opção de esforço; `modelo`: o id da opção de modelo (session/set_model não existe nos dois).
 */
export const SESSAO_ACP = {
  claude: { meta: { claudeCode: { options: { settingSources: [] } } }, modo: 'default', esforco: 'effort', modelo: 'model' },
  codex: { meta: null, modo: 'read-only', esforco: 'reasoning_effort', modelo: 'model' },
};

/** O adaptador do motor pode abrir? Com a variável de teste, o comando dela existe (o programa e o script, se for caminho). */
export function adaptadorInstalado(motor) {
  const a = ADAPTADORES[motor];
  if (!a) return false;
  if (process.env[a.env]) {
    const [cmd, script] = process.env[a.env].split('|');
    const existe = (x) => !/[\\/]/.test(x) || existsSync(x);
    return existe(cmd) && (script === undefined || existsSync(script));
  }
  return pacoteInstalado(motor) !== null;
}

/** O programa existe no PATH (para `claude`/`codex`)? */
export function noPath(nome) {
  const exts = process.platform === 'win32' ? ['.exe', '.cmd', '.bat', ''] : [''];
  return String(process.env.PATH || '').split(delimiter).filter(Boolean).some((d) => exts.some((e) => { try { return statSync(join(d, nome + e)).isFile(); } catch { return false; } }));
}
