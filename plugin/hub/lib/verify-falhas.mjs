import { spawnSync } from 'node:child_process';
import { relative, isAbsolute, normalize, dirname, resolve, sep } from 'node:path';
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export const VARS_DO_ESTUDIO = ['AGY_SDLC_DENTRO_ESTUDIO', 'AGY_SDLC_ORQ', 'AGY_SDLC_ORQ_TOKEN', 'BATUTA_PAPEL', 'AGY_SDLC_UNIT', 'AGY_SDLC_ESTUDIO_ORIGENS', 'AGY_SDLC_ESTUDIO_REGISTRAR', 'CLAUDE_CODE_DISABLE_BG_SHELL_PRESSURE_REAP'];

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

// E1: o texto do verify diz que algo estourou o tempo (teste de 5 s com a máquina ocupada, suíte inteira).
// Marcas de timeout dos corredores: node:test ("test timed out after Nms", "Promise resolution is still pending",
// ERR_TEST_FAILURE com timed out/cancelledByParent), vitest ("Test timed out in Nms", "Hook timed out in"), jest
// ("Exceeded timeout of N ms", "thrown: \"Exceeded timeout"), mocha ("Timeout of Nms exceeded") e ETIMEDOUT. A palavra solta
// "timeout" (nome de teste, opção de config) não conta.
const TEXTO_TIMEOUT = /\b(?:test|hook|suite|teste)\s+timed\s+out\b|timed out after \d+|timed out in \d+|\bETIMEDOUT\b|exceeded timeout of \d+|timeout of \d+\s*m?s exceeded|ERR_TEST_FAILURE[^\n]*(?:timed out|cancelledByParent)|cancelledByParent[^\n]*timed out/i;
export const falhouPorTimeout = (texto) => TEXTO_TIMEOUT.test(String(texto || ''));
// Máquina sem fôlego: além dos timeouts de teste, o RPC do worker do vitest que não responde ("[vitest-worker]: Timeout
// calling \"onTaskUpdate\"", "Timeout calling fetch") e worker que morre por memória.
const TEXTO_CARGA = /\[vitest-(?:worker|pool)\]|\bTimeout calling\b|worker (?:exited|terminated) unexpectedly|ERR_WORKER_OUT_OF_MEMORY|heap out of memory/i;
// Timeout assíncrono da Testing Library: "Timed out in waitFor", "exceeded timeout" solto e o "Unable to find an element" de
// findBy*/waitFor (o timeout padrão de 1000 ms estoura com a máquina ocupada e a mensagem não diz "timeout"). O "Unable to
// find" de um getBy* é falha real: só conta quando a saída cita findBy*/waitFor.
const TEXTO_TIMEOUT_ASSINCRONO = /timed out in waitFor|exceeded (?:the )?timeout/i;
const TEXTO_NAO_ACHOU = /Unable to find an element/i;
const TEXTO_ESPERA_ASSINCRONA = /\bfind(?:All)?By[A-Z]\w*|\bwaitFor(?:Element\w*)?\b/;
const timeoutAssincrono = (texto) => TEXTO_TIMEOUT_ASSINCRONO.test(texto) || (TEXTO_NAO_ACHOU.test(texto) && TEXTO_ESPERA_ASSINCRONA.test(texto));
export const sinaisDeCarga = (texto) => { const t = String(texto || ''); return falhouPorTimeout(t) || TEXTO_CARGA.test(t) || timeoutAssincrono(t); };
/** O arquivo da falha é um dos tocados? Corredor de subpasta (cd apps/crm && vitest) imprime o caminho relativo a ela. */
const tocou = (tocados, f) => tocados.some((m) => m === f || m.endsWith(`/${f}`));
/**
 * Falha que é da máquina, não do código: sinais de carga (timeout de teste, RPC do worker do vitest) e todos os arquivos
 * com falha lidos (pelo menos um) fora do que os devs tocaram. Vale no build, na mãe do enxame e no verify da base.
 */
export function falhaDeCarga(texto, tocados, cwd) {
  if (!sinaisDeCarga(texto)) return false;
  const arquivos = [...new Set([...extrairFalhas(texto).arquivos, ...falhasDoLog(texto, 20, cwd).map((f) => f.arquivo).filter(Boolean)])];
  return arquivos.length > 0 && arquivos.every((f) => !tocou(tocados, f));
}

