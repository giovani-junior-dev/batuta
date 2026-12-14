// Entrega que aconteceu fora do `entregar`: o código da demanda concluída já entrou por outro caminho (PR do projeto,
// merge à mão). Sem isto as pendências pediam "entregar" para sempre e o merge repetiria trabalho.
// - ja_na_base: a ponta da branch da demanda já é ancestral da base (local ou origin/<base>). O hub percebe sozinho
//   (comandos do hub, laço e o relógio do Estúdio) e grava `entrega: { via: "ja_na_base" }` na primeira vez.
// - fora: `entregar <slug> --fora <ref> --motivo "..."`. A ponta tem de ser ancestral de <ref> (branch, commit ou PR #N,
//   buscada no origin); área protegida, pausa e parada geral são do dono (--confirmado).
// - squash (modo das duas acima): a demanda entrou por squash merge, então a ponta nunca é ancestral. Vale quando o
//   conteúdo está contido (conteudoContido): mesclar o diff da demanda na ref não muda a ref.
// Só o hub grava pipeline.json: estas funções rodam no processo do hub (CLI) ou nas libs dele que o Estúdio chama.
import { execFileSync, spawnSync } from 'node:child_process';
import { demandas, estagioRodando } from './ausente.mjs';
import { git } from './git.mjs';
import { arqPipeline, evento, lerPipeline, lerTeam } from './pipeline.mjs';
import { agora, gravarJson } from './util.mjs';
import { exigirDono, naSessaoDoOrquestrador } from './dono-sessao.mjs';
import { lerParada, lerPausa, protegidosDaBranch } from './freios.mjs';

const naoAncestral = (repo, a, b) => git(repo, ['merge-base', '--is-ancestor', a, b], { permitirFalha: true }) === null;
const commitDe = (repo, ref) => git(repo, ['rev-parse', '--verify', '-q', `${ref}^{commit}`], { permitirFalha: true }) || null;
const branchDe = (p) => p.branch || `feat/${p.slug}`;
const mergeBase = (repo, a, b) => git(repo, ['merge-base', a, b], { permitirFalha: true }) || null;

let versaoGit = null;
/** Versão do git ([maior, menor]); [0, 0] se não deu para ler. Lida uma vez por processo. */
export function versaoDoGit() {
  if (versaoGit) return versaoGit;
  const m = /(\d+)\.(\d+)/.exec(git(process.cwd(), ['--version'], { permitirFalha: true }) || '');
  versaoGit = m ? [Number(m[1]), Number(m[2])] : [0, 0];
  return versaoGit;
}
// `merge-tree --write-tree` é do 2.38; o `--merge-base=<commit>` (escolher a base do diff da demanda) é do 2.40.
const temMergeTree = () => { const [a, b] = versaoDoGit(); return a > 2 || (a === 2 && b >= 40); };

const nomes = (txt) => (txt || '').split('\0').filter(Boolean);
const difere = (repo, a, b) => {
  const out = git(repo, ['-c', 'core.quotepath=false', 'diff', '--no-ext-diff', '--no-renames', '--name-only', '-z', a, b], { permitirFalha: true });
  return out === null ? null : nomes(out);
};

/**
 * O conteúdo da demanda (diff `mb..ponta`) já está em `ref`? Regra (conservadora): mesclar a demanda na ref não muda a
 * ref. Diff vazio não prova nada (recusa). Devolve { contido: true, metodo } ou { contido: false, arquivos, metodo }.
 * - merge-tree (git >= 2.40): `git merge-tree --write-tree --merge-base=<mb> <ref> <ponta>` sem conflito e com a mesma
 *   árvore de <ref>. Mudança posterior da ref (mesmo em arquivo da demanda, em outro trecho) continua aceita.
 * - blob (git antigo): todo arquivo que a demanda muda tem em <ref> o mesmo blob (e modo) da ponta, ou some nas duas.
 *   Mais estrito: a ref ter mexido depois num arquivo da demanda basta para recusar.
 * `arquivos`: os da demanda que diferem ou conflitam (vazio se o problema é outro, como o diff vazio).
 */
