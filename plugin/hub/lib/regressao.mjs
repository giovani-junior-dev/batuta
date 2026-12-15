// E5/T8: regressão com dono. Quando a suíte de aceite da integração quebra, o gap diz de quem era o teste (o commit, a demanda
// e a fase que o criaram, pela história do git) e qual commit da demanda atual o quebrou. Só git e leitura de texto: sem agente.
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, posix } from 'node:path';
import { git } from './git.mjs';
import { ehCodigoDeProduto, ehTeste } from './test-guard.mjs';
import { extrairFalhas, falhasDoLog } from './verify-falhas.mjs';

const norm = (f) => String(f || '').replace(/\\/g, '/').replace(/^\.\//, '');
const linhas = (s) => String(s || '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);

/**
 * Arquivos de teste que falharam na saída do runner, relativos à raiz do repo. `pasta` é a pasta onde o runner rodou
 * (relativa à raiz, '' ou '.' para a raiz). Lê os formatos de falhasDoLog/extrairFalhas; sem isso, cai em qualquer caminho de
 * teste que exista citado na saída (runner sem reporter TAP).
 */
export function arquivosQuebrados(saida, wt, pasta = '') {
  const dir = norm(pasta) === '.' ? '' : norm(pasta).replace(/\/$/, '');
  const cwd = dir ? join(wt, dir) : wt;
  const aRaiz = (a) => norm(dir ? posix.join(dir, norm(a)) : norm(a));
  const achados = new Set();
  for (const f of falhasDoLog(saida, 50, cwd)) if (f.arquivo) achados.add(aRaiz(f.arquivo));
  for (const a of extrairFalhas(saida, 50).arquivos) achados.add(aRaiz(a));
  const existentes = [...achados].filter((a) => existsSync(join(wt, a)));
  if (existentes.length) return existentes;
  const texto = String(saida || '').replace(/\x1b\[[0-9;]*[A-Za-z]/g, '');
  const candidatos = new Set();
  for (const m of texto.matchAll(/(?:file:\/\/\/?)?([A-Za-z]:)?[\w@./\\ -]*?([\w.-]+\.(?:[cm]?[jt]sx?|py|go|rs|rb))(?::\d+(?::\d+)?)?/g)) {
    const bruto = norm(m[0].replace(/^file:\/+/, '').replace(/:\d+(?::\d+)?$/, ''));
    const rel = norm(posix.relative(norm(wt), bruto.replace(/^\/?([A-Za-z]:)/, '$1')));
    for (const c of [rel, aRaiz(bruto), aRaiz(m[2])]) if (c && !c.startsWith('..') && existsSync(join(wt, c)) && ehTeste(c)) { candidatos.add(c); break; }
  }
  return [...candidatos];
}

/** Demanda (slug) e fase do assunto de um commit do hub (`feat(<slug>): dev-N tentativa T`, slug de fase `mae--fase`). */
export function demandaDoCommit(assunto) {
  const m = /^[a-z]+\(([^)]+)\)[!:]/i.exec(String(assunto || '').trim());
  if (!m) return { demanda: null, fase: null };
  const [mae, fase] = m[1].split('--');
  return { demanda: mae, fase: fase || null };
}

/**
 * Quem criou o teste: o commit mais antigo que adicionou o arquivo antes da base da demanda atual. `null` se o arquivo não existia
 * na base (teste da própria demanda: não é regressão) ou se a história não responde.
 * @returns {{ commit: string, assunto: string, demanda: string|null, fase: string|null } | null}
 */
export function donoDoTeste(wt, arquivo, base) {
  if (git(wt, ['cat-file', '-e', `${base}:${arquivo}`], { permitirFalha: true }) === null) return null;
  const saida = git(wt, ['log', '--diff-filter=A', '--no-renames', '--format=%h%x09%s', base, '--', arquivo], { permitirFalha: true });
  const ult = linhas(saida).pop(); // a mais antiga
  if (!ult) return null;
  const [commit, ...resto] = ult.split('\t');
  const assunto = resto.join('\t');
  return { commit, assunto, ...demandaDoCommit(assunto) };
}

/** Módulos relativos que o teste importa (`import ... from './x'`, `require('./x')`), resolvidos a arquivos existentes da raiz. */
function importadosPor(wt, arquivo) {
  let texto = '';
  try { texto = readFileSync(join(wt, arquivo), 'utf8'); } catch { return []; }
  const out = [];
  for (const m of texto.matchAll(/(?:from\s+|require\s*\(\s*|import\s*\(\s*|import\s+)['"](\.{1,2}\/[^'"]+)['"]/g)) {
    const base = posix.normalize(posix.join(dirname(arquivo), m[1]));
    for (const ext of ['', '.mjs', '.js', '.cjs', '.ts', '.tsx', '.jsx', '/index.js', '/index.mjs', '/index.ts']) {
      if (existsSync(join(wt, base + ext)) && /\.[a-z]+$/i.test(base + ext)) { out.push(base + ext); break; }
    }
  }
  return out;
}

/**
 * Commits da demanda atual (base..HEAD, sem merges) que podem ter quebrado o teste, do mais novo ao mais antigo: os que mexeram
 * no que o teste importa; sem importação legível, os que mexeram em código de produto. É indício, não bisect: o hub não roda a suíte
 * em cada commit.
 * @returns {Array<{ commit: string, assunto: string, arquivos: string[] }>}
 */
export function commitsQuebradores(wt, base, arquivoDoTeste, cfg = {}) {
  const lista = linhas(git(wt, ['log', '--no-merges', '--format=%h%x09%s', `${base}..HEAD`], { permitirFalha: true })).map((l) => {
    const [commit, ...r] = l.split('\t');
    const arquivos = linhas(git(wt, ['show', '--no-renames', '--name-only', '--format=', commit], { permitirFalha: true })).map(norm);
    return { commit, assunto: r.join('\t'), arquivos };
  });
  const importados = new Set(importadosPor(wt, arquivoDoTeste));
  const porImport = lista.filter((c) => c.arquivos.some((a) => importados.has(a)));
  if (porImport.length) return porImport;
  return lista.filter((c) => c.arquivos.some((a) => ehCodigoDeProduto(a, cfg)));
}

/**
 * Gaps da suíte de aceite que quebrou. Um por teste quebrado: cita o arquivo, a demanda/fase/commit que criou o teste (quando ele já
 * existia na base: regressão) e o commit que o quebrou. Teste que nasceu nesta demanda é falha da própria demanda (sem dono antigo).
 * O dono do gap é o `dev-N` do commit que quebrou (pelo assunto do commit do hub), ou `*`.
 * @param {{ pasta?: string, pastasTeste?: string[], cmd?: string, log?: string }} cfg
 */
export function gapsDaSuiteDeAceite(wt, base, saida, cfg = {}) {
  const arquivos = arquivosQuebrados(saida, wt, cfg.pasta || '');
  const cmdInfo = cfg.cmd ? ` Comando: ${cfg.cmd}.` : ''; const log = cfg.log ? ` Log: ${cfg.log}.` : '';
  if (!arquivos.length) return [{ dono: '*', tipo: 'aceite_quebrado', descricao: `a suíte de aceite falhou e o hub não conseguiu apontar o arquivo.${cmdInfo}${log}`, evidencia: cfg.cmd || 'qualidade.cmd' }];
  return arquivos.map((arquivo) => {
    const dono = donoDoTeste(wt, arquivo, base);
    const quem = commitsQuebradores(wt, base, arquivo, cfg);
    const culpado = quem[0];
    const origem = dono
      ? `regressão: o teste foi criado pela story "${dono.demanda || '?'}"${dono.fase ? ` (fase ${dono.fase})` : ''} no commit ${dono.commit} ("${dono.assunto}")`
      : 'teste criado nesta demanda';
    const por = culpado ? ` Quebrou no commit ${culpado.commit} ("${culpado.assunto}")${quem.length > 1 ? `; outros candidatos: ${quem.slice(1, 4).map((c) => c.commit).join(', ')}` : ''}.` : ' Commit que quebrou: não identificado no diff da demanda.';
    return {
      dono: /\bdev-(\d+)\b/.exec(culpado?.assunto || '')?.[0] || '*', tipo: dono ? 'regressao' : 'aceite_quebrado', arquivo,
      descricao: `teste de aceite quebrado em ${arquivo}. ${origem}.${por} Conserte o código, não o teste.${cmdInfo}${log}`,
      evidencia: arquivo, ...(dono ? { story: dono.demanda, fase_story: dono.fase, commit_teste: dono.commit } : {}), ...(culpado ? { commit_quebrou: culpado.commit } : {}),
    };
  });
}
