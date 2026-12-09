// E4 enxame: os comandos do hub que o agente `gerente` pode rodar, uma lista fechada:
//   agy-hub gerente <mae> <fase> status | cutucar dev-N | relancar dev-N
// `status` só lê. `cutucar` e `relancar` falam com o run vivo do dev pelo canal de controle que o worker já lê
// (controle.jsonl): cutucar manda o dev continuar; relancar troca a sessão dele, no mesmo motor. A política (policy.mjs) só deixa
// o gerente de uma fase rodar isto para a PRÓPRIA fase; aqui o hub confere de novo (fase da mãe, em rodando, dev da fase).
import { existsSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { agora, anexarJsonl, gravarJson, lerJson } from './util.mjs';
import { arqPipeline, evento, lerTeam } from './pipeline.mjs';
import { motorDe } from './motores.mjs';
import { slugDaFase } from './enxame.mjs';

export const MAX_CUTUCADAS = 5;
export const MAX_RELANCADAS = 2;
const erro = (motivo) => ({ ok: false, erro: motivo });
const arqLimites = (repo, slug) => join(repo, '.agy-sdlc', 'gerente', `${slug}.json`);

/** Runs do dev, do mais novo ao mais velho: [{ run, dir, vivo, entregue, mtime }]. Vivo = sessão aberta (sem `fim`) e sem resultado. */
function runsDoDev(repo, slug, dev) {
  const raiz = join(repo, 'specs', slug, 'runs');
  let nomes = [];
  try { nomes = readdirSync(raiz); } catch { return []; }
  const out = [];
  for (const run of nomes) {
    const dir = join(raiz, run, dev);
    if (!existsSync(dir)) continue;
    const ses = lerJson(join(dir, 'sessao.json'), null);
    const entregue = existsSync(join(dir, 'resultado.json'));
    const ev = join(dir, 'eventos.jsonl');
    let mtime = 0;
    try { mtime = statSync(existsSync(ev) ? ev : dir).mtimeMs; } catch { /* sem eventos ainda */ }
    out.push({ run, dir, entregue, mtime, vivo: !entregue && (!ses || !ses.fim) });
  }
  return out.sort((a, b) => b.mtime - a.mtime);
}

/** Estado da fase para o gerente (só leitura). */
export function statusDaFase(repo, mae, fase, agoraMs = Date.now()) {
  const slug = slugDaFase(mae, fase);
  const p = lerJson(arqPipeline(repo, slug), null);
  if (!p || p.fase_de !== mae || p.fase_id !== fase) return erro(`a fase "${fase}" não existe na demanda "${mae}"`);
  const lim = lerJson(arqLimites(repo, slug), {});
  const devs = {};
  for (const dev of Object.keys(p.tarefas || {})) {
    const r = runsDoDev(repo, slug, dev)[0];
    devs[dev] = {
      estado: p.tarefas[dev].estado, rodada: p.tarefas[dev].rodada, run: r?.run || null, entregue: !!r?.entregue,
      sem_evento_s: r && !r.entregue ? Math.max(0, Math.round((agoraMs - r.mtime) / 1000)) : null,
      cutucadas: lim.cutucadas?.[dev] || 0, relancadas: lim.relancadas?.[dev] || 0,
    };
  }
  const trabalhando = Object.values(devs).filter((x) => x.estado === 'trabalhando');
  return {
    ok: true, mae, fase, estagio: p.estagio, estado: p.estado, tentativa: p.tentativa_build, depende_de: p.depende_de || [],
    // Pronto para a revisão: o build acabou (outro estágio) ou todos os devs em campo entregaram o resultado.
    build_pronto: p.estagio !== 'build' || (trabalhando.length > 0 && trabalhando.every((x) => x.entregue)),
    devs,
  };
}

/** `cutucar` e `relancar`. `opts.agora`: data injetável nos testes. */
export function agirDoGerente(repo, mae, fase, acao, dev) {
  if (!['cutucar', 'relancar'].includes(acao)) return erro('use: gerente <mae> <fase> status | cutucar dev-N | relancar dev-N');
  const slug = slugDaFase(mae, fase);
  const p = lerJson(arqPipeline(repo, slug), null);
  if (!p || p.fase_de !== mae || p.fase_id !== fase) return erro(`a fase "${fase}" não existe na demanda "${mae}"`);
  if (p.estado !== 'rodando') return erro(`a fase está ${p.estado}: o gerente só age em fase rodando`);
  if (!/^dev-\d+$/.test(String(dev || '')) || !(dev in (p.tarefas || {}))) return erro(`dev inexistente nesta fase: ${dev || '(faltou)'}`);
  const vivo = runsDoDev(repo, slug, dev).find((r) => r.vivo);
  if (!vivo) return erro(`${dev} não tem sessão viva (já entregou ou ainda não abriu)`);
  const lim = lerJson(arqLimites(repo, slug), {});
  const campo = acao === 'cutucar' ? 'cutucadas' : 'relancadas';
  const teto = acao === 'cutucar' ? MAX_CUTUCADAS : MAX_RELANCADAS;
  const feitas = lim[campo]?.[dev] || 0;
  if (feitas >= teto) return erro(`${dev} já foi ${campo === 'cutucadas' ? 'cutucado' : 'relançado'} ${feitas} vez(es) nesta fase (teto ${teto}): deixe com o hub e o orquestrador`);
  const pedido = acao === 'cutucar'
    ? { acao: 'cutucar', origem: 'gerente' }
    : { acao: 'trocar', motor: motorDe(lerTeam(repo), 'dev'), origem: 'gerente' };
  anexarJsonl(join(vivo.dir, 'controle.jsonl'), pedido);
  gravarJson(arqLimites(repo, slug), { ...lim, [campo]: { ...(lim[campo] || {}), [dev]: feitas + 1 } });
  evento(repo, { slug, tipo: 'gerente_cmd', acao, dev, run: vivo.run, n: feitas + 1, em: agora() });
  return { ok: true, mae, fase, acao, dev, run: vivo.run, n: feitas + 1 };
}