export function conteudoContido(repo, { ponta, ref, mb, metodo = temMergeTree() ? 'merge-tree' : 'blob' }) {
  const daDemanda = mb ? difere(repo, mb, ponta) : null;
  if (!daDemanda || !daDemanda.length) return { contido: false, arquivos: [], metodo };
  if (metodo === 'merge-tree') {
    const r = spawnSync('git', ['-c', 'core.quotepath=false', 'merge-tree', '--write-tree', '--name-only', '--no-messages', '-z', `--merge-base=${mb}`, ref, ponta], { cwd: repo, encoding: 'utf8', windowsHide: true });
    const partes = (r.stdout || '').split('\0');
    const arvore = (partes[0] || '').trim();
    if (r.status === 1) return { contido: false, arquivos: [...new Set(partes.slice(1).filter(Boolean))].sort(), metodo };
    if (r.status !== 0 || !/^[0-9a-f]{40,64}$/.test(arvore)) return { contido: false, arquivos: [], metodo };
    const daRef = git(repo, ['rev-parse', `${ref}^{tree}`], { permitirFalha: true });
    if (arvore === daRef) return { contido: true, metodo };
    return { contido: false, arquivos: (difere(repo, daRef, arvore) || []).sort(), metodo };
  }
  const mudados = difere(repo, ref, ponta);
  if (mudados === null) return { contido: false, arquivos: [], metodo };
  const fora = new Set(mudados);
  const arquivos = daDemanda.filter((f) => fora.has(f)).sort();
  return arquivos.length ? { contido: false, arquivos, metodo } : { contido: true, metodo };
}

/** Commit de onde sai o diff da demanda: merge-base da ponta com a base (local, senão origin); sem base, com a ref. */
function baseDoDiff(repo, ponta, base, ref) {
  for (const b of base ? [`refs/heads/${base}`, `refs/remotes/origin/${base}`] : []) {
    if (commitDe(repo, b)) { const mb = mergeBase(repo, ponta, b); if (mb) return mb; }
  }
  return mergeBase(repo, ponta, ref);
}

/**
 * Commit que representa o trabalho da demanda: a ponta da branch; sem a branch (apagada depois do merge), o commit que
 * o hub aprovou ou juntou com a base. null se nada disso existe.
 */
export function pontaDaDemanda(repo, p) {
  const ponta = commitDe(repo, `refs/heads/${branchDe(p)}`);
  if (ponta) return ponta;
  for (const c of [p.commit_entrega, p.commit_aprovado]) if (c && /^[0-9a-f]{7,64}$/i.test(c) && commitDe(repo, c)) return commitDe(repo, c);
  return null;
}

/**
 * A demanda concluída e sem entrega já está na base? Confere a base local e a origin/<base> que o git já conhece
 * (sem fetch: é chamada a cada lista de pendências): primeiro a ponta ancestral, depois o squash (conteudoContido).
 * Devolve { commit, base, ref } (com `modo: "squash"` no segundo caso) ou null.
 */
