import path from 'node:path';

const FERRAMENTAS_REDE = /\b(curl|wget|Invoke-WebRequest|Invoke-RestMethod|iwr|irm)\b/i;
const URL_REGEX = /https?:\/\/[^\s"'<>`]+/gi;
const CAMINHO_WINDOWS = /^[a-z]:[\\/]/i;
const DESTINO_DINAMICO = /[$%*?]/;

function dentroDoCwd(destino, cwd) {
  if (!cwd) return false;
  const win = CAMINHO_WINDOWS.test(cwd) || CAMINHO_WINDOWS.test(destino) || cwd.includes('\\');
  const p = win ? path.win32 : path;
  const base = p.resolve(cwd);
  const alvo = p.resolve(base, destino);
  const rel = p.relative(base, alvo);
  return rel === '' || (rel !== '..' && !rel.startsWith(`..${p.sep}`) && !p.isAbsolute(rel));
}

function argumentos(cmd) {
  return String(cmd).match(/"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|[^\s]+/g)?.map((x) => x.replace(/^(?:"([\s\S]*)"|'([\s\S]*)')$/, (_, a, b) => a ?? b)) || [];
}

function temOperadorShell(cmd) {
  let quote = '';
  for (let i = 0; i < cmd.length; i++) {
    const c = cmd[i];
    if (quote) {
      if (c === quote && cmd[i - 1] !== '\\') quote = '';
      continue;
    }
    if (c === '"' || c === "'") quote = c;
    else if (';&|>\n\r'.includes(c) || c === '`' || (c === '$' && cmd[i + 1] === '(')) return true;
  }
  return false;
}

/** Decide se curl/wget/Invoke-* está limitado à rede e aos arquivos do worktree. */
export function comandoDeRedeLocal(cmd, { rede = [], cwd } = {}) {
  const texto = String(cmd || '');
  if (!FERRAMENTAS_REDE.test(texto)) return { ok: false, motivo: 'não é comando de rede local' };
  if (temOperadorShell(texto)) return { ok: false, motivo: 'sintaxe de shell não permitida' };
  const urls = [...texto.matchAll(URL_REGEX)].map((m) => m[0].replace(/[),.;]+$/, ''));
  if (!urls.length) return { ok: false, motivo: 'sem URL' };
  for (const valor of urls) {
    let host;
    try { host = new URL(valor).hostname.toLowerCase(); } catch { return { ok: false, motivo: 'URL inválida' }; }
    if (!rede.some((h) => String(h).toLowerCase() === host)) return { ok: false, motivo: 'host fora da rede permitida' };
  }
  const args = argumentos(texto);
  const ferramenta = args[0]?.split(/[\\/]/).at(-1).toLowerCase();
  if (!['curl', 'curl.exe', 'wget', 'wget.exe', 'invoke-webrequest', 'invoke-restmethod', 'iwr', 'irm'].includes(ferramenta)) {
    return { ok: false, motivo: 'sintaxe de rede não permitida' };
  }
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (/^@.+/.test(arg) || /^-T(?:.+)?$|^--upload-file(?:=|$)|^-F(?:.+)?$|^--form(?:-string)?(?:=|$)/i.test(arg) || /^(?:-d|--data)(?:@|=).*@/i.test(arg) || (/^-d$|^--data(?:=|$)/i.test(arg) && args[i + 1]?.startsWith('@'))) {
      return { ok: false, motivo: 'envio de arquivo' };
    }
    let destino = null;
    if (/^(?:-o|--output|-OutFile|-out-file|--output-document)$/i.test(arg)) {
      destino = args[i + 1];
      if (!destino || destino.startsWith('-')) return { ok: false, motivo: 'saída fora do worktree' };
    } else if (/^-O$/i.test(arg)) {
      if (!/^curl$/i.test(args[0])) {
        destino = args[i + 1];
        if (!destino || destino.startsWith('-')) return { ok: false, motivo: 'saída fora do worktree' };
      }
    }
    else {
      const m = arg.match(/^(?:-o|--output|--output-document|-OutFile|--out-file)=(.+)$/i);
      const combinado = arg.match(/^-o(.+)$/i);
      if (m) destino = m[1];
      else if (combinado) destino = combinado[1];
    }
    if (destino && (DESTINO_DINAMICO.test(destino) || /^~(?:[\\/]|$)/.test(destino))) {
      return { ok: false, motivo: 'saída fora do worktree' };
    }
    if (destino && !dentroDoCwd(destino, cwd)) return { ok: false, motivo: 'saída fora do worktree' };
    if (i === 0 || URL_REGEX.test(arg)) { URL_REGEX.lastIndex = 0; continue; }
    URL_REGEX.lastIndex = 0;
    if (/^(?:-L|--location|-s|--silent|-S|--show-error|-I|--head|--fail|--fail-with-body|-q|--quiet|--no-verbose)$/i.test(arg)) continue;
    if (/^(?:-o|--output|-OutFile|-out-file|--output-document|-O|-Uri)$/i.test(arg)) { i++; continue; }
    if (/^(?:--output|--output-document|-OutFile|--out-file)=/i.test(arg) || /^-o.+/i.test(arg)) continue;
    return { ok: false, motivo: 'argumento de rede não permitido' };
  }
  return { ok: true };
}
