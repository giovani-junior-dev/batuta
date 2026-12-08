// Fases da demanda grande: cada fase do plano.html é um ciclo build → review → e2e só do que é dela.
// Sem plano, ou com plano de uma fase só, nada aqui muda a demanda (faseAtual devolve null).
import { existsSync, readFileSync } from 'node:fs';
import { arquivoDoPlano, lerPlano } from './plano.mjs';

/** O plano da demanda (docs/planos/<slug>/plano.html no checkout principal), ou null se não houver ou não ler. */
export function planoDaDemanda(repo, slug) {
  try {
    const arq = arquivoDoPlano(repo, slug);
    if (!existsSync(arq)) return null;
    const plano = lerPlano(readFileSync(arq, 'utf8'));
    return plano.erros.length ? null : plano;
  } catch { return null; }
}

const numeros = (plano) => (plano?.fases || []).map((f) => f.n);

/** Número da fase em curso (`p.fase`, padrão a primeira); null quando a demanda não tem fases (sem plano ou plano de uma fase). */
export function faseAtual(p, plano) {
  const ns = numeros(plano);
  if (ns.length < 2) return null;
  return ns.includes(p?.fase) ? p.fase : ns[0];
}

/** Os itens do plano da fase `n` (`null` = todos). */
export const itensDaFase = (plano, n) => (plano?.fases || []).filter((f) => n == null || f.n === n).flatMap((f) => f.itens);

/** Donos (`dev-N`) das tarefas da fase `n`. */
export const donosDaFase = (plano, n) => new Set(itensDaFase(plano, n).filter((i) => i.tipo === 'tarefa').map((i) => i.dono));

/** Itens de aceite `{ id, texto }` da fase `n`. */
export const aceitesDaFase = (plano, n) => itensDaFase(plano, n).filter((i) => i.tipo === 'aceite').map(({ id, texto }) => ({ id, texto }));

/** A fase `n` existe e todas as caixas dela estão `[x]` com evidência? */
export function podeAvancarFase(plano, n) {
  const itens = itensDaFase(plano, n);
  return (plano?.fases || []).some((f) => f.n === n) && itens.length > 0 && itens.every((i) => i.status === '[x]' && i.evid?.some((e) => e.texto));
}

/** Ids das caixas ainda abertas da fase `n` e das anteriores a ela (na última fase, o plano inteiro). */
export function pendenciasAteAFase(plano, n) {
  const ns = numeros(plano);
  const ate = n == null ? ns : ns.slice(0, Math.max(0, ns.indexOf(n)) + 1);
  return (plano?.fases || []).filter((f) => ate.includes(f.n)).flatMap((f) => f.itens).filter((i) => i.status !== '[x]' || !i.evid?.length).map((i) => i.id).filter(Boolean);
}

/** Ids das caixas ainda abertas da fase `n`. */
export const pendenciasDaFase = (plano, n) => itensDaFase(plano, n).filter((i) => i.status !== '[x]' || !i.evid?.some((e) => e.texto)).map((i) => i.id).filter(Boolean);

/** A fase em curso é a última do plano? */
export const ultimaFase = (plano, n) => { const ns = numeros(plano); return ns.length < 2 || ns[ns.length - 1] === n; };

/**
 * Fecha a fase `n` no pipeline: registra em `fases_fechadas`, abre `proxima` (padrão n+1) no build, com tentativas e
 * correções zeradas. O refazer da fase nova volta ao último commit revisado, que é o fim da fase fechada.
 */
export function fecharFase(p, n, proxima = n + 1) {
  p.fases_fechadas = [...new Set([...(p.fases_fechadas || []), n])];
  p.fase = proxima;
  p.estagio = 'build'; p.estado = 'rodando';
  p.tentativa_build = 1; p.tentativas_ambiente = 0;
  p.gaps_pendentes = []; p.ultimos_gaps = null;
  // O commit aprovado, o revisado e o verify eram da fase que fechou: a próxima aprova e verifica o seu.
  for (const k of ['tentativa_extra', 'rodadas_extra', 'revisao_ao_dev', 'refeito_em', 'revisao_teto', 'motivo', 'nota_aprovacao', 'infra', 'commit_aprovado', 'commit_revisado', 'commit_entrega', 'verify_ok']) delete p[k];
  return p;
}