export function jaNaBase(repo, p, team = null) {
  if (!p || p.estado !== 'concluido' || p.entrega) return null;
  let base = p.base;
  if (!base) { try { base = (team || lerTeam(repo)).pr_base; } catch { return null; } }
  if (!base) return null;
  const commit = pontaDaDemanda(repo, p);
  if (!commit) return null;
  const refs = [`refs/heads/${base}`, `refs/remotes/origin/${base}`].filter((ref) => commitDe(repo, ref));
  const curta = (ref) => ref.replace(/^refs\/(heads|remotes)\//, '');
  for (const ref of refs) if (!naoAncestral(repo, commit, ref)) return { commit, base, ref: curta(ref) };
  for (const ref of refs) {
    const mb = mergeBase(repo, commit, ref);
    if (mb && conteudoContido(repo, { ponta: commit, ref, mb }).contido) return { commit, base, ref: curta(ref), modo: 'squash' };
  }
  return null;
}

/** Relê o pipeline do disco, aplica a entrega e grava (o que outro processo gravou no meio continua valendo). */
function gravarEntrega(repo, slug, entrega) {
  const p = lerPipeline(repo, slug);
  delete p.espera_dono;
  p.entrega = entrega;
  p.atualizado = agora();
  gravarJson(arqPipeline(repo, slug), p);
  return p;
}

/** Grava a entrega `ja_na_base` (`r` = o que jaNaBase devolveu) e o evento. Quem chama segura a demanda. Devolve a entrega. */
export function marcarJaNaBase(repo, slug, r) {
  const entrega = { via: 'ja_na_base', quando: agora(), base: r.base, ref: r.ref, commit: r.commit, ...(r.modo ? { modo: r.modo } : {}), por: 'hub' };
  gravarEntrega(repo, slug, entrega);
  evento(repo, { slug, tipo: 'ja_na_base', base: r.base, ref: r.ref, commit: r.commit, ...(r.modo ? { modo: r.modo } : {}) });
  return entrega;
}

/**
 * O hub percebe as demandas concluídas cujo código já está na base e grava a entrega `ja_na_base` (uma vez: depois
 * dela a demanda tem `entrega`). Demanda com estágio rodando (um `entregar` em curso) fica para a próxima volta.
 * `slugs`: só estas. Devolve [{ slug, entrega }].
 */
export function registrarJaNaBase(repo, { slugs = null } = {}) {
  let team = null;
  try { team = lerTeam(repo); } catch { team = null; }
  const feitos = [];
  for (const d of demandas(repo)) {
    if (slugs && !slugs.includes(d.slug)) continue;
    if (d.estado !== 'concluido' || d.entrega) continue;
    try {
      const r = jaNaBase(repo, d, team);
      if (!r || estagioRodando(repo, d.slug)) continue;
      const disco = lerPipeline(repo, d.slug); // pode ter mudado desde a leitura da lista
      if (disco.estado !== 'concluido' || disco.entrega) continue;
      feitos.push({ slug: d.slug, entrega: marcarJaNaBase(repo, d.slug, r) });
    } catch { /* git ou disco falhou nesta: a próxima volta tenta de novo */ }
  }
  return feitos;
}

// Busca no origin sem pedir senha nem travar: a falha vira "não achei" e a ref local ainda vale.
function buscar(repo, refspec) {
  try {
    execFileSync('git', ['fetch', '-q', '--no-tags', 'origin', refspec], { cwd: repo, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true, timeout: 120000, env: { ...process.env, GIT_TERMINAL_PROMPT: '0' } });
    return commitDe(repo, 'FETCH_HEAD');
  } catch { return null; }
}

const REF_PR = /^(?:pr\s*)?#(\d+)$/i;
const URL_PR = /^https?:\/\/\S+\/pull\/(\d+)\/?$/i;
const REF_INVALIDA = /^-|[\s\x00-\x1f\x7f~^:?*[\\]|\.\.|@\{/;

/**
 * Candidatos a commit da `ref` dada no --fora: PR (#N, "PR #N" ou a URL dela) vem de refs/pull/N/head no origin; branch ou
 * commit vem do origin (se houver) e do repositório local. Devolve [{ commit, origem }]; lança com motivo claro.
 */
export function candidatosDaRef(repo, ref) {
  const txt = String(ref ?? '').trim();
  if (!txt) throw new Error('--fora: falta a ref que contém o trabalho (branch, commit ou PR #N)');
  const temOrigin = (git(repo, ['remote'], { permitirFalha: true }) || '').split(/\r?\n/).includes('origin');
  const pr = REF_PR.exec(txt) || URL_PR.exec(txt);
  if (pr) {
    if (!temOrigin) throw new Error(`--fora ${txt}: PR precisa do remote origin, e este repositório não tem`);
    const c = buscar(repo, `+refs/pull/${pr[1]}/head`);
    if (!c) throw new Error(`--fora ${txt}: não consegui buscar a PR #${pr[1]} no origin (git fetch origin refs/pull/${pr[1]}/head)`);
    return [{ commit: c, origem: `origin refs/pull/${pr[1]}/head` }];
  }
  if (REF_INVALIDA.test(txt)) throw new Error(`--fora: ref inválida "${txt}" (use o nome da branch, o hash do commit ou a PR como #N)`);
  const lista = [];
  if (temOrigin) {
    const c = buscar(repo, txt.replace(/^origin\//, ''));
    if (c) lista.push({ commit: c, origem: `origin ${txt.replace(/^origin\//, '')}` });
  }
  const local = commitDe(repo, txt);
  if (local && !lista.some((x) => x.commit === local)) lista.push({ commit: local, origem: 'local' });
  if (!lista.length) throw new Error(`--fora: não achei "${txt}" (nem no repositório local nem no origin)`);
  return lista;
}

/**
 * `entregar <slug> --fora <ref> --motivo "..."`. Confere que a ponta da branch da demanda é ancestral de <ref> ou, sem
 * isso, que o conteúdo dela está contido em <ref> (squash: `modo: "squash"`) e grava
 * `entrega: { via: "fora", ref, commit, motivo, quando, por }` com o evento `entrega_fora`. Lança com o motivo se não der.
 * `confirmado`: o dono (exigirDono); área protegida, pausa e parada geral só passam assim.
 */
export function registrarEntregaFora(repo, slug, { ref, motivo, confirmado = false, team = null } = {}) {
  if (confirmado) exigirDono('entregar --fora com --confirmado');
  if (typeof motivo !== 'string' || !motivo.trim()) throw new Error('--fora: falta --motivo "<por que o trabalho já está em outro lugar>"');
  const p = lerPipeline(repo, slug);
  if (p.entrega) throw new Error(`"${slug}" já entregue em ${p.entrega.quando} (${p.entrega.via})`);
  if (p.estado !== 'concluido') throw new Error(`"${slug}" não está concluída (estado: ${p.estado}): só demanda concluída é entregue por fora`);
  team ||= lerTeam(repo);
  const base = p.base || team.pr_base;
  const branch = branchDe(p);
  const ponta = pontaDaDemanda(repo, p);
  if (!ponta) throw new Error(`a branch ${branch} não existe e o pipeline não tem commit aprovado: não há o que conferir`);
  if (!confirmado) {
    const protegidos = protegidosDaBranch(repo, base, branch, team, repo);
    if (protegidos === null) throw new Error(`toca área protegida: só o dono registra (não consegui conferir as áreas protegidas de ${branch} contra ${base}); ele roda entregar ${slug} --fora ${ref} --motivo "..." --confirmado`);
    if (protegidos.length) throw new Error(`toca área protegida (${protegidos.slice(0, 8).join(', ')}): só o dono registra; ele roda entregar ${slug} --fora ${ref} --motivo "..." --confirmado`);
    const parada = lerParada(repo);
    if (parada) throw new Error(`parada geral (${parada.modo}): só o dono registra (--confirmado) ou retoma`);
    const pausa = lerPausa(repo);
    if (pausa) throw new Error(`hub pausado: ${pausa.motivo}; só o dono registra (--confirmado) ou retoma`);
  }
  // A branch da demanda (ou a de um dev dela) contém a si mesma: não prova que o trabalho entrou em lugar nenhum.
  const nomeRef = String(ref ?? '').trim().replace(/^(refs\/heads\/|refs\/remotes\/origin\/|origin\/)/, '');
  if (nomeRef === branch || nomeRef.startsWith(`${branch}--`)) throw new Error(`--fora ${nomeRef}: é a própria branch da demanda; aponte a branch, o commit ou a PR do projeto onde o trabalho entrou`);
  const candidatos = candidatosDaRef(repo, ref);
  let contem = candidatos.find((c) => !naoAncestral(repo, ponta, c.commit));
  let modo = null;
  if (!contem) {
    const checagens = candidatos.map((c) => ({ c, r: conteudoContido(repo, { ponta, ref: c.commit, mb: baseDoDiff(repo, ponta, base, c.commit) }) }));
    const ok = checagens.find((x) => x.r.contido);
    if (ok) { contem = ok.c; modo = 'squash'; } else {
      const faltam = git(repo, ['rev-list', '--count', `${candidatos[0].commit}..${ponta}`], { permitirFalha: true });
      const arqs = checagens[0].r.arquivos;
      const conteudo = arqs.length ? `; nem por squash: o conteúdo difere em ${arqs.slice(0, 20).join(', ')}${arqs.length > 20 ? ` (+${arqs.length - 20})` : ''}` : '; nem por squash: não deu para provar que o conteúdo da demanda está lá';
      throw new Error(`"${ref}" não contém a ponta de ${branch} (${ponta.slice(0, 8)})${faltam ? `: faltam ${faltam} commit(s) da demanda` : ''}${conteudo}. Nada foi gravado; aponte a ref que tem o trabalho inteiro ou rode entregar ${slug}`);
    }
  }
  const entrega = { via: 'fora', quando: agora(), base, ref: String(ref).trim(), commit: contem.commit, origem: contem.origem, ...(modo ? { modo } : {}), motivo: motivo.trim().slice(0, 500), por: confirmado ? 'dono' : naSessaoDoOrquestrador() ? 'orquestrador' : 'terminal' };
  const novo = gravarEntrega(repo, slug, entrega);
  evento(repo, { slug, tipo: 'entrega_fora', ref: entrega.ref, commit: entrega.commit, base, ...(modo ? { modo } : {}), motivo: entrega.motivo, por: entrega.por });
  return novo.entrega;
}

