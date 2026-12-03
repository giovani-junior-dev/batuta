// Lições da revisão: regras gerais do projeto que o reviewer, o tester e o orquestrador aprenderam, e que entram como
// notas no prompt das próximas demandas. Arquivo local, fora do git: .agy-sdlc/licoes.json
//   [{ id, texto, chave, vezes, criada, ultima, vale_desde_demanda, origem: { slug, run, papel }, esquecida }]
// vale_desde_demanda: a primeira demanda que recebeu a lição no prompt (null = ainda nova).
// O texto é escrito por agente: uma linha, sem controle, com segredo mascarado, até 300 caracteres.
import { randomBytes } from 'node:crypto';
import { closeSync, existsSync, linkSync, mkdirSync, openSync, readFileSync, renameSync, rmSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { versionado } from './confiados.mjs';
import { mascarar } from './mascarar.mjs';
import { lerPipeline } from './pipeline.mjs';
import { agora, anexarJsonl, gravarJson, lerJson, lerJsonl } from './util.mjs';

const MAX_POR_RESULTADO = 3;
const MAX_LIDAS = 10; // itens do resultado que chegam a ser lidos: o resto é descartado sem limpar
const MAX_TEXTO = 300;
const arqLicoes = (repo) => join(repo, '.agy-sdlc', 'licoes.json');
// Versionado veio de outra máquina pelo repositório: não vale aqui. icase: no Windows "Licoes.json" é o mesmo arquivo.
const doRepositorio = (repo) => versionado(repo, ':(icase).agy-sdlc/licoes.json');

/** Uma linha, sem controles nem caracteres invisíveis, segredo mascarado e até 300 caracteres. */
export function limparLicao(texto) {
  const linha = String(texto ?? '').slice(0, 1000).replace(/\p{Cf}/gu, '').replace(/[\p{Cc}\p{Zl}\p{Zp}]/gu, ' ').replace(/\s+/g, ' ').trim();
  return [...mascarar(linha)].slice(0, MAX_TEXTO).join('').trim(); // mascara antes do corte: segredo pela metade escaparia
}

/** Chave de repetição: minúsculas, espaços unidos, sem ponto final. */
export const chaveDe = (texto) => String(texto).normalize('NFC').toLowerCase().replace(/\s+/g, ' ').trim().replace(/[.\s]+$/, '');

const ordem = (a, b) => (Number(b.vezes) || 0) - (Number(a.vezes) || 0) || String(b.ultima).localeCompare(String(a.ultima));

/** Lições ordenadas e limpas (o arquivo pode ter sido mexido à mão). Arquivo ilegível lança erro: nada é sobrescrito. */
function ler(repo) {
  const lista = lerJson(arqLicoes(repo), []);
  if (!Array.isArray(lista)) throw new Error('licoes.json não é uma lista');
  return lista.filter((l) => typeof l?.texto === 'string').map((l) => ({ ...l, texto: limparLicao(l.texto), chave: chaveDe(l.chave || l.texto) })).filter((l) => l.chave).sort(ordem);
}

const TRAVA_VENCE_MS = 5000; // cada uso leva milissegundos: trava mais velha que isso é de um processo que caiu
const vencida = (arq) => Date.now() - statSync(arq).mtimeMs > TRAVA_VENCE_MS;

/** Tira a trava vencida. Renomeia antes de apagar: só quem renomeou apaga; se veio uma trava nova, devolve. */
function tirarVencida(trava) {
  if (!vencida(trava)) return;
  const minha = `${trava}.${randomBytes(6).toString('hex')}`;
  renameSync(trava, minha);
  try { if (!vencida(minha)) linkSync(minha, trava); } finally { rmSync(minha, { force: true }); }
}

const esperar = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);

/** Uma leitura-e-gravação por vez entre processos (dois estágios e o Estúdio podem gravar juntos). */
function comTrava(repo, fn) {
  const trava = `${arqLicoes(repo)}.lock`;
  mkdirSync(dirname(trava), { recursive: true });
  const limite = Date.now() + 10000;
  for (;;) {
    let fd;
    try { fd = openSync(trava, 'wx'); } catch {
      try { tirarVencida(trava); } catch { /* outro já tirou */ }
      if (Date.now() > limite) throw new Error('licoes.json ocupado por outro processo');
      esperar(10 + Math.floor(Math.random() * 30));
      continue;
    }
    try { return fn(); } finally { closeSync(fd); try { rmSync(trava, { force: true, maxRetries: 5, retryDelay: 20 }); } catch { /* vence sozinha */ } }
  }
}

function gravar(repo, lista) {
  for (let i = 0; ; i++) {
    // No Windows a troca do arquivo falha enquanto outro processo o lê: tenta de novo.
    try { return gravarJson(arqLicoes(repo), lista.sort(ordem)); } catch (e) { if (i >= 20) throw e; esperar(25); }
  }
}

