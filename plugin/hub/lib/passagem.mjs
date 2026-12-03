// Passagem de bastão: quando a mesma tarefa recomeça em outra sessão (cota, troca de motor, queda), a nova recebe um
// resumo do que a anterior fez. Determinístico: git do worktree + eventos gravados, sem modelo.
// Tudo o que veio do agente anterior (nomes de arquivo, títulos, fala) vai mascarado em linhas "> ": como toda quebra
// de linha é refeita aqui, nenhum texto citado consegue sair da citação.
import { execFileSync } from 'node:child_process';
import { existsSync, lstatSync, readdirSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { mudancas, proibido } from './git.mjs';
import { mascarar } from './mascarar.mjs';
import { COTA } from './motores.mjs';
import { secaoPassagem } from './prompts.mjs';
import { anexarJsonl, gravarJson, lerJson, lerJsonl, norm } from './util.mjs';

export const LIMITE = 6000;
const MAX_ARQUIVOS = 50;
const MAX_PASSOS = 15;
const MAX_FALA = 1500;
const DESCARTE = 200; // começo de fala antiga, cortada sem máscara

// Máquina carregada (vários agentes e suítes juntos) deixa o git lento: 15 s já estourou. Estourar o tempo não é
// "sem commit" nem "sem git": cair calado no plano B daria uma lista errada. Lança, e a passagem registra o erro.
// O git é síncrono e trava o hub enquanto roda: um prazo só para cada operação (início do run, passagem), dividido
// entre as chamadas dela. Esgotou, as que faltam nem começam. `relogio` existe para o teste adiantar o tempo.
export const relogio = { agora: () => Date.now() };
const prazoTotal = () => Number(process.env.AGY_SDLC_GIT_TIMEOUT_MS) || 60000;
let prazo = null;
function comPrazo(fn) {
  const fora = prazo === null;
  if (fora) prazo = relogio.agora() + prazoTotal();
  try { return fn(); } finally { if (fora) prazo = null; }
}
function rodarGit(wt, args) {
  const resta = (prazo ?? relogio.agora() + prazoTotal()) - relogio.agora();
  if (resta <= 0) throw Object.assign(new Error(`git ETIMEDOUT: prazo do git esgotado (${prazoTotal()} ms)`), { code: 'ETIMEDOUT' });
  return execFileSync('git', ['--no-optional-locks', ...args], { cwd: wt, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], windowsHide: true, timeout: resta, maxBuffer: 32 * 1024 * 1024 });
}
const tentar = (fn, padrao = null) => { try { return fn(); } catch (e) { if (e.code === 'ETIMEDOUT') throw e; return padrao; } };

/** HEAD da pasta no início do run, ou null (sem commit, sem git, sem pasta). */
export const commitDe = (wt) => tentar(() => rodarGit(wt, ['rev-parse', '--verify', '--quiet', 'HEAD']).trim() || null);

/** Corta em n caracteres com reticências, sem partir um par substituto. */
function cortar(texto, n) {
  if (texto.length <= n) return texto;
  return `${texto.slice(0, Math.max(0, n - 3)).replace(/[\uD800-\uDBFF]$/, '')}...`;
}
/** Sem cores do terminal, sem controles e sem caracteres que invertem a leitura. */
const limpar = (t) => String(t ?? '').replace(/\x1b\][\s\S]*?(?:\x07|\x1b\\)|\x1b\[[0-9;?]*[ -/]*[@-~]/g, '')
  .replace(/\r\n?|[\v\f\x85\p{Zl}\p{Zp}]/gu, '\n').replace(/[\x00-\x08\x0e-\x1f\x7f-\x9f\p{Bidi_Control}\p{Cs}]/gu, '');
// Mascara antes de cortar: um segredo partido ao meio escaparia da máscara.
const umaLinha = (t, n) => cortar(mascarar(limpar(t)).replace(/\s+/g, ' ').trim(), n);
const citar = (t) => t.split('\n').map((l) => `> ${l}`.trimEnd()).join('\n');