const SEM_COR = /\x1b\[[0-9;]*[A-Za-z]/g;
const normalArq = (a) => String(a).replace(/\\/g, '/').replace(/^\.\//, '');
const ehCaminho = (a) => /^[^\s>:'"`]+\.[A-Za-z0-9]{1,6}$/.test(a || '');
// Linha de falha com o arquivo: vitest/jest "FAIL  arq > ...", "× arq > ...", tsc "arq(1,2): error TS" e "arq:1:2 - error TS".
const MARCAS = [
  { re: /^\s*FAIL\s+(\S+)/, seguinte: true },
  { re: /^\s*[×✗✕❌]\s+(\S+)?/, seguinte: false },
  { re: /^\s*(\S+?)\(\d+,\d+\): error TS\d+/ },
  { re: /^\s*(\S+?):\d+:\d+ - error TS\d+/ },
  { re: /^\s*not ok \d+ - / },
  { re: /^\s*● / },
  { re: /^\s*\d+:\d+\s+error\s/ },
];

/**
 * Linhas que dizem o que falhou (vitest, jest, tsc, eslint, TAP) e os arquivos citados nelas, na ordem em que aparecem.
 * Depois de um "FAIL arquivo" entra também a linha seguinte (a mensagem do erro). Linhas sem repetição, até `max`.
 */
export function extrairFalhas(texto, max = 20) {
  const linhas = String(texto || '').replace(SEM_COR, '').split(/\r?\n/);
  const out = []; const arquivos = [];
  const pega = (l) => { const t = l.trim().slice(0, 240); if (t && !out.includes(t) && out.length < max) out.push(t); };
  for (let i = 0; i < linhas.length; i++) {
    const l = linhas[i];
    const marca = MARCAS.find((m) => m.re.test(l));
    if (!marca) continue;
    pega(l);
    const arq = l.match(marca.re)[1];
    if (arq && ehCaminho(normalArq(arq)) && !arquivos.includes(normalArq(arq))) arquivos.push(normalArq(arq));
    const prox = linhas[i + 1];
    if (marca.seguinte && prox && prox.trim() && !MARCAS.some((m) => m.re.test(prox))) pega(prox);
  }
  return { linhas: out, arquivos };
}

/**
 * Gap de verify reprovado. Vai na frente o que o dev precisa (o caminho do log, os arquivos e as linhas de falha); o resto
 * (comando, resumo da saída) depois: o prompt da correção corta o texto. opts: { log, completa } (completa: a saída inteira).
 */
export function descricaoGapVerify(falhas, comando, saida, opts = {}) {
  const nomes = (falhas || []).map((f) => typeof f === 'string' ? f : f.nome);
  const linhas = (falhas || []).map((f) => typeof f === 'string' ? `- ${f}` : `- ${f.nome} — ${f.erro}${f.arquivo ? ` (${f.arquivo})` : ''}`);
  const ex = extrairFalhas(opts.completa || saida);
  const arquivos = [...new Set([...(falhas || []).map((f) => f?.arquivo).filter(Boolean), ...ex.arquivos])];
  const motivo = nomes.length ? `verify da integração falhou: ${nomes.length} teste(s): ${nomes.slice(0, 5).join('; ')}`
    : arquivos.length ? `verify da integração falhou em ${arquivos.slice(0, 5).join(', ')}` : 'verify da integração falhou';
  const cabeca = [
    `verify falhou depois do merge.${opts.log ? ` Log completo: ${opts.log}` : ''}`,
    ...(arquivos.length ? [`Arquivos com falha: ${arquivos.slice(0, 10).join(', ')}`] : []),
    ...(linhas.length ? linhas : []),
    ...(ex.linhas.length ? ['Linhas de falha:', ...ex.linhas] : []),
    `Comando: ${comando}`,
  ];
  return { motivo, descricao: `${cabeca.join('\n')}\n\n${saida}`, falhas: nomes, ...(arquivos.length ? { arquivo: arquivos[0], evidencia: arquivos[0], arquivos } : {}), ...(opts.log ? { log: opts.log } : {}) };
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
