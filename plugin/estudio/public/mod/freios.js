/* Painel "Freios": áreas protegidas, uso do dia contra cada limite, pausa e parada. O dono edita e para tudo daqui.
   Motivo de pausa e nomes de arquivo vêm do projeto: sempre textContent. */
(() => {
  'use strict';
  window.I18N.somar({
    en: {
      'freios.botao': 'Brakes', 'freios.titulo': 'Brakes', 'freios.ajuda': 'Limits the code enforces, not the agents. Protected areas are only delivered by you, the day has a ceiling and stopping can wait for the work in progress.',
      'freios.estado': 'Now', 'freios.livre': 'Running normally.', 'freios.pausa': 'Paused: {motivo}', 'freios.pausaEntregas': 'Automatic deliveries paused: {motivo}', 'freios.parada.dreno': 'Stopping: finishing what is in progress ({n} left){limite}', 'freios.parada.limite': ', until {hora}', 'freios.parada.imediata': 'Stopping now', 'freios.parada.parado': 'Stopped. Resume to start new work again.', 'freios.parada.ilegivel': 'Stopped: the stop file is unreadable. Resume to clear it.', 'freios.retomar': 'Resume',
      'freios.limites': 'Daily limits (0 = no limit)', 'freios.uso': 'Today', 'freios.teto': 'Limit', 'freios.l.demandas_dia': 'Demands started', 'freios.l.entregas_auto_dia': 'Automatic deliveries', 'freios.l.sessoes_dia': 'Agent sessions', 'freios.l.horas_agente_dia': 'Agent hours',
      'freios.protegidos': 'Protected areas', 'freios.sempre': 'Always protected: {lista}', 'freios.visao': 'From the vision (VISION.md): {lista}', 'freios.projeto': 'This project (one glob per line, e.g. **/auth/**)', 'freios.salvar': 'Save', 'freios.salvo': 'Brakes saved.',
      'freios.parar': 'Stop', 'freios.dreno': 'Finish what is in progress and stop', 'freios.drenoAjuda': 'No new demand starts; running ones go on until they finish, block or wait for you. Then the Studio stops.', 'freios.prazo': 'At most', 'freios.semPrazo': 'no time limit', 'freios.agora': 'Stop now', 'freios.agoraConfirma': 'Stop now? Running stages are closed in the middle and the Studio stops.', 'freios.pedido': 'Stop requested. The Studio stops by itself when it is time.', 'freios.retomado': 'Resumed: new work can start again.', 'freios.entregas': 'Deliveries waiting for you', 'freios.entregasAjuda': 'Finished demands the hub will not merge alone (protected area, pause, stop or main/master). Delivering here is your OK.', 'freios.entregar': 'Deliver as owner', 'freios.entregarConfirma': 'Deliver {slug} into {base} now? The hub still checks the stages and the review.', 'freios.entregue': '{slug} delivered.', 'freios.semEntregas': 'Nothing waiting.', 'freios.erro.config': 'Invalid brakes settings.', 'freios.erro.origem': 'Brakes only change from the Studio page.', 'freios.erro.limites': 'Invalid limits.', 'freios.erro.limite': 'Invalid limit: {limite} (whole number from 0; hours can be fractional).', 'freios.erro.limite_desconhecido': 'Unknown limit: {limite}.', 'freios.erro.protegidos': 'Invalid protected areas: one glob per line, up to 300 characters.', 'freios.erro.glob': 'Invalid pattern: {padrao} (check the braces).', 'freios.erro.modo': 'Invalid stop mode.', 'freios.erro.prazo': 'Invalid time limit.', 'freios.erro.demanda': 'Invalid demand.', 'freios.erro.entrega': 'The hub did not deliver {slug}: {motivo}',
      'freios.confirmar': 'Confirm delivery of {slug}', 'freios.entregando': 'Delivering {slug}…',
    },
    pt: {
      'freios.botao': 'Freios', 'freios.titulo': 'Freios', 'freios.ajuda': 'Limites que o código aplica, não os agentes. Área protegida só você entrega, o dia tem teto e a parada pode esperar o trabalho em andamento.',
      'freios.estado': 'Agora', 'freios.livre': 'Rodando normal.', 'freios.pausa': 'Pausado: {motivo}', 'freios.pausaEntregas': 'Entregas automáticas pausadas: {motivo}', 'freios.parada.dreno': 'Parando: terminando o que está em andamento (faltam {n}){limite}', 'freios.parada.limite': ', até {hora}', 'freios.parada.imediata': 'Parando agora', 'freios.parada.parado': 'Parado. Retome para começar trabalho novo.', 'freios.parada.ilegivel': 'Parado: o arquivo da parada está ilegível. Retome para limpar.', 'freios.retomar': 'Retomar',
      'freios.limites': 'Limites do dia (0 = sem limite)', 'freios.uso': 'Hoje', 'freios.teto': 'Limite', 'freios.l.demandas_dia': 'Demandas iniciadas', 'freios.l.entregas_auto_dia': 'Entregas automáticas', 'freios.l.sessoes_dia': 'Sessões de agente', 'freios.l.horas_agente_dia': 'Horas de agente',
      'freios.protegidos': 'Áreas protegidas', 'freios.sempre': 'Sempre protegidos: {lista}', 'freios.visao': 'Da visão (VISION.md): {lista}', 'freios.projeto': 'Deste projeto (um glob por linha, ex.: **/auth/**)', 'freios.salvar': 'Salvar', 'freios.salvo': 'Freios salvos.',
      'freios.parar': 'Parar', 'freios.dreno': 'Terminar o que está em andamento e parar', 'freios.drenoAjuda': 'Nenhuma demanda nova começa; as em andamento seguem até concluir, bloquear ou esperar você. Então o Estúdio para.', 'freios.prazo': 'No máximo', 'freios.semPrazo': 'sem prazo', 'freios.agora': 'Parar agora', 'freios.agoraConfirma': 'Parar agora? Os estágios em andamento são encerrados no meio e o Estúdio para.', 'freios.pedido': 'Parada pedida. O Estúdio para sozinho na hora certa.', 'freios.retomado': 'Retomado: trabalho novo volta a começar.', 'freios.entregas': 'Entregas esperando você', 'freios.entregasAjuda': 'Demandas concluídas que o hub não junta sozinho (área protegida, pausa, parada ou main/master). Entregar aqui é o seu OK.', 'freios.entregar': 'Entregar como dono', 'freios.entregarConfirma': 'Entregar {slug} em {base} agora? O hub ainda confere os estágios e a revisão.', 'freios.entregue': '{slug} entregue.', 'freios.semEntregas': 'Nada esperando.', 'freios.erro.config': 'Configuração dos freios inválida.', 'freios.erro.origem': 'Freios só mudam pela página do Estúdio.', 'freios.erro.limites': 'Limites inválidos.', 'freios.erro.limite': 'Limite inválido: {limite} (inteiro a partir de 0; horas aceitam fração).', 'freios.erro.limite_desconhecido': 'Limite desconhecido: {limite}.', 'freios.erro.protegidos': 'Áreas protegidas inválidas: um glob por linha, até 300 caracteres.', 'freios.erro.glob': 'Padrão inválido: {padrao} (confira as chaves).', 'freios.erro.modo': 'Modo de parada inválido.', 'freios.erro.prazo': 'Prazo inválido.', 'freios.erro.demanda': 'Demanda inválida.', 'freios.erro.entrega': 'O hub não entregou {slug}: {motivo}',
      'freios.confirmar': 'Confirmar entrega de {slug}', 'freios.entregando': 'Entregando {slug}…',
    },
    es: {
      'freios.botao': 'Frenos', 'freios.titulo': 'Frenos', 'freios.ajuda': 'Límites que aplica el código, no los agentes. Las áreas protegidas solo las entregas tú, el día tiene tope y la parada puede esperar el trabajo en curso.',
      'freios.estado': 'Ahora', 'freios.livre': 'Funcionando normal.', 'freios.pausa': 'En pausa: {motivo}', 'freios.pausaEntregas': 'Entregas automáticas en pausa: {motivo}', 'freios.parada.dreno': 'Deteniendo: terminando lo que está en curso (faltan {n}){limite}', 'freios.parada.limite': ', hasta las {hora}', 'freios.parada.imediata': 'Deteniendo ahora', 'freios.parada.parado': 'Detenido. Reanuda para empezar trabajo nuevo.', 'freios.parada.ilegivel': 'Detenido: el archivo de la parada no se puede leer. Reanuda para limpiarlo.', 'freios.retomar': 'Reanudar',
      'freios.limites': 'Límites del día (0 = sin límite)', 'freios.uso': 'Hoy', 'freios.teto': 'Límite', 'freios.l.demandas_dia': 'Demandas iniciadas', 'freios.l.entregas_auto_dia': 'Entregas automáticas', 'freios.l.sessoes_dia': 'Sesiones de agente', 'freios.l.horas_agente_dia': 'Horas de agente',
      'freios.protegidos': 'Áreas protegidas', 'freios.sempre': 'Siempre protegidos: {lista}', 'freios.visao': 'De la visión (VISION.md): {lista}', 'freios.projeto': 'De este proyecto (un glob por línea, ej.: **/auth/**)', 'freios.salvar': 'Guardar', 'freios.salvo': 'Frenos guardados.',
      'freios.parar': 'Detener', 'freios.dreno': 'Terminar lo que está en curso y detener', 'freios.drenoAjuda': 'Ninguna demanda nueva empieza; las que están en curso siguen hasta terminar, bloquearse o esperarte. Luego el Estudio se detiene.', 'freios.prazo': 'Como máximo', 'freios.semPrazo': 'sin plazo', 'freios.agora': 'Detener ahora', 'freios.agoraConfirma': '¿Detener ahora? Las etapas en curso se cierran a medias y el Estudio se detiene.', 'freios.pedido': 'Parada pedida. El Estudio se detiene solo en el momento justo.', 'freios.retomado': 'Reanudado: el trabajo nuevo vuelve a empezar.', 'freios.entregas': 'Entregas que te esperan', 'freios.entregasAjuda': 'Demandas terminadas que el hub no une solo (área protegida, pausa, parada o main/master). Entregar aquí es tu OK.', 'freios.entregar': 'Entregar como dueño', 'freios.entregarConfirma': '¿Entregar {slug} en {base} ahora? El hub igual revisa las etapas y la revisión.', 'freios.entregue': '{slug} entregada.', 'freios.semEntregas': 'Nada esperando.', 'freios.erro.config': 'Configuración de frenos inválida.', 'freios.erro.origem': 'Los frenos solo cambian desde la página del Estudio.', 'freios.erro.limites': 'Límites inválidos.', 'freios.erro.limite': 'Límite inválido: {limite} (entero desde 0; las horas aceptan fracción).', 'freios.erro.limite_desconhecido': 'Límite desconocido: {limite}.', 'freios.erro.protegidos': 'Áreas protegidas inválidas: un glob por línea, hasta 300 caracteres.', 'freios.erro.glob': 'Patrón inválido: {padrao} (revisa las llaves).', 'freios.erro.modo': 'Modo de parada inválido.', 'freios.erro.prazo': 'Plazo inválido.', 'freios.erro.demanda': 'Demanda inválida.', 'freios.erro.entrega': 'El hub no entregó {slug}: {motivo}',
      'freios.confirmar': 'Confirmar entrega de {slug}', 'freios.entregando': 'Entregando {slug}…',
    },
  });
  const { api, t, el, $ } = window.Estudio;
  const LIMITES = ['demandas_dia', 'entregas_auto_dia', 'sessoes_dia', 'horas_agente_dia'];

  const botao = el('button', 'icone freios-botao'); botao.type = 'button'; botao.id = 'freios';
  botao.dataset.dicaChave = 'freios.botao'; botao.dataset.i18nAria = 'freios.botao';
  botao.innerHTML = '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M9 9v6M15 9v6"/></svg>';
  ($('#licoes') || $('#time')).after(botao);

  const dlg = el('dialog', 'time-dialogo freios-dialogo'); dlg.id = 'freios-dialogo'; dlg.setAttribute('aria-labelledby', 'freios-titulo');
  const form = el('form'); form.method = 'dialog';
  const topo = el('header'); const titulo = el('h2'); titulo.id = 'freios-titulo'; titulo.dataset.i18n = 'freios.titulo'; topo.append(titulo);
  const ajuda = el('p', 'time-ajuda'); ajuda.dataset.i18n = 'freios.ajuda';

  const secEstado = el('section', 'freios-secao'); const hEstado = el('h3'); hEstado.dataset.i18n = 'freios.estado';
  const estado = el('p', 'freios-estado'); estado.setAttribute('role', 'status');
  const retomar = el('button', 'botao pequeno'); retomar.type = 'button'; retomar.dataset.i18n = 'freios.retomar'; retomar.hidden = true;
  const linhaEstado = el('div', 'freios-linha'); linhaEstado.append(estado, retomar);
  secEstado.append(hEstado, linhaEstado);

  const secLim = el('section', 'freios-secao'); const hLim = el('h3'); hLim.dataset.i18n = 'freios.limites';
  const tabela = el('table', 'time-tabela freios-tabela');
  const cab = el('tr'); const th0 = el('th'); const th1 = el('th'); th1.dataset.i18n = 'freios.uso'; const th2 = el('th'); th2.dataset.i18n = 'freios.teto'; cab.append(th0, th1, th2);
  const corpo = el('tbody'); const thead = el('thead'); thead.append(cab); tabela.append(thead, corpo);
  const campos = {};
  const usoCel = {};
  for (const k of LIMITES) {
    const tr = el('tr'); const nome = el('td', 'time-papel'); nome.dataset.i18n = `freios.l.${k}`;
    const uso = el('td', 'freios-uso'); usoCel[k] = uso;
    const td = el('td'); const inp = el('input'); inp.type = 'number'; inp.min = '0'; inp.step = k === 'horas_agente_dia' ? '0.5' : '1'; inp.id = `freios-${k}`;
    nome.id = `freios-n-${k}`; inp.setAttribute('aria-labelledby', nome.id); td.append(inp); campos[k] = inp;
    tr.append(nome, uso, td); corpo.append(tr);
  }
  secLim.append(hLim, tabela);

  const secProt = el('section', 'freios-secao'); const hProt = el('h3'); hProt.dataset.i18n = 'freios.protegidos';
  const sempre = el('p', 'time-ajuda freios-sempre');
  const rotProt = el('label', 'freios-rotulo'); rotProt.htmlFor = 'freios-protegidos'; rotProt.dataset.i18n = 'freios.projeto';
  const prot = el('textarea', 'freios-protegidos'); prot.id = 'freios-protegidos'; prot.rows = 4; prot.spellcheck = false;
  const salvar = el('button', 'botao pequeno primario'); salvar.type = 'button'; salvar.dataset.i18n = 'freios.salvar';
  const linhaSalvar = el('div', 'freios-acoes'); linhaSalvar.append(salvar);
  secProt.append(hProt, sempre, rotProt, prot, linhaSalvar);

  const secParar = el('section', 'freios-secao'); const hParar = el('h3'); hParar.dataset.i18n = 'freios.parar';
  const dreno = el('button', 'botao pequeno primario'); dreno.type = 'button'; dreno.dataset.i18n = 'freios.dreno';
  const rotPrazo = el('label', 'freios-rotulo'); rotPrazo.htmlFor = 'freios-prazo'; rotPrazo.dataset.i18n = 'freios.prazo';
  const prazo = el('select'); prazo.id = 'freios-prazo';
  for (const [v, chave] of [['', 'freios.semPrazo'], ['30m', null], ['60m', null], ['2h', null]]) { const o = el('option', '', chave ? '' : v); o.value = v; if (chave) o.dataset.i18n = chave; prazo.append(o); }
  const drenoAjuda = el('p', 'time-ajuda'); drenoAjuda.dataset.i18n = 'freios.drenoAjuda';
  const agora = el('button', 'botao pequeno freios-perigo'); agora.type = 'button'; agora.dataset.i18n = 'freios.agora';
  const linhaParar = el('div', 'freios-acoes freios-parar'); linhaParar.append(dreno, rotPrazo, prazo, agora);
  secParar.append(hParar, linhaParar, drenoAjuda);

  const secEnt = el('section', 'freios-secao'); const hEnt = el('h3'); hEnt.dataset.i18n = 'freios.entregas';
  const entAjuda = el('p', 'time-ajuda'); entAjuda.dataset.i18n = 'freios.entregasAjuda';
  const listaEnt = el('ul', 'freios-entregas');
  secEnt.append(hEnt, entAjuda, listaEnt);

  const status = el('p', 'time-status'); status.setAttribute('role', 'status');
  const rodape = el('footer'); const fechar = el('button', 'botao pequeno'); fechar.type = 'submit'; fechar.dataset.i18n = 'met.fechar'; rodape.append(fechar);
  form.append(topo, ajuda, secEstado, secEnt, secLim, secProt, secParar, status, rodape); dlg.append(form); document.body.append(dlg);
  // Só nos elementos deste módulo: aplicar na página inteira desfaz textos que o Estúdio troca sozinho.
  window.I18N.aplicar(dlg); botao.setAttribute('aria-label', t('freios.botao'));
  window.addEventListener('idioma', () => botao.setAttribute('aria-label', t('freios.botao')));

  let ultimo = null;
  const hora = (iso) => { try { return new Date(iso).toLocaleTimeString(window.I18N.locale, { hour: '2-digit', minute: '2-digit' }); } catch { return iso; } };
  /** Erro do servidor no idioma da tela: pelo código; sem tradução, a mensagem como veio. */
  const textoErro = (e) => (e?.codigo && window.I18N.t(`freios.erro.${e.codigo}`) !== `freios.erro.${e.codigo}` ? t(`freios.erro.${e.codigo}`, e.dados || {}) : e?.message || String(e));
  function textoEstado(e) {
    const p = e.parada;
    if (p?.modo === 'parado') return t('freios.parada.parado');
    if (p?.modo === 'imediata') return t('freios.parada.imediata');
    if (p?.modo === 'dreno') return t('freios.parada.dreno', { n: e.andamento.length, limite: p.limite_em ? t('freios.parada.limite', { hora: hora(p.limite_em) }) : '' });
    if (p) return t('freios.parada.ilegivel'); // ilegível (falha fechada) ou formato desconhecido
    if (e.pausa) return t(e.pausa.tudo ? 'freios.pausa' : 'freios.pausaEntregas', { motivo: e.pausa.motivo });
    return t('freios.livre');
  }
  function marcar(e) {
    const alerta = !!(e?.pausa || e?.parada);
    botao.classList.toggle('freios-ativo', alerta);
    botao.title = alerta ? textoEstado(e) : t('freios.botao');
  }
  function mostrar(e, { campos: preencher = true } = {}) {
    ultimo = e;
    estado.textContent = textoEstado(e);
    estado.classList.toggle('freios-alerta', !!(e.pausa || e.parada));
    retomar.hidden = !(e.pausa || e.parada);
    for (const k of LIMITES) {
      const teto = e.limites[k];
      usoCel[k].textContent = teto ? `${e.uso[k]} / ${teto}` : String(e.uso[k]);
      usoCel[k].classList.toggle('freios-alerta', !!teto && e.uso[k] >= teto);
      if (preencher) campos[k].value = String(teto);
    }
    sempre.textContent = t('freios.sempre', { lista: e.protegidos.sempre.join(', ') }) + (e.protegidos.visao?.length ? ` · ${t('freios.visao', { lista: e.protegidos.visao.join(', ') })}` : '');
    if (preencher) prot.value = e.protegidos.projeto.join('\n');
    listaEnt.replaceChildren(...(e.entregas || []).map((d) => {
      const li = el('li'); li.dataset.slug = d.slug; const nome = el('span', 'freios-entrega-nome', `${d.slug} → ${d.base}`);
      const b = el('button', 'botao pequeno', t('freios.entregar')); b.type = 'button'; b.setAttribute('aria-label', `${t('freios.entregar')}: ${d.slug}`);
      let confirmaAte = 0; let timerConfirma;
      b.onclick = async () => {
        if (b.disabled) return;
        if (confirmaAte < Date.now()) {
          confirmaAte = Date.now() + 10000;
          b.textContent = t('freios.confirmar', { slug: d.slug });
          b.setAttribute('aria-label', b.textContent);
          clearTimeout(timerConfirma);
          timerConfirma = setTimeout(() => { confirmaAte = 0; b.textContent = t('freios.entregar'); b.setAttribute('aria-label', `${t('freios.entregar')}: ${d.slug}`); }, 10000);
          return;
        }
        clearTimeout(timerConfirma); confirmaAte = 0; b.disabled = true;
        b.textContent = t('freios.entregando', { slug: d.slug }); status.textContent = '';
        try {
          await api('api/freios/entregar', { method: 'POST', body: JSON.stringify({ slug: d.slug }) });
          status.textContent = t('freios.entregue', { slug: d.slug });
        } catch (e) { status.textContent = textoErro(e); }
        await carregar({ campos: false });
      };
      li.append(nome, b); return li;
    }));
    if (!listaEnt.children.length) listaEnt.append(el('li', 'freios-vazio', t('freios.semEntregas')));
    const parando = !!e.parada && e.parada.modo !== 'parado';
    dreno.disabled = parando; agora.disabled = e.parada?.modo === 'parado' || e.parada?.modo === 'imediata';
    marcar(e);
  }
  async function carregar(opcoes) {
    try { mostrar(await api('api/freios'), opcoes); } catch (e) { status.textContent = textoErro(e); }
  }
  async function agir(fn, aviso) {
    status.textContent = '';
    for (const b of [salvar, dreno, agora, retomar]) b.disabled = true;
    try { await fn(); status.textContent = aviso; } catch (e) { status.textContent = textoErro(e); }
    for (const b of [salvar, retomar]) b.disabled = false;
    await carregar({ campos: false });
  }
  salvar.onclick = () => agir(async () => {
    const limites = Object.fromEntries(LIMITES.map((k) => [k, Number(campos[k].value || 0)]));
    const protegidos = prot.value.split('\n').map((x) => x.trim()).filter(Boolean);
    await api('api/freios/config', { method: 'POST', body: JSON.stringify({ limites, protegidos }) });
    window.Modais?.limpar(dlg);
  }, t('freios.salvo'));
  dreno.onclick = () => agir(() => api('api/freios/parar', { method: 'POST', body: JSON.stringify({ modo: 'dreno', ...(prazo.value ? { limite: prazo.value } : {}) }) }), t('freios.pedido'));
  let confirmaParadaAte = 0; let timerParada;
  agora.onclick = () => {
    if (confirmaParadaAte < Date.now()) {
      confirmaParadaAte = Date.now() + 10000; agora.textContent = t('freios.agoraConfirma');
      clearTimeout(timerParada);
      timerParada = setTimeout(() => { confirmaParadaAte = 0; agora.textContent = t('freios.agora'); }, 10000);
      return;
    }
    clearTimeout(timerParada); confirmaParadaAte = 0; agora.textContent = t('freios.agora');
    agir(() => api('api/freios/parar', { method: 'POST', body: JSON.stringify({ modo: 'agora' }) }), t('freios.pedido'));
  };
  retomar.onclick = () => agir(() => api('api/freios/retomar', { method: 'POST', body: '{}' }), t('freios.retomado'));

  botao.addEventListener('click', () => { status.textContent = ''; dlg.showModal(); carregar(); });
  // Destino da caixa de entrada: entrega que espera o OK (seção Entregas) ou pausa (seção Estado).
  window.Estudio.aoAbrir('freios', async ({ secao, foco } = {}) => {
    status.textContent = '';
    if (!dlg.open) dlg.showModal();
    await carregar();
    const sec = secao === 'entregas' ? secEnt : secEstado;
    const alvo = foco ? [...listaEnt.children].find((li) => li.dataset.slug === foco) : null;
    if (alvo) alvo.classList.add('caixa-alvo');
    (alvo || sec).scrollIntoView({ block: 'center' });
    (alvo?.querySelector('button') || (secao === 'estado' && !retomar.hidden ? retomar : null))?.focus();
    return true;
  });
  window.addEventListener('idioma', () => { if (ultimo) mostrar(ultimo, { campos: false }); });
  // Selo no botão quando há pausa ou parada (consulta passiva: não segura o Estúdio ligado).
  const vigiar = async () => { try { const e = await api('api/freios'); if (dlg.open) mostrar(e, { campos: false }); else { ultimo = e; marcar(e); } } catch { /* tenta de novo */ } };
  vigiar(); setInterval(vigiar, 20000);
})();
