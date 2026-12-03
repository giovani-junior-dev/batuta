/* Alternância Fluxo | Fábrica. Aqui não entra nada de 3D: o código da fábrica só é baixado ao escolher Fábrica. */
(() => {
  'use strict';
  const { el, t, $, lembrar, lembrado, selecionar } = window.Estudio;
  window.I18N.somar({
    en: { 'fab.modo': 'View', 'fab.fluxo': 'Flow', 'fab.fabrica': 'Factory', 'fab.semWebgl': 'The factory needs WebGL; showing the flow.', 'fab.naoAbriu': 'The factory did not load; showing the flow.' },
    pt: { 'fab.modo': 'Visão', 'fab.fluxo': 'Fluxo', 'fab.fabrica': 'Fábrica', 'fab.semWebgl': 'A fábrica precisa de WebGL; mostrando o fluxo.', 'fab.naoAbriu': 'A fábrica não carregou; mostrando o fluxo.' },
    es: { 'fab.modo': 'Vista', 'fab.fluxo': 'Flujo', 'fab.fabrica': 'Fábrica', 'fab.semWebgl': 'La fábrica necesita WebGL; mostrando el flujo.', 'fab.naoAbriu': 'La fábrica no cargó; mostrando el flujo.' },
  });
  // Pelo endereço deste script, para valer também atrás do portal (/<projeto>/).
  const pasta = new URL('../fabrica/', document.currentScript.src);
  const css = el('link'); css.rel = 'stylesheet'; css.href = new URL('fabrica.css', pasta).href;
  document.head.append(css);

  const centro = $('.centro');
  const caixa = el('section', 'fabrica'); caixa.hidden = true;
  $('#palco').after(caixa);
  const aviso = el('p', 'fab-aviso'); aviso.setAttribute('role', 'status');
  centro.prepend(aviso);

  const grupo = el('div', 'fab-modo'); grupo.setAttribute('role', 'group');
  grupo.dataset.i18nAria = 'fab.modo';
  const botoes = {};
  for (const m of ['fluxo', 'fabrica']) {
    const b = botoes[m] = el('button', 'fab-modo-b', t(`fab.${m}`));
    b.type = 'button'; b.dataset.i18n = `fab.${m}`;
    b.onclick = () => { lembrar('modo', m); mostrar(m); };
    grupo.append(b);
  }
  $('.topo > .cresce').before(grupo);
  // somar não aplica mais na página: cada módulo aplica nos próprios elementos, ao nascer e na troca de idioma.
  const traduzir = () => { window.I18N.aplicar(grupo); window.I18N.aplicar(aviso); };
  traduzir();
  window.addEventListener('idioma', traduzir);

  let aberta = null;
  let pedido = 0; // só o último clique vale, mesmo que o download de um anterior termine depois
  // Em tela média o inspetor deixa pouco espaço: recolhe ao entrar (sem gravar) e devolve ao sair, como estava lembrado.
  let recolhido = false;
  function recolherInspetor(entrando) {
    const direita = $('#direita');
    if (entrando && !recolhido && innerWidth < 1200 && !direita.classList.contains('fechada')) { recolhido = true; direita.classList.add('fechada'); }
    else if (!entrando && recolhido) { recolhido = false; direita.classList.toggle('fechada', !lembrado('direita', true)); }
  }
  const marcar = (modo) => {
    for (const [m, b] of Object.entries(botoes)) b.setAttribute('aria-pressed', String(m === modo));
    centro.classList.toggle('modo-fabrica', modo === 'fabrica');
    document.body.classList.toggle('fabrica-aberta', modo === 'fabrica');
    recolherInspetor(modo === 'fabrica');
    caixa.hidden = modo !== 'fabrica';
  };
  const avisar = (chave) => { if (chave) aviso.dataset.i18n = chave; else delete aviso.dataset.i18n; aviso.textContent = chave ? t(chave) : ''; };
  const fechar = () => { aberta?.fechar(); aberta = null; caixa.replaceChildren(); };
  const falhar = (chave) => { pedido++; fechar(); marcar('fluxo'); avisar(chave); };

  function temWebgl() {
    try {
      const gl = document.createElement('canvas').getContext('webgl2');
      gl?.getExtension('WEBGL_lose_context')?.loseContext();
      return !!gl;
    } catch (e) { return false; }
  }

  // Agente: card no inspetor. Orquestrador: o terminal dele, que vive no Fluxo (a escolha lembrada não muda).
  function aoEscolher(a) {
    if (a.chave === 'orq') { mostrar('fluxo'); $('#vez-voce').click(); return; }
    selecionar(a.noId);
    // Em tela estreita o inspetor tomaria o lugar da fábrica: fica o cartão, e o dono abre se quiser.
    if (innerWidth >= 1200 && $('#direita').classList.contains('fechada')) $('#abrir-direita').click();
  }

  async function mostrar(modo) {
    if (modo === 'fabrica' && aberta) return;
    const vez = ++pedido;
    avisar(null);
    if (modo !== 'fabrica') { fechar(); marcar('fluxo'); return; }
    if (!temWebgl()) { falhar('fab.semWebgl'); return; }
    marcar('fabrica');
    let fabrica;
    try { fabrica = await import(new URL('index.js', pasta).href); } catch (e) {
      if (vez === pedido) { console.error('fábrica:', e); falhar('fab.naoAbriu'); }
      return;
    }
    if (vez !== pedido) return;
    try { aberta = fabrica.abrir(caixa, { aoEscolher, inspetorAberto: () => !$('#direita').classList.contains('fechada'), aoPerder: () => falhar('fab.semWebgl') }); } catch (e) {
      if (e.codigo !== 'SEM_WEBGL') console.error('fábrica:', e);
      falhar(e.codigo === 'SEM_WEBGL' ? 'fab.semWebgl' : 'fab.naoAbriu');
    }
  }
  mostrar(lembrado('modo', 'fluxo') === 'fabrica' ? 'fabrica' : 'fluxo');
})();
