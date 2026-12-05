// Enquanto a fábrica está aberta, a lateral e o inspetor do Estúdio usam a mesma tabela de estados da cena, e a legenda
// da lateral vira a dos 8 estados. Só pinta (data-status) e acrescenta a legenda: nada do Fluxo muda ao sair.
const ORDEM = ['trabalhando', 'pensando', 'esperando_voce', 'bloqueado', 'falhou', 'aguardando_revisao', 'entregou', 'ocioso'];

export function criarVizinhos({ el, t }) {
  const achar = (s) => document.querySelector(s);
  let porNome = new Map(); // nome na tela → status
  const bloco = achar('.bloco-legenda');
  const legenda = el('ul', 'fab-estados');
  bloco?.append(legenda);

  const por = (e, status) => { if (!e) return; if (status) e.dataset.fabStatus = status; else delete e.dataset.fabStatus; };
  function pintar() {
    for (const b of document.querySelectorAll('#lista-sessoes > button')) por(b.querySelector('.avatar'), porNome.get(b.querySelector('.nome')?.textContent));
    for (const b of document.querySelectorAll('#trilho-pontos > button')) por(b.querySelector('.avatar'), porNome.get((b.getAttribute('aria-label') || '').split(': ')[0]));
    por(achar('#insp-ponto'), porNome.get(achar('#insp-nome')?.textContent));
  }
  // O Estúdio refaz essas listas a cada estado e a cada seleção.
  const obs = new MutationObserver(pintar);
  for (const s of ['#lista-sessoes', '#trilho-pontos', '#insp-nome']) if (achar(s)) obs.observe(achar(s), { childList: true });
  return {
    atualizar(cena) {
      porNome = new Map(cena.agentes.map((a) => [a.chave === 'orq' ? t('orq.titulo') : a.chave === 'hub' ? 'Hub' : a.chave, a.status]));
      legenda.setAttribute('aria-label', t('fab.estados'));
      legenda.replaceChildren(...ORDEM.map((s) => { const li = el('li'); li.dataset.status = s; li.append(el('span', 'fab-ponto'), el('span', '', t(`fab.status.${s}`))); return li; }));
      pintar();
    },
    destruir() {
      obs.disconnect(); legenda.remove();
      for (const e of document.querySelectorAll('[data-fab-status]')) delete e.dataset.fabStatus;
    },
  };
}
