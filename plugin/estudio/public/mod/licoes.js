/* Diálogo "Lições": o que a revisão aprendeu sobre o projeto. O texto é de agente: sempre textContent. */
(() => {
  'use strict';
  window.I18N.somar({
    en: { 'licoes.botao': 'Lessons', 'licoes.titulo': 'Lessons from review', 'licoes.ajuda': 'Rules about this project learned by the reviewer, the tester and the orchestrator. They go as notes into the prompts of the next demands.', 'licoes.vazio': 'No lesson yet.', 'licoes.vezes': 'seen {n}×', 'licoes.de': 'from {slug} ({papel})', 'licoes.nova': 'new', 'licoes.novaDica': 'Applies from the next demand', 'licoes.esquecer': 'Forget', 'licoes.confirmar': 'Forget this lesson? It leaves the prompts and is not learned again.\n\n{texto}', 'licoes.esquecida': 'Lesson forgotten.' },
    pt: { 'licoes.botao': 'Lições', 'licoes.titulo': 'Lições da revisão', 'licoes.ajuda': 'Regras deste projeto aprendidas pelo reviewer, pelo tester e pelo orquestrador. Entram como notas no prompt das próximas demandas.', 'licoes.vazio': 'Nenhuma lição ainda.', 'licoes.vezes': 'vista {n}×', 'licoes.de': 'de {slug} ({papel})', 'licoes.nova': 'nova', 'licoes.novaDica': 'Vale a partir da próxima demanda', 'licoes.esquecer': 'Esquecer', 'licoes.confirmar': 'Esquecer esta lição? Ela sai dos prompts e não volta a ser aprendida.\n\n{texto}', 'licoes.esquecida': 'Lição esquecida.' },
    es: { 'licoes.botao': 'Lecciones', 'licoes.titulo': 'Lecciones de la revisión', 'licoes.ajuda': 'Reglas de este proyecto aprendidas por el reviewer, el tester y el orquestador. Entran como notas en el prompt de las próximas demandas.', 'licoes.vazio': 'Todavía no hay lecciones.', 'licoes.vezes': 'vista {n}×', 'licoes.de': 'de {slug} ({papel})', 'licoes.nova': 'nueva', 'licoes.novaDica': 'Vale a partir de la próxima demanda', 'licoes.esquecer': 'Olvidar', 'licoes.confirmar': '¿Olvidar esta lección? Sale de los prompts y no se vuelve a aprender.\n\n{texto}', 'licoes.esquecida': 'Lección olvidada.' },
  });
  const { api, t, el, $ } = window.Estudio;

  const botao = el('button', 'icone'); botao.type = 'button'; botao.id = 'licoes';
  botao.dataset.dicaChave = 'licoes.botao'; botao.dataset.i18nAria = 'licoes.botao';
  botao.innerHTML = '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 5a2 2 0 0 1 2-2h14v18H6a2 2 0 0 1-2-2zM4 19a2 2 0 0 1 2-2h14M9 8h6"/></svg>';
  $('#time').after(botao);

  const dlg = el('dialog', 'time-dialogo licoes-dialogo'); dlg.id = 'licoes-dialogo'; dlg.setAttribute('aria-labelledby', 'licoes-titulo');
  const form = el('form'); form.method = 'dialog';
  const topo = el('header'); const titulo = el('h2'); titulo.id = 'licoes-titulo'; titulo.dataset.i18n = 'licoes.titulo'; topo.append(titulo);
  const ajuda = el('p', 'time-ajuda'); ajuda.dataset.i18n = 'licoes.ajuda';
  const lista = el('ul', 'licoes-lista');
  const status = el('p', 'time-status'); status.setAttribute('role', 'status');
  const rodape = el('footer'); const fechar = el('button', 'botao pequeno'); fechar.type = 'submit'; fechar.dataset.i18n = 'met.fechar'; rodape.append(fechar);
  form.append(topo, ajuda, lista, status, rodape); dlg.append(form); document.body.append(dlg);
  // Só nos elementos deste módulo: aplicar na página inteira desfaz textos que o Estúdio troca sozinho.
  window.I18N.aplicar(dlg); botao.setAttribute('aria-label', t('licoes.botao'));
  window.addEventListener('idioma', () => botao.setAttribute('aria-label', t('licoes.botao')));

  function item(l) {
    const li = el('li');
    const dados = el('p', 'licoes-dados');
    if (l.nova) { const selo = el('span', 'licoes-nova', t('licoes.nova')); selo.title = t('licoes.novaDica'); dados.append(selo); }
    dados.append(el('span', '', t('licoes.vezes', { n: l.vezes })), el('span', '', t('licoes.de', { slug: l.slug || '—', papel: l.papel || '—' })));
    const texto = el('div'); texto.append(el('p', 'licoes-texto', l.texto), dados);
    const b = el('button', 'botao pequeno', t('licoes.esquecer')); b.type = 'button'; b.setAttribute('aria-label', `${t('licoes.esquecer')}: ${l.texto}`);
    b.onclick = async () => {
      if (!confirm(t('licoes.confirmar', { texto: l.texto }))) return;
      b.disabled = true;
      try { await api('api/licoes/esquecer', { method: 'POST', body: JSON.stringify({ id: l.id }) }); } catch (e) { status.textContent = e.message; b.disabled = false; return; }
      await carregar(t('licoes.esquecida'));
      fechar.focus();
    };
    li.append(texto, b);
    return li;
  }

  async function carregar(aviso = '') {
    if (!aviso) status.textContent = t('time.carregando');
    let r;
    try { r = await api('api/licoes'); } catch (e) { status.textContent = e.message; return; }
    lista.replaceChildren(...r.licoes.map(item));
    status.textContent = [aviso, r.licoes.length ? '' : t('licoes.vazio')].filter(Boolean).join(' ');
  }
  botao.addEventListener('click', () => { lista.replaceChildren(); dlg.showModal(); carregar(); });
  window.addEventListener('idioma', () => { if (dlg.open) carregar(); });
})();
