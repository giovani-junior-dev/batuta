// Alvos de escrita de um comando de shell (bash e PowerShell), para a política do orquestrador (W9, GAP F). No Windows o Codex do
// orquestrador roda sem sandbox: a escrita por shell (`echo x > src/x.js`, `cp a src/`, `sed -i`, `Set-Content`, `node -e`) precisa
// passar pelo MESMO limite de escrita da ferramenta de arquivo. Aqui só se acham os alvos; quem julga é politica-orq.mjs.
//   alvosDeEscrita(comando, cwd) → { alvos: [caminho absoluto], inseguro: motivo | null }
// Falha fechada: comando que escreve e cujo alvo não dá para ler com segurança (variável, crase, subshell, glob, código inline que
// monta o caminho) volta `inseguro`. Comando sem escrita (leitura, git, o hub) volta sem alvos e sem motivo.
import { isAbsolute, resolve } from 'node:path';
import { DESTINO_NULO, SEPARADOR, lexar } from './shell-lexar.mjs';

const nomeDe = (p) => String(p).replace(/^.*[\\/]/, '').replace(/\.(exe|cmd|bat|ps1)$/i, '').toLowerCase();
const SHELLS = new Set(['bash', 'sh', 'zsh', 'dash', 'ksh', 'fish', 'cmd', 'powershell', 'pwsh']);
const CD = new Set(['cd', 'pushd', 'set-location', 'sl', 'chdir']);
// Todos os argumentos que não são opção são alvo (rm a b, touch a, mkdir -p a, tee -a f).
const TODOS = new Set(['rm', 'rmdir', 'unlink', 'shred', 'del', 'erase', 'rd', 'touch', 'mkdir', 'md', 'tee', 'truncate']);
// Cmdlets do PowerShell: o alvo é -Path/-FilePath/-LiteralPath ou o primeiro argumento posicional (o resto é dado: -Value, texto).
const PS_UM = new Set(['set-content', 'sc', 'add-content', 'ac', 'out-file', 'clear-content', 'clc', 'new-item', 'ni', 'remove-item', 'ri', 'rename-item', 'rni', 'ren', 'set-item', 'si']);
const COPIA = new Set(['cp', 'install', 'ln', 'copy', 'cpi', 'copy-item', 'xcopy', 'robocopy']);
const MOVE = new Set(['mv', 'move', 'mi', 'move-item']);

// Escreve, ou pode escrever, no texto sem os literais entre aspas (usado quando o comando não se deixa ler).
const PODE_ESCREVER = /(^|[^\d&>])>>?\s*(?!&|\/dev\/null\b|nul\b|\$null\b)[^\s|&;]|\b(?:Set-Content|Add-Content|Out-File|New-Item|Copy-Item|Move-Item|Remove-Item|Rename-Item|Clear-Content|tee|mv|cp|touch|mkdir|rm|rmdir|del|erase|install|ln|truncate|shred|robocopy|xcopy|dd|sc|ac|ni|ri|mi|cpi|ren|rni|md|rd)\b|\bsed\s+(?:-\w*i|--in-place)|\bperl\s+-\w*i|\b(?:writeFile|appendFile|createWriteStream|copyFile|rename|unlink|rmSync|mkdirSync)\w*\s*\(/i;
const semLiterais = (t) => String(t).replace(/"(?:[^"\\]|\\.)*"|'[^']*'/g, '""');

