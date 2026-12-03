/* Portal: "Parar tudo" com as duas opções (terminar o que está em andamento e parar, ou parar agora) e "Retomar tudo",
   para todos os projetos. Idioma do portal (en, pt, es): o escolhido aqui (guardado no próprio portal) ou o do navegador. */
(() => {
  'use strict';
  const { api, el, $, icone, botao, toast } = window.Portal;
  const TEXTOS = {
    en: { botao: 'Stop all', titulo: 'Stop all projects', ajuda: 'Applies to every project on this machine. Resuming is up to you, project by project in the Studio (Brakes) or here.', dreno: 'Finish what is in progress and stop', drenoAjuda: 'No new demand starts; running ones go on until they finish, block or wait for you. Then each Studio stops.', agora: 'Stop now', agoraAjuda: 'Running stages are closed in the middle and every Studio stops.', retomar: 'Resume all', fechar: 'Close', feito: 'Stop requested in {n} project(s).', retomado: 'Resumed in {n} project(s).', falhou: '{nome}: {erro}', confirmaAgora: 'Stop every project now?', idioma: 'Language', 'erro.modo': 'Invalid stop mode.', 'erro.origem': 'Only from the portal page.', 'erro.indisponivel': 'not adopted or busy with another action', 'erro.estudio': 'the Studio refused: {erro}' },
    pt: { botao: 'Parar tudo', titulo: 'Parar todos os projetos', ajuda: 'Vale para todos os projetos desta máquina. Retomar é com você, projeto a projeto no Estúdio (Freios) ou aqui.', dreno: 'Terminar o que está em andamento e parar', drenoAjuda: 'Nenhuma demanda nova começa; as em andamento seguem até concluir, bloquear ou esperar você. Então cada Estúdio para.', agora: 'Parar agora', agoraAjuda: 'Os estágios em andamento são encerrados no meio e todos os Estúdios param.', retomar: 'Retomar tudo', fechar: 'Fechar', feito: 'Parada pedida em {n} projeto(s).', retomado: 'Retomado em {n} projeto(s).', falhou: '{nome}: {erro}', confirmaAgora: 'Parar todos os projetos agora?', idioma: 'Idioma', 'erro.modo': 'Modo de parada inválido.', 'erro.origem': 'Só pela página do portal.', 'erro.indisponivel': 'não adotado ou com outra ação em andamento', 'erro.estudio': 'o Estúdio recusou: {erro}' },
    es: { botao: 'Detener todo', titulo: 'Detener todos los proyectos', ajuda: 'Vale para todos los proyectos de esta máquina. Reanudar es cosa tuya, proyecto por proyecto en el Estudio (Frenos) o aquí.', dreno: 'Terminar lo que está en curso y detener', drenoAjuda: 'Ninguna demanda nueva empieza; las que están en curso siguen hasta terminar, bloquearse o esperarte. Luego cada Estudio se detiene.', agora: 'Detener ahora', agoraAjuda: 'Las etapas en curso se cierran a medias y todos los Estudios se detienen.', retomar: 'Reanudar todo', fechar: 'Cerrar', feito: 'Parada pedida en {n} proyecto(s).', retomado: 'Reanudado en {n} proyecto(s).', falhou: '{nome}: {erro}', confirmaAgora: '¿Detener todos los proyectos ahora?', idioma: 'Idioma', 'erro.modo': 'Modo de parada inválido.', 'erro.origem': 'Solo desde la página del portal.', 'erro.indisponivel': 'no adoptado o con otra acción en curso', 'erro.estudio': 'el Estudio rechazó: {erro}' },
  };
  const CHAVE = 'portal-idioma';
  let idioma = String(navigator.language || '').slice(0, 2);
  try { const s = localStorage.getItem(CHAVE); if (TEXTOS[s]) idioma = s; } catch { /* sem storage */ }
  if (!TEXTOS[idioma]) idioma = 'en';
  const t = (k, v = {}) => TEXTOS[idioma][k].replace(/\{(\w+)\}/g, (_, x) => String(v[x] ?? ''));
  const textoErro = (codigo, padrao, dados = {}) => (codigo && TEXTOS[idioma][`erro.${codigo}`] ? t(`erro.${codigo}`, dados) : padrao);

  const textos = []; // [elemento, chave]
  const com = (elemento, chave) => { textos.push([elemento, chave]); return elemento; };
  const rotulo = (b) => [...b.childNodes].find((n) => n.nodeType === 3);
  const aplicar = () => {
    for (const [e, k] of textos) { const n = e.tagName === 'BUTTON' ? rotulo(e) : null; if (n) n.textContent = t(k); else e.textContent = t(k); }
    dlg.setAttribute('lang', idioma);
  };
  const abrir = com(botao('perigo', 'i-stop', t('botao')), 'botao'); abrir.id = 'btn-parar-tudo';
  ($('#btn-ajuda') || $('#btn-novo')).before(abrir);

  const dlg = el('dialog'); dlg.id = 'dlg-parar-tudo'; dlg.setAttribute('aria-labelledby', 'parar-tudo-titulo');
  const form = el('form'); form.method = 'dialog';
  const topo = el('div', 'dlg-topo'); const h = com(el('h3', '', t('titulo')), 'titulo'); h.id = 'parar-tudo-titulo';
  const x = el('button', 'btn icone fantasma'); x.type = 'button'; x.setAttribute('aria-label', t('fechar')); x.append(icone('i-x')); x.onclick = () => dlg.close();
  topo.append(h, x);
  const corpo = el('div', 'dlg-corpo');
  const ajuda = com(el('p', 'mut', t('ajuda')), 'ajuda'); ajuda.style.margin = '0';
  const dreno = com(botao('primario', null, t('dreno')), 'dreno');
  const drenoAjuda = com(el('p', 'mut', t('drenoAjuda')), 'drenoAjuda'); drenoAjuda.style.margin = '0';
  const agora = com(botao('perigo', 'i-stop', t('agora')), 'agora');
  const agoraAjuda = com(el('p', 'mut', t('agoraAjuda')), 'agoraAjuda'); agoraAjuda.style.margin = '0';
  const rotIdioma = com(el('label', 'campo', t('idioma')), 'idioma');
  const seletor = el('select', 'texto'); seletor.id = 'parar-tudo-idioma';
  for (const [v, nome] of [['en', 'English'], ['pt', 'Português'], ['es', 'Español']]) { const o = el('option', '', nome); o.value = v; seletor.append(o); }
  seletor.value = idioma; rotIdioma.htmlFor = seletor.id;
  seletor.onchange = () => { idioma = seletor.value; try { localStorage.setItem(CHAVE, idioma); } catch { /* sem storage */ } aplicar(); };
  const aviso = el('div', 'aviso'); aviso.setAttribute('role', 'status');
  corpo.append(ajuda, dreno, drenoAjuda, agora, agoraAjuda, aviso, rotIdioma, seletor);
  const rodape = el('div', 'dlg-rodape');
  const retomar = com(botao('fantasma', 'i-play', t('retomar')), 'retomar');
  const fechar = com(botao('fantasma', null, t('fechar')), 'fechar'); fechar.onclick = () => dlg.close();
  rodape.append(retomar, fechar);
  form.append(topo, corpo, rodape); dlg.append(form); document.body.append(dlg);
  aplicar();

  async function pedir(caminho, corpoPedido, chave) {
    for (const b of [dreno, agora, retomar]) b.disabled = true;
    aviso.textContent = '';
    try {
      const r = await api(caminho, { method: 'POST', body: JSON.stringify(corpoPedido) });
      const ruins = r.projetos.filter((p) => !p.ok);
      aviso.textContent = ruins.map((p) => t('falhou', { nome: p.nome, erro: textoErro(p.codigo, p.erro, { erro: p.erro }) })).join(' · ');
      toast(t(chave, { n: r.projetos.length - ruins.length }));
      if (!ruins.length) dlg.close();
    } catch (e) { aviso.textContent = textoErro(e.codigo, e.message, e.dados); }
    for (const b of [dreno, agora, retomar]) b.disabled = false;
  }
  dreno.onclick = () => pedir('api/freios/parar-tudo', { modo: 'dreno' }, 'feito');
  agora.onclick = () => { if (confirm(t('confirmaAgora'))) pedir('api/freios/parar-tudo', { modo: 'agora' }, 'feito'); };
  retomar.onclick = () => pedir('api/freios/retomar-tudo', {}, 'retomado');
  abrir.onclick = () => { aviso.textContent = ''; dlg.showModal(); };
})();
