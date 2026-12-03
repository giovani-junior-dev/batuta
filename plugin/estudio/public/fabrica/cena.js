// Cena da fábrica: função pura que traduz o estado do Estúdio (SSE) no que o palco desenha. Roda no navegador e no node.
import { emPortugues } from './textos.js';

/** Estações na ordem da esteira. */
export const ESTACOES = ['entrada', 'build', 'integracao', 'revisao', 'e2e', 'docs', 'aprovacao', 'entrega', 'conserto'];
const ESTACAO_DO_PAPEL = { dev: 'build', hub: 'integracao', reviewer: 'revisao', tester: 'e2e', document: 'docs', orq: 'aprovacao' };
// De onde a caixa sai quando o estágio termina, e onde entra quando o estágio começa.
const LUGAR = { build: 'integracao', review: 'revisao', e2e: 'e2e', document: 'docs', aprovar: 'aprovacao' };
const FILA_MAX = 6;

const STATUS = {
  atencao: 'esperando_voce', bloqueado: 'bloqueado', erro: 'falhou', reprovado: 'falhou', ok: 'entregou', fila: 'ocioso', monitorando: 'ocioso',
  aprovando: 'pensando', // o orquestrador revisa a entrega sem mexer no terminal
};
/** Estado do nó → status do boneco. Só "ativo" depende da ação: com passo recente trabalha, sem passo pensa. */
export function statusDe(no, estado) {
  if (no.id === 'orq' && (estado.nav?.pedido || (no.estado === 'aprovando' && estado.vez?.vez === 'voce'))) return 'esperando_voce';
  // O hub não tem passos: ativo no build é o verify e a integração rodando.
  if (no.id === 'hub' && no.estado === 'ativo') return estado.grafo?.estagio === 'build' ? 'trabalhando' : 'pensando';
  if (no.estado === 'ativo') return no.acao && no.acao.tipo !== 'pensar' ? 'trabalhando' : 'pensando';
  return STATUS[no.estado] || 'ocioso';
}
const EM_ACAO = ['trabalhando', 'pensando'];
const papelDe = (no) => (no.id === 'orq' || no.id === 'hub' ? no.id : no.papel);

// Memória da cena anterior que não faz parte do contrato (demanda, runs, histórico já contado).
const memorias = new WeakMap();

/** Assento de cada agente: quem já estava na estação fica onde está; quem chega pega o menor livre. */
function sentar(agentes, anteriores) {
  const ocupados = {};
  const pegar = (a, n) => { a.assento = n; (ocupados[a.estacao] ??= new Set()).add(n); };
  for (const a of agentes) {
    const antes = anteriores.find((x) => x.chave === a.chave && x.estacao === a.estacao);
    if (antes) pegar(a, antes.assento);
  }
  for (const a of agentes) {
    if (a.assento !== null) continue;
    let n = 0;
    while (ocupados[a.estacao]?.has(n)) n++;
    pegar(a, n);
  }
  return ocupados;
}

/** Caixas que a mudança produziu: tarefa ao dev, entrega à esteira e adiante, correção ao dono, aprovada à doca. */
function caixasDe(g, antes) {
  if (!antes) return [];
  const novas = [];
  const por = (id, de, para, tipo) => novas.push({ id: `${g.slug}/${id}/${de}>${para}`, de, para, tipo });
  const historico = g.historico || [];
  const devs = g.nos.filter((n) => n.papel === 'dev').map((n) => ({ n, velho: antes.runs[n.id], mesmoRun: antes.runs[n.id]?.run === n.run }));
  // Na ordem em que aconteceu (o palco encadeia): o dev entrega, o estágio termina, o próximo trabalho começa.
  for (const { n, velho, mesmoRun } of devs) if (n.estado === 'ok' && !(mesmoRun && velho.estado === 'ok')) por(`${n.run}/fim`, n.id, 'integracao', 'entrega');
  for (let i = antes.historico; i < historico.length; i++) {
    const h = historico[i];
    if (!LUGAR[h.estagio]) continue;
    if (h.resultado === 'fail' && g.estado === 'rodando') for (const d of g.donosGaps || []) por(`h${i}`, LUGAR[h.estagio], d, 'gaps');
    if (h.resultado !== 'pass') continue;
    const prox = (g.estagios || [])[(g.estagios || []).indexOf(h.estagio) + 1];
    por(`h${i}`, LUGAR[h.estagio], prox ? LUGAR[prox] : 'entrega', prox ? 'entrega' : 'aprovada');
  }
  for (const { n, mesmoRun } of devs) if (n.estado === 'ativo' && !mesmoRun && !(g.donosGaps || []).includes(n.id)) por(`${n.run}/inicio`, 'entrada', n.id, 'tarefa');
  return novas.filter((c) => !antes.emitidas.has(c.id));
}

