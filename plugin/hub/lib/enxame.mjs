// E4 enxame: a demanda-mãe declara fases (SPEC → "## Fases"), cada uma é uma sub-demanda `<mae>--<fase>` com time e gerente.
// Aqui ficam as partes puras: ler e validar a declaração, decidir quais fases abrem, ler o estado das fases e o git do merge.
// O estágio que roda tudo é enxame-estagios.mjs.
import { existsSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { cruzam } from './freios.mjs';
import { git, mudancas } from './git.mjs';
import { lerJson, slugValido } from './util.mjs';
import { cabePorMotor } from './vagas.mjs';
import { violacoesDoGerente } from './gerente-escrita.mjs';
import { motorDe, tetoDoMotor } from './motores.mjs';

export const slugDaFase = (mae, id) => `${mae}--${id}`;
export const pastaDaFase = (repo, mae, id) => join(repo, 'specs', mae, 'fases', id);

const SEM = /^[-—–]$/;
const lista = (c) => (!c || SEM.test(c.trim()) ? [] : c.replace(/`/g, '').split(',').map((x) => x.trim()).filter((x) => x && !SEM.test(x)));

/**
 * Fases declaradas na SPEC da mãe: seção `## Fases` com a tabela `| Fase | Depende de | Arquivos | Compartilhados |`.
 * `declarada` é false sem a seção (a demanda não é um enxame).
 */
export function lerFases(texto) {
  const linhas = String(texto || '').split(/\r?\n/);
  const ini = linhas.findIndex((l) => /^##\s+Fases\b/i.test(l));
  if (ini < 0) return { declarada: false, fases: [] };
  const fases = [];
  for (const l of linhas.slice(ini + 1)) {
    if (/^##\s/.test(l)) break;
    if (!l.trim().startsWith('|')) continue;
    const cel = l.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim());
    if (cel.every((c) => /^:?-+:?$/.test(c)) || /^fase$/i.test(cel[0])) continue;
    fases.push({ id: cel[0].replace(/`/g, ''), depende_de: lista(cel[1]), arquivos: lista(cel[2]), compartilhados: lista(cel[3]) });
  }
  return { declarada: true, fases };
}

/** Tarefas da fase: specs/<mae>/fases/<fase>/tarefas/dev-N.md → [{ n, texto }]. */
export function tarefasDaFase(repo, mae, id) {
  const dir = join(pastaDaFase(repo, mae, id), 'tarefas');
  if (!existsSync(dir)) return [];
  try {
    return readdirSync(dir).map((f) => /^dev-(\d+)\.md$/.exec(f)).filter(Boolean).map((m) => ({ n: Number(m[1]), texto: readFileSync(join(dir, m[0]), 'utf8') })).sort((a, b) => a.n - b.n);
  } catch { return []; }
}

/**
 * Erros da declaração (lista vazia = válida): id repetido ou inválido, dependência inexistente ou nela mesma, ciclo, fase sem
 * arquivo, arquivo em duas fases (`cruzam`; pasta e glob valem) e fase sem tarefa. `opts.tarefas(id)` conta as tarefas.
 */
export function validarFases(mae, fases, opts = {}) {
  const erros = [];
  if (!Array.isArray(fases) || fases.length < 2) return ['um enxame declara 2 ou mais fases em "## Fases"'];
  const ids = new Set();
  for (const f of fases) {
    if (!slugValido(f.id)) erros.push(`fase "${f.id}": id inválido (use a-z, 0-9 e -)`);
    else if (!slugValido(slugDaFase(mae, f.id))) erros.push(`fase "${f.id}": "${slugDaFase(mae, f.id)}" passa de 41 caracteres`);
    if (ids.has(f.id)) erros.push(`fase "${f.id}" repetida`);
    ids.add(f.id);
  }
  for (const f of fases) {
    for (const d of f.depende_de) {
      if (d === f.id) erros.push(`fase "${f.id}" depende de si mesma`);
      else if (!ids.has(d)) erros.push(`fase "${f.id}" depende de "${d}", que não existe`);
    }
    if (!f.arquivos.length) erros.push(`fase "${f.id}" sem arquivos: o hub não prova que ela não cruza com outra`);
  }
  // Ciclo: remove as fases sem dependência pendente até não sobrar nada que ande.
  const resta = new Map(fases.map((f) => [f.id, new Set(f.depende_de.filter((d) => ids.has(d) && d !== f.id))]));
  for (let mudou = true; mudou;) {
    mudou = false;
    for (const [id, deps] of [...resta]) if (!deps.size) { resta.delete(id); for (const o of resta.values()) o.delete(id); mudou = true; }
  }
  if (resta.size) erros.push(`ciclo de dependência entre as fases: ${[...resta.keys()].join(', ')}`);
  for (let i = 0; i < fases.length; i++) {
    for (let j = i + 1; j < fases.length; j++) {
      const comuns = fases[i].arquivos.flatMap((a) => fases[j].arquivos.filter((b) => cruzam(a, b)).map((b) => (a === b ? a : `${a} × ${b}`)));
      if (comuns.length) erros.push(`arquivo em duas fases (${fases[i].id}, ${fases[j].id}): ${[...new Set(comuns)].slice(0, 5).join(', ')}`);
    }
  }
  if (opts.tarefas) for (const f of fases) if (!opts.tarefas(f.id)) erros.push(`fase "${f.id}" sem tarefas em specs/${mae}/fases/${f.id}/tarefas/dev-N.md`);
  return erros;
}

/**
 * Gaps da revisão final da mãe com a fase dona do arquivo apontado (descrição, evidência ou falhas citam um caminho de `arquivos`
 * ou `compartilhados` de uma fase). Quem corrige é o dev de correção da mãe; a marca diz a ele de qual fase é o código.
 */
export function gapsDaMae(fases, gaps) {
  const limpo = (a) => String(a).replace(/\\/g, '/').replace(/^\.\//, '').replace(/\*.*$/, '');
  return (gaps || []).map((g) => {
    const texto = [g.descricao, g.evidencia, ...(Array.isArray(g.falhas) ? g.falhas : [])].filter(Boolean).join('\n').replace(/\\/g, '/');
    const donas = fases.filter((f) => [...f.arquivos, ...f.compartilhados].some((x) => { const y = limpo(x); return y && texto.includes(y); }));
    if (!donas.length) return g;
    return { ...g, descricao: `[fase ${donas.map((f) => `${f.id}: ${f.arquivos.join(', ')}`).join(' | ')}] ${g.descricao || ''}`.trim() };
  });
}

/** Configuração do enxame (team.json → enxame) com os padrões e os valores sãos. */
export function configEnxame(team) {
  const e = team?.enxame && typeof team.enxame === 'object' ? team.enxame : {};
  const n = (v, padrao, min = 1) => { const x = Math.floor(Number(v)); return Number.isFinite(x) && x >= min ? x : padrao; };
  return { max_fases: n(e.max_fases, 3), devs_por_fase: n(e.devs_por_fase, 5), vigia_espera_s: n(e.vigia_espera_s, 60, 0), espera_vaga_s: n(e.espera_vaga_s, 1800, 0), voltas_integracao: n(e.voltas_integracao, 2, 0), gerente_max_min: n(e.gerente_max_min, 240) };
}

/**
 * Custo de uma fase em vagas: 1 do gerente + os devs do lote (o menor entre devs_por_fase, as tarefas da fase, o teto do motor
 * e o que sobra, no total e no motor). { total, lote, porMotor }; null se nem o gerente e 1 dev cabem.
 */
export function custoDaFase(team, nDevs, livre = Infinity, uso = {}) {
  const cfg = configEnxame(team);
  const mDev = motorDe(team, 'dev'); const mGer = motorDe(team, 'gerente');
  // Gerente e devs do mesmo motor dividem o teto do motor; o que já está em uso nele sai do que sobra.
  const sobraDev = tetoDoMotor(team, mDev) - (uso[mDev] || 0) - (mDev === mGer ? 1 : 0);
  const lote = Math.min(cfg.devs_por_fase, Math.max(1, nDevs), Math.max(0, livre - 1), sobraDev);
  if (lote < 1 || (mDev !== mGer && tetoDoMotor(team, mGer) - (uso[mGer] || 0) < 1)) return null;
  const porMotor = {};
  for (const m of [motorDe(team, 'gerente'), ...Array(lote).fill(motorDe(team, 'dev'))]) porMotor[m] = (porMotor[m] || 0) + 1;
  return { total: 1 + lote, lote, porMotor };
}

/**
 * Estado de cada fase pelo pipeline da sub-demanda: pendente (sem pipeline), rodando, pronta (gerente aprovou, falta entrar na
 * mãe), integrada ou bloqueada (bloqueada, esgotada ou aguardando infra).
 */
export function estadoDaFase(p) {
  if (!p) return 'pendente';
  if (p.integrada_em) return 'integrada';
  if (p.estado === 'concluido') return 'pronta';
  if (p.estado === 'rodando') return 'rodando';
  return 'bloqueada';
}

/** As fases da mãe lidas do disco: [{ id, slug, ...pipeline }]. O pipeline da fase não aparece em `demandas()`. */
export function fasesDe(repo, mae) {
  const dir = join(repo, 'specs');
  let nomes = [];
  try { nomes = readdirSync(dir).filter((n) => n.startsWith(`${mae}--`)); } catch { return []; }
  const out = [];
  for (const slug of nomes) {
    const p = lerJson(join(dir, slug, 'pipeline.json'), null);
    if (p?.fase_de === mae) out.push({ ...p, id: p.fase_id, slug });
  }
  return out;
}

/**
 * Fases que podem abrir agora. `fases`: a declaração; `estados`: { id → estadoDaFase }; `devs`: { id → nº de tarefas };
 * `orcamento`: { livre, porMotor } = vagas livres no projeto (já sem o que o enxame usa) e o uso por motor dos outros;
 * cada fase aberta reserva o custo dela. Regras: dependências integradas, nenhum `cruzam` com fase em curso (rodando, pronta
 * ou bloqueada), `max_fases` e orçamento. Devolve [{ id, custo }] na ordem da declaração.
 */
export function fasesProntasParaAbrir({ fases, estados, devs = {}, team, orcamento = {} }) {
  const cfg = configEnxame(team);
  const emCurso = fases.filter((f) => ['rodando', 'pronta', 'bloqueada'].includes(estados[f.id]));
  let rodando = emCurso.filter((f) => estados[f.id] === 'rodando').length;
  let livre = orcamento.livre ?? Infinity;
  const uso = { ...(orcamento.porMotor || {}) };
  const abrir = [];
  for (const f of fases) {
    if (estados[f.id] !== 'pendente' || rodando >= cfg.max_fases) continue;
    if (!f.depende_de.every((d) => estados[d] === 'integrada')) continue;
    const alvo = [...emCurso, ...abrir.map((a) => a.fase)];
    if (alvo.some((o) => o.arquivos.some((a) => f.arquivos.some((b) => cruzam(a, b))))) continue;
    const custo = custoDaFase(team, devs[f.id] || 1, livre, uso);
    if (!custo || custo.total > livre || !cabePorMotor(custo.porMotor, uso, team)) continue;
    livre -= custo.total;
    for (const [m, n] of Object.entries(custo.porMotor)) uso[m] = (uso[m] || 0) + n;
    rodando++;
    abrir.push({ id: f.id, custo, fase: f });
  }
  return abrir.map(({ id, custo }) => ({ id, custo }));
}

// ---------------------------------------------------------------- git do merge das fases
const MARCA = /^(<{7}|={7}|>{7})(?: |$)/m;
const IDENT = ['-c', 'user.name=agy-sdlc', '-c', 'user.email=agy-sdlc@local'];

/** Arquivos em conflito (estado U) no merge em curso em `wt`. */
export const conflitosEm = (wt) => (git(wt, ['diff', '--name-only', '--diff-filter=U'], { permitirFalha: true }) || '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);

/**
 * Junta `branch` na branch de `wt`. Sem conflito: { ok: true }. Com conflito o merge FICA parado (marcas no disco) para o
 * gerente resolver: { ok: false, conflitos }. Falha sem conflito: o merge é abortado e vem { ok: false, erro }.
 */
export function absorver(wt, branch, mensagem) {
  const r = git(wt, [...IDENT, 'merge', '--no-ff', '-q', '-m', mensagem, branch], { permitirFalha: true });
  if (r !== null) return { ok: true };
  const conflitos = conflitosEm(wt);
  if (conflitos.length) return { ok: false, conflitos };
  git(wt, ['merge', '--abort'], { permitirFalha: true });
  return { ok: false, erro: `git merge ${branch} falhou sem conflito` };
}

/**
 * O gerente resolveu: confere que nenhum arquivo ficou em conflito nem com marca e conclui o merge (add dos arquivos mexidos,
 * commit). Devolve { ok: true } ou { ok: false, motivo } e deixa o merge parado para uma nova tentativa.
 */
export function concluirMerge(wt, conflitos, mensagem) {
  // O gerente edita o arquivo e não dá add: o estado U sobra até o hub dar o add. O que vale é não restar marca no texto.
  const comMarca = conflitos.filter((f) => { try { return MARCA.test(readFileSync(join(wt, f), 'utf8')); } catch { return false; } });
  if (comMarca.length) return { ok: false, motivo: `conflito não resolvido em: ${comMarca.slice(0, 10).join(', ')}` };
  const { ok } = mudancas(wt);
  const aAdd = [...new Set([...conflitos, ...ok])].filter((f) => existsSync(join(wt, f)));
  if (aAdd.length) git(wt, ['add', '--', ...aAdd]);
  const gone = conflitos.filter((f) => !existsSync(join(wt, f)));
  if (gone.length) git(wt, ['rm', '-q', '--cached', '--', ...gone], { permitirFalha: true });
  if (git(wt, [...IDENT, 'commit', '-q', '-m', mensagem], { permitirFalha: true }) === null) return { ok: false, motivo: 'git commit do merge falhou' };
  return { ok: true };
}

/**
 * Depois da sessão do gerente (conflito ou correção): o que ele mudou na integração da fase cabe na regra de gerente-escrita.mjs?
 * Mudança de fora (arquivo extra no conflito, SPEC, tarefa, teste alheio) é desfeita e vem em { ok: false, violacoes }.
 * Conflito: compara a árvore com o índice (o que o merge trouxe já está no índice); correção: com o HEAD.
 */
export function conferirEdicaoDoGerente(wt, g) {
  const base = g.modo === 'conflito' ? [] : ['HEAD'];
  const lista = (args) => (git(wt, args, { permitirFalha: true }) || '').split(/\r?\n/).map((l) => l.trim().replace(/\\/g, '/')).filter(Boolean);
  const tracked = lista(['diff', '--name-only', '--no-renames', ...base]);
  const novos = lista(['ls-files', '--others', '--exclude-standard']);
  const violacoes = violacoesDoGerente([...tracked, ...novos], g);
  for (const v of violacoes) {
    const alvo = join(wt, v.arquivo);
    if (novos.includes(v.arquivo)) { try { rmSync(alvo, { force: true }); } catch { /* já saiu */ } }
    else git(wt, ['checkout', ...(g.modo === 'conflito' ? [] : ['HEAD']), '--', v.arquivo], { permitirFalha: true });
  }
  return violacoes.length ? { ok: false, violacoes } : { ok: true, violacoes: [] };
}

/**
 * Commit da mãe a que voltar se o verify reprovar a fase. Normal: o HEAD de agora. Retomada depois de uma queda entre o merge e o
 * verify: o ponto que ficou gravado antes do merge, se ele ainda é o primeiro pai do merge da fase (HEAD^1); se a fase já
 * entrou e outra entrou depois, não há ponto seguro (null).
 */
export function antesDoMerge(wt, branchDaFase, persistido) {
  const cabeca = git(wt, ['rev-parse', 'HEAD'], { permitirFalha: true })?.trim();
  const jaEntrou = git(wt, ['merge-base', '--is-ancestor', branchDaFase, 'HEAD'], { permitirFalha: true }) !== null;
  if (!jaEntrou || !persistido) return cabeca;
  if (persistido === cabeca) return cabeca;
  const pai1 = git(wt, ['rev-parse', 'HEAD^1'], { permitirFalha: true })?.trim();
  const pai2 = git(wt, ['rev-parse', 'HEAD^2'], { permitirFalha: true })?.trim();
  const tipFase = git(wt, ['rev-parse', branchDaFase], { permitirFalha: true })?.trim();
  return pai1 === persistido && pai2 === tipFase ? persistido : null;
}

export const abortarMerge = (wt) => git(wt, ['merge', '--abort'], { permitirFalha: true });
