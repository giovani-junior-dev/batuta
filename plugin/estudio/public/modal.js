/* Modais do Estúdio e do portal: um comportamento só para todo <dialog> aberto com showModal (os de agora e os que
   os módulos criarem depois).
   - Fecha com clique no fundo: o mousedown E o mouseup caem fora da caixa. Arrastar para selecionar texto dentro e
     soltar fora não fecha.
   - Fecha com Esc (o nativo).
   - Formulário alterado e não salvo: fundo e Esc não fecham; aparece no topo do diálogo a faixa "Descartar alterações?
     Descartar / Continuar editando". Alterado = o dono digitou ou mudou um campo desde que abriu. Os botões Fechar e
     Cancelar do próprio diálogo seguem fechando direto (escolha explícita). Quem salva sem fechar chama Modais.limpar(dlg).
   - O foco volta ao elemento que abriu o diálogo.
   Diálogo com data-fundo="nao" não fecha pelo fundo (só Esc e os botões). */
(() => {
  'use strict';
  const TEXTOS = {
    pt: { pergunta: 'Descartar alterações?', descartar: 'Descartar', continuar: 'Continuar editando' },
    en: { pergunta: 'Discard changes?', descartar: 'Discard', continuar: 'Keep editing' },
    es: { pergunta: '¿Descartar los cambios?', descartar: 'Descartar', continuar: 'Seguir editando' },
  };
  const textos = (idioma) => TEXTOS[idioma] || TEXTOS.en;
  /** Idioma: o do Estúdio (I18N), senão o escolhido e salvo, senão o do navegador, senão inglês. */
  const idiomaDe = (w, salvo, navegador) => {
    if (w?.I18N?.idioma && TEXTOS[w.I18N.idioma]) return w.I18N.idioma;
    if (TEXTOS[salvo]) return salvo;
    const n = String(navegador || '').slice(0, 2).toLowerCase();
    return TEXTOS[n] ? n : 'en';
  };
  const foraDaCaixa = (r, x, y) => x < r.left || x > r.right || y < r.top || y > r.bottom;
  /** Fecha pelo fundo? `baixo` e `cima` = { x, y, noDialogo } (noDialogo: o alvo do evento é o próprio <dialog>). */
  const deveFechar = (baixo, cima, r) => !!(baixo && cima && baixo.noDialogo && cima.noDialogo && foraDaCaixa(r, baixo.x, baixo.y) && foraDaCaixa(r, cima.x, cima.y));

  /** Pedido de fechar (fundo, Esc, cancel): alterado → segura o evento e pergunta; senão fecha (o Esc fecha sozinho). */
  const reagir = (sujo) => (sujo ? { impedir: true, acao: 'confirmar' } : { impedir: false, acao: 'fechar' });

  /**
   * Liga o comportamento num documento. `w` = { document, HTMLDialogElement, localStorage?, navigator?, I18N? };
   * `ui` (opcional) troca a faixa de confirmação (os testes passam uma falsa). Devolve { limpar, sujo, fechar }.
   */
  function instalar(w, ui = null) {
    const doc = w.document; const Dialogo = w.HTMLDialogElement;
    const sujos = new WeakSet();
    const abridores = new WeakMap();
    const idioma = () => { let salvo = null; try { salvo = JSON.parse(w.localStorage.getItem('estudio-idioma')); } catch (e) { /* sem escolha */ } return idiomaDe(w, salvo, w.navigator?.language); };
    const faixaDom = {
      tirar(dlg) { dlg.querySelector(':scope .modal-descartar')?.remove(); },
      mostrar(dlg, { descartar, continuar }) {
        let faixa = dlg.querySelector(':scope .modal-descartar');
        if (!faixa) {
          const tx = textos(idioma());
          faixa = doc.createElement('div'); faixa.className = 'modal-descartar'; faixa.setAttribute('role', 'alert');
          const p = doc.createElement('p'); p.textContent = tx.pergunta;
          const sim = doc.createElement('button'); sim.type = 'button'; sim.className = 'botao btn pequeno modal-sim'; sim.textContent = tx.descartar;
          const nao = doc.createElement('button'); nao.type = 'button'; nao.className = 'botao btn pequeno primario modal-nao'; nao.textContent = tx.continuar;
          sim.addEventListener('click', descartar);
          nao.addEventListener('click', continuar);
          faixa.append(p, sim, nao);
          (dlg.querySelector(':scope > form') || dlg).prepend(faixa);
        }
        faixa.querySelector('.modal-nao').focus();
      },
    };
    const faixa = ui || faixaDom;

    // Quem abriu: guardado na hora do showModal (de qualquer módulo).
    const showModal = Dialogo.prototype.showModal;
    Dialogo.prototype.showModal = function (...a) {
      const ativo = doc.activeElement;
      if (ativo && ativo !== doc.body && !this.contains(ativo)) abridores.set(this, ativo);
      sujos.delete(this); faixa.tirar(this);
      return showModal.apply(this, a);
    };

    function fecharMesmo(dlg) { sujos.delete(dlg); faixa.tirar(dlg); dlg.close(); }
    function pedirConfirmacao(dlg) {
      faixa.mostrar(dlg, {
        descartar: () => fecharMesmo(dlg),
        continuar: () => { faixa.tirar(dlg); (dlg.querySelector('[data-sujo-foco]') || dlg.querySelector('input, textarea, select'))?.focus(); },
      });
    }
    /** Pedido de fechar do fundo, do Esc ou do cancel. `e` = o evento (segurado quando alterado). */
    function pedirFechar(dlg, e = null) {
      const r = reagir(sujos.has(dlg));
      if (r.impedir) e?.preventDefault();
      if (r.acao === 'confirmar') pedirConfirmacao(dlg); else if (!e || e.type !== 'cancel' && e.type !== 'keydown') dlg.close();
    }

    const ehModal = (t) => t instanceof Dialogo && t.open && t.matches(':modal');
    const ponto = (e) => ({ x: e.clientX, y: e.clientY, noDialogo: e.target instanceof Dialogo });
    let baixo = null; let alvoBaixo = null;
    doc.addEventListener('mousedown', (e) => { baixo = e.button === 0 ? ponto(e) : null; alvoBaixo = e.target; }, true);
    doc.addEventListener('mouseup', (e) => {
      const dlg = e.target; const b = baixo; const ab = alvoBaixo; baixo = null; alvoBaixo = null;
      if (e.button !== 0 || !ehModal(dlg) || ab !== dlg || dlg.dataset.fundo === 'nao') return;
      if (deveFechar(b, ponto(e), dlg.getBoundingClientRect())) pedirFechar(dlg);
    }, true);
    // Esc com alteração: segura já no keydown. Sem isso, o navegador só deixa segurar o primeiro cancel e um Esc
    // repetido fecha (e descarta o texto).
    doc.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      const dlg = e.target?.closest?.('dialog');
      if (dlg && ehModal(dlg) && sujos.has(dlg)) pedirFechar(dlg, e);
    }, true);
    // Esc que chegou ao cancel nativo (foco fora de um campo, por exemplo).
    doc.addEventListener('cancel', (e) => {
      const dlg = e.target;
      if (dlg instanceof Dialogo) pedirFechar(dlg, e);
    }, true);
    doc.addEventListener('input', (e) => { const dlg = e.target?.closest?.('dialog'); if (dlg && dlg.open && !e.target.closest('.modal-descartar')) sujos.add(dlg); }, true);
    doc.addEventListener('close', (e) => {
      const dlg = e.target;
      if (!(dlg instanceof Dialogo)) return;
      sujos.delete(dlg); faixa.tirar(dlg);
      const a = abridores.get(dlg); abridores.delete(dlg);
      // Outro diálogo já abriu (Abrir da caixa leva a outro): o foco fica com ele.
      if (a && a.isConnected && !doc.querySelector('dialog[open]')) { try { a.focus(); } catch (er) { /* não focável */ } }
    }, true);

    return { limpar: (dlg) => { sujos.delete(dlg); faixa.tirar(dlg); }, sujo: (dlg) => sujos.has(dlg), fechar: (dlg) => pedirFechar(dlg) };
  }

  const api = { textos, idiomaDe, deveFechar, foraDaCaixa, reagir, instalar };
  if (typeof globalThis !== 'undefined') globalThis.Modais = api;
  if (typeof window === 'undefined' || typeof document === 'undefined' || typeof HTMLDialogElement === 'undefined') return;
  window.Modais = api;
  Object.assign(api, instalar(window));
})();
