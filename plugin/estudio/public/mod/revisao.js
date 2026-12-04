/* Revisão: sugestões da demanda, seção Revisão do diálogo Time e métricas por motor. Texto de agente: sempre textContent. */
(() => {
  'use strict';
  window.I18N.somar({
    en: { 'sub.lente.arquitetura': 'lens: architecture', 'sub.lente.testes': 'lens: tests', 'sub.lente.seguranca': 'lens: security', 'sub.lente.desempenho': 'lens: performance', 'sub.mesmoMotor': 'same engine as the devs', 'time.motorAuto': 'Automatic', 'time.modeloAuto': 'By engine ({modelos})',
      'rev.botao': 'Review suggestions', 'rev.titulo': 'Review suggestions', 'rev.ajuda': 'Improvements the reviewers pointed out without blocking {slug}. A draft intent only runs after you approve it.', 'rev.vazio': 'No suggestions for this demand.', 'rev.semDemanda': 'Open a demand to see its suggestions.', 'rev.intent': 'Turn into draft intent', 'rev.virou': 'draft: {slug}', 'rev.criado': 'Draft created: intent/{slug}.md', 'rev.conformidade': 'lens: conformance',
      'rev.secao': 'Review', 'rev.cruzada': 'Cross review: reviewer on a different engine from the devs (with its engine set to Automatic)', 'rev.enxame': 'Review swarm', 'rev.auto': 'Automatic (above the limits)', 'rev.sempre': 'Always', 'rev.nunca': 'Never', 'rev.lentes': 'Swarm lenses', 'rev.l.arquitetura': 'architecture', 'rev.l.testes': 'tests', 'rev.l.seguranca': 'security', 'rev.l.desempenho': 'performance', 'rev.linhas': 'Swarm above changed lines', 'rev.arquivos': 'Swarm above changed files',
      'rev.porMotor': 'By engine', 'rev.motorDev': 'built by {motor}', 'rev.motorReviewer': 'reviewed by {motor}', 'rev.demandas': 'Demands', 'rev.primeira': 'First try', 'rev.tentativas': 'Builds (avg)', 'rev.reversoes': 'Reverted' },
    pt: { 'sub.lente.arquitetura': 'lente: arquitetura', 'sub.lente.testes': 'lente: testes', 'sub.lente.seguranca': 'lente: segurança', 'sub.lente.desempenho': 'lente: desempenho', 'sub.mesmoMotor': 'mesmo motor dos devs', 'time.motorAuto': 'Automático', 'time.modeloAuto': 'Conforme o motor ({modelos})',
      'rev.botao': 'Sugestões da revisão', 'rev.titulo': 'Sugestões da revisão', 'rev.ajuda': 'Melhorias que os revisores apontaram sem bloquear {slug}. O intent em rascunho só roda depois que você aprova.', 'rev.vazio': 'Nenhuma sugestão nesta demanda.', 'rev.semDemanda': 'Abra uma demanda para ver as sugestões dela.', 'rev.intent': 'Virar intent em rascunho', 'rev.virou': 'rascunho: {slug}', 'rev.criado': 'Rascunho criado: intent/{slug}.md', 'rev.conformidade': 'lente: conformidade',
      'rev.secao': 'Revisão', 'rev.cruzada': 'Revisão cruzada: reviewer em motor diferente dos devs (com o motor dele em Automático)', 'rev.enxame': 'Enxame de revisão', 'rev.auto': 'Automático (acima dos limites)', 'rev.sempre': 'Sempre', 'rev.nunca': 'Nunca', 'rev.lentes': 'Lentes do enxame', 'rev.l.arquitetura': 'arquitetura', 'rev.l.testes': 'testes', 'rev.l.seguranca': 'segurança', 'rev.l.desempenho': 'desempenho', 'rev.linhas': 'Enxame acima de linhas alteradas', 'rev.arquivos': 'Enxame acima de arquivos alterados',
      'rev.porMotor': 'Por motor', 'rev.motorDev': 'construído por {motor}', 'rev.motorReviewer': 'revisado por {motor}', 'rev.demandas': 'Demandas', 'rev.primeira': 'De primeira', 'rev.tentativas': 'Builds (média)', 'rev.reversoes': 'Revertidas' },
    es: { 'sub.lente.arquitetura': 'lente: arquitectura', 'sub.lente.testes': 'lente: pruebas', 'sub.lente.seguranca': 'lente: seguridad', 'sub.lente.desempenho': 'lente: rendimiento', 'sub.mesmoMotor': 'mismo motor que los devs', 'time.motorAuto': 'Automático', 'time.modeloAuto': 'Según el motor ({modelos})',
      'rev.botao': 'Sugerencias de la revisión', 'rev.titulo': 'Sugerencias de la revisión', 'rev.ajuda': 'Mejoras que los revisores señalaron sin bloquear {slug}. El intent en borrador solo se ejecuta cuando lo apruebas.', 'rev.vazio': 'Ninguna sugerencia en esta demanda.', 'rev.semDemanda': 'Abre una demanda para ver sus sugerencias.', 'rev.intent': 'Convertir en intent borrador', 'rev.virou': 'borrador: {slug}', 'rev.criado': 'Borrador creado: intent/{slug}.md', 'rev.conformidade': 'lente: conformidad',
      'rev.secao': 'Revisión', 'rev.cruzada': 'Revisión cruzada: reviewer en un motor distinto al de los devs (con su motor en Automático)', 'rev.enxame': 'Enjambre de revisión', 'rev.auto': 'Automático (por encima de los límites)', 'rev.sempre': 'Siempre', 'rev.nunca': 'Nunca', 'rev.lentes': 'Lentes del enjambre', 'rev.l.arquitetura': 'arquitectura', 'rev.l.testes': 'pruebas', 'rev.l.seguranca': 'seguridad', 'rev.l.desempenho': 'rendimiento', 'rev.linhas': 'Enjambre por encima de líneas cambiadas', 'rev.arquivos': 'Enjambre por encima de archivos cambiados',
      'rev.porMotor': 'Por motor', 'rev.motorDev': 'construido por {motor}', 'rev.motorReviewer': 'revisado por {motor}', 'rev.demandas': 'Demandas', 'rev.primeira': 'A la primera', 'rev.tentativas': 'Builds (media)', 'rev.reversoes': 'Revertidas' },
  });
  const { api, t, el, $, aoEstado } = window.Estudio;
  const marcado = (tag, cls, chave) => { const e = el(tag, cls); e.dataset.i18n = chave; return e; };

  // ---------- sugestões ----------
  const botao = el('button', 'icone'); botao.type = 'button'; botao.id = 'sugestoes';
  botao.dataset.dicaChave = 'rev.botao'; botao.dataset.i18nAria = 'rev.botao';
  botao.innerHTML = '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.6 10.8c.6.5.9 1.2.9 2h5.4c0-.8.3-1.5.9-2A6 6 0 0 0 12 3z"/></svg>';
  ($('#licoes') || $('#time')).after(botao);

  const dlg = el('dialog', 'time-dialogo'); dlg.id = 'sugestoes-dialogo'; dlg.setAttribute('aria-labelledby', 'sugestoes-titulo');
  const form = el('form'); form.method = 'dialog';
  const topo = el('header'); const titulo = marcado('h2', '', 'rev.titulo'); titulo.id = 'sugestoes-titulo'; topo.append(titulo);
  const ajuda = el('p', 'time-ajuda');
  const lista = el('ul', 'licoes-lista');
  const status = el('p', 'time-status'); status.setAttribute('role', 'status');
  const rodape = el('footer'); const fechar = marcado('button', 'botao pequeno', 'met.fechar'); fechar.type = 'submit'; rodape.append(fechar);
  form.append(topo, ajuda, lista, status, rodape); dlg.append(form); document.body.append(dlg);

  let slugTela = null; // demanda na tela
  let slug = null; // demanda do diálogo
  aoEstado((s) => { slugTela = s.grafo?.slug || null; });

  function item(s) {
    const li = el('li');
    const dados = el('p', 'licoes-dados');
    dados.append(el('span', '', t(s.lente === 'conformidade' ? 'rev.conformidade' : `sub.lente.${s.lente}`)));
    if (s.evidencia) dados.append(el('span', '', s.evidencia));
    const texto = el('div'); texto.append(el('p', 'licoes-texto', s.texto), dados);
    li.append(texto);
    if (s.intent) { li.append(el('span', 'licoes-nova', t('rev.virou', { slug: s.intent }))); return li; }
    const b = el('button', 'botao pequeno', t('rev.intent')); b.type = 'button'; b.setAttribute('aria-label', `${t('rev.intent')}: ${s.texto}`);
    const daVez = slug;
    b.onclick = async () => {
      b.disabled = true;
      let r;
      try { r = await api('api/revisao/intent', { method: 'POST', body: JSON.stringify({ slug: daVez, id: s.id }) }); } catch (e) { status.textContent = e.message; b.disabled = false; return; }
      await carregar(t('rev.criado', { slug: r.slug }));
      fechar.focus();
    };
    li.append(b);
    return li;
  }

  async function carregar(aviso = '') {
    const daVez = slug;
    ajuda.textContent = daVez ? t('rev.ajuda', { slug: daVez }) : t('rev.semDemanda');
    if (!daVez) { status.textContent = ''; return; }
    if (!aviso) status.textContent = t('time.carregando');
    let r;
    try { r = await api(`api/revisao/sugestoes?slug=${encodeURIComponent(daVez)}`); } catch (e) { status.textContent = e.message; return; }
    if (daVez !== slug) return;
    const vivas = r.sugestoes.filter((s) => !s.descartada); // descartada pela caixa de entrada
    lista.replaceChildren(...vivas.map(item));
    status.textContent = [aviso, vivas.length ? '' : t('rev.vazio')].filter(Boolean).join(' ');
  }
  botao.addEventListener('click', () => { slug = slugTela; lista.replaceChildren(); dlg.showModal(); carregar(); });
  window.addEventListener('idioma', () => { if (dlg.open) carregar(); });

  // ---------- diálogo Time: seção Revisão ----------
  const campos = el('fieldset', 'revisao-campos'); campos.disabled = true;
  const rotulado = (chave, controle) => { const l = el('label', 'time-reserva'); l.append(marcado('span', '', chave), controle); return l; };
  const entrada = (tipo, id) => { const i = el('input'); i.type = tipo; i.id = id; return i; };
  const numero = (id) => { const i = entrada('number', id); i.min = '1'; i.max = '100000'; i.step = '1'; i.required = true; return i; };
  const cruzada = entrada('checkbox', 'rev-cruzada');
  const enxame = el('select'); enxame.id = 'rev-enxame';
  for (const v of ['auto', 'sempre', 'nunca']) { const o = marcado('option', '', `rev.${v}`); o.value = v; enxame.append(o); }
  const caixaLentes = el('div', 'revisao-lentes'); caixaLentes.setAttribute('role', 'group'); caixaLentes.dataset.i18nAria = 'rev.lentes';
  const linhaLentes = el('div', 'time-reserva'); linhaLentes.append(marcado('span', '', 'rev.lentes'), caixaLentes);
  const linhas = numero('rev-linhas');
  const arquivos = numero('rev-arquivos');
  campos.append(marcado('legend', '', 'rev.secao'), rotulado('rev.cruzada', cruzada), rotulado('rev.enxame', enxame), linhaLentes, rotulado('rev.linhas', linhas), rotulado('rev.arquivos', arquivos));
  $('#time-status').before(campos);

  $('#time').addEventListener('click', async () => {
    campos.disabled = true; // sem carregar, não grava
    let c;
    try { c = await api('api/revisao/config'); } catch (e) { $('#time-status').textContent = e.message; return; }
    cruzada.checked = c.cruzada !== false; enxame.value = c.enxames.includes(c.enxame) ? c.enxame : 'auto';
    linhas.value = c.limite_linhas; arquivos.value = c.limite_arquivos;
    caixaLentes.replaceChildren(...c.todasLentes.map((l) => {
      const i = entrada('checkbox', `rev-lente-${l}`); i.value = l; i.checked = c.lentes.includes(l);
      const r = el('label'); r.append(i, marcado('span', '', `rev.l.${l}`)); return r;
    }));
    window.I18N.aplicar(caixaLentes);
    campos.disabled = false;
  });
  $('#time-form').addEventListener('submit', async () => {
    if (campos.disabled || $('#time-salvar').disabled) return;
    const corpo = { cruzada: cruzada.checked, enxame: enxame.value, lentes: [...caixaLentes.querySelectorAll('input:checked')].map((i) => i.value), limite_linhas: Number(linhas.value), limite_arquivos: Number(arquivos.value) };
    try { await api('api/revisao/config', { method: 'POST', body: JSON.stringify(corpo) }); } catch (e) {
      const d = $('#time-dialogo');
      if (!d.open) d.showModal();
      $('#time-status').textContent = e.message;
    }
  });

  // ---------- métricas por motor ----------
  const tabela = el('table', 'time-tabela'); tabela.hidden = true;
  const cab = el('tr'); for (const k of ['rev.porMotor', 'rev.demandas', 'rev.primeira', 'rev.tentativas', 'rev.reversoes']) cab.append(marcado('th', '', k));
  const thead = el('thead'); thead.append(cab);
  const corpoTab = el('tbody'); tabela.append(thead, corpoTab);
  $('#met-status').before(tabela);
  $('#metricas').addEventListener('click', async () => {
    tabela.hidden = true;
    let m;
    try { m = await api('api/metricas'); } catch (e) { return; } // o diálogo já mostra o erro
    const num = (v, suf = '') => (v == null ? '—' : `${String(v).replace('.', t('met.decimal'))}${suf}`);
    corpoTab.replaceChildren(...[['dev', 'rev.motorDev'], ['reviewer', 'rev.motorReviewer']].flatMap(([papel, chave]) => Object.entries(m.por_motor?.[papel] || {}).map(([motor, x]) => {
      const tr = el('tr');
      tr.append(el('td', '', t(chave, { motor })), el('td', '', String(x.demandas)), el('td', '', num(x.de_primeira, '%')), el('td', '', num(x.tentativas_media)), el('td', '', String(x.revertidas)));
      return tr;
    })));
    tabela.hidden = !corpoTab.children.length;
  });
  // Só nos elementos deste módulo (aplicar na página inteira desfaz textos que o Estúdio troca sozinho). A troca de
  // idioma reaplica a página toda, com eles junto.
  for (const raiz of [dlg, campos, tabela]) window.I18N.aplicar(raiz);
  botao.setAttribute('aria-label', t('rev.botao'));
})();
