/* Caixa de entrada → lugar onde o dono vê o item e age. Lógica pura (testada no node): o roteador do Estúdio
   (mod/caixa.js) decide por aqui e cada módulo abre o próprio destino.
   Destino: { modulo, slug?, agente?, secao?, foco?, acoes? }
     modulo  item | sugestao | demanda | time | batedor | freios | navegador
     slug    demanda a mostrar (só se ela existe no projeto)
     agente  card a selecionar ('orq' = orquestrador)
     secao   seção do diálogo do módulo; foco = o que destacar nela
     acoes   botões do diálogo Item: retomar | orientar
   A URL leva só `?item=<id>`; os links antigos (?slug=…&aprovar|conferir|resumo) continuam valendo. */
(() => {
  'use strict';
  const PEDIDOS = ['item', 'slug', 'aprovar', 'conferir', 'resumo'];
  const doLink = (link) => new URLSearchParams(String(link || '').replace(/^\?/, ''));
  // id = `${tipo}:${slug}:${marca}`: a marca pode ter ':' (ela vem inteira depois do segundo).
  const marcaDe = (id) => String(id || '').split(':').slice(2).join(':');

  function destinoDe(i) {
    const slug = i?.slug || null;
    switch (i?.tipo) {
      case 'bloqueada': case 'revisao_teto': return { modulo: 'item', slug, acoes: ['retomar', 'orientar'] };
      case 'rodadas_serie': return { modulo: 'item', slug, acoes: [] };
      // Esgotada pede mais tentativas ou outro plano: decisão do orquestrador, o dono orienta.
      case 'team_por_commitar': return { modulo: 'item', slug: null, acoes: ['commitar_team'] };
      case 'esgotada': return { modulo: 'item', slug, acoes: ['orientar'] };
      case 'spec_por_aprovar': return { modulo: 'item', slug, agente: 'orq', acoes: ['orientar'] };
      case 'pergunta_agente': return { modulo: 'demanda', slug, agente: i.titulo || null };
      case 'cota_sem_reserva': return { modulo: 'time', slug, agente: i.titulo || null };
      case 'intent_rascunho': return doLink(i.link).has('aprovar') ? { modulo: 'batedor', secao: 'rascunhos', foco: slug } : { modulo: 'item', slug: null, acoes: ['orientar'] };
      case 'rascunho_batedor': return { modulo: 'batedor', secao: 'rascunhos', foco: slug };
      case 'conferir_entrega': return { modulo: 'batedor', secao: 'conferir', foco: slug };
      case 'resumo_dia': return { modulo: 'batedor', secao: 'resumo', foco: doLink(i.link).get('resumo') };
      case 'sugestao': return { modulo: 'sugestao', slug, foco: marcaDe(i.id) };
      case 'entrega_protegida': return { modulo: 'freios', secao: 'entregas', foco: slug };
      case 'pausa': return { modulo: 'freios', secao: 'estado' };
      case 'pedido_navegador': return { modulo: 'navegador' };
      default: return { modulo: 'item', slug, acoes: [] };
    }
  }

  /** O que a URL pede: { item } ou, de link antigo, { destino }; null se nada. */
  function lerPedido(search) {
    const p = new URLSearchParams(search || '');
    if (p.get('item')) return { item: p.get('item') };
    const slug = p.get('slug') || null;
    if (p.has('aprovar')) return { destino: { modulo: 'batedor', secao: 'rascunhos', foco: slug } };
    if (p.has('conferir')) return { destino: { modulo: 'batedor', secao: 'conferir', foco: slug } };
    if (p.has('resumo')) return { destino: { modulo: 'batedor', secao: 'resumo', foco: p.get('resumo') } };
    return null;
  }

  /** A URL sem os pedidos da caixa (o resto fica). */
  function semPedido(search) {
    const p = new URLSearchParams(search || '');
    for (const k of PEDIDOS) p.delete(k);
    const s = p.toString();
    return s ? `?${s}` : '';
  }

  /** A URL que abre o item: só o id (o destino é decidido na chegada, com o item de agora). */
  function comItem(search, id) {
    const p = new URLSearchParams(semPedido(search));
    p.set('item', id);
    return `?${p}`;
  }

  /** Depois do Retomar: com o hub em pausa a demanda volta, mas nada começa; o dono vai aos Freios e o /run não sai. */
  const depoisDeRetomar = (r) => (r?.pausa ? { run: false, aviso: 'caixa.retomadaPausa', freios: true } : { run: true, aviso: 'caixa.retomada', freios: false });

  /**
   * Voltar/Avançar do navegador. `voltando`: é o back do próprio roteador (o destino fechou), só confirma. Senão, a URL
   * com pedido abre o item; sem pedido, fecha os diálogos (voltou para antes do Abrir).
   */
  function aoPopstate(search, { voltando, abrir, fecharTudo }) {
    if (voltando) return 'volta';
    const p = lerPedido(search);
    if (p) { abrir(p); return 'abrir'; }
    fecharTudo();
    return 'fechar';
  }

  const api = { destinoDe, lerPedido, semPedido, comItem, marcaDe, depoisDeRetomar, aoPopstate };
  if (typeof window !== 'undefined') window.CaixaRotas = api;
  if (typeof globalThis !== 'undefined') globalThis.CaixaRotas = api;
})();
