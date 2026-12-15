/* Revisão: sugestões da demanda, seção Revisão do diálogo Time e métricas por motor. Texto de agente: sempre textContent. */
(() => {
  'use strict';
  window.I18N.somar({
    en: { 'sub.lente.arquitetura': 'lens: architecture', 'sub.lente.testes': 'lens: tests', 'sub.lente.seguranca': 'lens: security', 'sub.lente.desempenho': 'lens: performance', 'sub.mesmoMotor': 'same engine as the devs', 'time.motorAuto': 'Automatic', 'time.modeloAuto': 'By engine ({modelos})',
      'rev.botao': 'Review suggestions', 'rev.titulo': 'Review suggestions', 'rev.ajuda': 'Improvements the reviewers pointed out without blocking {slug}. A draft intent only runs after you approve it.', 'rev.vazio': 'No suggestions for this demand.', 'rev.semDemanda': 'Open a demand to see its suggestions.', 'rev.intent': 'Turn into draft intent', 'rev.virou': 'draft: {slug}', 'rev.criado': 'Draft created: intent/{slug}.md', 'rev.conformidade': 'lens: conformance',
      'rub.titulo': 'Delivery rubric', 'rub.aceite': 'Acceptance', 'rub.arquitetura': 'Architecture', 'rub.suite_central': 'Central suite', 'rub.presente': 'approved by {quem}', 'rub.nao_se_aplica': 'not applicable', 'rub.falta': 'missing',
      'rev.secao': 'Review', 'rev.cruzada': 'Cross review: reviewer on a different engine from the devs (with its engine set to Automatic)', 'rev.enxame': 'Review swarm', 'rev.auto': 'Automatic (above the limits)', 'rev.sempre': 'Always', 'rev.nunca': 'Never', 'rev.lentes': 'Swarm lenses', 'rev.l.arquitetura': 'architecture', 'rev.l.testes': 'tests', 'rev.l.seguranca': 'security', 'rev.l.desempenho': 'performance', 'rev.linhas': 'Swarm above changed lines', 'rev.arquivos': 'Swarm above changed files',
      'rev.ajuda.cruzada': 'The reviewer runs on a different engine from the one the devs used, to catch what the same model would let through. Only applies when the reviewer engine above is Automatic.',
      'rev.ajuda.enxame': 'Only in review, never in the build. The swarm is several reviewers in parallel, one per lens, besides the reviewer that checks the SPEC. Never: only the SPEC reviewer. Automatic: turns on when the change goes over one of the limits below or touches a protected area. Always: in every review (needs at least one lens).',
      'rev.ajuda.lentes': 'Each checked lens becomes one more reviewer in the swarm. Only applies with the swarm on Automatic or Always.',
      'rev.ajuda.linhas': 'Only on Automatic: the swarm turns on when the change goes over this many changed lines. On Always and Never this number does not count.',
      'rev.ajuda.arquivos': 'Only on Automatic: the swarm turns on when the change goes over this many changed files. On Always and Never this number does not count.',
      'rev.porMotor': 'By engine', 'rev.motorDev': 'built by {motor}', 'rev.motorReviewer': 'reviewed by {motor}', 'rev.demandas': 'Demands', 'rev.primeira': 'First try', 'rev.tentativas': 'Builds (avg)', 'rev.reversoes': 'Reverted' },
    pt: { 'sub.lente.arquitetura': 'lente: arquitetura', 'sub.lente.testes': 'lente: testes', 'sub.lente.seguranca': 'lente: segurança', 'sub.lente.desempenho': 'lente: desempenho', 'sub.mesmoMotor': 'mesmo motor dos devs', 'time.motorAuto': 'Automático', 'time.modeloAuto': 'Conforme o motor ({modelos})',
      'rev.botao': 'Sugestões da revisão', 'rev.titulo': 'Sugestões da revisão', 'rev.ajuda': 'Melhorias que os revisores apontaram sem bloquear {slug}. O intent em rascunho só roda depois que você aprova.', 'rev.vazio': 'Nenhuma sugestão nesta demanda.', 'rev.semDemanda': 'Abra uma demanda para ver as sugestões dela.', 'rev.intent': 'Virar intent em rascunho', 'rev.virou': 'rascunho: {slug}', 'rev.criado': 'Rascunho criado: intent/{slug}.md', 'rev.conformidade': 'lente: conformidade',
      'rub.titulo': 'Rubrica de entrega', 'rub.aceite': 'Aceite', 'rub.arquitetura': 'Arquitetura', 'rub.suite_central': 'Suíte central', 'rub.presente': 'aprovado por {quem}', 'rub.nao_se_aplica': 'não se aplica', 'rub.falta': 'falta',
      'rev.secao': 'Revisão', 'rev.cruzada': 'Revisão cruzada: reviewer em motor diferente dos devs (com o motor dele em Automático)', 'rev.enxame': 'Enxame de revisão', 'rev.auto': 'Automático (acima dos limites)', 'rev.sempre': 'Sempre', 'rev.nunca': 'Nunca', 'rev.lentes': 'Lentes do enxame', 'rev.l.arquitetura': 'arquitetura', 'rev.l.testes': 'testes', 'rev.l.seguranca': 'segurança', 'rev.l.desempenho': 'desempenho', 'rev.linhas': 'Enxame acima de linhas alteradas', 'rev.arquivos': 'Enxame acima de arquivos alterados',
      'rev.ajuda.cruzada': 'O reviewer roda num motor diferente do que os devs usaram, para pegar o que o mesmo modelo deixaria passar. Só vale quando o motor do reviewer, na tabela acima, está em Automático.',
      'rev.ajuda.enxame': 'Só na revisão, nunca no build. O enxame são vários reviewers em paralelo, um por lente, além do reviewer que confere a SPEC. Nunca: só o da SPEC. Automático: liga quando a mudança passa de um dos limites abaixo ou toca área protegida. Sempre: em toda revisão (precisa de ao menos uma lente).',
      'rev.ajuda.lentes': 'Cada lente marcada vira um reviewer a mais no enxame. Só vale com o enxame em Automático ou Sempre.',
      'rev.ajuda.linhas': 'Só em Automático: o enxame liga quando a mudança passa deste número de linhas alteradas. Em Sempre e Nunca este número não conta.',
      'rev.ajuda.arquivos': 'Só em Automático: o enxame liga quando a mudança passa deste número de arquivos alterados. Em Sempre e Nunca este número não conta.',
      'rev.porMotor': 'Por motor', 'rev.motorDev': 'construído por {motor}', 'rev.motorReviewer': 'revisado por {motor}', 'rev.demandas': 'Demandas', 'rev.primeira': 'De primeira', 'rev.tentativas': 'Builds (média)', 'rev.reversoes': 'Revertidas' },
    es: { 'sub.lente.arquitetura': 'lente: arquitectura', 'sub.lente.testes': 'lente: pruebas', 'sub.lente.seguranca': 'lente: seguridad', 'sub.lente.desempenho': 'lente: rendimiento', 'sub.mesmoMotor': 'mismo motor que los devs', 'time.motorAuto': 'Automático', 'time.modeloAuto': 'Según el motor ({modelos})',
      'rev.botao': 'Sugerencias de la revisión', 'rev.titulo': 'Sugerencias de la revisión', 'rev.ajuda': 'Mejoras que los revisores señalaron sin bloquear {slug}. El intent en borrador solo se ejecuta cuando lo apruebas.', 'rev.vazio': 'Ninguna sugerencia en esta demanda.', 'rev.semDemanda': 'Abre una demanda para ver sus sugerencias.', 'rev.intent': 'Convertir en intent borrador', 'rev.virou': 'borrador: {slug}', 'rev.criado': 'Borrador creado: intent/{slug}.md', 'rev.conformidade': 'lente: conformidad',
      'rub.titulo': 'Rúbrica de entrega', 'rub.aceite': 'Aceptación', 'rub.arquitetura': 'Arquitectura', 'rub.suite_central': 'Suite central', 'rub.presente': 'aprobado por {quem}', 'rub.nao_se_aplica': 'no aplica', 'rub.falta': 'falta',
      'rev.secao': 'Revisión', 'rev.cruzada': 'Revisión cruzada: reviewer en un motor distinto al de los devs (con su motor en Automático)', 'rev.enxame': 'Enjambre de revisión', 'rev.auto': 'Automático (por encima de los límites)', 'rev.sempre': 'Siempre', 'rev.nunca': 'Nunca', 'rev.lentes': 'Lentes del enjambre', 'rev.l.arquitetura': 'arquitectura', 'rev.l.testes': 'pruebas', 'rev.l.seguranca': 'seguridad', 'rev.l.desempenho': 'rendimiento', 'rev.linhas': 'Enjambre por encima de líneas cambiadas', 'rev.arquivos': 'Enjambre por encima de archivos cambiados',
      'rev.ajuda.cruzada': 'El reviewer corre en un motor distinto al que usaron los devs, para atrapar lo que el mismo modelo dejaría pasar. Solo vale cuando el motor del reviewer, en la tabla de arriba, está en Automático.',
      'rev.ajuda.enxame': 'Solo en la revisión, nunca en el build. El enjambre son varios reviewers en paralelo, uno por lente, además del reviewer que revisa la SPEC. Nunca: solo el de la SPEC. Automático: se enciende cuando el cambio supera uno de los límites de abajo o toca un área protegida. Siempre: en toda revisión (necesita al menos una lente).',
      'rev.ajuda.lentes': 'Cada lente marcada es un reviewer más en el enjambre. Solo vale con el enjambre en Automático o Siempre.',
      'rev.ajuda.linhas': 'Solo en Automático: el enjambre se enciende cuando el cambio supera esta cantidad de líneas cambiadas. En Siempre y Nunca este número no cuenta.',
      'rev.ajuda.arquivos': 'Solo en Automático: el enjambre se enciende cuando el cambio supera esta cantidad de archivos cambiados. En Siempre y Nunca este número no cuenta.',
      'rev.porMotor': 'Por motor', 'rev.motorDev': 'construido por {motor}', 'rev.motorReviewer': 'revisado por {motor}', 'rev.demandas': 'Demandas', 'rev.primeira': 'A la primera', 'rev.tentativas': 'Builds (media)', 'rev.reversoes': 'Revertidas' },
  });
  /** Campos que valem em cada modo do enxame (regra de deveEnxamear): Nunca não usa lentes nem limites; Sempre não olha os limites. */
  const camposDoEnxame = (modo) => ({ lentes: modo !== 'nunca', limites: modo === 'auto' });
  window.RevisaoTime = { camposDoEnxame };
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
  const rubTitulo = marcado('h3', '', 'rub.titulo'); rubTitulo.hidden = true;
  const rubrica = el('ul', 'licoes-lista rubrica-entrega'); rubrica.hidden = true;
  const status = el('p', 'time-status'); status.setAttribute('role', 'status');
  const rodape = el('footer'); const fechar = marcado('button', 'botao pequeno', 'met.fechar'); fechar.type = 'submit'; rodape.append(fechar);
  form.append(topo, ajuda, lista, rubTitulo, rubrica, status, rodape); dlg.append(form); document.body.append(dlg);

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

  /** Rubrica de entrega: por linha, quem aprovou (hub, arquiteto, qualidade/produto) ou por que não se aplica. Texto do registro: textContent. */
  function linhaRubrica(l) {
    const li = el('li');
    const texto = el('div');
    const estado = l.estado === 'presente' ? t('rub.presente', { quem: l.quem }) : t(`rub.${l.estado}`);
    texto.append(el('p', 'licoes-texto', `${t(`rub.${l.id}`)}: ${estado}`), el('p', 'licoes-dados', l.resumo || l.motivo || ''));
    li.dataset.estado = l.estado; li.append(texto);
    return li;
  }
  async function carregarRubrica(daVez) {
    let r;
    try { r = await api(`api/revisao/rubrica?slug=${encodeURIComponent(daVez)}`); } catch { r = null; }
    if (daVez !== slug) return;
    rubrica.replaceChildren(...(r ? r.linhas.map(linhaRubrica) : []));
    rubTitulo.hidden = rubrica.hidden = !r;
  }

  async function carregar(aviso = '') {
    const daVez = slug;
    ajuda.textContent = daVez ? t('rev.ajuda', { slug: daVez }) : t('rev.semDemanda');
    if (!daVez) { status.textContent = ''; rubTitulo.hidden = rubrica.hidden = true; return; }
    carregarRubrica(daVez);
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
  // Cada campo leva uma ajuda curta logo abaixo, ligada a ele (aria-describedby) para o leitor de tela.
  const ajudado = (chave, controle, caixa) => {
    const p = marcado('p', 'campo-ajuda', chave); p.id = `${controle.id}-ajuda`; controle.setAttribute('aria-describedby', p.id);
    const g = el('div', 'campo-com-ajuda'); g.append(caixa, p); return g;
  };
  const rotulado = (chave, controle, ajuda) => { const l = el('label', 'time-reserva'); l.append(marcado('span', '', chave), controle); return ajudado(ajuda, controle, l); };
  const entrada = (tipo, id) => { const i = el('input'); i.type = tipo; i.id = id; return i; };
  const numero = (id) => { const i = entrada('number', id); i.min = '1'; i.max = '100000'; i.step = '1'; i.required = true; return i; };
  const cruzada = entrada('checkbox', 'rev-cruzada');
  const enxame = el('select'); enxame.id = 'rev-enxame';
  for (const v of ['auto', 'sempre', 'nunca']) { const o = marcado('option', '', `rev.${v}`); o.value = v; enxame.append(o); }
  const caixaLentes = el('div', 'revisao-lentes'); caixaLentes.id = 'rev-lentes'; caixaLentes.setAttribute('role', 'group'); caixaLentes.dataset.i18nAria = 'rev.lentes';
  const linhaLentes = el('div', 'time-reserva'); linhaLentes.append(marcado('span', '', 'rev.lentes'), caixaLentes);
  const linhas = numero('rev-linhas');
  const arquivos = numero('rev-arquivos');
  const blocoLentes = ajudado('rev.ajuda.lentes', caixaLentes, linhaLentes);
  const blocoLinhas = rotulado('rev.linhas', linhas, 'rev.ajuda.linhas'); const blocoArquivos = rotulado('rev.arquivos', arquivos, 'rev.ajuda.arquivos');
  campos.append(marcado('legend', '', 'rev.secao'), rotulado('rev.cruzada', cruzada, 'rev.ajuda.cruzada'), rotulado('rev.enxame', enxame, 'rev.ajuda.enxame'), blocoLentes, blocoLinhas, blocoArquivos);
  /** Lentes e limites só valem em alguns modos do enxame: fora deles ficam desabilitados e esmaecidos (o valor fica guardado). */
  const refletirEnxame = () => {
    const v = camposDoEnxame(enxame.value);
    for (const i of caixaLentes.querySelectorAll('input')) i.disabled = !v.lentes;
    linhas.disabled = arquivos.disabled = !v.limites;
    blocoLentes.classList.toggle('desligado', !v.lentes); blocoLinhas.classList.toggle('desligado', !v.limites); blocoArquivos.classList.toggle('desligado', !v.limites);
  };
  enxame.addEventListener('change', refletirEnxame);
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
    campos.disabled = false; refletirEnxame();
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