const CONTAGENS = [['build', 'construindo'], ['integracao', 'integrando'], ['revisao', 'revisando'], ['e2e', 'testando'], ['docs', 'documentando'], ['aprovacao', 'conduzindo']];
/** No E2E o hub só mantém o app no ar: não está integrando. */
const semHubNoE2e = (agentes, estagio) => (estagio === 'e2e' ? agentes.filter((a) => a.chave !== 'hub') : agentes);
function legendaDe(agentes, parada, t) {
  const n = (f) => agentes.filter(f).length;
  const partes = CONTAGENS.map(([e, k]) => [k, n((a) => a.estacao === e && EM_ACAO.includes(a.status))]);
  partes.push(['esperando', n((a) => a.status === 'esperando_voce')], ['bloqueados', n((a) => a.status === 'bloqueado')], ['falhas', n((a) => a.status === 'falhou')]);
  const frases = partes.filter(([, q]) => q).map(([k, q]) => t(`fab.leg.${k}`, { n: q }));
  if (parada) frases.unshift(t('fab.leg.parada'));
  return frases.length ? frases.join(', ') : t('fab.leg.ninguem');
}

/**
 * @param {object} estado estado do SSE do Estúdio
 * @param {object|null} anterior cena devolvida antes (null ao abrir: nada do que já aconteceu é reencenado)
 * @param {(chave: string, vars?: object) => string} t tradutor da legenda (padrão: português)
 */
export function cenaDe(estado, anterior = null, t = emPortugues) {
  const g = estado.grafo || { slug: null, nos: [], historico: [] };
  const demandas = estado.demandas || [];
  const memo = (anterior && memorias.get(anterior)) || null;
  const antes = memo?.slug === g.slug ? memo : null; // outra demanda na tela é outro começo

  const agentes = g.nos.map((no) => {
    const papel = papelDe(no);
    const status = statusDe(no, estado);
    return {
      chave: no.id, papel, motor: no.motor || null, modelo: no.modelo || null,
      estacao: ESTACAO_DO_PAPEL[papel] || 'entrada', assento: null,
      status, bloqueadoPor: status === 'bloqueado' || status === 'falhou' ? no.bloqueadoPor || null : null,
      acao: EM_ACAO.includes(status) ? no.acao || null : null, noId: no.id,
    };
  });
  const ocupados = sentar(agentes, antes ? anterior.agentes : []);
  agentes.sort((a, b) => ESTACOES.indexOf(a.estacao) - ESTACOES.indexOf(b.estacao) || a.assento - b.assento);

  const conserto = demandas.filter((d) => d.estado === 'bloqueado' || d.estado === 'esgotado').map((d) => ({ slug: d.slug, motivo: d.estado }));
  const total = demandas.filter((d) => d.estado === 'rodando' && d.slug !== g.slug).length;
  const fila = { total, mostradas: Math.min(total, FILA_MAX) };
  const assentos = (id) => (id === 'conserto' ? conserto.length : id === 'entrada' ? fila.mostradas : ocupados[id] ? Math.max(...ocupados[id]) + 1 : 0);
  const viva = demandas.some((d) => d.estado === 'rodando' || d.estado === 'aguardando_aprovacao');
  const parada = !viva && !agentes.some((a) => EM_ACAO.includes(a.status) || a.status === 'esperando_voce');
  const caixas = caixasDe(g, antes);

  const contados = semHubNoE2e(agentes, g.estagio);
  const cena = {
    demanda: g.slug, parada, estacoes: ESTACOES.map((id) => ({ id, assentos: assentos(id) })), agentes, caixas, fila, conserto,
    placar: {
      trabalhando: contados.filter((a) => EM_ACAO.includes(a.status)).length,
      esperandoVoce: agentes.filter((a) => a.status === 'esperando_voce').length,
      atencao: agentes.filter((a) => ['esperando_voce', 'bloqueado', 'falhou'].includes(a.status)).length,
      tentativa: g.tentativa || 0, estagio: g.estagio || null,
    },
    legenda: legendaDe(contados, parada, t),
  };
  memorias.set(cena, {
    slug: g.slug, historico: (g.historico || []).length,
    runs: Object.fromEntries(g.nos.map((n) => [n.id, { run: n.run, estado: n.estado }])),
    emitidas: new Set([...(antes ? antes.emitidas : []), ...caixas.map((c) => c.id)]),
  });
  return cena;
}
