// Léxico do shell (bash e PowerShell) para a política: palavras e operadores, com null quando há expansão que impede provar o alvo.
// Usado pela política dos agentes (tester) e pela do orquestrador (alvos de escrita por shell).
export const DESTINO_NULO = /^(?:\/dev\/null|nul|\$null)$/i;
export const SEPARADOR = new Set(['&&', '||', ';', '|', '&', '\n']);

/** Quebra o comando em palavras e operadores. `null` quando há expansão (`$VAR`, `$(`, crase, `%VAR%`) ou aspas abertas. */
export function lexar(cmd) {
  const toks = [];
  let atual = ''; let tem = false; let aspas = '';
  const fim = () => { if (tem) toks.push({ p: atual }); atual = ''; tem = false; };
  for (let i = 0; i < cmd.length; i++) {
    const c = cmd[i];
    if (aspas) {
      if (c === aspas) { aspas = ''; continue; }
      if (aspas === '"' && c === '\\' && cmd[i + 1] === '"') return null;
      if (aspas === '"' && (c === '`' || (c === '$' && !/[?]/.test(cmd[i + 1] || '')))) return null;
      atual += c; continue;
    }
    if (c === '"' || c === "'") { aspas = c; tem = true; continue; }
    if (c === '\\') return null; // fora de aspas a barra escapa no shell e vira outro caminho: não dá para provar
    if (c === '`' || (c === '$' && cmd[i + 1] !== '?') || c === '%') return null;
    if (/\s/.test(c)) { fim(); if (c === '\n') toks.push({ op: '\n' }); continue; }
    const dois = cmd.slice(i, i + 2); const tres = cmd.slice(i, i + 3);
    const op = tres === '&>>' ? tres : ['&&', '||', '>>', '>&', '>|', '&>'].includes(dois) ? dois : /[;|&<>()]/.test(c) ? c : null;
    if (op) {
      // "2>" e "2>>": o descritor gruda no operador
      if (/^\d+$/.test(atual) && op[0] === '>' && tem) { atual = ''; tem = false; }
      fim(); toks.push({ op }); i += op.length - 1; continue;
    }
    atual += c; tem = true;
  }
  if (aspas) return null;
  fim();
  return toks;
}