/**
 * A demanda nasceu de um gatilho (issue, cron, webhook)? Só arquivos que o time não escreve: o registro do gatilho no
 * eventos.jsonl do projeto, a marca que o init gravou no pipeline e o intent do checkout principal. Qualquer "Origem:"
 * conta: o nome dela vem de fora. Na dúvida (arquivo ilegível) lança erro e ninguém registra.
 */
export function origemExterna(repo, slug) {
  const intent = join(repo, 'intent', `${slug}.md`);
  if (existsSync(intent) && /^\s*Origem:\s*\S/im.test(readFileSync(intent, 'utf8'))) return true;
  if (lerJsonl(join(repo, '.agy-sdlc', 'eventos.jsonl')).some((e) => e.tipo === 'gatilho' && e.slug === slug)) return true;
  return existsSync(join(repo, 'specs', slug, 'pipeline.json')) && lerPipeline(repo, slug).origem_externa === true;
}

/**
 * Guarda até 3 lições. Repetida soma `vezes`; esquecida não volta.
 * @param {{ slug: string, run: string|null, papel: string }} origem
 * @returns {{ registradas: number, motivo?: string }} motivo: por que não registrou
 */
export function registrar(repo, licoes, origem) {
  const novas = new Map();
  for (const l of Array.isArray(licoes) ? licoes.slice(0, MAX_LIDAS) : []) {
    if (novas.size === MAX_POR_RESULTADO) break;
    const texto = typeof l === 'string' ? limparLicao(l) : '';
    const chave = chaveDe(texto);
    if (chave && !novas.has(chave)) novas.set(chave, texto);
  }
  if (!novas.size) return { registradas: 0 };
  if (origemExterna(repo, origem.slug)) return { registradas: 0, motivo: 'a demanda veio de um gatilho externo, e texto de fora não ensina o time' };
  if (doRepositorio(repo)) return { registradas: 0, motivo: '.agy-sdlc/licoes.json está versionado no git e não vale nesta máquina' };
  return comTrava(repo, () => {
    const lista = ler(repo);
    const t = agora();
    let registradas = 0;
    for (const [chave, texto] of novas) {
      const l = lista.find((x) => x.chave === chave);
      if (l?.esquecida) continue;
      registradas++;
      if (l) { l.vezes = (Number(l.vezes) || 0) + 1; l.ultima = t; } else {
        lista.push({ id: randomBytes(6).toString('hex'), texto, chave, vezes: 1, criada: t, ultima: t, vale_desde_demanda: null, origem: { slug: origem.slug, run: origem.run ?? null, papel: origem.papel }, esquecida: false });
      }
    }
    if (!registradas) return { registradas, motivo: 'o dono mandou esquecer' };
    gravar(repo, lista);
    return { registradas };
  });
}

/** Lições que valem para a demanda: aprendidas antes de ela começar, em outra demanda, e não esquecidas. */
export function emVigor(repo, slug, max = 20) {
  if (!existsSync(arqLicoes(repo)) || doRepositorio(repo)) return [];
  const { criado } = lerPipeline(repo, slug);
  return comTrava(repo, () => {
    const lista = ler(repo);
    const valem = lista.filter((l) => !l.esquecida && l.origem?.slug !== slug && l.criada < criado).slice(0, Math.max(0, max));
    const estreiam = valem.filter((l) => !l.vale_desde_demanda);
    for (const l of estreiam) l.vale_desde_demanda = slug;
    if (estreiam.length) gravar(repo, lista);
    return valem;
  });
}

/** Esquece a lição: fica no arquivo, sai dos prompts e não volta a ser aprendida. false = não existe. */
export function esquecer(repo, id) {
  if (!existsSync(arqLicoes(repo)) || doRepositorio(repo)) return false;
  return comTrava(repo, () => {
    const lista = ler(repo);
    const l = lista.find((x) => x.id === id);
    if (!l) return false;
    l.esquecida = true;
    gravar(repo, lista);
    return true;
  });
}

/** Todas as lições, esquecidas inclusive, das mais repetidas para as menos. */
export const listar = (repo) => (doRepositorio(repo) ? [] : ler(repo));

// ---------------------------------------------------------------- ganchos dos estágios (team.json → licoes)
/** Lições para os prompts da demanda. Falha aqui nunca para o estágio. */
export function licoesDaDemanda(repo, slug, team) {
  if (team.licoes?.ativo === false) return [];
  try { return emVigor(repo, slug, Number.isInteger(team.licoes?.max) ? team.licoes.max : 20); } catch { return []; }
}

/** Guarda as lições de um resultado e, com `runDir`, deixa o desfecho no card do agente. Falha aqui nunca para o estágio. */
export function guardarLicoes(repo, team, licoes, origem, runDir = null) {
  if (team.licoes?.ativo === false) return { registradas: 0 };
  let r;
  try { r = registrar(repo, licoes, origem); } catch (e) { r = { registradas: 0, motivo: e.message }; }
  if (runDir && (r.registradas || r.motivo)) { try { anexarJsonl(join(runDir, 'eventos.jsonl'), { tipo: 'licoes', ...r }); } catch { /* sem o aviso, segue */ } }
  return r;
}