const assinatura = (arq) => tentar(() => { const s = lstatSync(arq); return `${s.size}:${s.mtimeMs}`; }, 'apagado');
/** O que já está sujo na pasta (sobra do preparo, por exemplo): { nome: assinatura }. Barato: tamanho e data. */
export const sujosDe = (wt) => Object.fromEntries(arquivosAlterados(wt, null).map((a) => [a.nome, assinatura(join(wt, a.nome))]));
/** Guarda no run o ponto de partida dele e devolve as opções com o commit inicial. Nunca lança. */
export function marcarInicio(o) {
  let commitInicio = null;
  try { comPrazo(() => { commitInicio = commitDe(o.cwd); gravarJson(join(o.runDir, 'inicio.json'), { commitInicio, sujos: sujosDe(o.cwd) }); }); } catch { /* sem ponto de partida: a passagem usa o HEAD */ }
  return { ...o, commitInicio };
}

/**
 * Arquivos alterados na pasta desde `commit`: [{ nome, mais, menos, novo }]. É o que está solto na pasta mais o que o
 * agente commitou. Com `base` (branch da integração), o que veio dela ao sincronizar é dos outros e fica de fora.
 */
export function arquivosAlterados(wt, commit, { base = null } = {}) {
  // Pasta que não é a raiz de um worktree (recriada à mão): o git responderia pelo repositório de cima.
  if (tentar(() => rodarGit(wt, ['rev-parse', '--show-prefix']).trim()) !== '') return [];
  const medir = ['--numstat', '-z', '-M', '--no-ext-diff', '--no-textconv'];
  const bruto = tentar(() => rodarGit(wt, ['diff', ...medir, 'HEAD', '--']));
  if (bruto === null) return tentar(() => mudancas(wt).ok, []).map((nome) => ({ nome }));
  const out = [];
  let commitado = '';
  if (/^[0-9a-f]{7,64}$/i.test(commit || '')) {
    const log = (...fora) => tentar(() => rodarGit(wt, ['log', '--format=', '--no-merges', ...medir, `${commit}..HEAD`, ...fora, '--']));
    const daBase = base && tentar(() => rodarGit(wt, ['rev-parse', '--abbrev-ref', 'HEAD']).trim()) !== base;
    commitado = (daBase ? log('--not', `refs/heads/${base}`) : null) ?? log() ?? '';
  }
  // -z: "mais\tmenos\tnome\0"; renomeado: "mais\tmenos\t\0antigo\0novo\0".
  const partes = `${bruto}\0${commitado}`.split('\0').map((x) => x.replace(/^\n+(?=[\d-]+\t)/, ''));
  for (let i = 0; i < partes.length; i++) {
    const m = partes[i].match(/^(\d+|-)\t(\d+|-)\t([\s\S]*)$/);
    if (!m) continue;
    const antigo = m[3] ? null : partes[++i];
    const nome = m[3] || partes[++i];
    const ja = out.find((a) => a.nome === nome);
    if (ja) { ja.antigo ||= antigo; if (ja.mais !== '-' && m[1] !== '-') { ja.mais = String(+ja.mais + +m[1]); ja.menos = String(+ja.menos + +m[2]); } }
    else out.push({ nome, antigo, mais: m[1], menos: m[2], apagado: !existsSync(join(wt, nome)) });
  }
  const novos = tentar(() => rodarGit(wt, ['ls-files', '--others', '--exclude-standard', '-z']), '').split('\0').filter(Boolean);
  return [...out, ...novos.map((nome) => ({ nome, novo: true }))].filter((a) => a.nome && !proibido(a.nome));
}

function linhaArquivo(a) {
  const nome = umaLinha(a.antigo ? `${a.antigo} -> ${a.nome}` : a.nome, 180);
  if (a.novo) return `${nome} (novo)`;
  if (a.apagado) return `${nome} (apagado)`;
  return a.mais === undefined ? nome : a.mais === '-' ? `${nome} (binário)` : `${nome} (+${a.mais} -${a.menos})`;
}

// A TUI cortava o título cru em 140: num registro antigo, a última palavra pode ser meio segredo.
const tituloInteiro = (t) => (String(t).length === 140 ? String(t).replace(/\S*$/, '') : t);

