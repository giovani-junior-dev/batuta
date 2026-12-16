// Negação de política repetida (W3). A mesma negação (papel + regra + alvo) três vezes na mesma demanda não é acaso do
// agente: é limite que só o dono muda (team.json → limites.gerados, protegidos). Vira pendência do dono, com alerta e
// evento, e o laço deixa de girar a demanda até alguém retomar.
//   .agy-sdlc/negacoes.json   { <slug>: { contagem: { "papel|regra|alvo": n }, pendencia?: { papel, regra, alvo, quando } } }
import { existsSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { alertarRepo, doRun } from './alertas.mjs';
import { anexarJsonl, comTrava, gravarJson, lerJson } from './util.mjs';

export const NEGACOES_PENDENCIA = 3;
/**
 * Regras de limite de escrita: o dono resolve mudando o team.json (limites.gerados, qualidade.pasta) ou a lei do projeto.
 * Comando, rede, git, remoção e as demais são comportamento do agente que a política já segura: não viram pendência.
 */
export const REGRAS_DE_LIMITE = ['limite-do-papel', 'aceite-protegido', 'arquitetura-protegida'];
const arq = (repo) => join(repo, '.agy-sdlc', 'negacoes.json');
const norm = (alvo) => String(alvo || '').replace(/\\/g, '/').replace(/\s+/g, ' ').slice(0, 200);

/**
 * Conta uma negação de política no run. Devolve `{ n, pendencia }`; `pendencia` é true a partir da terceira igual. Melhor
 * esforço: pasta de run fora do formato (teste, ponte antiga) não conta e nunca lança.
 */
export function registrarNegacao(runDir, { papel, regra, alvo }) {
  try {
    const { repo, slug } = doRun(runDir);
    // Só run no formato do hub (<repo>/specs/<slug>/runs/<run>/<agente>) de projeto adotado; o resto não conta.
    const noFormato = basename(dirname(dirname(dirname(dirname(String(runDir)))))) === 'specs' && existsSync(join(repo, '.agy-sdlc'));
    if (!noFormato || !slug || slug === '-' || !REGRAS_DE_LIMITE.includes(regra)) return { n: 0, pendencia: false };
    const chave = `${papel || '-'}|${regra}|${norm(alvo)}`;
    let n = 0;
    let nova = false;
    comTrava(arq(repo), () => {
      const tudo = lerJson(arq(repo), {});
      const d = tudo[slug] || { contagem: {} };
      n = (d.contagem[chave] || 0) + 1;
      d.contagem[chave] = n;
      if (n >= NEGACOES_PENDENCIA && !d.pendencia) { d.pendencia = { papel: papel || '-', regra, alvo: norm(alvo), quando: new Date().toISOString() }; nova = true; }
      tudo[slug] = d;
      gravarJson(arq(repo), tudo);
    }, { esperar: true });
    if (nova) {
      const detalhe = `${papel} foi negado ${NEGACOES_PENDENCIA} vezes na mesma ação (regra ${regra}, ${norm(alvo)})`;
      anexarJsonl(join(repo, '.agy-sdlc', 'eventos.jsonl'), { slug, tipo: 'pendencia_dono', motivo: 'negacao_repetida', papel, regra, alvo: norm(alvo) });
      alertarRepo(repo, 'negacao_repetida', detalhe, slug);
    }
    return { n, pendencia: n >= NEGACOES_PENDENCIA };
  } catch { return { n: 0, pendencia: false }; }
}

/** A pendência aberta da demanda (negação repetida), ou null. Só lê. */
export function pendenciaNegacao(repo, slug) {
  try { return lerJson(arq(repo), {})[slug]?.pendencia || null; } catch { return null; }
}

/** O dono (ou o orquestrador) retomou a demanda: zera a contagem e fecha a pendência. */
export function limparNegacoes(repo, slug) {
  try {
    comTrava(arq(repo), () => {
      const tudo = lerJson(arq(repo), {});
      if (!tudo[slug]) return;
      delete tudo[slug];
      gravarJson(arq(repo), tudo);
    }, { esperar: true });
  } catch { /* melhor esforço */ }
}
