// Cliente ACP (Agent Client Protocol) para `agy acp`: JSON-RPC 2.0, uma mensagem por linha no stdio.
import { execFileSync, spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { EventEmitter } from 'node:events';
import { definicaoAcp } from './mcps.mjs';
import { fileURLToPath } from 'node:url';

export function mcpCanal({ runDir, papel, cwd, token }) {
  const script = fileURLToPath(new URL('../mcp-batuta.mjs', import.meta.url));
  return { name: 'batuta', command: process.execPath, args: [script, '--sessao', cwd], env: [
    { name: 'BATUTA_RUN_DIR', value: runDir }, { name: 'BATUTA_PAPEL', value: papel },
    { name: 'BATUTA_CWD', value: cwd }, { name: 'BATUTA_TOKEN', value: token },
  ] };
}

export function agyBin() {
  // AGY_SDLC_AGY_BIN permite trocar o binário (testes usam o agy falso em Node).
  if (process.env.AGY_SDLC_AGY_BIN) return process.env.AGY_SDLC_AGY_BIN.split('|');
  const base = process.platform === 'win32'
    ? join(process.env.LOCALAPPDATA || '', 'agy', 'bin', 'agy.exe')
    : join(process.env.HOME || '', '.local', 'bin', 'agy');
  return [base];
}

/** process.env + env do motor; valor null/undefined remove a variável (segredo que o processo filho não herda). */
export function montarEnv(env) {
  // O canal MCP do orquestrador (token) e a identidade do canal nunca chegam a um agente por herança.
  const base = { ...process.env };
  for (const k of Object.keys(base)) if (/^BATUTA_/.test(k) || k === 'AGY_SDLC_ORQ_TOKEN') delete base[k];
  if (!env) return base;
  const r = { ...base, ...env };
  for (const [k, v] of Object.entries(env)) if (v === null || v === undefined) delete r[k];
  return r;
}

export class AcpClient extends EventEmitter {
  /**
   * @param {object} o
   * @param {string[]} [o.args] argumentos extras depois de `acp` (ex.: ['--agent', 'sdlc-dev'])
   * @param {(req: object) => object} o.onPermission devolve { optionId } ou null para cancelar
   */
  constructor({ args = [], onPermission, cwd, comando = null, env = null } = {}) {
    super();
    // comando: [binário, ...argumentos até o "acp"] do motor; sem ele, o agy.
    const [cmd, ...pre] = comando || [...agyBin(), 'acp'];
    this.proc = spawn(cmd, [...pre, ...args], { stdio: ['pipe', 'pipe', 'pipe'], cwd, windowsHide: true, env: montarEnv(env) });
    this.nextId = 1;
    this.pending = new Map();
    this.onPermission = onPermission;
    this.buf = '';
    this.stderr = '';
    this.vivo = true;
    this.proc.stdout.on('data', (d) => this._data(d));
    this.proc.stderr.on('data', (d) => { this.stderr = (this.stderr + d.toString('utf8')).slice(-4000); });
    this.proc.on('exit', (code, sinal) => {
      this.vivo = false;
      for (const [, r] of this.pending) r.rej(new Error(`acp saiu (code=${code} sinal=${sinal})`));
      this.pending.clear();
      this.emit('exit', { code, sinal });
    });
    this.proc.on('error', (e) => { this.vivo = false; this.emit('exit', { code: -1, erro: e.message }); });
  }

  _data(d) {
    this.buf += d.toString('utf8');
    let i;
    while ((i = this.buf.indexOf('\n')) >= 0) {
      const linha = this.buf.slice(0, i).trim();
      this.buf = this.buf.slice(i + 1);
      if (!linha) continue;
      let m;
      try { m = JSON.parse(linha); } catch { continue; }
      if (m.id !== undefined && !m.method) {
        const r = this.pending.get(m.id);
        if (r) { this.pending.delete(m.id); m.error ? r.rej(Object.assign(new Error(`${m.error.message || 'erro acp'}${typeof m.error.data?.details === 'string' ? `: ${m.error.data.details}` : ''}`), { acp: m.error })) : r.res(m.result); }
      } else if (m.method && m.id !== undefined) {
        this._request(m);
      } else if (m.method === 'session/update') {
        this.emit('update', m.params?.update || {}, m.params?.sessionId);
      }
    }
  }

  _request(m) {
    let result;
    if (m.method === 'session/request_permission') {
      let escolha = null;
      try { escolha = this.onPermission ? this.onPermission(m.params) : null; } catch (e) { escolha = null; }
      result = escolha?.optionId
        ? { outcome: { outcome: 'selected', optionId: escolha.optionId } }
        : { outcome: { outcome: 'cancelled' } };
    } else {
      // fs/* e terminal/* não são anunciados no initialize; responder erro padrão.
      this._send({ jsonrpc: '2.0', id: m.id, error: { code: -32601, message: `metodo nao suportado: ${m.method}` } });
      return;
    }
    this._send({ jsonrpc: '2.0', id: m.id, result });
  }

  _send(obj) {
    if (!this.vivo) return;
    try { this.proc.stdin.write(JSON.stringify(obj) + '\n'); } catch { /* processo morrendo */ }
  }

  call(method, params, timeoutMs = 0) {
    return new Promise((res, rej) => {
      if (!this.vivo) return rej(new Error('agy acp nao esta rodando'));
      const id = this.nextId++;
      let t = null;
      // O estouro só vale depois de ler o que já chegou no stdout: com o event loop preso (trabalho síncrono longo no mesmo
      // processo), a fase dos timers roda antes da leitura de I/O e a resposta pronta perdia para o timer. O setImmediate
      // deixa a fase de I/O passar primeiro.
      if (timeoutMs > 0) t = setTimeout(() => setImmediate(() => { if (this.pending.delete(id)) rej(new Error(`timeout ${method}`)); }), timeoutMs);
      this.pending.set(id, { res: (v) => { if (t) clearTimeout(t); res(v); }, rej: (e) => { if (t) clearTimeout(t); rej(e); } });
      this._send({ jsonrpc: '2.0', id, method, params });
    });
  }

  /** agentCapabilities do último initialize (ex.: loadSession): o OpenCode só reabre sessão se anunciar. */
  capacidades = {};

  async initialize(timeoutMs = 90000) {
    const r = await this.call('initialize', {
      protocolVersion: 1,
      clientCapabilities: { fs: { readTextFile: false, writeTextFile: false }, terminal: false },
    }, timeoutMs);
    this.capacidades = r?.agentCapabilities || {};
    return r;
  }

  /** `meta`: o _meta do pedido (Claude: settingSources vazio, para não carregar a config pessoal do usuário). */
  newSession(cwd, mcpServers = [], meta = null) { return this.call('session/new', { cwd, mcpServers, ...(meta ? { _meta: meta } : {}) }, 120000); }
  loadSession(sessionId, cwd, mcpServers = [], meta = null) { return this.call('session/load', { sessionId, cwd, mcpServers, ...(meta ? { _meta: meta } : {}) }, 120000); }
  /** session/set_config_option (modo, modelo e esforço dos adaptadores Claude e Codex). */
  setConfig(sessionId, configId, value) { return this.call('session/set_config_option', { sessionId, configId, value }, 30000); }
  prompt(sessionId, texto) { return this.call('session/prompt', { sessionId, prompt: [{ type: 'text', text: texto }] }); }
  cancel(sessionId) { this._send({ jsonrpc: '2.0', method: 'session/cancel', params: { sessionId } }); }

  kill() { try { this.proc.kill(); } catch { /* já morto */ } }

  /**
   * Encerra e ESPERA o processo sair: o kill() só pede (no Windows o processo some depois). Passado o teto, mata à força
   * (com os filhos) e espera mais um pouco. Quando volta, o processo do agente não existe mais.
   */
  async encerrar(tetoMs = 5000) {
    const saiu = () => this.proc.exitCode !== null || this.proc.signalCode !== null;
    if (saiu()) return true;
    const esperar = (ms) => new Promise((resolve) => {
      const fim = () => { clearTimeout(t); this.proc.off('exit', fim); resolve(saiu()); };
      const t = setTimeout(fim, ms);
      this.proc.once('exit', fim);
      if (saiu()) fim();
    });
    this.kill();
    if (await esperar(tetoMs)) return true;
    try {
      if (process.platform === 'win32') execFileSync('taskkill', ['/PID', String(this.proc.pid), '/T', '/F'], { windowsHide: true, stdio: 'ignore' });
      else this.proc.kill('SIGKILL');
    } catch { /* já saiu */ }
    return esperar(2000);
  }
}

/** Converte o nome de um servidor MCP conhecido na entrada `mcpServers` do ACP. */
/** Origens equivalentes (127.0.0.1 e localhost na mesma porta), no formato do --allowed-origins do Playwright MCP. */
export function origensPermitidas(urls = []) {
  const out = new Set();
  for (const u of urls) {
    try {
      const x = new URL(u);
      out.add(x.origin);
      if (['127.0.0.1', 'localhost'].includes(x.hostname)) for (const h of ['127.0.0.1', 'localhost']) out.add(`${x.protocol}//${h}${x.port ? `:${x.port}` : ''}`);
    } catch { /* url inválida: ignora */ }
  }
  return [...out];
}

/** Caminhos do Google Chrome estável, onde o Playwright MCP procura por padrão (`--browser chrome`). */
export function caminhosChrome(plat = process.platform, env = process.env) {
  if (plat === 'win32') return [env.PROGRAMFILES, env['PROGRAMFILES(X86)'], env.LOCALAPPDATA].filter(Boolean).map((b) => join(b, 'Google', 'Chrome', 'Application', 'chrome.exe'));
  if (plat === 'darwin') return ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'];
  return ['/opt/google/chrome/chrome'];
}

/**
 * Sem Google Chrome instalado (VPS), o MCP usa o Chromium do próprio Playwright (`npx playwright install chromium`).
 * Sem isso o MCP só falha na primeira ação do tester ("Chromium distribution 'chrome' is not found").
 */
export function argsNavegador({ temChrome = caminhosChrome().some((p) => existsSync(p)) } = {}) {
  return temChrome ? [] : ['--browser', 'chromium'];
}

/**
 * Navegador visível do tester (team.json → e2e.navegador_visivel): só com tela, isto é, Windows, macOS ou Linux com DISPLAY.
 * Na VPS (Linux sem tela) segue headless, com noVNC. Com um DISPLAY de Xvfb ela conta como tela: o navegador abre na tela virtual (aceito). Visível ou não, o perfil continua limpo (--isolated).
 */
export function navegadorSemJanela({ visivel = false, plat = process.platform, env = process.env } = {}) {
  if (visivel !== true) return true;
  return plat === 'win32' || plat === 'darwin' ? false : !(env.DISPLAY || env.WAYLAND_DISPLAY);
}

export function mcpServer(nome, { saida, origens, visivel = false, plat, env } = {}) {
  // `npx` puro: o agy resolve no Windows (provado no spike F0).
  // --output-dir: snapshots/logs do Playwright vão para a pasta do run, nunca para o código (achado do E2E A).
  // --caps devtools: browser_start_video/browser_start_tracing, para o tester gravar vídeo e trace do e2e.
  // --allowed-origins: o navegador do tester só chega ao app em teste (vale para qualquer motor; no OpenCode o pedido
  // de permissão do MCP vem sem a URL, então a trava fica no próprio MCP).
  if (nome === 'playwright') return { name: 'playwright', command: 'npx', args: ['-y', '@playwright/mcp@latest', '--isolated', ...(navegadorSemJanela({ visivel, plat, env }) ? ['--headless'] : []), '--caps', 'devtools', ...argsNavegador(), ...(saida ? ['--output-dir', saida] : []), ...(origens?.length ? ['--allowed-origins', origens.join(';')] : [])], env: [] };
  if (nome === 'agent-desktop') return { name: 'agent-desktop', command: 'agent-desktop', args: ['mcp'], env: [] };
  // Qualquer outro: a definição que um dos motores já tem (menu Apps → liberar para o papel).
  const d = definicaoAcp(nome);
  if (d) return d;
  throw new Error(`MCP desconhecido: ${nome} (adicione no menu Apps do Estúdio)`);
}
