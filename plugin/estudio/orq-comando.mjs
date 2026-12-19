// Comando do orquestrador por harness (W9). O orquestrador deixou de subir com --dangerously-skip-permissions: Claude Code e
// Codex abrem pela ponte de hooks (a MESMA política dos agentes, com o papel `orquestrador`: hub/lib/politica-orq.mjs), com o
// modelo e o esforço do painel Time (team.json → orquestrador), o canal MCP batuta do orquestrador e o navegador do projeto.
// Aqui só se monta o que o Estúdio precisa para abrir o terminal: binário, argumentos, ambiente e o registro da sessão.
import { createHash, randomUUID } from 'node:crypto';
import { chmodSync, cpSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, win32 } from 'node:path';
import { fileURLToPath } from 'node:url';
import { lerJson } from '../hub/lib/util.mjs';
import { comSandboxWindows, ligarAuth, prepararCodexHome } from '../hub/lib/adaptadores.mjs';
import { ajustarEsforco, normalizarModelos } from '../hub/lib/motores.mjs';
import { NIVEIS_HARNESS, binDoHarness, prepararHarness, raizTui, toml } from '../hub/lib/harness-tui.mjs';
import { raizWorktrees } from '../hub/lib/worktrees.mjs';
import { sondarSandboxCodex } from '../hub/lib/sandbox-codex.mjs';
import { MOTORES_ORQ_SUPORTADOS, NOME_HARNESS, configOrq } from './orq-config.mjs';
import { comandoOrquestradorAgy, conversaAgyOrqExiste } from '../hub/lib/orquestrador-agy.mjs';

const PLUGIN = fileURLToPath(new URL('..', import.meta.url));
const hash16 = (s) => createHash('sha256').update(String(s)).digest('hex').slice(0, 16);

/** Pasta do run do orquestrador (fora do projeto: eventos da ponte e config do harness). */
export const runDoOrq = (repo) => join(raizTui(), `orquestrador-${hash16(repo)}`);
/** CODEX_HOME só do orquestrador (auth.json ligado ao real do time, AGENTS.md, skills do plugin e config.toml com o canal MCP). */
export const homeCodexOrq = (repo) => join(dirname(raizTui()), 'codex-orquestrador', hash16(repo));

/**
 * Chaves de `projects` do Codex para a pasta do projeto. Linux e macOS: o caminho como está. Windows: o Codex compara o caminho
 * NATIVO (barra invertida, resolvido), às vezes com o prefixo \\?\ ou em minúsculas (é assim que ele grava os projetos que o dono confia).
 * Chave com barra normal não casa e a tela "Trust this folder?" volta; por isso as três variantes.
 */
export function chavesDeProjeto(repo, plataforma = process.platform) {
  if (plataforma !== 'win32') return [repo];
  const nativo = win32.resolve(repo);
  const lista = [nativo];
  if (/^[A-Za-z]:\\/.test(nativo)) lista.push(`\\\\?\\${nativo}`);
  lista.push(nativo.toLowerCase());
  return [...new Set(lista)];
}
/** Chave TOML entre aspas simples (string literal: a barra invertida não escapa); com aspa simples no caminho, string básica. */
const chaveLiteral = (k) => (k.includes("'") ? JSON.stringify(k) : `'${k}'`);

/**
 * Sandbox do Codex do orquestrador. Linux e macOS: workspace-write. Windows: a sandbox sem administrador (a única que sobe sem o setup
 * de administrador) nega a criação de QUALQUER processo filho pelos programas que o comando roda: `node` chamando git, `node -v`,
 * `cmd.exe` voltam EPERM (medido no Codex 0.178), e o hub inteiro depende de git. Lá o orquestrador usa danger-full-access e a
 * contenção é a ponte de hooks (a política do papel orquestrador em todo PreToolUse), que não depende da sandbox.
 */
export const sandboxDoOrq = (plataforma = process.platform, sondaLinux = null) => (plataforma === 'win32' || (plataforma === 'linux' && sondaLinux?.ok === false) ? 'danger-full-access' : 'workspace-write');

/**
 * Linux (W9b): o Codex isola com bubblewrap (namespace sem privilégio) e o Ubuntu 24.04 o bloqueia por padrão
 * (kernel.apparmor_restrict_unprivileged_userns=1): em workspace-write o orquestrador nem lê o repositório. A sondagem (sandbox-codex.mjs,
 * com cache por versão e kernel) diz se a sandbox funciona; se não, o mesmo caminho do Windows: danger-full-access com a ponte como trava.
 */
