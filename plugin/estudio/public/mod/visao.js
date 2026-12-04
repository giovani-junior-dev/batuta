/* Diálogo "Visão": o dono escreve o VISION.md com a prévia das seções ao lado. O texto é do projeto: sempre textContent. */
(() => {
  'use strict';
  window.I18N.somar({
    en: { 'visao.botao': 'Vision', 'visao.titulo': 'Project vision', 'visao.ajuda': 'Written by you. The orchestrator checks each intent against Goals, Out of scope and Architecture before planning; the architecture review gets the Architecture section; Protected areas add to the brakes; the scout only proposes work once Goals is filled in.', 'visao.editor': 'VISION.md', 'visao.previa': 'Preview', 'visao.modelo': 'Start from the template', 'visao.salvar': 'Save', 'visao.salva': 'Vision saved.', 'visao.semArquivo': 'This project has no VISION.md yet.', 'visao.vazia': '(empty)', 'visao.naoPreenchida': 'Goals is still empty: the scout does not run yet.', 'visao.ignoradas': 'Ignored sections: {lista}', 'visao.areas': 'Protected by the vision: {lista}', 'visao.semAreas': 'No protected area in the vision.', 'visao.confirmaModelo': 'Replace the text in the editor with the template?', 'visao.s.frase': 'Product in one sentence', 'visao.s.objetivos': 'Goals', 'visao.s.usuarios': 'Users', 'visao.s.principios': 'Principles', 'visao.s.arquitetura': 'Architecture', 'visao.s.fora': 'Out of scope', 'visao.s.qualidade': 'Quality bar', 'visao.s.protegidas': 'Protected areas', 'visao.erro.origem': 'The vision only changes from the Studio page.', 'visao.erro.texto': 'Invalid vision: text up to 64 KB.', 'visao.carregando': 'Loading the vision…' },
    pt: { 'visao.botao': 'Visão', 'visao.titulo': 'Visão do projeto', 'visao.ajuda': 'Escrita por você. O orquestrador confere cada intent contra Objetivos, Fora do escopo e Arquitetura antes de planejar; a revisão de arquitetura recebe a seção Arquitetura; as Áreas protegidas somam aos freios; o batedor só propõe trabalho depois que Objetivos estiver preenchido.', 'visao.editor': 'VISION.md', 'visao.previa': 'Prévia', 'visao.modelo': 'Começar do modelo', 'visao.salvar': 'Salvar', 'visao.salva': 'Visão salva.', 'visao.semArquivo': 'Este projeto ainda não tem VISION.md.', 'visao.vazia': '(vazia)', 'visao.naoPreenchida': 'Objetivos ainda está vazio: o batedor não roda.', 'visao.ignoradas': 'Seções ignoradas: {lista}', 'visao.areas': 'Protegido pela visão: {lista}', 'visao.semAreas': 'Nenhuma área protegida na visão.', 'visao.confirmaModelo': 'Trocar o texto do editor pelo modelo?', 'visao.s.frase': 'O produto em uma frase', 'visao.s.objetivos': 'Objetivos', 'visao.s.usuarios': 'Usuários', 'visao.s.principios': 'Princípios', 'visao.s.arquitetura': 'Arquitetura', 'visao.s.fora': 'Fora do escopo', 'visao.s.qualidade': 'Barra de qualidade', 'visao.s.protegidas': 'Áreas protegidas', 'visao.erro.origem': 'A visão só muda pela página do Estúdio.', 'visao.erro.texto': 'Visão inválida: texto de até 64 KB.', 'visao.carregando': 'Carregando a visão…' },
    es: { 'visao.botao': 'Visión', 'visao.titulo': 'Visión del proyecto', 'visao.ajuda': 'La escribes tú. El orquestador compara cada intent con Objetivos, Fuera del alcance y Arquitectura antes de planificar; la revisión de arquitectura recibe la sección Arquitectura; las Áreas protegidas se suman a los frenos; el explorador solo propone trabajo cuando Objetivos está completo.', 'visao.editor': 'VISION.md', 'visao.previa': 'Vista previa', 'visao.modelo': 'Empezar desde la plantilla', 'visao.salvar': 'Guardar', 'visao.salva': 'Visión guardada.', 'visao.semArquivo': 'Este proyecto todavía no tiene VISION.md.', 'visao.vazia': '(vacía)', 'visao.naoPreenchida': 'Objetivos todavía está vacío: el explorador no se ejecuta.', 'visao.ignoradas': 'Secciones ignoradas: {lista}', 'visao.areas': 'Protegido por la visión: {lista}', 'visao.semAreas': 'Ningún área protegida en la visión.', 'visao.confirmaModelo': '¿Reemplazar el texto del editor por la plantilla?', 'visao.s.frase': 'El producto en una frase', 'visao.s.objetivos': 'Objetivos', 'visao.s.usuarios': 'Usuarios', 'visao.s.principios': 'Principios', 'visao.s.arquitetura': 'Arquitectura', 'visao.s.fora': 'Fuera del alcance', 'visao.s.qualidade': 'Barra de calidad', 'visao.s.protegidas': 'Áreas protegidas', 'visao.erro.origem': 'La visión solo cambia desde la página del Estudio.', 'visao.erro.texto': 'Visión inválida: texto de hasta 64 KB.', 'visao.carregando': 'Cargando la visión…' },
  });
  const { api, t, el, $ } = window.Estudio;
  const SECOES = ['objetivos', 'usuarios', 'principios', 'arquitetura', 'fora', 'qualidade', 'protegidas'];

  const botao = el('button', 'icone'); botao.type = 'button'; botao.id = 'visao';
  botao.dataset.dicaChave = 'visao.botao'; botao.dataset.i18nAria = 'visao.botao';
  botao.innerHTML = '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>';
  ($('#freios') || $('#licoes') || $('#time')).after(botao);

  const dlg = el('dialog', 'time-dialogo visao-dialogo'); dlg.id = 'visao-dialogo'; dlg.setAttribute('aria-labelledby', 'visao-titulo');
  const form = el('form'); form.method = 'dialog';
  const topo = el('header'); const titulo = el('h2'); titulo.id = 'visao-titulo'; titulo.dataset.i18n = 'visao.titulo'; topo.append(titulo);
  const ajuda = el('p', 'time-ajuda'); ajuda.dataset.i18n = 'visao.ajuda';
  const grade = el('div', 'visao-grade');
  const colEd = el('div', 'visao-col');
  const rotEd = el('label', 'freios-rotulo'); rotEd.htmlFor = 'visao-texto'; rotEd.dataset.i18n = 'visao.editor';
  const texto = el('textarea', 'visao-texto'); texto.id = 'visao-texto'; texto.spellcheck = true; texto.rows = 18;
  colEd.append(rotEd, texto);
  const colPrev = el('section', 'visao-col'); colPrev.setAttribute('aria-labelledby', 'visao-previa-titulo');
  const hPrev = el('h3', 'visao-h'); hPrev.id = 'visao-previa-titulo'; hPrev.dataset.i18n = 'visao.previa';
  const previa = el('div', 'visao-previa'); previa.setAttribute('aria-live', 'polite');
  colPrev.append(hPrev, previa);
  grade.append(colEd, colPrev);
  const status = el('p', 'time-status'); status.setAttribute('role', 'status');
  const rodape = el('footer');
  const modelo = el('button', 'botao pequeno'); modelo.type = 'button'; modelo.dataset.i18n = 'visao.modelo';
  const salvar = el('button', 'botao pequeno primario'); salvar.type = 'button'; salvar.dataset.i18n = 'visao.salvar';
  const fechar = el('button', 'botao pequeno'); fechar.type = 'submit'; fechar.dataset.i18n = 'met.fechar';
  rodape.append(modelo, salvar, fechar);
  form.append(topo, ajuda, grade, status, rodape); dlg.append(form); document.body.append(dlg);
  // Só nos elementos deste módulo: aplicar na página inteira desfaz textos que o Estúdio troca sozinho.
  window.I18N.aplicar(dlg); botao.setAttribute('aria-label', t('visao.botao'));
  window.addEventListener('idioma', () => botao.setAttribute('aria-label', t('visao.botao')));

  let textoModelo = '';
  let ultima = null;
  const textoErro = (e) => (e?.codigo && window.I18N.t(`visao.erro.${e.codigo}`) !== `visao.erro.${e.codigo}` ? t(`visao.erro.${e.codigo}`) : e?.message || String(e));

  function mostrar(r) {
    ultima = r;
    const v = r.previa;
    const blocos = [];
    const bloco = (rotulo, conteudo) => {
      const d = el('div', 'visao-bloco'); const h = el('h4', '', rotulo);
      const p = el('p', conteudo ? 'visao-conteudo' : 'visao-conteudo visao-vazia', conteudo || t('visao.vazia'));
      d.append(h, p); blocos.push(d);
    };
    bloco(t('visao.s.frase'), v.frase);
    for (const k of SECOES) bloco(t(`visao.s.${k}`), v.secoes[k] || '');
    const notas = el('div', 'visao-notas');
    if (!v.preenchida) notas.append(el('p', 'freios-alerta', t('visao.naoPreenchida')));
    if (v.ignoradas?.length) notas.append(el('p', '', t('visao.ignoradas', { lista: v.ignoradas.join(', ') })));
    notas.append(el('p', 'visao-areas', r.areas.length ? t('visao.areas', { lista: r.areas.join(', ') }) : t('visao.semAreas')));
    previa.replaceChildren(notas, ...blocos);
  }
  let espera = null;
  texto.addEventListener('input', () => {
    clearTimeout(espera);
    espera = setTimeout(async () => { try { mostrar(await api('api/visao/previa', { method: 'POST', body: JSON.stringify({ texto: texto.value }) })); } catch (e) { status.textContent = textoErro(e); } }, 250);
  });
  modelo.onclick = async () => {
    if (texto.value.trim() && !confirm(t('visao.confirmaModelo'))) return;
    texto.value = textoModelo; texto.dispatchEvent(new Event('input')); texto.focus();
  };
  salvar.onclick = async () => {
    salvar.disabled = true; status.textContent = '';
    try { const r = await api('api/visao', { method: 'POST', body: JSON.stringify({ texto: texto.value }) }); mostrar(r); status.textContent = t('visao.salva'); window.Modais?.limpar(dlg); } catch (e) { status.textContent = textoErro(e); }
    salvar.disabled = false;
  };
  async function carregar() {
    status.textContent = t('visao.carregando');
    try {
      const r = await api('api/visao');
      textoModelo = r.modelo || '';
      texto.value = r.texto;
      mostrar(r);
      status.textContent = r.existe ? '' : t('visao.semArquivo');
    } catch (e) { status.textContent = textoErro(e); }
  }
  botao.addEventListener('click', () => { previa.replaceChildren(); dlg.showModal(); carregar(); });
  window.addEventListener('idioma', () => { if (ultima) mostrar(ultima); });
})();