// Heredoc: o corpo é dado (texto de arquivo), não comando. Sai antes de ler o comando.
const HEREDOC = /<<-?\s*(['"]?)([A-Za-z_][\w-]*)\1[^\n]*\n[\s\S]*?\n[ \t]*\2[ \t]*(?=\n|$)/g;
const tirarHeredoc = (t) => String(t).replace(HEREDOC, (m) => m.slice(0, m.indexOf('\n')));

const ESCRITAS_JS = 'writeFileSync|appendFileSync|writeFile|appendFile|createWriteStream|copyFileSync|copyFile|cpSync|cp|renameSync|rename|rmSync|rm|unlinkSync|unlink|mkdirSync|mkdir|rmdirSync|rmdir|truncateSync|truncate|symlinkSync|symlink|linkSync|link';
/** Código inline de node/deno/bun: alvos literais das escritas; escrita com alvo montado, processo filho ou eval = inseguro. */
function codigoJs(codigo, alvo) {
  const todas = [...codigo.matchAll(new RegExp(`\\b(?:${ESCRITAS_JS})\\s*\\(`, 'g'))].length;
  let lidas = 0;
  for (const m of codigo.matchAll(new RegExp(`\\b(?:${ESCRITAS_JS})\\s*\\(\\s*(['"\`])((?:(?!\\1)[^\\\\$])*)\\1`, 'g'))) { alvo(m[2]); lidas++; }
  if (todas > lidas) return 'o código escreve arquivo com o caminho montado';
  if (/\b(?:child_process|spawn|spawnSync|exec|execSync|execFile|execFileSync|fork|eval|Function)\b|\bimport\s*\(/.test(codigo)) return 'o código chama processo, eval ou import dinâmico';
  if (/\b(?:openSync|open)\s*\(/.test(codigo) && /['"`](?:w|a|wx|ax|r\+|w\+|a\+)['"`]/.test(codigo)) return 'o código abre arquivo para escrita';
  return null;
}
/** Código inline de python: open() em modo de escrita com caminho literal vira alvo; o resto que escreve é inseguro. */
function codigoPython(codigo, alvo) {
  let lidas = 0;
  for (const m of codigo.matchAll(/\bopen\s*\(\s*(['"])((?:(?!\1)[^\\])*)\1\s*,\s*(['"])[^'"]*[wax+][^'"]*\3/g)) { alvo(m[2]); lidas++; }
  const abre = [...codigo.matchAll(/\bopen\s*\([^)]*['"][^'"]*[wax+][^'"]*['"]/g)].length;
  if (abre > lidas) return 'o código abre arquivo para escrita com o caminho montado';
  if (/\b(?:write_text|write_bytes|shutil|subprocess|os\.system|os\.(?:remove|unlink|rename|replace|makedirs|mkdir|rmdir)|pathlib)\b/.test(codigo)) return 'o código escreve ou apaga arquivo, ou chama processo';
  return null;
}

/** Valor da opção `-Nome valor` / `--nome=valor` / `-n valor` (primeira que casar), ou null. */
function valorDa(args, re) {
  for (let i = 0; i < args.length; i++) {
    const m = /^(--?[\w-]+)=(.*)$/.exec(args[i]);
    if (m && re.test(m[1])) return m[2];
    if (re.test(args[i]) && args[i + 1] !== undefined) return args[i + 1];
  }
  return null;
}

export function alvosDeEscrita(comando, cwd = process.cwd()) {
  const alvos = [];
  let inseguro = null;
  const nega = (m) => { inseguro ||= m; };

  const analisar = (texto, base, fundo) => {
    if (fundo > 3) return nega('comando aninhado demais');
    const limpo = tirarHeredoc(texto);
    const toks = lexar(limpo);
    if (!toks) { if (PODE_ESCREVER.test(semLiterais(limpo))) nega('o comando escreve e o alvo não dá para ler (variável, crase, barra ou aspas abertas)'); return; }
    let dir = base;
    let seg = [];
    const alvo = (p) => {
      const x = String(p);
      if (!x || DESTINO_NULO.test(x)) return;
      if (/[*?[{]/.test(x)) return nega(`alvo com glob (${x})`);
      alvos.push(isAbsolute(x) || /^[a-zA-Z]:[\\/]/.test(x) ? x : resolve(dir, x));
    };
    const positionais = (args) => args.filter((a) => !a.startsWith('-')).flatMap((a) => a.split(','));
    const verbo = (w) => {
      const nome = nomeDe(w[0]);
      const args = w.slice(1);
      const pos = args.filter((a) => !a.startsWith('-'));
      if (CD.has(nome)) { if (pos[0]) dir = resolve(dir, pos[0]); return; }
      if (SHELLS.has(nome)) {
        const i = args.findIndex((a) => /^(?:-\w*c\w*|\/[a-z]*c[a-z]*|-command|-encodedcommand)$/i.test(a));
        if (i >= 0 && /encodedcommand/i.test(args[i])) return nega('PowerShell -EncodedCommand');
        if (i >= 0 && args[i + 1] !== undefined) analisar(args.slice(i + 1).join(' '), dir, fundo + 1);
        return;
      }
      if (['node', 'nodejs', 'deno', 'bun'].includes(nome)) {
        const i = args.findIndex((a) => /^(?:-e|-p|--eval|--print)$/.test(a));
        if (i >= 0) { const m = codigoJs(args.slice(i + 1).join(' '), alvo); if (m) nega(m); }
        return;
      }
      if (['python', 'python3', 'py'].includes(nome)) {
        const i = args.findIndex((a) => a === '-c');
        if (i >= 0) { const m = codigoPython(args.slice(i + 1).join(' '), alvo); if (m) nega(m); }
        return;
      }
      if (['perl', 'ruby', 'php'].includes(nome)) {
        if (args.some((a) => /^-\w*i/.test(a) && nome === 'perl')) return nega('perl -i edita arquivo no lugar');
        const i = args.findIndex((a) => /^-(?:e|r)$/.test(a));
        if (i >= 0 && /\b(?:open|print\s+\{|unlink|rename|system|exec|File|IO|write|rm)\b|[>|]/.test(args.slice(i + 1).join(' '))) nega(`${nome} inline que pode escrever`);
        return;
      }
      if (TODOS.has(nome)) { for (const a of pos) alvo(a); return; }
      if (PS_UM.has(nome)) {
        const p = valorDa(args, /^-(?:path|filepath|literalpath)$/i) ?? pos[0];
        for (const a of String(p ?? '').split(',')) if (a) alvo(a);
        const n = valorDa(args, /^-name$/i);
        if (n && p) alvo(resolve(dir, p, n));
        return;
      }
      if (COPIA.has(nome)) {
        const t = valorDa(args, /^(?:-t|--target-directory|-destination)$/i);
        if (t) { alvo(t); return; }
        if (!pos.length) return;
        if (nome === 'ln' || ['cp', 'install', 'copy'].includes(nome)) alvo(pos[pos.length - 1]); else alvo(pos[1] ?? pos[pos.length - 1]);
        return;
      }
      if (MOVE.has(nome)) {
        const t = valorDa(args, /^(?:-t|--target-directory|-destination)$/i);
        for (const a of positionais(args)) alvo(a);
        if (t) alvo(t);
        return;
      }
      if (nome === 'sed') {
        if (!args.some((a) => /^-\w*i/.test(a) || a === '--in-place' || a.startsWith('--in-place='))) return;
        const comScript = args.some((a) => /^(?:-e|-f|--expression|--file)/.test(a));
        for (const a of comScript ? pos : pos.slice(1)) alvo(a);
        return;
      }
      if (nome === 'dd') { for (const a of args) if (/^of=/.test(a)) alvo(a.slice(3)); return; }
      if (nome === 'curl') {
        const o = valorDa(args, /^(?:-o|--output)$/);
        if (o) alvo(o);
        if (args.some((a) => /^(?:-\w*O\w*|--remote-name|--remote-name-all)$/.test(a))) nega('curl -O grava com o nome remoto');
        return;
      }
      if (nome === 'wget') { const o = valorDa(args, /^(?:-O|--output-document)$/); alvo(o ?? valorDa(args, /^(?:-P|--directory-prefix)$/) ?? '.'); return; }
      if (['invoke-webrequest', 'iwr', 'invoke-restmethod', 'irm'].includes(nome)) { const o = valorDa(args, /^-outfile$/i); if (o) alvo(o); return; }
      if (nome === 'tar') { if (args.some((a) => /^-?\w*x\w*$/.test(a) || a === '--extract')) alvo(valorDa(args, /^(?:-C|--directory)$/) ?? '.'); return; }
      if (nome === 'unzip') { alvo(valorDa(args, /^-d$/) ?? '.'); return; }
      if (nome === 'expand-archive') { alvo(valorDa(args, /^-destinationpath$/i) ?? '.'); }
    };
    const fecha = () => { const w = seg; seg = []; if (w.length) verbo(w); };
    for (let i = 0; i < toks.length; i++) {
      const t = toks[i];
      if (t.p !== undefined) { seg.push(t.p); continue; }
      if (SEPARADOR.has(t.op) || t.op === '(' || t.op === ')') { fecha(); continue; }
      const prox = toks[i + 1];
      if (t.op === '>' || t.op === '>>' || t.op === '>|' || t.op === '&>' || t.op === '&>>') {
        if (prox?.p === undefined) return nega('redirecionamento sem alvo legível');
        alvo(prox.p); i++; continue;
      }
      if (t.op === '>&') { if (prox?.p !== undefined && !/^(?:\d|-)$/.test(prox.p)) alvo(prox.p); i++; continue; }
      if (t.op === '<') { if (prox?.op === '<') i++; if (toks[i + 1]?.p !== undefined) i++; continue; } // entrada e heredoc: leitura
      return nega(`operador ${t.op}`);
    }
    fecha();
  };
  analisar(String(comando || ''), cwd, 0);
  return { alvos, inseguro };
}