export function avisoSemSandbox(plataforma, sonda) {
  if (plataforma === 'win32') return 'Codex sem sandbox do sistema (a do Windows sem administrador não deixa o comando criar processo, e o hub depende de git): a trava é a política do hub.';
  return `Codex sem sandbox do sistema (${sonda?.motivo || 'o bubblewrap não abre o namespace'}): a trava é a política do hub. O doctor mostra o perfil AppArmor que o dono pode aplicar para ter a sandbox.`;
}

/**
 * Code mode do Codex desligado: com ele o modelo roda JS (`tools.exec_command({cmd})`) numa ferramenta `exec` que o PreToolUse não vê,
 * só as chamadas de dentro. Desligado, o shell chega ao hook direto, no formato que a política lê (Bash + command).
 */
export const SEM_CODE_MODE = ['-c', 'features.code_mode=false', '-c', 'features.code_mode_only=false'];

/** A conversa do Claude Code existe em disco? (~/.claude/projects/<pasta>/<id>.jsonl) */
export function sessaoClaudeExiste(id, home) {
  if (!/^[0-9a-f-]{36}$/i.test(String(id || ''))) return false;
  const raiz = join(home, '.claude', 'projects');
  try { return readdirSync(raiz).some((d) => existsSync(join(raiz, d, `${id}.jsonl`))); } catch { return false; }
}

/** A conversa do Codex existe no CODEX_HOME do orquestrador? (sessions/AAAA/MM/DD/rollout-...-<id>.jsonl) */
export function sessaoCodexExiste(codexHome, id) {
  if (!/^[0-9a-f-]{36}$/i.test(String(id || ''))) return false;
  const varre = (dir, nivel) => {
    let nomes = [];
    try { nomes = readdirSync(dir); } catch { return false; }
    for (const n of nomes) {
      if (n.includes(id)) return true;
      if (nivel < 4) { try { if (statSync(join(dir, n)).isDirectory() && varre(join(dir, n), nivel + 1)) return true; } catch { /* some */ } }
    }
    return false;
  };
  return varre(join(codexHome, 'sessions'), 0);
}

/** Último session_id que a ponte viu no SessionStart (o Codex não aceita id fixo: o id nasce com a sessão). */
export function sessaoDaPonte(arqEventos) {
  let ultimo = null;
  try {
    for (const l of readFileSync(arqEventos, 'utf8').split('\n')) {
      if (!l.includes('"inicio"')) continue;
      try { const e = JSON.parse(l); if (e.ev === 'inicio' && /^[0-9a-f-]{36}$/i.test(e.session_id || '')) ultimo = e.session_id; } catch { /* linha cortada */ }
    }
  } catch { return null; }
  return ultimo;
}

const semFrontmatter = (t) => String(t).replace(/^﻿?---\r?\n[\s\S]*?\r?\n---\r?\n/, '').trim();

/** Servidores MCP dos arquivos --mcp-config (formato do Claude) → config.toml do Codex. O token do canal fica só aqui (0600). */
function tomlDosMcps(arquivos) {
  const out = [];
  for (const arq of arquivos) {
    const servidores = lerJson(arq, {}).mcpServers || {};
    for (const [nome, def] of Object.entries(servidores)) {
      if (!/^[\w-]+$/.test(nome)) continue;
      out.push(`[mcp_servers.${nome}]`);
      if (def.url) out.push(`url = ${toml(def.url)}`);
      if (def.command) out.push(`command = ${toml(def.command)}`);
      if (def.args?.length) out.push(`args = ${toml(def.args)}`);
      if (def.env && Object.keys(def.env).length) out.push(`env = ${toml(def.env)}`);
      // Aprovação das ferramentas MCP do servidor: em workspace-write o approval_policy=never do Codex recusa ferramenta sem readOnlyHint.
      out.push('default_tools_approval_mode = "approve"');
      out.push('');
    }
  }
  return out.join('\n');
}

/**
 * Prepara o CODEX_HOME do orquestrador: auth.json ligado ao caminho real do time, AGENTS.md (persona + regras do plugin, no lugar dos hooks de sessão
 * do Claude), skills do plugin (aprovar, planejar-spec...) e o config.toml com os servidores MCP. Devolve a pasta.
 */