/** Passos do agente, com o resultado de cada um. O fim de um passo junta com o começo dele (o ACP manda os dois). */
export function passosDe(ev) {
  const passos = [];
  let daSessao = []; // o id do passo só vale dentro da sessão
  const novo = (p) => { passos.push(p); daSessao.push(p); };
  for (const e of ev) {
    if (e.tipo === 'inicio') daSessao = [];
    if (e.tipo !== 'passo' || e.ferramenta === 'prompt') continue; // 'prompt' é o hub mandando texto à TUI
    const fim = e.status === 'completed' ? 'ok' : e.status === 'failed' ? 'falhou' : null;
    if (e.toolCallId) {
      // O OpenCode abre com o nome da ferramenta e fecha com o título de verdade: casa pelo id e fica o último título.
      const p = daSessao.findLast((x) => x.id === e.toolCallId);
      if (p && !(p.fim && !fim)) { p.fim = fim || p.fim; p.titulo = e.titulo || p.titulo; }
      else if (e.titulo || e.ferramenta) novo({ id: e.toolCallId, titulo: e.titulo || e.ferramenta, fim });
      continue;
    }
    const abertos = fim ? daSessao.filter((p) => !p.id && !p.fim && (!e.titulo || p.titulo === e.titulo)) : [];
    if (fim && abertos.length && (e.titulo || abertos.length === 1)) { abertos[0].fim = fim; continue; }
    if (fim && !e.titulo && abertos.length) continue; // não dá para saber de qual passo é
    if (e.titulo || e.ferramenta) novo({ titulo: e.titulo || e.ferramenta, fim });
  }
  return passos.map(({ titulo, fim }) => ({ titulo, fim }));
}

const AVISO_API = /⚠\s*[A-Z_]+\s*\(code \d{3}\)/;
/** Última fala do agente, sem os avisos de cota e de API. */
function falaDe(ev) {
  for (const e of [...ev].reverse()) {
    if (e.tipo !== 'texto') continue;
    let t = limpar(e.trecho);
    // Registro antigo: o fim da fala foi cortado cru, e o começo pode ser um segredo (ou o rótulo dele) partido ao meio.
    // Mascara com o rótulo ainda inteiro, depois descarta um trecho fixo até o fim da palavra.
    if (!e.mascarado) t = t.replace(/^(?:(?!-----BEGIN)[\s\S])*?-----END [A-Z ]{0,30}PRIVATE KEY-----/, '***');
    t = mascarar(t);
    if (!e.mascarado && String(e.trecho).length >= 1500) t = t.slice(DESCARTE).replace(/^\S*\s*/, '');
    t = t.split('\n').filter((l) => !COTA.test(l) && !AVISO_API.test(l)).join('\n').replace(/\n{3,}/g, '\n\n').trim();
    if (t) return t;
  }
  return '';
}

const lerSessao = (runDir) => tentar(() => lerJson(join(runDir, 'sessao.json'), {}), {}) || {};
const nomeMotor = (m) => umaLinha(m?.modelo ? `${m.motor} (${m.modelo})` : m?.motor || 'desconhecido', 120);

function montar({ runDir, wt, commitInicio, sujos = {}, base, de, para, motivo }) {
  const runs = [].concat(runDir);
  const ev = runs.flatMap((d) => lerJsonl(join(d, 'eventos.jsonl')));
  const arquivos = arquivosAlterados(wt, commitInicio, { base }).filter((a) => !Object.hasOwn(sujos, a.nome) || sujos[a.nome] !== assinatura(join(wt, a.nome)));
  const passos = passosDe(ev);
  if (!arquivos.length && !passos.length) return null;

  const antes = lerSessao(runs[runs.length - 1]).cwd;
  let origem = `### De onde veio\n${citar([`motor anterior: ${nomeMotor(de)}`, `motor desta sessão: ${nomeMotor(para)}`, `motivo: ${umaLinha(motivo, 400)}`].join('\n'))}`;
  if (antes && norm(antes) !== norm(wt)) origem += `\nA sessão anterior trabalhou em outra pasta. A sua é a indicada na tarefa: não use a antiga, mesmo que um passo a cite.\n${citar(`pasta antiga: ${umaLinha(antes, 300)}`)}`;
  const fim = '### O que falta\nA tarefa original, acima, segue valendo inteira.';
  const partes = [origem];
  // O essencial entra primeiro (motivo, arquivos); passos e fala ficam com o espaço que sobra.
  let resta = LIMITE - origem.length - fim.length - 4;
  const secao = (titulo, corpo) => {
    const t = `### ${titulo}\n${corpo}`;
    if (t.length + 2 > resta) return false;
    partes.push(t); resta -= t.length + 2; return true;
  };

  if (!arquivos.length) secao('Arquivos alterados na sua pasta', 'Nenhum. Se algum passo abaixo editou um arquivo, essa edição não está nesta pasta.');
  else {
    const linhas = arquivos.slice(0, MAX_ARQUIVOS).map((a) => citar(linhaArquivo(a)));
    for (let n = linhas.length; n > 0; n--) if (secao(`Arquivos alterados na sua pasta (${arquivos.length})`, [...linhas.slice(0, n), ...(arquivos.length > n ? [`(e mais ${arquivos.length - n})`] : [])].join('\n'))) break;
  }
  const ultimos = passos.slice(-MAX_PASSOS).map((p) => citar(`[${p.fim || 'sem resultado'}] ${umaLinha(tituloInteiro(p.titulo), 160)}`));
  for (let n = ultimos.length; n > 0; n--) if (secao(`Últimos passos da sessão anterior (${n})`, ultimos.slice(-n).join('\n'))) break;

  // Muita quebra de linha engorda a citação (2 caracteres por linha): corta até caber.
  const fala = falaDe(ev);
  for (let n = Math.min(MAX_FALA, fala.length); n > 0; n -= 50) if (secao('Última fala do agente anterior (citação)', citar(cortar(fala, n)))) break;
  return { texto: [...partes, fim].join('\n\n'), arquivos: arquivos.length, passos: passos.length };
}

