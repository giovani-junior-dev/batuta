import { spawnSync } from 'node:child_process';
import { relative, isAbsolute, normalize, dirname, resolve, sep } from 'node:path';
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export const VARS_DO_ESTUDIO = ['AGY_SDLC_DENTRO_ESTUDIO', 'AGY_SDLC_ORQ', 'AGY_SDLC_UNIT', 'AGY_SDLC_ESTUDIO_ORIGENS', 'AGY_SDLC_ESTUDIO_REGISTRAR', 'CLAUDE_CODE_DISABLE_BG_SHELL_PRESSURE_REAP'];

export function envSemEstudio(env = process.env) {
  return Object.fromEntries(Object.entries(env).filter(([chave]) => !VARS_DO_ESTUDIO.includes(chave)));
}

function arquivoDoLocation(location, cwd) {
  let valor = String(location || '').trim().replace(/^['"]|['"]$/g, '');
  if (/^file:\/\//i.test(valor)) { try { valor = fileURLToPath(valor); } catch { return null; } }
  valor = valor.replace(/:\d+:\d+$/, '');
  if (!valor) return null;
  const absoluto = resolve(cwd, valor);
  const rel = relative(resolve(cwd), absoluto);
  if (rel === '..' || rel.startsWith(`..${sep}`) || isAbsolute(rel)) return null;
  return normalize(rel).replace(/\\/g, '/');
}

export function falhasDoLog(saida, max = 5, cwd = process.cwd()) {
  const linhas = String(saida || '').split(/\r?\n/);
  const falhas = [];
  for (let i = 0; i < linhas.length && falhas.length < max; i++) {
    const m = linhas[i].match(/^\s*not ok (\d+) - (.*)$/);
    if (!m) continue;
    let erro = '';
    let arquivo = null;
    for (let j = i + 1; j < linhas.length && !/^\s*(?:not ok |ok |# Subtest:)/.test(linhas[j]); j++) {
      const loc = linhas[j].match(/^\s*location:\s*(.*)$/);
      if (loc) arquivo = arquivoDoLocation(loc[1], cwd);
      const em = linhas[j].match(/^\s*error:\s*(.*)$/);
      if (em && !erro) {
        let texto = em[1].trim().replace(/^['"]|['"]$/g, '').replace(/^[|>-]+\s*/, '').trim();
        if (!texto) {
          for (let k = j + 1; k < linhas.length && !/^\s*(?:location:|failureType:|code:|not ok |ok |\.\.\.)/.test(linhas[k]); k++) {
            texto = linhas[k].trim().replace(/^['"]|['"]$/g, '').trim();
            if (texto && !['|', '>', '-'].includes(texto)) break;
          }
        }
        erro = texto.slice(0, 200);
      }
    }
    falhas.push({ n: Number(m[1]), nome: m[2].trim(), erro, arquivo });
  }
  return falhas;
}

export function comandoIsolado(team, arquivos) {
  const lista = arquivos.map((a) => `"${String(a).replace(/"/g, '\\"')}"`).join(' ');
  const template = team?.verify?.isolado;
  return template ? String(template).replaceAll('{arquivos}', lista) : `node --test ${lista}`;
}

export function descricaoGapVerify(falhas, comando, saida) {
  const nomes = (falhas || []).map((f) => typeof f === 'string' ? f : f.nome);
  const linhas = (falhas || []).map((f) => typeof f === 'string' ? `- ${f}` : `- ${f.nome} — ${f.erro}${f.arquivo ? ` (${f.arquivo})` : ''}`);
  return {
    motivo: nomes.length ? `verify da integração falhou: ${nomes.length} teste(s): ${nomes.slice(0, 5).join('; ')}` : 'verify da integração falhou',
    descricao: `verify falhou depois do merge (${comando}):\n${linhas.join('\n')}${linhas.length ? '\n' : ''}\n${saida}`,
    falhas: nomes,
  };
}

function argumentos(cmd, arquivos) {
  const tokens = [];
  let atual = '', aspas = '', escapado = false, noToken = false;
  for (const c of String(cmd)) {
    if (escapado) { atual += c; escapado = false; noToken = true; continue; }
    if (c === '\\' && aspas !== "'") { escapado = true; noToken = true; continue; }
    if (aspas) { if (c === aspas) aspas = ''; else atual += c; noToken = true; continue; }
    if (c === '"' || c === "'") { aspas = c; noToken = true; continue; }
    if (/\s/.test(c)) { if (noToken) tokens.push(atual); atual = ''; noToken = false; continue; }
    atual += c; noToken = true;
  }
  if (escapado) atual += '\\';
  if (noToken) tokens.push(atual);
  const result = [];
  for (const token of tokens) {
    if (token === '{arquivos}') result.push(...arquivos);
    else result.push(token);
  }
  return result;
}

export function reverificarIsolado(cwd, falhas, team, log) {
  if (!falhas?.length || falhas.some((f) => !f.arquivo)) return { status: 'sem_arquivo', saida: '' };
  const arquivos = [...new Set(falhas.map((f) => f.arquivo))];
  const raiz = resolve(cwd);
  if (arquivos.some((a) => {
    if (!a || isAbsolute(a)) return true;
    const destino = resolve(raiz, a);
    const rel = relative(raiz, destino);
    return rel === '..' || rel.startsWith(`..${sep}`) || isAbsolute(rel);
  })) return { status: 'sem_arquivo', saida: '' };
  const template = team?.verify?.isolado || 'node --test {arquivos}';
  const argv = argumentos(template, arquivos);
  if (!argv.length) return { status: 'sem_arquivo', saida: '' };
  const r = spawnSync(argv[0], argv.slice(1), { cwd, shell: false, encoding: 'utf8', timeout: (team?.verify?.timeout_s || 600) * 1000, windowsHide: true, maxBuffer: 256 * 1024 * 1024, env: envSemEstudio() });
  const saida = `${r.stdout || ''}\n${r.stderr || ''}`.trim();
  if (typeof log === 'function') log(saida);
  else if (typeof log === 'string' && log) {
    try { mkdirSync(dirname(log), { recursive: true }); writeFileSync(log, saida); } catch { /* log best-effort */ }
  }
  if (r.error?.code === 'ETIMEDOUT' || r.signal === 'SIGTERM') return { status: 'timeout', saida };
  return { status: r.status === 0 ? 'instavel' : 'reproduzida', saida };
}

export function ehAmbiente(r) {
  if (!['fail', 'erro'].includes(r?.resultado)) return false;
  const motivo = r?.motivo || '';
  return !!r.ambiente || /infra|sem[_ ]resultado|resultado\.json nao existe|repeti/i.test(motivo)
    || ((r?.negacoes || 0) > 0 && /sem[_ ]resultado|bloquead|resultado\.json nao existe/i.test(motivo));
}
