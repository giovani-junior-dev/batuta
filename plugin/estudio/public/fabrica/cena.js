// Cena da fábrica: função pura que traduz o estado do Estúdio (SSE) no que o palco desenha. Roda no navegador e no node.
import { emPortugues } from './textos.js';
import { textoDaAcao } from './camada.js';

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

const CONTAGENS = [['build', 'construindo'], ['integracao', 'integrando'], ['revisao', 'revisando'], ['e2e', 'testando'], ['docs', 'documentando'], ['aprovacao', 'coordenando']];
/** No E2E o hub só mantém o app no ar: não está integrando. */
const semHubNoE2e = (agentes, estagio) => (estagio === 'e2e' ? agentes.filter((a) => a.chave !== 'hub') : agentes);
const ACOES = new Set(['editar', 'rodar', 'ler', 'buscar', 'web', 'ferramenta']);
/** Linhas do monitor no idioma da tela: a ação segura do servidor, ou um texto fixo por tipo. */
export function telaNaLingua(tela, t) {
  return (tela || []).map((l) => {
    const texto = ACOES.has(l.tipo) ? textoDaAcao({ tipo: l.tipo, texto: l.texto || '' }, t)
      : l.tipo === 'erro' ? t(`fab.tela.erro.${l.texto || 'infra'}`) : l.tipo === 'fim' ? t(`fab.tela.fim.${l.texto === 'ok' ? 'ok' : 'outro'}`) : t(`fab.tela.${l.tipo}`);
    return { h: l.h, tipo: l.tipo, texto, ...(l.falhou ? { falhou: true } : {}) };
  });
}

/** Estação de cada estágio do pipeline (e da entrega no fim). */
export const ESTACAO_DO_ESTAGIO = { build: 'build', review: 'revisao', e2e: 'e2e', document: 'docs', aprovar: 'aprovacao', entrega: 'entrega' };
/**
 * Trilha da demanda: um passo por estágio (feito, atual, falhou ou próximo), com tentativas e falhas do histórico, e a
 * entrega no fim. null sem demanda.
 */
export function trilhaDe(g, t = emPortugues) {
  const estagios = g?.estagios || [];
  if (!g?.slug || !estagios.length) return null;
  const hist = g.historico || [];
  const parou = ['bloqueado', 'esgotado'].includes(g.estado);
  const atual = g.estado === 'concluido' ? estagios.length : estagios.indexOf(g.estagio);
  const etapas = estagios.map((id, i) => {
    const h = hist.filter((x) => x.estagio === id);
    const falhas = h.filter((x) => x.resultado !== 'pass').length;
    const estado = i < atual ? 'feito' : i === atual ? (parou ? 'falhou' : 'atual') : 'proximo';
    const tentativas = id === 'build' ? Math.max(g.tentativa || 0, h.length) : h.length + (estado === 'atual' ? 1 : 0);
    const detalhe = falhas ? t('fab.trilha.falhas', { n: falhas, total: Math.max(tentativas, falhas) }) : tentativas > 1 ? t('fab.trilha.tentativas', { n: tentativas }) : '';
    return { id, nome: t(`fab.estacao.${ESTACAO_DO_ESTAGIO[id] || 'build'}`), estado, tentativas, falhas, detalhe };
  });
  etapas.push({ id: 'entrega', nome: t('fab.estacao.entrega'), estado: g.entrega ? 'feito' : 'proximo', tentativas: 0, falhas: 0, detalhe: '' });
  return { slug: g.slug, etapas };
}

/** Freios no idioma da tela: placa da recepção, luz do rack e frase da legenda. null quando nada está freado. */
export function freiosDe(f, t = emPortugues) {
  if (!f) return null;
  const protegidas = f.protegidas || [];
  const subProtegidas = protegidas.length ? t('fab.freio.protegidas', { lista: protegidas.slice(0, 3).join(', ') + (protegidas.length > 3 ? '…' : '') }) : '';
  if (f.parada) {
    const dreno = f.parada.modo === 'dreno';
    return { titulo: t(dreno ? 'fab.freio.dreno' : 'fab.freio.parada'), sub: t(dreno ? 'fab.freio.drenoSub' : 'fab.freio.paradaSub'), grave: !dreno, luz: dreno ? 'ambar' : 'vermelho', protegidas };
  }
  if (f.pausa) {
    const tipo = f.pausa.tipos?.includes('limite') ? 'limite' : f.pausa.tipos?.includes('bloqueios') ? 'bloqueios' : 'dono';
    return { titulo: t(f.pausa.tudo ? 'fab.freio.pausa' : 'fab.freio.pausaEntregas'), sub: t(`fab.freio.por.${tipo}`), grave: !!f.pausa.tudo, luz: f.pausa.tudo ? 'vermelho' : 'ambar', protegidas };
  }
  return protegidas.length ? { titulo: t('fab.freio.protegida'), sub: subProtegidas, grave: false, luz: null, protegidas } : null;
}

/** Por que o orquestrador espera o dono, no idioma da tela. */
function esperaDe(estado, t) {
  if (estado.nav?.pedido) return t('fab.espera.navegador');
  if (estado.vez?.vez === 'voce' && estado.vez.slug) return t('fab.espera.demanda', { slug: estado.vez.slug });
  return t('fab.espera.instrucao');
}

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
      tela: telaNaLingua(no.tela, t), ...(status === 'esperando_voce' && no.id === 'orq' ? { espera: esperaDe(estado, t) } : {}),
    };
  });
  const ocupados = sentar(agentes, antes ? anterior.agentes : []);
  agentes.sort((a, b) => ESTACOES.indexOf(a.estacao) - ESTACOES.indexOf(b.estacao) || a.assento - b.assento);

  const conserto = demandas.filter((d) => d.estado === 'bloqueado' || d.estado === 'esgotado').map((d) => ({ slug: d.slug, motivo: d.estado }));
  const total = demandas.filter((d) => d.estado === 'rodando' && d.slug !== g.slug).length;
  const naFila = demandas.filter((d) => d.estado === 'rodando' && d.slug !== g.slug);
  const fila = { total, mostradas: Math.min(total, FILA_MAX), itens: naFila.slice(0, 5).map((d) => ({ slug: d.slug, etapa: ESTACAO_DO_ESTAGIO[d.estagio] ? t(`fab.estacao.${ESTACAO_DO_ESTAGIO[d.estagio]}`) : '' })) };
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
    trilha: trilhaDe(g, t), freios: freiosDe(estado.freios, t), textos: { fila: t('fab.fila.titulo'), filaVazia: t('fab.fila.vazia'), telaVazia: t('fab.tela.vazia') },
    painel: { titulo: g.estagio ? t(`fab.estacao.${ESTACAO_DO_ESTAGIO[g.estagio] || 'build'}`) : '', rodada: (g.tentativa || 0) > 1 ? t('fab.painel.rodada', { n: g.tentativa }) : '' },
  };
  if (cena.freios) cena.legenda = `${cena.freios.titulo}, ${cena.legenda}`;
  memorias.set(cena, {
    slug: g.slug, historico: (g.historico || []).length,
    runs: Object.fromEntries(g.nos.map((n) => [n.id, { run: n.run, estado: n.estado }])),
    emitidas: new Set([...(antes ? antes.emitidas : []), ...caixas.map((c) => c.id)]),
  });
  return cena;
}