export function prepararHomeCodexOrq({ repo, mcpArquivos = [], plataforma = process.platform, pluginDir = PLUGIN, hub = join(PLUGIN, 'hub', 'agy-hub.mjs') }) {
  const pasta = homeCodexOrq(repo);
  mkdirSync(pasta, { recursive: true, mode: 0o700 });
  const time = prepararCodexHome();
  const origem = join(time.pasta, 'auth.json');
  const destino = join(pasta, 'auth.json');
  try {
    if (existsSync(origem)) ligarAuth(origem, destino); // caminho real do time: sem link apontando para link
  } catch { /* sem login do time: o Codex pede no terminal */ }
  let persona = ''; let regras = '';
  try { persona = semFrontmatter(readFileSync(join(pluginDir, 'agents', 'orquestrador.md'), 'utf8')); } catch { /* sem persona */ }
  try { regras = readFileSync(join(pluginDir, 'regras-agy-sdlc.md'), 'utf8').trim(); } catch { /* sem regras */ }
  writeFileSync(join(pasta, 'AGENTS.md'), [
    '# Orquestrador do agy-sdlc (Codex)',
    '',
    `Projeto: ${repo}`,
    `Hub: node "${hub}" <comando> (os comandos /agy-sdlc:* do Claude Code não existem aqui: use o hub pela linha de comando e as skills da pasta skills/ deste CODEX_HOME).`,
    `Plugin: ${pluginDir} (procedimentos/ e templates/ ficam lá).`,
    'A ponte de hooks aplica a política do orquestrador a cada ferramenta: o que é do dono (pipeline, VISION.md, freios, retomar sem slug, entregar --confirmado, tokens) é negado; deixe a pendência e avise o dono.',
    '',
    '## Regras do agy-sdlc',
    regras,
    '',
    '## Persona',
    persona,
    '',
  ].join('\n'));
  try {
    const skills = join(pluginDir, 'skills');
    for (const nome of readdirSync(skills)) {
      if (!existsSync(join(skills, nome, 'SKILL.md'))) continue;
      cpSync(join(skills, nome), join(pasta, 'skills', nome), { recursive: true, force: true });
      // O Codex só carrega skill com frontmatter (name e description); a que é só um ponteiro para o plugin ganha um.
      const arq = join(pasta, 'skills', nome, 'SKILL.md');
      const texto = readFileSync(arq, 'utf8');
      if (!/^\uFEFF?---\r?\n/.test(texto)) {
        const descricao = (texto.split(/\r?\n/).find((l) => l.trim()) || nome).replace(/`/g, '').trim().slice(0, 200);
        writeFileSync(arq, `---\nname: ${nome}\ndescription: ${JSON.stringify(descricao)}\n---\n\n${texto}`);
      }
    }
  } catch { /* plugin sem skills */ }
  const cfg = join(pasta, 'config.toml');
  const projetos = chavesDeProjeto(repo, plataforma).map((k) => `[projects.${chaveLiteral(k)}]\ntrust_level = "trusted"\n`).join('\n');
  const base = `${projetos}\n${tomlDosMcps(mcpArquivos)}\n`;
  writeFileSync(cfg, plataforma === 'win32' ? comSandboxWindows(base) : base, { mode: 0o600 });
  try { chmodSync(pasta, 0o700); chmodSync(cfg, 0o600); } catch { /* Windows */ }
  return pasta;
}

/**
 * Antigravity como orquestrador (E6-7): TUI do agy num HOME próprio, só com o canal MCP do orquestrador (sem shell e sem escrita
 * direta: a trava é a lista `tools:` da persona sdlc-orquestrador). Não há ponte de hooks no agy: a política por chamada não vale
 * aqui, só o canal. A conversa retoma por --conversation <id> (o id nasce com a sessão e o Estúdio o guarda em orquestrador.json).
 */
function montarComandoOrqAgy(o) {
  const { repo, reg = {}, nova = false, nomeProj = 'projeto', pluginDir = PLUGIN, c, tokenCanal = '', home = process.env.HOME || process.env.USERPROFILE || '' } = o;
  if (!tokenCanal) return { ok: false, codigo: 'canal', erro: 'o Antigravity como orquestrador precisa do canal MCP do Estúdio (token do orquestrador não emitido)' };
  const harnessAntes = reg.sessionId || reg.harness ? (reg.harness || 'claude') : null;
  const trocou = !!harnessAntes && harnessAntes !== 'agy' && !!reg.sessionId;
  const existe = o.conversaAgyExiste || ((id) => conversaAgyOrqExiste(repo, id));
  const retomar = !nova && !trocou && !!reg.sessionId && existe(reg.sessionId);
  const aviso = trocou ? `o orquestrador agora é ${NOME_HARNESS.agy} (era ${NOME_HARNESS[harnessAntes] || harnessAntes}): a conversa anterior não segue, esta é nova`
    : (!nova && reg.sessionId && reg.harness === 'agy' && !retomar ? 'a conversa anterior do Antigravity não existe mais: esta é nova' : null);
  const r = comandoOrquestradorAgy({ repo, token: tokenCanal, modelo: c.modelo || null, esforco: c.esforco || null, homeReal: home, pluginDir, bin: o.agyBin, retomar: retomar ? reg.sessionId : null });
  if (!r.ok) return r;
  const nome = `orquestrador-${nomeProj}`;
  return {
    ok: true, motor: 'agy', cmd: r.cmd, args: r.args, env: r.env, retomar, sessionId: retomar ? reg.sessionId : null, aviso, rotulo: `${NOME_HARNESS.agy}${c.modelo ? ` · ${c.modelo}` : ''}`,
    eventos: null, cfg: null, codexHome: null, homeAgy: r.home,
    reg: { harness: 'agy', sessionId: retomar ? reg.sessionId : null, nome, ...(retomar ? {} : { criada: new Date().toISOString() }), ...(reg.sessionId && !retomar ? { anterior: reg.sessionId } : {}) },
  };
}

/**
 * Comando de abertura do orquestrador.
 * @param {object} o { repo, team, reg (orquestrador.json), nova, nomeProj, pluginInstalado, pluginDir, mcpArquivos (configs MCP: canal e navegador),
 *   modeloPadrao (Claude sem modelo no painel), semModelo (perfil de outro provedor), home (do usuário), aviso (texto),
 *   sondaSandbox ({ ok, motivo }: o resultado da sondagem da sandbox do Codex no Linux; sem ele, sondarSandboxCodex) }
 * @returns {{ ok:false, codigo, erro } | { ok:true, motor, cmd, args, env, rotulo, retomar, sessionId, reg, aviso, eventos, cfg }}
 */
export function montarComandoOrq(o) {
  const { repo, team = {}, reg = {}, nova = false, nomeProj = 'projeto', pluginInstalado = true, pluginDir = PLUGIN, mcpArquivos = [], home = process.env.HOME || process.env.USERPROFILE || '', plataforma = process.platform } = o;
  const c = configOrq(team);
  if (!MOTORES_ORQ_SUPORTADOS.includes(c.motor)) return { ok: false, codigo: 'motor', erro: `o motor ${c.motor} não pode ser o orquestrador: escolha Claude Code, Codex ou Antigravity no painel Time` };
  const motor = c.motor;
  if (motor === 'agy') return montarComandoOrqAgy({ ...o, c });
  // Harness mudou desde a última sessão: a conversa é nova (o id de um harness não vale no outro), com aviso.
  const harnessAntes = reg.sessionId ? (reg.harness || 'claude') : null;
  const trocou = !!harnessAntes && harnessAntes !== motor;
  const aviso = trocou ? `o orquestrador agora é ${NOME_HARNESS[motor]} (era ${NOME_HARNESS[harnessAntes] || harnessAntes}): a conversa anterior não segue, esta é nova` : null;
  const codexHome = motor === 'codex' ? homeCodexOrq(repo) : null;
  const sonda = motor === 'codex' && plataforma === 'linux' ? (o.sondaSandbox ?? sondarSandboxCodex({ plataforma })) : null;
  const sandbox = motor === 'codex' ? sandboxDoOrq(plataforma, sonda) : null;
  const semSandbox = sandbox === 'danger-full-access';
  const sessaoExiste = (id) => (motor === 'claude' ? (o.sessaoClaudeExiste || ((x) => sessaoClaudeExiste(x, home)))(id) : (o.sessaoCodexExiste || ((x) => sessaoCodexExiste(codexHome, x)))(id));
  const retomar = !nova && !trocou && !!reg.sessionId && sessaoExiste(reg.sessionId);
  const sessionId = motor === 'claude' ? (retomar ? reg.sessionId : randomUUID()) : (retomar ? reg.sessionId : null);
  const nome = `orquestrador-${nomeProj}`;
  const runDir = runDoOrq(repo);
  mkdirSync(runDir, { recursive: true });
  // Sem modelo no painel cada harness usa o seu padrão: o do Claude é o de hoje (modeloPadrao); o do Codex é o do time (modelos.codex), nunca o do Claude.
  const padraoDoHarness = motor === 'claude' ? o.modeloPadrao : normalizarModelos(team.modelos).codex?.padrao;
  const modelo = o.semModelo ? null : (c.modelo || padraoDoHarness || null);
  const esforco = c.esforco && NIVEIS_HARNESS[motor] ? ajustarEsforco(c.esforco, NIVEIS_HARNESS[motor]) : null;
  const rede = Array.isArray(team.rede_permitida) ? team.rede_permitida : [];
  // Política: papel `orquestrador` (politica-orq.mjs). `raiz` é o projeto; a escrita de verdade é decidida por papel e caminho.
  const escritaCodex = [join(repo, 'specs'), join(repo, 'intent'), join(repo, 'docs'), join(repo, '.agy-sdlc'), join(repo, '.git'), raizWorktrees(repo)];
  const permissoes = { raiz: repo, leitura: [repo, runDir], escrita: motor === 'codex' ? escritaCodex : [repo], mcp: [], rede };
  let h;
  if (motor === 'claude') {
    const extra = [...(pluginInstalado ? [] : ['--plugin-dir', pluginDir]), ...mcpArquivos.flatMap((m) => ['--mcp-config', m])];
    // Os settings do usuário e do projeto seguem valendo (plugin agy-sdlc, CLAUDE.md); nada de regra de recusa a mais: a política é a da ponte.
    h = prepararHarness({ motor, ptyId: 'orq', runDir, cwd: repo, papel: 'orquestrador', permissoes, mcps: [], modelo, esforco, nome, deny: [], settingSources: 'user,project,local', argsExtra: extra });
  } else {
    prepararHomeCodexOrq({ repo, mcpArquivos, pluginDir, plataforma });
    // Abrir o Estúdio é a confiança do dono no projeto: a pasta entra como trusted, sem a tela "Trust this folder?" que travava a conversa.
    h = prepararHarness({ motor, ptyId: 'orq', runDir, cwd: repo, papel: 'orquestrador', permissoes, mcps: [], modelo, esforco, nome, semMcp: true, confianca: 'trusted', plataforma, projetos: chavesDeProjeto(repo, plataforma), excluirTmp: true, sandbox, argsExtra: SEM_CODE_MODE });
  }
  const [exe, ...pre] = binDoHarness(motor);
  // Codex: a pasta temporária do orquestrador fica dentro do run (já gravável) e a do sistema fica de fora da sandbox (ver excluirTmp).
  const tmp = join(runDir, 'tmp');
  const npmCache = join(runDir, 'npm-cache');
  if (codexHome) { mkdirSync(tmp, { recursive: true }); mkdirSync(npmCache, { recursive: true }); }
  const env = { BATUTA_PONTE: h.env.BATUTA_PONTE, ...(codexHome ? { CODEX_HOME: codexHome, TEMP: tmp, TMP: tmp, TMPDIR: tmp, npm_config_cache: npmCache } : {}) }; // npm_config_yes é dos agentes: o orquestrador do dono não herda
  return {
    ok: true, motor, cmd: exe, args: [...pre, ...h.args(retomar, sessionId)], env, retomar, sessionId, aviso,
    rotulo: `${NOME_HARNESS[motor]}${modelo ? ` · ${modelo}` : ''}${semSandbox ? ' · sem sandbox (política do hub)' : ''}`, eventos: h.eventos, cfg: h.cfg, codexHome,
    sandbox, semSandbox, avisoSandbox: semSandbox ? avisoSemSandbox(plataforma, sonda) : null,
    // O que o Estúdio grava em orquestrador.json (id da conversa e o harness dela).
    reg: { harness: motor, ...(sessionId ? { sessionId } : { sessionId: null }), nome, ...(retomar ? {} : { criada: new Date().toISOString() }), ...(reg.sessionId && !retomar ? { anterior: reg.sessionId } : {}) },
  };
}
