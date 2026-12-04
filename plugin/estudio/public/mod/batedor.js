/* Diálogo "Batedor": a última rodada (cartão), o botão "Rodar batedor", os rascunhos que ele criou (recusar), as
   entregas para conferir e o resumo do dia. Título de achado, slug e resumo vêm de agente ou do projeto: sempre textContent. */
(() => {
  'use strict';
  const AREAS = ['seguranca', 'testes', 'arquitetura', 'desempenho', 'bugs', 'experiencia', 'documentacao', 'dependencias'];
  window.I18N.somar({
    en: {
      'bat.botao': 'Scout', 'bat.titulo': 'Scout', 'bat.ajuda': 'Level 1: reads a copy of the base one area at a time, guided by the vision, and proposes work as draft intents. Nothing runs until you approve the intent.',
      'bat.ligado': 'On: every {h} h, when fewer than {fila} intents are waiting.', 'bat.desligado': 'Off (team.json → batedor.ativo). You can still run it by hand.',
      'bat.m.agendada': 'Runs on the next check.', 'bat.m.manual': 'Ready to run.', 'bat.m.inativo': 'Scheduled runs are off.', 'bat.m.sem_visao': 'Needs a vision with Goals filled in (Vision button).', 'bat.m.rodando': 'A run is in progress.', 'bat.m.parada': 'Stopped by the brakes.', 'bat.m.pausa': 'Hub paused: {detalhe}', 'bat.m.limite': 'Daily limit: {detalhe}', 'bat.m.fila': 'Queue is full: {detalhe}.', 'bat.m.intervalo': 'Next run after {hora}.',
      'bat.rodar': 'Run scout', 'bat.iniciado': 'Run started. This card updates by itself.', 'bat.ultima': 'Last run', 'bat.nunca': 'No run yet.', 'bat.rodandoDesde': 'Running since {hora}…', 'bat.quando': '{quando} · {tipo}', 'bat.tipoManual': 'by you', 'bat.tipoAgendada': 'scheduled', 'bat.area': '{achados} findings, {descartados} dropped', 'bat.areaErro': 'failed: {erro}', 'bat.criados': 'Draft intents: {lista}', 'bat.semCriados': 'No new draft intent.', 'bat.pulados': '{n} skipped (repeated, refused or over the limit).',
      'bat.rascunhos': 'Drafts waiting for you', 'bat.rascunhosAjuda': 'Intents that did not come from you (scout, review, external trigger). Only you approve them here; the orchestrator cannot.', 'bat.semRascunhos': 'No draft waiting.', 'bat.ler': 'Read the intent', 'bat.aprovar': 'Approve', 'bat.aprovarConfirma': 'Approve "{titulo}"? The orchestrator can then plan it.', 'bat.aprovado': 'Intent approved.', 'bat.foraDoEstudio': 'approved outside the Studio: confirm', 'bat.recusar': 'Refuse', 'bat.recusarConfirma': 'Refuse "{titulo}"? The draft intent is deleted and the scout will not propose it again.', 'bat.recusado': 'Draft refused.',
      'bat.conferir': 'Deliveries to check', 'bat.conferirAjuda': 'A sample of automatic deliveries, plus every one that touched a protected area.', 'bat.semConferir': 'Nothing to check.', 'bat.protegida': 'touched a protected area', 'bat.amostra': 'sample', 'bat.ok': 'All good', 'bat.problema': 'Found a problem', 'bat.problemaTexto': 'What is wrong?', 'bat.enviar': 'Create draft intent', 'bat.conferido': 'Checked.', 'bat.virouIntent': 'Draft intent created: intent/{slug}.md',
      'bat.resumo': 'Daily summary', 'bat.semResumo': 'No summary yet.',
      'bat.a.seguranca': 'Security', 'bat.a.testes': 'Tests', 'bat.a.arquitetura': 'Architecture', 'bat.a.desempenho': 'Performance', 'bat.a.bugs': 'Bugs', 'bat.a.experiencia': 'Experience', 'bat.a.documentacao': 'Documentation', 'bat.a.dependencias': 'Dependencies',
      'bat.erro.origem': 'The scout only changes from the Studio page.', 'bat.erro.slug': 'Draft not found.', 'bat.erro.demanda': 'Delivery not found.', 'bat.erro.texto': 'Describe the problem.', 'bat.erro.resultado': 'Invalid answer.',
    },
    pt: {
      'bat.botao': 'Batedor', 'bat.titulo': 'Batedor', 'bat.ajuda': 'Nível 1: lê uma cópia da base, uma área por vez, guiado pela visão, e propõe trabalho como intent em rascunho. Nada roda até você aprovar o intent.',
      'bat.ligado': 'Ligado: a cada {h} h, quando houver menos de {fila} intents esperando.', 'bat.desligado': 'Desligado (team.json → batedor.ativo). Você ainda pode rodar à mão.',
      'bat.m.agendada': 'Roda na próxima volta.', 'bat.m.manual': 'Pronto para rodar.', 'bat.m.inativo': 'Rodada agendada desligada.', 'bat.m.sem_visao': 'Precisa da visão com Objetivos preenchido (botão Visão).', 'bat.m.rodando': 'Uma rodada está em andamento.', 'bat.m.parada': 'Parado pelos freios.', 'bat.m.pausa': 'Hub pausado: {detalhe}', 'bat.m.limite': 'Limite do dia: {detalhe}', 'bat.m.fila': 'Fila cheia: {detalhe}.', 'bat.m.intervalo': 'Próxima rodada depois das {hora}.',
      'bat.rodar': 'Rodar batedor', 'bat.iniciado': 'Rodada iniciada. Este cartão se atualiza sozinho.', 'bat.ultima': 'Última rodada', 'bat.nunca': 'Nenhuma rodada ainda.', 'bat.rodandoDesde': 'Rodando desde {hora}…', 'bat.quando': '{quando} · {tipo}', 'bat.tipoManual': 'por você', 'bat.tipoAgendada': 'agendada', 'bat.area': '{achados} achados, {descartados} descartados', 'bat.areaErro': 'falhou: {erro}', 'bat.criados': 'Intents em rascunho: {lista}', 'bat.semCriados': 'Nenhum intent novo em rascunho.', 'bat.pulados': '{n} pulados (repetidos, recusados ou acima do limite).',
      'bat.rascunhos': 'Rascunhos esperando você', 'bat.rascunhosAjuda': 'Intents que não vieram de você (batedor, revisão, gatilho externo). Só você aprova, aqui; o orquestrador não consegue.', 'bat.semRascunhos': 'Nenhum rascunho esperando.', 'bat.ler': 'Ler o intent', 'bat.aprovar': 'Aprovar', 'bat.aprovarConfirma': 'Aprovar "{titulo}"? Depois disso o orquestrador pode planejar.', 'bat.aprovado': 'Intent aprovado.', 'bat.foraDoEstudio': 'aprovado fora do Estúdio: confirme', 'bat.recusar': 'Recusar', 'bat.recusarConfirma': 'Recusar "{titulo}"? O intent em rascunho é apagado e o batedor não propõe de novo.', 'bat.recusado': 'Rascunho recusado.',
      'bat.conferir': 'Entregas para conferir', 'bat.conferirAjuda': 'Uma amostra das entregas automáticas, mais toda entrega que tocou área protegida.', 'bat.semConferir': 'Nada para conferir.', 'bat.protegida': 'tocou área protegida', 'bat.amostra': 'amostra', 'bat.ok': 'Tudo certo', 'bat.problema': 'Achei um problema', 'bat.problemaTexto': 'O que está errado?', 'bat.enviar': 'Criar intent em rascunho', 'bat.conferido': 'Conferido.', 'bat.virouIntent': 'Intent em rascunho criado: intent/{slug}.md',
      'bat.resumo': 'Resumo do dia', 'bat.semResumo': 'Nenhum resumo ainda.',
      'bat.a.seguranca': 'Segurança', 'bat.a.testes': 'Testes', 'bat.a.arquitetura': 'Arquitetura', 'bat.a.desempenho': 'Desempenho', 'bat.a.bugs': 'Bugs', 'bat.a.experiencia': 'Experiência', 'bat.a.documentacao': 'Documentação', 'bat.a.dependencias': 'Dependências',
      'bat.erro.origem': 'O batedor só muda pela página do Estúdio.', 'bat.erro.slug': 'Rascunho não encontrado.', 'bat.erro.demanda': 'Entrega não encontrada.', 'bat.erro.texto': 'Descreva o problema.', 'bat.erro.resultado': 'Resposta inválida.',
    },
    es: {
      'bat.botao': 'Explorador', 'bat.titulo': 'Explorador', 'bat.ajuda': 'Nivel 1: lee una copia de la base, un área a la vez, guiado por la visión, y propone trabajo como intent en borrador. Nada se ejecuta hasta que apruebes el intent.',
      'bat.ligado': 'Encendido: cada {h} h, cuando haya menos de {fila} intents esperando.', 'bat.desligado': 'Apagado (team.json → batedor.ativo). Igual puedes ejecutarlo a mano.',
      'bat.m.agendada': 'Se ejecuta en la próxima vuelta.', 'bat.m.manual': 'Listo para ejecutar.', 'bat.m.inativo': 'Ronda programada apagada.', 'bat.m.sem_visao': 'Necesita la visión con Objetivos completo (botón Visión).', 'bat.m.rodando': 'Hay una ronda en curso.', 'bat.m.parada': 'Detenido por los frenos.', 'bat.m.pausa': 'Hub en pausa: {detalhe}', 'bat.m.limite': 'Límite del día: {detalhe}', 'bat.m.fila': 'Cola llena: {detalhe}.', 'bat.m.intervalo': 'Próxima ronda después de las {hora}.',
      'bat.rodar': 'Ejecutar explorador', 'bat.iniciado': 'Ronda iniciada. Esta tarjeta se actualiza sola.', 'bat.ultima': 'Última ronda', 'bat.nunca': 'Todavía no hay rondas.', 'bat.rodandoDesde': 'En curso desde las {hora}…', 'bat.quando': '{quando} · {tipo}', 'bat.tipoManual': 'por ti', 'bat.tipoAgendada': 'programada', 'bat.area': '{achados} hallazgos, {descartados} descartados', 'bat.areaErro': 'falló: {erro}', 'bat.criados': 'Intents en borrador: {lista}', 'bat.semCriados': 'Ningún intent nuevo en borrador.', 'bat.pulados': '{n} omitidos (repetidos, rechazados o por encima del límite).',
      'bat.rascunhos': 'Borradores que te esperan', 'bat.rascunhosAjuda': 'Intents que no vinieron de ti (explorador, revisión, disparador externo). Solo tú los apruebas, aquí; el orquestador no puede.', 'bat.semRascunhos': 'Ningún borrador esperando.', 'bat.ler': 'Leer el intent', 'bat.aprovar': 'Aprobar', 'bat.aprovarConfirma': '¿Aprobar "{titulo}"? Después el orquestador puede planificarlo.', 'bat.aprovado': 'Intent aprobado.', 'bat.foraDoEstudio': 'aprobado fuera del Estudio: confirma', 'bat.recusar': 'Rechazar', 'bat.recusarConfirma': '¿Rechazar "{titulo}"? El intent en borrador se borra y el explorador no lo vuelve a proponer.', 'bat.recusado': 'Borrador rechazado.',
      'bat.conferir': 'Entregas para revisar', 'bat.conferirAjuda': 'Una muestra de las entregas automáticas, más toda entrega que tocó un área protegida.', 'bat.semConferir': 'Nada para revisar.', 'bat.protegida': 'tocó un área protegida', 'bat.amostra': 'muestra', 'bat.ok': 'Todo bien', 'bat.problema': 'Encontré un problema', 'bat.problemaTexto': '¿Qué está mal?', 'bat.enviar': 'Crear intent en borrador', 'bat.conferido': 'Revisado.', 'bat.virouIntent': 'Intent en borrador creado: intent/{slug}.md',
      'bat.resumo': 'Resumen del día', 'bat.semResumo': 'Todavía no hay resumen.',
      'bat.a.seguranca': 'Seguridad', 'bat.a.testes': 'Pruebas', 'bat.a.arquitetura': 'Arquitectura', 'bat.a.desempenho': 'Rendimiento', 'bat.a.bugs': 'Errores', 'bat.a.experiencia': 'Experiencia', 'bat.a.documentacao': 'Documentación', 'bat.a.dependencias': 'Dependencias',
      'bat.erro.origem': 'El explorador solo cambia desde la página del Estudio.', 'bat.erro.slug': 'Borrador no encontrado.', 'bat.erro.demanda': 'Entrega no encontrada.', 'bat.erro.texto': 'Describe el problema.', 'bat.erro.resultado': 'Respuesta inválida.',
    },
  });
  const { api, t, el, $ } = window.Estudio;

  const botao = el('button', 'icone bat-botao'); botao.type = 'button'; botao.id = 'batedor';
  botao.dataset.dicaChave = 'bat.botao'; botao.dataset.i18nAria = 'bat.botao';
  botao.innerHTML = '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="m20.5 20.5-4.8-4.8M11 8v6M8 11h6"/></svg>';
  ($('#visao') || $('#freios') || $('#licoes') || $('#time')).after(botao);

  const dlg = el('dialog', 'time-dialogo bat-dialogo'); dlg.id = 'batedor-dialogo'; dlg.setAttribute('aria-labelledby', 'bat-titulo');
  const form = el('form'); form.method = 'dialog';
  const topo = el('header'); const titulo = el('h2'); titulo.id = 'bat-titulo'; titulo.dataset.i18n = 'bat.titulo'; topo.append(titulo);
  const ajuda = el('p', 'time-ajuda'); ajuda.dataset.i18n = 'bat.ajuda';
  const linha = el('div', 'freios-linha');
  const estado = el('div', 'bat-estado'); estado.setAttribute('role', 'status');
  const rodar = el('button', 'botao pequeno primario'); rodar.type = 'button'; rodar.id = 'bat-rodar'; rodar.dataset.i18n = 'bat.rodar';
  linha.append(estado, rodar);
  const cartao = el('section', 'bat-cartao'); cartao.setAttribute('aria-labelledby', 'bat-ultima');
  const secao = (id, chave, extra) => { const s = el('section', 'freios-secao'); const h = el('h3'); h.id = id; h.dataset.i18n = chave; s.setAttribute('aria-labelledby', id); s.append(h, ...(extra || [])); return s; };
  const listaRasc = el('ul', 'freios-entregas bat-lista');
  const confAjuda = el('p', 'time-ajuda'); confAjuda.dataset.i18n = 'bat.conferirAjuda';
  const listaConf = el('ul', 'freios-entregas bat-lista');
  const resumo = el('pre', 'bat-resumo');
  const rascAjuda = el('p', 'time-ajuda'); rascAjuda.dataset.i18n = 'bat.rascunhosAjuda';
  const secRasc = secao('bat-h-rasc', 'bat.rascunhos', [rascAjuda, listaRasc]);
  const secConf = secao('bat-h-conf', 'bat.conferir', [confAjuda, listaConf]);
  const secRes = secao('bat-h-res', 'bat.resumo', [resumo]);
  const status = el('p', 'time-status'); status.setAttribute('role', 'status');
  const rodape = el('footer'); const fechar = el('button', 'botao pequeno'); fechar.type = 'submit'; fechar.dataset.i18n = 'met.fechar'; rodape.append(fechar);
  form.append(topo, ajuda, linha, cartao, secRasc, secConf, secRes, status, rodape); dlg.append(form); document.body.append(dlg);
  // Só nos elementos deste módulo: aplicar na página inteira desfaz textos que o Estúdio troca sozinho.
  window.I18N.aplicar(dlg); botao.setAttribute('aria-label', t('bat.botao'));
  window.addEventListener('idioma', () => botao.setAttribute('aria-label', t('bat.botao')));

  let ultimo = null;
  const hora = (iso) => { try { return new Date(iso).toLocaleString(window.I18N.locale, { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }); } catch { return iso; } };
  const textoErro = (e) => (e?.codigo && window.I18N.t(`bat.erro.${e.codigo}`) !== `bat.erro.${e.codigo}` ? t(`bat.erro.${e.codigo}`) : e?.codigo && window.I18N.t(`bat.m.${e.codigo}`) !== `bat.m.${e.codigo}` ? t(`bat.m.${e.codigo}`, { detalhe: e.dados?.detalhe || '', hora: hora(e.dados?.detalhe) }) : e?.message || String(e));
  const motivo = (d) => t(`bat.m.${d.motivo}`, { detalhe: d.detalhe || '', hora: d.detalhe ? hora(d.detalhe) : '' });
  const vazio = (chave) => el('li', 'freios-vazio', t(chave));

  function mostrarCartao(s) {
    const h = el('h3'); h.id = 'bat-ultima'; h.textContent = t('bat.ultima');
    const corpo = [h];
    if (s.rodando) corpo.push(el('p', 'bat-rodando', t('bat.rodandoDesde', { hora: hora(s.rodando.desde) })));
    const u = s.ultima;
    if (!u) corpo.push(el('p', 'freios-vazio', t('bat.nunca')));
    else {
      corpo.push(el('p', 'bat-quando', t('bat.quando', { quando: hora(u.inicio), tipo: t(u.manual ? 'bat.tipoManual' : 'bat.tipoAgendada') })));
      const areas = el('ul', 'bat-areas');
      for (const a of u.areas || []) {
        const li = el('li'); li.append(el('strong', '', AREAS.includes(a.area) ? t(`bat.a.${a.area}`) : a.area), el('span', a.erro ? 'freios-alerta' : '', a.erro ? t('bat.areaErro', { erro: a.erro }) : t('bat.area', { achados: a.achados, descartados: a.descartados })));
        areas.append(li);
      }
      if (u.erro) areas.append(el('li', 'freios-alerta', u.erro));
      corpo.push(areas, el('p', '', u.criados?.length ? t('bat.criados', { lista: u.criados.map((x) => `intent/${x}.md`).join(', ') }) : t('bat.semCriados')));
      if (u.pulados) corpo.push(el('p', 'freios-vazio', t('bat.pulados', { n: u.pulados })));
    }
    cartao.replaceChildren(...corpo);
  }

  /** Intent que veio de fora do dono: ler o texto, Aprovar e, se for do batedor, Recusar. */
  function itemRascunho(i, doBatedor) {
    const li = el('li', 'bat-conf'); li.dataset.slug = i.slug; const texto = el('div');
    const r = doBatedor.find((x) => x.slug === i.slug);
    texto.append(el('span', 'bat-titulo', i.titulo || i.slug), el('span', 'bat-dado', `intent/${i.slug}.md · ${r ? (AREAS.includes(r.area) ? t(`bat.a.${r.area}`) : r.area || '') : i.origem}`));
    if (i.foraDoEstudio) texto.append(el('span', 'bat-dado freios-alerta', t('bat.foraDoEstudio')));
    const acoes = el('div', 'freios-acoes');
    const ok = el('button', 'botao pequeno primario', t('bat.aprovar')); ok.type = 'button'; ok.setAttribute('aria-label', `${t('bat.aprovar')}: ${i.titulo}`);
    ok.onclick = () => { if (confirm(t('bat.aprovarConfirma', { titulo: i.titulo }))) agir(() => api('api/batedor/aprovar', { method: 'POST', body: JSON.stringify({ slug: i.slug }) }), t('bat.aprovado')); };
    acoes.append(ok);
    if (r) {
      const b = el('button', 'botao pequeno', t('bat.recusar')); b.type = 'button'; b.setAttribute('aria-label', `${t('bat.recusar')}: ${i.titulo}`);
      b.onclick = () => { if (confirm(t('bat.recusarConfirma', { titulo: i.titulo }))) agir(() => api('api/batedor/recusar', { method: 'POST', body: JSON.stringify({ slug: i.slug }) }), t('bat.recusado')); };
      acoes.append(b);
    }
    const ler = el('details', 'bat-ler'); const resumo = el('summary', '', t('bat.ler')); const corpo = el('pre', 'bat-resumo', i.texto);
    ler.append(resumo, corpo);
    li.append(texto, acoes, ler); return li;
  }

  function itemConferir(c) {
    const li = el('li', 'bat-conf'); li.dataset.slug = c.slug; const texto = el('div');
    texto.append(el('span', 'bat-titulo', `${c.slug} → ${c.base || '?'}`), el('span', c.motivo === 'protegida' ? 'bat-dado freios-alerta' : 'bat-dado', c.motivo === 'protegida' ? `${t('bat.protegida')}: ${c.protegidos.slice(0, 4).join(', ')}` : `${t('bat.amostra')} · ${hora(c.quando)}`));
    const acoes = el('div', 'freios-acoes');
    const ok = el('button', 'botao pequeno', t('bat.ok')); ok.type = 'button'; ok.setAttribute('aria-label', `${t('bat.ok')}: ${c.slug}`);
    const prob = el('button', 'botao pequeno freios-perigo', t('bat.problema')); prob.type = 'button'; prob.setAttribute('aria-label', `${t('bat.problema')}: ${c.slug}`);
    const caixa = el('div', 'bat-problema'); caixa.hidden = true;
    const id = `bat-prob-${c.slug}`;
    const rot = el('label', 'freios-rotulo', t('bat.problemaTexto')); rot.htmlFor = id;
    const area = el('textarea', 'freios-protegidos'); area.id = id; area.rows = 3;
    const enviar = el('button', 'botao pequeno primario', t('bat.enviar')); enviar.type = 'button';
    caixa.append(rot, area, enviar);
    ok.onclick = () => agir(() => api('api/batedor/conferir', { method: 'POST', body: JSON.stringify({ slug: c.slug, resultado: 'ok' }) }), t('bat.conferido'));
    prob.onclick = () => { caixa.hidden = !caixa.hidden; if (!caixa.hidden) area.focus(); };
    enviar.onclick = () => agir(async () => { const r = await api('api/batedor/conferir', { method: 'POST', body: JSON.stringify({ slug: c.slug, resultado: 'problema', texto: area.value }) }); window.Modais?.limpar(dlg); return t('bat.virouIntent', { slug: r.intent }); });
    acoes.append(ok, prob);
    li.append(texto, acoes, caixa); return li;
  }

  function mostrar(s) {
    ultimo = s;
    const cfg = s.config;
    estado.replaceChildren(el('p', '', cfg.ativo ? t('bat.ligado', { h: cfg.intervalo_h, fila: cfg.fila_min }) : t('bat.desligado')), el('p', s.agora.rodar ? '' : 'freios-vazio', motivo(cfg.ativo ? s.agora : s.manual)));
    rodar.disabled = !s.manual.rodar || !!s.rodando;
    rodar.title = s.manual.rodar ? '' : motivo(s.manual);
    mostrarCartao(s);
    listaRasc.replaceChildren(...((s.aprovar || []).length ? s.aprovar.map((i) => itemRascunho(i, s.rascunhos)) : [vazio('bat.semRascunhos')]));
    listaConf.replaceChildren(...(s.conferir.length ? s.conferir.map(itemConferir) : [vazio('bat.semConferir')]));
    resumo.textContent = s.resumo?.texto || t('bat.semResumo');
    marcar(s);
  }
  const marcar = (s) => { const n = (s?.aprovar?.length || 0) + (s?.conferir?.length || 0); botao.classList.toggle('bat-pendente', n > 0); botao.dataset.n = n ? String(n) : ''; };
  async function carregar() {
    try { mostrar(await api('api/batedor')); } catch (e) { status.textContent = textoErro(e); }
  }
  async function agir(fn, aviso) {
    status.textContent = '';
    try { const r = await fn(); status.textContent = typeof r === 'string' ? r : aviso; } catch (e) { status.textContent = textoErro(e); }
    await carregar();
  }
  rodar.onclick = () => { rodar.disabled = true; agir(() => api('api/batedor/rodar', { method: 'POST', body: '{}' }), t('bat.iniciado')); };

  botao.addEventListener('click', () => { status.textContent = ''; dlg.showModal(); carregar(); });
  window.addEventListener('idioma', () => { if (ultimo) mostrar(ultimo); });
  // Selo no botão com o que espera o dono; com o diálogo aberto, o cartão acompanha a rodada (consulta passiva).
  // Depois da primeira carga, só consulta com o diálogo aberto ou com o batedor ligado (cada consulta conta o uso do dia).
  let primeira = true;
  const vigiar = async () => {
    if (!primeira) { if (!dlg.open && !ultimo?.config?.ativo) return; }
    primeira = false;
    try { const s = await api('api/batedor'); if (dlg.open && !dlg.querySelector('.bat-problema:not([hidden])')) mostrar(s); else { ultimo = s; marcar(s); } } catch { /* tenta de novo */ } };
  vigiar(); setInterval(vigiar, 15000);
  // Destino da caixa de entrada (rascunho, conferência, resumo): abre o diálogo já na seção e destaca o item.
  window.Estudio.aoAbrir('batedor', async ({ secao, foco } = {}) => {
    status.textContent = '';
    if (!dlg.open) dlg.showModal();
    await carregar();
    const sec = { rascunhos: secRasc, conferir: secConf, resumo: secRes }[secao];
    const alvo = sec && foco ? [...sec.querySelectorAll('li[data-slug]')].find((li) => li.dataset.slug === foco) : null;
    if (alvo) { const d = alvo.querySelector('details'); if (d) d.open = true; alvo.classList.add('caixa-alvo'); }
    (alvo || sec)?.scrollIntoView({ block: 'center' });
    (alvo?.querySelector('button') || sec?.querySelector('h3'))?.focus?.();
    return true;
  });
})();
