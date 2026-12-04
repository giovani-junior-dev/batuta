/* Caixa de entrada no Estúdio: o mesmo painel do portal, só deste projeto. Título, motivo e fala de agente são dado:
   sempre textContent. "Abrir" leva à demanda do item. */
(() => {
  'use strict';
  window.I18N.somar({
    en: {
      'caixa.botao': 'Inbox', 'caixa.titulo': 'Inbox', 'caixa.ajuda': 'What is waiting for you in this project. Seen leaves the counter; the item goes away when the problem does.', 'caixa.vazio': 'Nothing is waiting for you right now.',
      'caixa.abrir': 'Open', 'caixa.visto': 'Seen', 'caixa.jaVisto': 'seen', 'caixa.g.alta': 'urgent', 'caixa.g.media': 'important', 'caixa.g.baixa': 'when you can',
      'caixa.tipo.pedido_navegador': 'browser request', 'caixa.tipo.bloqueada': 'demand blocked', 'caixa.tipo.esgotada': 'attempts exhausted', 'caixa.tipo.pergunta_agente': 'agent on a question',
      'caixa.tipo.cota_sem_reserva': 'quota with no backup engine', 'caixa.tipo.entrega_protegida': 'delivery awaits your OK', 'caixa.tipo.spec_por_aprovar': 'SPEC to approve', 'caixa.tipo.intent_rascunho': 'draft intent',
      'caixa.tipo.vigia': 'watch could not fix', 'caixa.tipo.sugestao': 'review suggestion', 'caixa.tipo.pausa': 'pause', 'caixa.tipo.rascunho_batedor': 'scout draft', 'caixa.tipo.conferir_entrega': 'check delivery', 'caixa.tipo.resumo_dia': 'daily summary', 'caixa.tipo.outro': 'item',
    },
    pt: {
      'caixa.botao': 'Caixa de entrada', 'caixa.titulo': 'Caixa de entrada', 'caixa.ajuda': 'O que espera você neste projeto. Visto sai do contador; o item some quando o problema some.', 'caixa.vazio': 'Nada espera você agora.',
      'caixa.abrir': 'Abrir', 'caixa.visto': 'Visto', 'caixa.jaVisto': 'visto', 'caixa.g.alta': 'urgente', 'caixa.g.media': 'importante', 'caixa.g.baixa': 'quando der',
      'caixa.tipo.pedido_navegador': 'pedido no navegador', 'caixa.tipo.bloqueada': 'demanda bloqueada', 'caixa.tipo.esgotada': 'tentativas esgotadas', 'caixa.tipo.pergunta_agente': 'agente numa pergunta',
      'caixa.tipo.cota_sem_reserva': 'cota sem motor reserva', 'caixa.tipo.entrega_protegida': 'entrega espera o seu OK', 'caixa.tipo.spec_por_aprovar': 'SPEC por aprovar', 'caixa.tipo.intent_rascunho': 'intent em rascunho',
      'caixa.tipo.vigia': 'vigia sem solução', 'caixa.tipo.sugestao': 'sugestão da revisão', 'caixa.tipo.pausa': 'pausa', 'caixa.tipo.rascunho_batedor': 'rascunho do batedor', 'caixa.tipo.conferir_entrega': 'conferir entrega', 'caixa.tipo.resumo_dia': 'resumo do dia', 'caixa.tipo.outro': 'item',
    },
    es: {
      'caixa.botao': 'Bandeja de entrada', 'caixa.titulo': 'Bandeja de entrada', 'caixa.ajuda': 'Lo que te espera en este proyecto. Lo visto sale del contador; el ítem desaparece cuando el problema desaparece.', 'caixa.vazio': 'Nada te espera ahora.',
      'caixa.abrir': 'Abrir', 'caixa.visto': 'Visto', 'caixa.jaVisto': 'visto', 'caixa.g.alta': 'urgente', 'caixa.g.media': 'importante', 'caixa.g.baixa': 'cuando puedas',
      'caixa.tipo.pedido_navegador': 'pedido en el navegador', 'caixa.tipo.bloqueada': 'demanda bloqueada', 'caixa.tipo.esgotada': 'intentos agotados', 'caixa.tipo.pergunta_agente': 'agente en una pregunta',
      'caixa.tipo.cota_sem_reserva': 'cuota sin motor de reserva', 'caixa.tipo.entrega_protegida': 'entrega espera tu OK', 'caixa.tipo.spec_por_aprovar': 'SPEC por aprobar', 'caixa.tipo.intent_rascunho': 'intent en borrador',
      'caixa.tipo.vigia': 'vigía sin solución', 'caixa.tipo.sugestao': 'sugerencia de la revisión', 'caixa.tipo.pausa': 'pausa', 'caixa.tipo.rascunho_batedor': 'borrador del explorador', 'caixa.tipo.conferir_entrega': 'revisar entrega', 'caixa.tipo.resumo_dia': 'resumen del día', 'caixa.tipo.outro': 'ítem',
    },
  });
  const { api, t, el, $ } = window.Estudio;
  const tipoDe = (tipo) => { const k = `caixa.tipo.${tipo}`; return t(k) === k ? t('caixa.tipo.outro') : t(k); };

  const botao = el('button', 'icone caixa-botao'); botao.type = 'button'; botao.id = 'caixa';
  botao.dataset.dicaChave = 'caixa.botao';
  botao.innerHTML = '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 13h5l2 3h4l2-3h5M5.5 5h13L21 13v6H3v-6z"/></svg>';
  const num = el('span', 'caixa-num'); num.hidden = true; botao.append(num);
  $('#time').before(botao);

  const dlg = el('dialog', 'time-dialogo caixa-dialogo'); dlg.id = 'caixa-dialogo'; dlg.setAttribute('aria-labelledby', 'caixa-titulo');
  const form = el('form'); form.method = 'dialog';
  const topo = el('header'); const titulo = el('h2'); titulo.id = 'caixa-titulo'; titulo.dataset.i18n = 'caixa.titulo'; topo.append(titulo);
  const ajuda = el('p', 'time-ajuda'); ajuda.dataset.i18n = 'caixa.ajuda';
  const lista = el('ul', 'caixa-lista');
  const status = el('p', 'time-status'); status.setAttribute('role', 'status');
  const rodape = el('footer'); const fechar = el('button', 'botao pequeno'); fechar.type = 'submit'; fechar.dataset.i18n = 'met.fechar'; rodape.append(fechar);
  form.append(topo, ajuda, lista, status, rodape); dlg.append(form); document.body.append(dlg);
  // Só nos elementos deste módulo: aplicar na página inteira desfaz textos que o Estúdio troca sozinho.
  window.I18N.aplicar(dlg);

  let estado = { itens: [], contador: 0 };

  function desenharContador() {
    num.hidden = !estado.contador;
    num.textContent = estado.contador > 99 ? '99+' : String(estado.contador);
    botao.setAttribute('aria-label', estado.contador ? `${t('caixa.botao')} (${estado.contador})` : t('caixa.botao'));
  }

  function item(i) {
    const li = el('li', `caixa-item ${i.gravidade}${i.visto ? ' visto' : ''}`);
    const corpo = el('div');
    const cab = el('p', 'caixa-cab');
    cab.append(el('span', `caixa-g ${i.gravidade}`, t(`caixa.g.${i.gravidade}`)), el('span', '', tipoDe(i.tipo)));
    if (i.slug) cab.append(el('span', 'caixa-slug', i.slug));
    if (i.desde) cab.append(el('span', 'caixa-desde', new Date(i.desde).toLocaleString(window.I18N.locale)));
    corpo.append(cab);
    if (i.titulo) corpo.append(el('p', 'caixa-titulo', i.titulo));
    if (i.detalhe) corpo.append(el('p', 'caixa-detalhe', i.detalhe));
    const acoes = el('div', 'caixa-acoes');
    if (i.link) {
      const abrir = el('button', 'botao pequeno', t('caixa.abrir')); abrir.type = 'button';
      abrir.onclick = () => { dlg.close(); if (location.search !== i.link) location.search = i.link; };
      acoes.append(abrir);
    }
    if (i.visto) acoes.append(el('span', 'caixa-desde', t('caixa.jaVisto')));
    else {
      const v = el('button', 'botao pequeno', t('caixa.visto')); v.type = 'button';
      v.onclick = async () => {
        v.disabled = true;
        try { await api('api/caixa/visto', { method: 'POST', body: JSON.stringify({ id: i.id }) }); } catch (e) { status.textContent = e.message; }
        await atualizar(true);
      };
      acoes.append(v);
    }
    li.append(corpo, acoes);
    return li;
  }

  function desenharLista() {
    lista.replaceChildren(...estado.itens.map(item));
    status.textContent = estado.itens.length ? '' : t('caixa.vazio');
  }

  async function atualizar(forcar) {
    let novo;
    try { novo = await api(`api/caixa?idioma=${window.I18N.idioma}`); } catch (e) { return; } // Estúdio reiniciando: tenta na próxima
    if (!forcar && JSON.stringify(novo) === JSON.stringify(estado)) return;
    estado = novo;
    desenharContador();
    if (dlg.open) desenharLista();
  }

  botao.addEventListener('click', () => { desenharLista(); dlg.showModal(); atualizar(true); });
  window.addEventListener('idioma', () => { window.I18N.aplicar(dlg); desenharContador(); atualizar(true).then(() => { if (dlg.open) desenharLista(); }); });
  desenharContador();
  atualizar();
  setInterval(atualizar, 30000);
})();