/**
 * Resumo do que a sessão anterior fez, até 6.000 caracteres, ou null se ela não fez nada.
 * @param {object} o { runDir (um, ou lista do mais antigo ao mais novo), wt, commitInicio, sujos, base (branch da integração), de: { motor, modelo }, para, motivo }
 */
export function resumoDePassagem(o) { return montar(o)?.texto ?? null; }

/**
 * Runs do mesmo agente, na mesma tentativa do estágio, que ficaram sem terminar logo antes deste (build-1, build-1b...),
 * do mais antigo ao mais novo. É o caso de quem parou por cota sem reserva e foi retomado depois.
 */
export function runsInterrompidos(runDir) {
  const nome = basename(runDir), run = basename(dirname(runDir)), raiz = dirname(dirname(runDir));
  const base = run.match(/^(.+?-\d+)(?:[b-z]|-\d+)?$/)?.[1];
  if (!base) return [];
  const daTentativa = (d) => d !== run && d.startsWith(base) && /^(?:[b-z]|-\d+)?$/.test(d.slice(base.length));
  const irmaos = tentar(() => readdirSync(raiz), []).filter(daTentativa).map((d) => join(raiz, d, nome)).filter((d) => existsSync(join(d, 'sessao.json')))
    .map((d) => ({ d, s: lerSessao(d) })).sort((a, b) => String(a.s.inicio).localeCompare(String(b.s.inicio)));
  const out = [];
  for (const { d, s } of irmaos.reverse()) { if (s.fim && !s.erro) break; out.unshift(d); }
  return out;
}

/**
 * Opções da nova sessão com a seção "Passagem de bastão" no prompt (ou as mesmas, se não há o que passar).
 * Nunca lança: sem resumo, a sessão segue com o prompt original e o motivo fica em eventos.jsonl.
 * @param {object} o opções do executar() da nova sessão
 * @param {{ runs: string[], motivo: string }} anterior pastas de run já usadas pela tarefa, da mais antiga à mais nova
 */
export function aplicarPassagem(o, { runs, motivo }) {
  if (!runs?.length) return o;
  const eventos = join(o.runDir, 'eventos.jsonl');
  const para = { motor: o.motor || 'agy', modelo: o.modelo || null };
  let de = null;
  try {
    const s = lerSessao(runs[runs.length - 1]);
    de = { motor: s.motor || 'agy', modelo: s.modelo || null };
    const r = comPrazo(() => montar({ runDir: runs, wt: o.cwd, commitInicio: lerSessao(runs[0]).commitInicio || o.commitInicio, sujos: tentar(() => lerJson(join(runs[0], 'inicio.json'), {}), {})?.sujos, base: o.base, de, para, motivo }));
    if (!r) return o;
    const prompt = `${o.prompt}\n${secaoPassagem({ resumo: r.texto, resultado: join(o.runDir, 'resultado.json') })}`;
    anexarJsonl(eventos, { tipo: 'passagem', de: nomeMotor(de), para: nomeMotor(para), arquivos: r.arquivos, passos: r.passos });
    return { ...o, prompt };
  } catch (e) {
    tentar(() => anexarJsonl(eventos, { tipo: 'passagem', de: nomeMotor(de), para: nomeMotor(para), erro: umaLinha(e.message, 300) }));
    return o;
  }
}
