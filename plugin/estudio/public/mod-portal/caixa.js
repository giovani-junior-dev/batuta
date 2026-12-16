/* Caixa de entrada no portal: contador no topo e painel com tudo o que espera o dono, em todos os projetos.
   Título, motivo e fala de agente são dado: só textContent. Cada item abre o Estúdio do projeto (ligando-o se
   preciso) na demanda certa. */
(() => {
  'use strict';
  const P = window.Portal;
  const { api, el, $, toast } = P;
  const TEXTOS = {
    pt: {
      botao: 'Caixa de entrada', titulo: 'Caixa de entrada', fechar: 'Fechar', vazio: 'Nada espera você agora.', abrir: 'Abrir', visto: 'Visto', jaVisto: 'visto',
      ligando: 'Ligando o Estúdio…', explica: 'Tudo o que espera você, em todos os projetos. Visto sai do contador; o item some quando o problema some.', erroAbrir: 'Não deu para abrir: ',
      'g.alta': 'urgente', 'g.media': 'importante', 'g.baixa': 'quando der',
      'tipo.pedido_navegador': 'pedido no navegador', 'tipo.bloqueada': 'demanda bloqueada', 'tipo.revisao_teto': 'teto de rodadas de revisão', 'tipo.rodadas_serie': 'rodadas de ajustes em série', 'tipo.esgotada': 'tentativas esgotadas', 'tipo.pergunta_agente': 'agente numa pergunta',
      'tipo.cota_sem_reserva': 'cota sem motor reserva', 'tipo.troca_motor': 'motor trocado pelo reserva', 'tipo.motor_volta': 'motor principal de volta', 'tipo.config_fora': 'team.json mudou fora do painel', 'tipo.entrega_protegida': 'entrega espera o seu OK', 'tipo.spec_por_aprovar': 'SPEC por aprovar', 'tipo.intent_rascunho': 'intent em rascunho', 'tipo.fundacao_pergunta': 'fundação: pergunta para você decidir', 'tipo.fundacao_aprovacao': 'fundação espera a sua aprovação', 'tipo.team_por_commitar': 'configuração do time por commitar',
      'tipo.vigia': 'vigia sem solução', 'tipo.sugestao': 'sugestão da revisão', 'tipo.pausa': 'pausa', 'tipo.rascunho_batedor': 'rascunho do batedor', 'tipo.conferir_entrega': 'conferir entrega', 'tipo.resumo_dia': 'resumo do dia', 'tipo.outro': 'item',
    },
    en: {
      botao: 'Inbox', titulo: 'Inbox', fechar: 'Close', vazio: 'Nothing is waiting for you right now.', abrir: 'Open', visto: 'Seen', jaVisto: 'seen',
      ligando: 'Starting the Studio…', explica: 'Everything waiting for you, across all projects. Seen leaves the counter; the item goes away when the problem does.', erroAbrir: 'Could not open: ',
      'g.alta': 'urgent', 'g.media': 'important', 'g.baixa': 'when you can',
      'tipo.pedido_navegador': 'browser request', 'tipo.bloqueada': 'demand blocked', 'tipo.revisao_teto': 'review round limit reached', 'tipo.rodadas_serie': 'fix-up rounds in a row', 'tipo.esgotada': 'attempts exhausted', 'tipo.pergunta_agente': 'agent on a question',
      'tipo.cota_sem_reserva': 'quota with no backup engine', 'tipo.troca_motor': 'engine switched to the backup', 'tipo.motor_volta': 'main engine back', 'tipo.config_fora': 'team.json changed outside the panel', 'tipo.entrega_protegida': 'delivery awaits your OK', 'tipo.spec_por_aprovar': 'SPEC to approve', 'tipo.intent_rascunho': 'draft intent', 'tipo.fundacao_pergunta': 'foundation: question for you to decide', 'tipo.fundacao_aprovacao': 'foundation awaits your approval', 'tipo.team_por_commitar': 'team configuration to commit',
      'tipo.vigia': 'watch could not fix', 'tipo.sugestao': 'review suggestion', 'tipo.pausa': 'pause', 'tipo.rascunho_batedor': 'scout draft', 'tipo.conferir_entrega': 'check delivery', 'tipo.resumo_dia': 'daily summary', 'tipo.outro': 'item',
    },
    es: {
      botao: 'Bandeja de entrada', titulo: 'Bandeja de entrada', fechar: 'Cerrar', vazio: 'Nada te espera ahora.', abrir: 'Abrir', visto: 'Visto', jaVisto: 'visto',
      ligando: 'Encendiendo el Estudio…', explica: 'Todo lo que te espera, en todos los proyectos. Lo visto sale del contador; el ítem desaparece cuando el problema desaparece.', erroAbrir: 'No se pudo abrir: ',
      'g.alta': 'urgente', 'g.media': 'importante', 'g.baixa': 'cuando puedas',
      'tipo.pedido_navegador': 'pedido en el navegador', 'tipo.bloqueada': 'demanda bloqueada', 'tipo.revisao_teto': 'tope de rondas de revisión', 'tipo.rodadas_serie': 'rondas de ajustes en serie', 'tipo.esgotada': 'intentos agotados', 'tipo.pergunta_agente': 'agente en una pregunta',
      'tipo.cota_sem_reserva': 'cuota sin motor de reserva', 'tipo.troca_motor': 'motor cambiado por el de reserva', 'tipo.motor_volta': 'motor principal de vuelta', 'tipo.config_fora': 'team.json cambió fuera del panel', 'tipo.entrega_protegida': 'entrega espera tu OK', 'tipo.spec_por_aprovar': 'SPEC por aprobar', 'tipo.intent_rascunho': 'intent en borrador', 'tipo.fundacao_pergunta': 'fundación: pregunta para que decidas', 'tipo.fundacao_aprovacao': 'la fundación espera tu aprobación', 'tipo.team_por_commitar': 'configuración del equipo por commitear',
      'tipo.vigia': 'vigía sin solución', 'tipo.sugestao': 'sugerencia de la revisión', 'tipo.pausa': 'pausa', 'tipo.rascunho_batedor': 'borrador del explorador', 'tipo.conferir_entrega': 'revisar entrega', 'tipo.resumo_dia': 'resumen del día', 'tipo.outro': 'ítem',
    },
  };
  // Idioma: o escolhido no Estúdio (mesma origem); sem escolha, o do navegador (pt, en ou es); senão inglês.
  let idioma = 'en'; let salvo = null;
  try { salvo = JSON.parse(localStorage.getItem('estudio-idioma')); } catch (e) { /* sem escolha */ } { const n = String(navigator.language || '').slice(0, 2).toLowerCase(); idioma = TEXTOS[salvo] ? salvo : TEXTOS[n] ? n : 'en'; }
  const t = (k) => TEXTOS[idioma][k] || TEXTOS.pt[k] || k;
  const tipoDe = (tipo) => (TEXTOS.pt[`tipo.${tipo}`] ? t(`tipo.${tipo}`) : t('tipo.outro'));
  const local = idioma === 'en' ? 'en-US' : idioma === 'es' ? 'es-ES' : 'pt-BR';

  let estado = { itens: [], contador: 0 };
  let dlg = null;

  // ---------- botão com o contador ----------
  const svg = () => {
    const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('class', 'ic'); s.setAttribute('viewBox', '0 0 24 24');
    const p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); p.setAttribute('d', 'M3 13h5l2 3h4l2-3h5M5.5 5h13L21 13v6H3v-6z'); s.append(p);
    return s;
  };
  const botao = P.botao('fantasma caixa-botao'); botao.id = 'btn-caixa';
  const num = el('span', 'caixa-num'); num.hidden = true;
  botao.append(svg(), el('span', 'rot', t('botao')), num);
  botao.setAttribute('aria-label', t('botao'));
  botao.onclick = abrirPainel;
  $('#btn-ajuda').before(botao);

  function desenharContador() {
    num.hidden = !estado.contador;
    num.textContent = estado.contador > 99 ? '99+' : String(estado.contador);
    botao.setAttribute('aria-label', estado.contador ? `${t('botao')} (${estado.contador})` : t('botao'));
    botao.classList.toggle('tem', estado.contador > 0);
  }

  // ---------- painel ----------
  function montar() {
    dlg = el('dialog', 'caixa-dlg');
    const topo = el('div', 'dlg-topo');
    const x = P.botao('icone fantasma', 'i-x'); x.setAttribute('aria-label', t('fechar')); x.onclick = () => dlg.close();
    topo.append(el('h3', '', t('titulo')), x);
    const corpo = el('div', 'dlg-corpo');
    corpo.append(el('p', 'mut', t('explica')), el('ul', 'caixa-lista'));
    dlg.append(topo, corpo);
    document.body.append(dlg);
  }

  async function abrirItem(i, b) {
    b.disabled = true;
    try {
      let p = (await api('api/projetos')).projetos.find((x) => x.nome === i.projeto);
      if (p && !p.abrir) { toast(t('ligando')); p = (await api(`api/projetos/${encodeURIComponent(i.projeto)}/ligar`, { method: 'POST', body: '{}' })).projeto; }
      if (!p || !p.abrir) throw new Error(i.projeto);
      // O Estúdio do projeto abre já no item (o roteador da caixa decide o destino na chegada).
      location.href = p.abrir + `&item=${encodeURIComponent(i.id)}`;
    } catch (e) { toast(t('erroAbrir') + e.message); b.disabled = false; }
  }

  function item(i) {
    const li = el('li', `caixa-item ${i.gravidade}${i.visto ? ' visto' : ''}`);
    const cab = el('div', 'caixa-cab');
    const g = el('span', `caixa-g ${i.gravidade}`, t(`g.${i.gravidade}`));
    cab.append(g, el('b', '', i.projeto), el('span', '', tipoDe(i.tipo)));
    if (i.slug) cab.append(el('span', 'mono mut', i.slug));
    if (i.desde) cab.append(el('span', 'mut caixa-desde', new Date(i.desde).toLocaleString(local)));
    li.append(cab);
    if (i.titulo) li.append(el('p', 'caixa-titulo', i.titulo));
    if (i.detalhe) li.append(el('p', 'mut caixa-detalhe', i.detalhe));
    const acoes = el('div', 'acoes');
    const abrir = P.botao('primario pequeno', null, t('abrir'));
    abrir.onclick = () => abrirItem(i, abrir);
    acoes.append(abrir);
    if (i.visto) acoes.append(el('span', 'mut', t('jaVisto')));
    else {
      const v = P.botao('pequeno', null, t('visto'));
      v.onclick = async () => {
        v.disabled = true;
        try { await api('api/caixa/visto', { method: 'POST', body: JSON.stringify({ projeto: i.projeto, id: i.id }) }); } catch (e) { toast(e.message); }
        await atualizar(true);
      };
      acoes.append(v);
    }
    li.append(acoes);
    return li;
  }

  function desenharLista() {
    if (!dlg) return;
    const lista = dlg.querySelector('.caixa-lista');
    if (!estado.itens.length) { lista.replaceChildren(el('li', 'mut caixa-vazio', t('vazio'))); return; }
    lista.replaceChildren(...estado.itens.map(item));
  }

  function abrirPainel() {
    if (!dlg) montar();
    desenharLista();
    if (!dlg.open) dlg.showModal();
    atualizar(true);
  }

  async function atualizar(forcar) {
    let novo;
    try { novo = await api(`api/caixa?idioma=${idioma}`); } catch (e) { return; } // sem token ou portal reiniciando
    if (!forcar && JSON.stringify(novo) === JSON.stringify(estado)) return;
    estado = novo;
    desenharContador();
    if (dlg && dlg.open) desenharLista();
  }
  atualizar();
  setInterval(atualizar, 30000);
})();
