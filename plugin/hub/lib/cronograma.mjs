// Gera docs/cronograma.md a partir de .agy-sdlc/eventos.jsonl: determinístico, não depende de agente lembrar.
import { join } from 'node:path';
import { gravarTexto, lerJsonl } from './util.mjs';

const dur = (a, b) => {
  const s = Math.max(0, Math.round((new Date(b) - new Date(a)) / 1000));
  return s < 60 ? `${s}s` : s < 3600 ? `${Math.floor(s / 60)}min ${s % 60}s` : `${Math.floor(s / 3600)}h ${Math.floor((s % 3600) / 60)}min`;
};
const dataHora = (iso) => new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });

/**
 * F24: o estado vem do último fato que muda o estado, em ordem: evento `estado`, aprovação (estágio aprovar pass) e
 * entrega (`entregue`/`entrega_fora`) levam a `concluido`; trabalho novo depois de um bloqueio volta a `em andamento`.
 * Antes valia só o último evento `estado`, e um bloqueio antigo vencia a aprovação.
 */
export function estadoFinal(es) {
  let estado = 'em andamento';
  let fimT = null;
  // F33: o fim da demanda é o ÚLTIMO fato terminal de todas as fases (aprovação da última fase ou entrega), não o primeiro:
  // com fases, a aprovação da fase 1 já é terminal, e o trabalho da fase seguinte leva o estado de volta a `em andamento`.
  const terminal = (t) => { if (!fimT || new Date(t) > new Date(fimT)) fimT = t; estado = 'concluido'; };
  for (const e of es) {
    if (e.tipo === 'estado') { if (e.estado === 'concluido') terminal(e.t); else { estado = e.estado; fimT = null; } }
    else if ((e.tipo === 'estagio' && e.estagio === 'aprovar' && e.resultado === 'pass') || e.tipo === 'entregue' || e.tipo === 'entrega_fora') terminal(e.t);
    else if (e.tipo === 'estagio' && (estado === 'bloqueado' || estado === 'concluido')) { estado = 'em andamento'; fimT = null; }
  }
  return { estado, fimT: estado === 'concluido' ? (fimT || es[es.length - 1].t) : null };
}

/** `extra`: eventos que ainda não foram gravados (a aprovação em curso). */
export function gerarCronograma(repo, destino = join(repo, 'docs', 'cronograma.md'), extra = []) {
  const ev = [...lerJsonl(join(repo, '.agy-sdlc', 'eventos.jsonl')), ...extra];
  const porSlug = new Map();
  for (const e of ev) {
    if (!e.slug) continue;
    if (!porSlug.has(e.slug)) porSlug.set(e.slug, []);
    porSlug.get(e.slug).push(e);
  }
  const linhas = ['# Cronograma', '', '_Gerado pelo hub do agy-sdlc a partir de `.agy-sdlc/eventos.jsonl`. Não edite à mão._', ''];
  const resumo = ['| Demanda | Início | Fim | Duração | Tentativas de build | Estado |', '|---|---|---|---|---|---|'];
  const detalhe = [];
  for (const [slug, es] of porSlug) {
    const ini = es[0].t;
    const ult = es[es.length - 1];
    const est = es.filter((e) => e.tipo === 'estagio');
    const tent = Math.max(1, ...est.map((e) => e.tentativa || 1));
    const { estado, fimT } = estadoFinal(es);
    const fim = estado === 'concluido' ? fimT : '—';
    resumo.push(`| ${slug} | ${dataHora(ini)} | ${fim === '—' ? '—' : dataHora(fim)} | ${fim === '—' ? dur(ini, ult.t) + ' (até agora)' : dur(ini, fim)} | ${tent} | ${estado} |`);
    detalhe.push(`## ${slug}`, '', '| Estágio | Tentativa | Resultado | Início | Duração | Motivo |', '|---|---|---|---|---|---|');
    // Repetições por infra (agente sem resultado, caiu, travou) entram na linha do tempo, marcadas como "infra".
    const linhaDoTempo = es.filter((e) => e.tipo === 'estagio' || e.tipo === 'infra')
      .map((e) => (e.tipo === 'infra' ? { ...e, resultado: `infra (${e.agente}, repetição ${e.repeticao})` } : e));
    for (const e of linhaDoTempo) detalhe.push(`| ${e.estagio} | ${e.tentativa} | ${e.resultado} | ${dataHora(e.inicio || e.t)} | ${dur(e.inicio || e.t, e.fim || e.t)} | ${String(e.motivo || '').replace(/\|/g, '/').replace(/\n/g, ' ').slice(0, 140)} |`);
    detalhe.push('');
  }
  gravarTexto(destino, [...linhas, ...resumo, '', ...detalhe].join('\n') + '\n');
  return destino;
}
