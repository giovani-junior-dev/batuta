// Política de permissão: responde `session/request_permission` do agy sem perguntar a ninguém.
// Regra geral: libera o que o papel precisa dentro do projeto e nega o resto. Toda decisão vai para o log.
import { dentro } from './util.mjs';

// Comandos que nenhum agy roda (git que muda história/remoto, apagar, rede, sistema).
// É uma lista de negação sobre o texto do comando: barra os caminhos comuns, não é uma caixa de areia.
// Opções globais do git (-C <dir>, -c <k=v>, --no-pager, --git-dir=...) podem vir antes do subcomando.
const GIT_OPCOES = String.raw`(?:\s+(?:-[Cc]\s+\S+|--(?:git-dir|work-tree|namespace|exec-path|config-env)(?:=\S+|\s+\S+)|--?[\w-]+(?:=\S+)?))*`;
const GIT_PROIBIDO = 'push|pull|fetch|merge|rebase|reset|checkout|switch|branch\\s+-[dD]|tag|remote|clean|stash|worktree|commit|cherry-pick|revert|am|filter-branch|update-ref|rm|restore|gc|prune|reflog|config|submodule|send-email|http-push';
const NEGAR_COMANDO = [
  new RegExp(String.raw`\bgit(\.exe)?` + GIT_OPCOES + String.raw`\s+(` + GIT_PROIBIDO + String.raw`)\b`, 'i'),
  /\bgh\s+/i,
  /(^|[\s;&|(`'"])(rm|rmdir|unlink|shred|rimraf|trash)(\.exe|\.cmd)?\s/i,
  /\b(rmdir|rd)\s+\/s/i,
  /(^|[\s;&|(])(del|erase)\s/i,
  /\b(Remove-Item|Clear-Content)\b/i,
  // Código embutido em interpretador que abre rede, roda processo ou apaga arquivo.
  /\b(node|nodejs|deno|bun|python3?|py|perl|ruby|php)(\.exe)?\s+(?:-\S+\s+)*-(e|p|c|-eval|-print)\b[\s\S]*\b(fetch|https?|net|tls|dgram|WebSocket|XMLHttpRequest|socket|urllib|requests|child_process|exec(Sync|File)?|spawn(Sync)?|fork|subprocess|system|popen|rmSync|rmdirSync|unlink(Sync)?|rimraf|shutil|remove)\b/i,
  // Segredos e rotas de controle do Estúdio: nenhum agente lê o token nem fala com o orquestrador por fora.
  /(estudio-servidor|opencode-servidor)\.json|\.agy-sdlc[\\/](portal|avisos)\.json|x-(estudio|portal)-token|\/api\/(orq|pty|vigia)\b/i,
  /\b(format|diskpart|shutdown|reg\s+(add|delete)|bcdedit|takeown|icacls|setx)\b/i,
  /\b(curl|wget|Invoke-WebRequest|Invoke-RestMethod|iwr|irm)\b/i,
  /\bnpm\s+(publish|login|adduser|token)\b/i,
  /\b(ssh|scp|sftp)\s/i,
];

function caminhos(tc) {
  const out = [];
  for (const l of tc.locations || []) if (l?.path) out.push(l.path);
  const a = tc.rawInput || tc.args || {};
  for (const k of ['Path', 'path', 'TargetFile', 'AbsolutePath', 'File', 'file_path', 'filePath', 'filepath', 'parentDir', 'DirectoryPath', 'SearchPath']) {
    if (typeof a[k] === 'string') out.push(a[k]);
  }
  return [...new Set(out)];
}

// Arquivos com segredo que nenhum papel lê: token do Estúdio e do portal, chave dos avisos, senha do servidor do OpenCode.
const SEGREDO = /([\\/](estudio-servidor|opencode-servidor)\.json|[\\/]\.agy-sdlc[\\/](portal|avisos)\.json)$/i;

// O reviewer só lê: não escreve por redirecionamento do shell (2>&1, >/dev/null e > NUL continuam livres).
const ESCREVE_POR_SHELL = /(^|[^\d&>])>>?\s*(?!&|\/dev\/null\b|nul\b|\$null\b)[^\s|&;]|\b(Set-Content|Add-Content|Out-File|New-Item|Copy-Item|Move-Item|tee|mv|cp|touch|mkdir)\b|\bsed\s+-i/i;

// Papéis que só leem: o batedor segue a mesma política do reviewer.
const SO_LEITURA = new Set(['reviewer', 'batedor']);

function comando(tc) {
  const a = tc.rawInput || tc.args || {};
  return String(a.CommandLine ?? a.command ?? a.Command ?? '');
}

function hostDe(url) {
  try { return new URL(url).hostname; } catch { return null; }
}

/**
 * @param {object} req params do session/request_permission
 * @param {object} ctx { papel, leitura: string[], escrita: string[], mcp: string[], rede: string[] }
 * @returns {{ decisao: 'permitir'|'negar', regra: string, ferramenta: string, alvo: string, optionId: string|null }}
 */
export function decidir(req, ctx) {
  const tc = req.toolCall || {};
  const nome = String(tc.name || '');
  const titulo = String(tc.title || '');
  const kind = String(tc.kind || '');
  const ps = caminhos(tc);
  let decisao = 'negar';
  let regra = 'padrao-negar';
  let alvo = ps.join(', ');

  const ehMcp = /^MCP Tool\b/i.test(titulo) || /^mcp[_:]/i.test(nome);
  if (ehMcp) {
    const ferramenta = titulo.replace(/^MCP Tool\s*/i, '') || nome;
    alvo = ferramenta;
    if (!ctx.mcp?.length) { regra = 'mcp-nao-liberado-para-papel'; }
    else {
      const a = tc.rawInput || tc.args || {};
      const url = a.url || a.URL;
      if (url && !(ctx.rede || []).includes(hostDe(url))) { regra = 'mcp-url-fora-da-rede-permitida'; alvo = url; }
      else { decisao = 'permitir'; regra = 'mcp-do-papel'; }
    }
  } else if (kind === 'execute' || /run_command|execute|shell/i.test(nome)) {
    const cmd = comando(tc);
    alvo = cmd.slice(0, 300);
    const bate = NEGAR_COMANDO.find((r) => r.test(cmd));
    if (!cmd.trim()) regra = 'comando-ilegivel';
    else if (bate) regra = `comando-proibido:${bate.source.slice(0, 40)}`;
    else if (SO_LEITURA.has(ctx.papel) && /\b(npm|pnpm|yarn)\s+(i|install|add)\b/i.test(cmd)) regra = 'reviewer-nao-instala';
    else if (SO_LEITURA.has(ctx.papel) && ESCREVE_POR_SHELL.test(cmd)) regra = 'reviewer-nao-escreve-por-shell';
    else { decisao = 'permitir'; regra = 'comando-liberado'; }
  } else if (kind === 'other' && typeof (tc.rawInput || {}).parentDir === 'string') {
    // OpenCode: acesso a pasta fora da pasta de trabalho (ex.: SPEC e resultado.json no repo principal).
    // Libera só dentro do que o papel pode ler ou escrever; a leitura e a escrita em si são pedidas de novo depois.
    const area = [...(ctx.leitura || []), ...(ctx.escrita || [])];
    if (ps.length && ps.every((p) => area.some((r) => dentro(p, r)))) { decisao = 'permitir'; regra = 'pasta-externa-no-projeto'; }
    else regra = 'pasta-externa-fora-do-projeto';
  } else if (kind === 'delete' || /delete|remove/i.test(nome)) {
    regra = 'apagar-proibido';
  } else if (ps.some((p) => SEGREDO.test(p))) {
    regra = 'arquivo-com-segredo';
  } else if (kind === 'read' || kind === 'search' || /read|list|grep|find|view/i.test(nome)) {
    if (ps.length && ps.every((p) => (ctx.leitura || []).some((r) => dentro(p, r)))) { decisao = 'permitir'; regra = 'leitura-no-projeto'; }
    else if (!ps.length) { decisao = 'permitir'; regra = 'leitura-sem-caminho'; }
    else regra = 'leitura-fora-do-projeto';
  } else if (kind === 'edit' || kind === 'move' || /write|edit|create|replace/i.test(nome)) {
    if (ps.length && ps.every((p) => (ctx.escrita || []).some((r) => dentro(p, r)))) { decisao = 'permitir'; regra = 'escrita-na-area-do-papel'; }
    else regra = 'escrita-fora-da-area-do-papel';
  } else if (kind === 'fetch' || /search_web|read_url|fetch/i.test(nome)) {
    const a = tc.rawInput || tc.args || {};
    const url = a.Url || a.url;
    if (/search_web/i.test(nome)) { decisao = 'permitir'; regra = 'busca-web'; }
    else if (url && (ctx.rede || []).includes(hostDe(url))) { decisao = 'permitir'; regra = 'url-na-rede-permitida'; }
    else regra = 'rede-fora-da-allowlist';
    alvo = url || alvo;
  }

  const opts = req.options || [];
  const quer = decisao === 'permitir' ? /allow_once/ : /reject_once/;
  const opt = opts.find((o) => quer.test(o.kind || '')) || opts.find((o) => (decisao === 'permitir' ? /allow/ : /reject|deny/).test(`${o.kind} ${o.optionId}`));
  return { decisao, regra, ferramenta: nome || titulo || kind, alvo, optionId: opt?.optionId ?? null };
}
