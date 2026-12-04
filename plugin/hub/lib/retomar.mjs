// Retomar uma demanda bloqueada ou esgotada: a mesma regra para o `agy-hub retomar <slug>` (orquestrador e dono no
// terminal) e para o botão Retomar da caixa de entrada no Estúdio (só o dono).
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { lerTrava } from './ausente.mjs';
import { fecharSessoes } from './freios.mjs';
import { arqPipeline, evento, lerPipeline } from './pipeline.mjs';
import { agora } from './util.mjs';

const erro = (codigo, msg) => Object.assign(new Error(msg), { codigo });

/**
 * Bloqueada (ou esgotada com `maisTentativas`) volta a andar. Devolve { slug, estado, estagio }.
 * Erro com `codigo`: 'estado' (não está parada) ou 'tentativas' (esgotada sem mais tentativas).
 */
export function retomarDemanda(repo, slug, { maisTentativas = 0, motivo = '' } = {}) {
  const p = lerPipeline(repo, slug);
  if (!['bloqueado', 'esgotado'].includes(p.estado)) throw erro('estado', `"${slug}" está ${p.estado}, não precisa retomar`);
  if (p.estado === 'esgotado' && !maisTentativas) throw erro('tentativas', 'demanda esgotada: passe --mais-tentativas N para liberar mais tentativas');
  const anterior = p.estado;
  if (anterior === 'esgotado') { p.estagio = 'build'; p.tentativa_build++; }
  // Entrega bloqueada (conflito ou verify com a base): os estágios já passaram, só falta entregar de novo.
  p.estado = p.estagio === 'fim' ? 'concluido' : p.estagio === 'aprovar' ? 'aguardando_aprovacao' : 'rodando';
  if (maisTentativas) p.tentativa_extra = (p.tentativa_extra || 0) + Number(maisTentativas);
  p.ultimos_gaps = null;
  delete p.motivo;
  p.atualizado = agora();
  writeFileSync(arqPipeline(repo, slug), JSON.stringify(p, null, 2) + '\n');
  if (!lerTrava(join(repo, 'specs', slug, '.lock'))?.vivo) fecharSessoes(repo, slug); // órfãs não contam horas
  evento(repo, { slug, tipo: 'retomado', de: anterior, estagio: p.estagio, motivo: motivo || '' });
  return { slug, estado: p.estado, estagio: p.estagio };
}
