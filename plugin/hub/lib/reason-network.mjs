// Reason Network (daemon por computador + MCP `reason-network`: list_team, send_message, message_status, ask_user,
// check_inbox): app padrão do Batuta. O dono pode usar o oficial ou um fork self-hosted com relay próprio; por isso o
// Batuta NUNCA roda instalador, login nem join: o doctor só confere e o setup só imprime as instruções da fonte
// configurada em apps.reason_network: { binario, instrucoes, relay }. O `binario` (que o doctor executa) vem SÓ do
// apps.json da pasta do hub (do dono da máquina); o team.json mora no repo, que o agente grava, e só pode trazer texto.
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { delimiter, isAbsolute, join } from 'node:path';
import { definicaoAcp } from './mcps.mjs';
import { lerJson } from './util.mjs';

export const NOME_MCP_REASON = 'reason-network';
/** Apps que todo orquestrador deve ter. O doctor e o menu Apps leem esta lista. */
export const APPS_PADRAO = [{ nome: NOME_MCP_REASON, titulo: 'Reason Network', obrigatorio: false }];
const README_PADRAO = 'https://github.com/reason-machines/reason-network';

/** Roda o binário sem shell, só por caminho absoluto que existe: nunca interpreta nome, nem texto vindo de config. */
export function rodarPadrao(cmd, args, { spawn = spawnSync, existe = existsSync } = {}) {
  if (!isAbsolute(String(cmd || '')) || !existe(cmd)) return { ok: false, saida: '' };
  const r = spawn(cmd, args, { encoding: 'utf8', timeout: 15000, windowsHide: true, shell: false });
  return { ok: r.status === 0, saida: `${r.stdout || ''}${r.stderr || ''}`.trim() };
}
/** Acha `nome` no PATH varrendo as pastas (e PATHEXT no Windows) por conta própria, sem `where`/`which` nem shell. */
export function procurarNoPath(nome, env = process.env, plataforma = process.platform, existe = existsSync) {
  const win = plataforma === 'win32';
  // Sem shell só roda executável de verdade: no Windows, .exe e .com (.cmd/.bat precisariam de shell).
  const exts = win ? String(env.PATHEXT || '.COM;.EXE').split(';').filter((e) => /^\.(exe|com)$/i.test(e)) : [''];
  const sep = win ? ';' : delimiter;
  for (const dir of String(env.PATH || env.Path || '').split(sep).filter(Boolean)) {
    for (const ext of exts) { const c = join(dir, nome + ext); if (existe(c)) return c; }
  }
  return null;
}
const expandir = (p, home) => String(p || '').replace(/^~(?=$|[\\/])/, home);

/** Config da fonte. `binario`: só do apps.json do hub. `instrucoes`/`relay` (texto): apps.json, senão o team.json. */
export function configReason({ team = null, home = homedir(), homeHub = join(home, '.agy-sdlc') } = {}) {
  const hub = lerJson(join(homeHub, 'apps.json'), {})?.reason_network || {};
  const t = team?.apps?.reason_network || {};
  const texto = (a, b) => { const v = a || b; return v ? String(v) : null; };
  return { binario: hub.binario ? String(hub.binario) : null, instrucoes: texto(hub.instrucoes, t.instrucoes), relay: texto(hub.relay, t.relay) };
}

/** Texto do setup: só instrução, nada é executado. */
export function instrucoes(cfg = {}) {
  const linhas = [cfg.instrucoes ? `Instale e entre na rede conforme: ${cfg.instrucoes}` : `Instale conforme o README (o login é seu, no navegador): ${README_PADRAO}`];
  if (cfg.relay) {
    linhas.push(`Relay próprio (${cfg.relay}). Para entrar: 1) reason-network endpoint (mostra o id desta máquina); 2) libere o id no relay (rede-permitir); `
      + "3) noutra máquina da rede: reason-network invite --me; 4) aqui: reason-network join '<rn1-…>' --as <pessoa>.");
  }
  linhas.push('Depois: reason-network setup (liga o MCP aos agentes) e reinicie as sessões abertas.');
  return linhas.join('\n');
}

/** Estado: { binario, daemon, mcp, time }. Tudo injetável para teste (sem rede). */
export function estadoReason({ home = homedir(), plataforma = process.platform, config = {}, existe = existsSync, rodar = (c, a) => rodarPadrao(c, a, { existe }), env = process.env, definicao = definicaoAcp } = {}) {
  const ext = plataforma === 'win32' ? '.exe' : '';
  // O binário configurado só vale absoluto e existente; relativo ou inexistente é recusado (nada é executado).
  const cfgBin = config.binario ? expandir(config.binario, home) : null;
  const candidatos = [cfgBin && isAbsolute(cfgBin) && cfgBin, join(home, '.local', 'bin', `reason-network${ext}`), join(home, '.reason', 'bin', `reason-network${ext}`)].filter(Boolean);
  let bin = candidatos.find((b) => existe(b)) || null;
  if (!bin) bin = procurarNoPath('reason-network', env, plataforma, existe);
  let daemon = false; let detalheDaemon = ''; let time = null;
  if (bin) {
    const d = rodar(bin, ['doctor']);
    daemon = d.ok;
    detalheDaemon = d.saida.split(/\r?\n/)[0]?.slice(0, 120) || '';
    if (daemon) { const t = rodar(bin, ['team']); if (t.ok && t.saida) time = t.saida.split(/\r?\n/).slice(0, 8).join('\n'); }
  }
  return { binario: bin, daemon, mcp: !!definicao(NOME_MCP_REASON, { home }), time, detalheDaemon };
}

/** Itens do doctor (nunca obrigatórios). Com `fix`, só roda `reason-network setup` (liga o MCP; sem rede) se o binário existe. */
export function conferirReason({ fix = false, team = null, ...o } = {}) {
  const config = o.config || configReason({ team, home: o.home });
  const op = { ...o, config };
  let e = estadoReason(op);
  if (fix && e.binario && !e.mcp) { (o.rodar || ((c, a) => rodarPadrao(c, a, { existe: o.existe || existsSync })))(e.binario, ['setup']); e = estadoReason(op); }
  const guia = instrucoes(config);
  return [
    {
      nome: 'Reason Network (daemon)', ok: e.daemon, obrigatorio: false,
      detalhe: !e.binario ? 'binário reason-network não encontrado' : `${e.daemon ? `no ar${e.time ? `
${e.time}` : ''}` : `instalado, mas o doctor dele falhou${e.detalheDaemon ? `: ${e.detalheDaemon}` : ''}`}
(doctor e team são comandos do próprio reason-network; o daemon dele pode usar a rede)`,
      acao: !e.binario ? guia : e.daemon ? null : 'reason-network doctor (veja o motivo); o login e o join são seus',
    },
    {
      nome: 'MCP reason-network (agentes na rede)', ok: e.mcp, obrigatorio: false,
      detalhe: e.mcp ? 'presente na configuração dos agentes' : 'ausente',
      acao: e.mcp ? null : (e.binario ? 'reason-network setup (ou doctor --fix); depois reinicie as sessões abertas' : 'instale a rede primeiro (item acima)'),
    },
  ];
}
