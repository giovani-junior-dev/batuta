// Camada de tela do escritório: HTML por cima do canvas (crachá, balão, cartão, lista da equipe, legenda, trilha) e acesso por
// mouse, toque e teclado. Texto de agente é dado: sempre textContent.

const VERBOS = { editar: 'Editar ', rodar: 'Rodar ', ler: 'Ler ', web: 'Abrir ' };
const GENERICAS = { 'Editar arquivo': 'editar', 'Rodar comando': 'rodar', 'Ler arquivo': 'ler', 'Buscar no projeto': 'buscar', 'Abrir página': 'web', Pensando: 'pensar', 'Usar ferramenta': 'ferramenta' };
/** Ação da cena no idioma da tela (o servidor manda em português: verbo e alvo, ou um texto genérico). */
export function textoDaAcao(acao, t) {
  if (!acao) return '';
  if (GENERICAS[acao.texto]) return t(`fab.acao0.${GENERICAS[acao.texto]}`);
  const verbo = VERBOS[acao.tipo];
  return verbo && acao.texto.startsWith(verbo) ? t(`fab.acao.${acao.tipo}`, { alvo: acao.texto.slice(verbo.length) }) : acao.texto;
}

/**
 * Frase da legenda: com a fábrica parando e gente ainda indo embora (`saindo`), diz quantos saem; a "fábrica parada"
 * só aparece depois que o último passa pela porta.
 */
export function fraseDaLegenda(cena, saindo, t) {
  return cena.parada && saindo > 0 ? t('fab.leg.saindo', { n: saindo }) : cena.legenda;
}

/**
 * Legenda para o leitor de tela: devolve a frase e se ela deve ser anunciada. A contagem de quem sai só é anunciada na
 * primeira vez ("7 indo embora"); os números seguintes mudam calados, e a "fábrica parada" volta a ser anunciada.
 * Saindo do silêncio, `adiar`: a região volta a anunciar neste quadro e a frase nova só é escrita no seguinte (escrita
 * junto com a troca do aria-live, o leitor de tela a perde).
 */
export function criarLegendaViva(t) {
  let contando = false; let calada = false;
  return (cena, saindo) => {
    const agora = !!cena.parada && saindo > 0; const anunciar = !(contando && agora); contando = agora;
    const adiar = anunciar && calada; calada = !anunciar;
    return { texto: fraseDaLegenda(cena, saindo, t), anunciar, adiar };
  };
}

/** "45 s", "12 min", "2 h 05 min". */
export function duracao(ms) {
  if (!(ms >= 0)) return '';
  const s = Math.floor(ms / 1000);
  if (s < 60) return `${s} s`;
  const min = Math.floor(s / 60);
  return min < 60 ? `${min} min` : `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, '0')} min`;
}

/** Um texto por agente que troca no máximo a cada `intervalo`: o mais novo espera a vez e substitui o que esperava. */
export function criarTrocador(aoTrocar, { intervalo = 2000, agora = () => performance.now(), em = (f, ms) => setTimeout(f, ms), cancelar = clearTimeout } = {}) {
  let atual = ''; let pendente = null; let desde = -Infinity; let timer = null;
  const trocar = () => { timer = null; const novo = pendente; pendente = null; if (novo === null || novo === atual) return; atual = novo; desde = agora(); aoTrocar(atual); };
  return {
    definir(texto) {
      pendente = texto;
      const falta = desde + intervalo - agora();
      if (falta <= 0) trocar();
      else if (timer === null) timer = em(trocar, falta);
    },
    parar() { if (timer !== null) cancelar(timer); timer = null; },
  };
}

/** Boneco sob o ponto; no toque, o mais perto dentro da folga (o dedo é maior que o boneco). */
export function alvoPerto(palco, chaves, x, y, folga = 0) {
  const direto = palco.alvo(x, y);
  if (direto || !folga) return direto;
  let melhor = null; let menor = Infinity;
  for (const chave of chaves) {
    const p = palco.projetar(chave);
    if (!p?.visivel || Math.abs(p.x - x) > folga || y < p.y - folga || y > p.y + folga * 2) continue;
    const d = Math.hypot(p.x - x, p.y - y);
    if (d < menor) { menor = d; melhor = chave; }
  }
  return melhor;
}

const CLIQUE_PX = 5;
const FOLGA_TOQUE = 28;
const MARCAS = { Claude: 'claude', agy: 'antigravity', OpenCode: 'opencode', Codex: 'codex' };

/**
 * @param {object} o { raiz, chao, palco, el, t, lembrar, lembrado, aoEscolher(agente), inspetorAberto() }
 *   raiz: contêiner do modo; chao: elemento dentro dele onde o palco desenha.
 */
// Onde o nome de uma estação pode ficar, em ordem de preferência: no ponto, logo acima ou abaixo, e para os lados
// (dx em larguras do nome, dy em px).
const DESVIOS = [[0, 0], [0, 14], [0, -14], [0.6, 0], [-0.6, 0], [0, 28], [0, -28], [0.7, 14], [-0.7, 14], [0.7, -14], [-0.7, -14], [1.15, 0], [-1.15, 0]];
/**
 * Lugar de cada nome de estação na tela: Map id → { x, y } (canto da caixa) ou null (não coube: some).
 * `nomes` são { id, x, y, larg, alt }, com (x, y) o ponto da estação; `ocupados` são os retângulos que têm prioridade
 * (placas dos agentes e seus fios, corpos, faixas fixas). O nome nunca empurra ninguém: desloca-se, com folga, ou some;
 * e não fica em cima de outro nome.
 */
export function lugaresDosNomes(nomes, { ocupados, w, h, folga = 3 }) {
  const cruza = (a, b, f) => a.x < b.x + b.larg + f && b.x < a.x + a.larg + f && a.y < b.y + b.alt + f && b.y < a.y + a.alt + f;
  const postos = []; const lugares = new Map();
  for (const n of nomes) {
    const r = DESVIOS.map(([dx, dy]) => ({ x: Math.round(n.x - n.larg / 2 + dx * n.larg), y: Math.round(n.y - n.alt / 2 + dy), larg: n.larg, alt: n.alt }))
      .find((c) => c.x > 2 && c.x + c.larg < w - 2 && c.y > 2 && c.y + c.alt < h - 2 && !ocupados.some((q) => cruza(c, q, folga)) && !postos.some((q) => cruza(c, q, 2)));
    if (r) postos.push(r);
    lugares.set(n.id, r ? { x: r.x, y: r.y } : null);
  }
  return lugares;
}

export function criarCamada({ raiz, chao, palco, el, t, lembrar, lembrado, aoEscolher, inspetorAberto = () => false }) {
  const fios = new AbortController();
  const ouvir = (alvo, tipo, fn, op = {}) => alvo.addEventListener(tipo, fn, { signal: fios.signal, ...op });
  let cena = null; let estado = null;
  let emCartao = null; // chave com o cartão aberto
  let devolvendo = false;
  let comFoco = false; // aberto pelo teclado: o mouse que sai não fecha
  let escolhida = null;
  let relogio = null;
  const marcas = new Map(); // chave → { caixa, fio, acao, trocador e medidas por nível }
  const ultimas = new Map(); // chave → última ação vista
  const agenteDe = (chave) => cena?.agentes.find((a) => a.chave === chave) || null;
  const noDe = (chave) => estado?.grafo?.nos.find((n) => n.id === chave) || null;
  const nomeDe = (a) => (a.chave === 'orq' ? t('orq.titulo') : a.chave === 'hub' ? 'Hub' : a.chave);
  const statusDe = (a) => t(`fab.status.${a.status}`) + (a.bloqueadoPor ? ` · ${t(`fab.por.${a.bloqueadoPor}`)}` : '');

  // ---------- estrutura ----------
  const sobre = el('div', 'fab-sobre'); sobre.setAttribute('aria-hidden', 'true');
  const cartao = el('div', 'fab-cartao'); cartao.id = 'fab-cartao'; cartao.setAttribute('role', 'tooltip'); cartao.hidden = true;
  const equipe = el('section', 'fab-equipe');
  const abrir = el('button', 'fab-abrir'); abrir.type = 'button'; abrir.setAttribute('aria-controls', 'fab-linhas');
  const linhas = el('ol', 'fab-linhas'); linhas.id = 'fab-linhas';
  equipe.append(abrir, linhas);
  const legenda = el('p', 'fab-legenda'); legenda.setAttribute('aria-live', 'polite'); const frase = el('span'); legenda.append(el('span', 'fab-ponto'), frase);
  const camera = el('div', 'fab-camera'); camera.setAttribute('role', 'group');
  // Trilha da demanda: as etapas em ordem, a de agora em destaque (repete o painel da sala do orquestrador).
  const trilha = el('ol', 'fab-trilha'); trilha.hidden = true;
  const botao = (texto, fn) => { const b = el('button', 'fab-botao', texto); b.type = 'button'; b.onclick = fn; camera.append(b); return b; };
  const menos = botao('−', () => aproximar(1)); const mais = botao('+', () => aproximar(-1)); const todo = botao('', () => palco.enquadrar(true));
  // Ângulo da câmera: girar em torno do escritório, inclinar e voltar à vista padrão (no toque, inclinar é só por aqui).
  const QUARTO = Math.PI / 2; const PASSO_GIRO = Math.PI / 12; const PASSO_INCLINA = Math.PI / 36; const INCLINA_BOTAO = 0.2;
  const orbita = el('div', 'fab-camera fab-orbita'); orbita.setAttribute('role', 'group');
  const ANGULO = [['girarEsq', '↺', () => palco.girar?.(-QUARTO)], ['girarDir', '↻', () => palco.girar?.(QUARTO)], ['inclinarMais', '⇡', () => palco.girar?.(0, INCLINA_BOTAO)], ['inclinarMenos', '⇣', () => palco.girar?.(0, -INCLINA_BOTAO)], ['vistaPadrao', '⌂', () => palco.padrao?.()]];
  const botoesAngulo = ANGULO.map(([nome, sinal, fn]) => { const b = el('button', 'fab-botao', sinal); b.type = 'button'; b.dataset.acao = nome; b.onclick = fn; orbita.append(b); return [b, nome]; });
  const ajuda = el('p', 'sr'); ajuda.id = 'fab-ajuda';
  linhas.setAttribute('aria-describedby', 'fab-ajuda');
  raiz.append(sobre, equipe, legenda, trilha, orbita, camera, cartao, ajuda);
  palco.canvas?.setAttribute('aria-hidden', 'true');

  // O palco só conhece a roda: o teclado e os botões usam a mesma, no centro da tela.
  function aproximar(sinal) {
    const r = chao.getBoundingClientRect();
    (palco.canvas || chao).dispatchEvent(new WheelEvent('wheel', { deltaY: sinal * 240, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2, bubbles: true, cancelable: true }));
  }

  // ---------- lista da equipe ----------
  let aberta = lembrado('fab-equipe', false);
  function mostrarEquipe() { equipe.classList.toggle('fechada', !aberta); abrir.setAttribute('aria-expanded', String(aberta)); }
  abrir.onclick = () => { aberta = !aberta; lembrar('fab-equipe', aberta); mostrarEquipe(); medirFixos(); reposicionar(); };
  const botoes = () => [...linhas.querySelectorAll('button')];
  function linhaDe(chave) { return botoes().find((b) => b.dataset.chave === chave) || null; }
  function novaLinha(chave) {
    const b = el('button', 'fab-linha'); b.type = 'button'; b.dataset.chave = chave; b.tabIndex = -1;
    b.append(el('span', 'fab-ponto'), el('span', 'fab-nome'), el('span', 'fab-situacao'), el('span', 'fab-linha-acao'));
    b.onclick = () => escolher(chave);
    b.onfocus = () => { if (devolvendo) return; marcarParada(chave); abrirCartao(chave, b.matches(':focus-visible')); if (palco.projetar(chave)?.visivel === false) palco.focar(chave); };
    b.onblur = () => { if (emCartao === chave) fecharCartao(); };
    b.onpointerenter = (e) => { if (e.pointerType === 'mouse') abrirCartao(chave, false); };
    b.onpointerleave = (e) => { if (e.pointerType === 'touch') return; if (emCartao === chave && !comFoco) fecharCartao(); };
    const li = el('li'); li.append(b);
    return li;
  }
  // Uma parada de Tab para a equipe inteira; as setas andam dentro dela.
  function marcarParada(chave) { for (const b of botoes()) b.tabIndex = b.dataset.chave === chave ? 0 : -1; }
  ouvir(linhas, 'keydown', (e) => {
    if (e.shiftKey) return; // Shift+setas andam com a câmera
    const lista = botoes(); const i = lista.indexOf(document.activeElement);
    const para = { ArrowDown: i + 1, ArrowRight: i + 1, ArrowUp: i - 1, ArrowLeft: i - 1, Home: 0, End: lista.length - 1 }[e.key];
    if (para === undefined || i < 0) return;
    e.preventDefault();
    lista[(para + lista.length) % lista.length].focus();
  });
  ouvir(raiz, 'keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    // Quem está escrevendo (campo de texto ou terminal) fica com as teclas.
    if (e.target.closest?.(ESCRITA)) return;
    const gira = !e.shiftKey && { q: [-PASSO_GIRO, 0], e: [PASSO_GIRO, 0], r: [0, PASSO_INCLINA], f: [0, -PASSO_INCLINA] }[e.key.toLowerCase()];
    const anda = e.shiftKey && { ArrowLeft: [60, 0], ArrowRight: [-60, 0], ArrowUp: [0, 60], ArrowDown: [0, -60] }[e.key];
    if (anda) palco.mover?.(...anda);
    else if (gira) palco.girar?.(...gira);
    else if (!e.shiftKey && e.key.toLowerCase() === 'h') palco.padrao?.();
    else if (e.key === 'Escape' && emCartao) { e.stopPropagation(); fecharCartao(); } else if (e.key === '+' || e.key === '=') aproximar(-1);
    else if (e.key === '-') aproximar(1);
    else if (e.key === '0') palco.enquadrar(true);
    else return;
    e.preventDefault();
  });

  // ---------- cartão ----------
  const estreita = () => raiz.clientWidth <= 480; // celular: folha inferior
  const URGENTES = ['esperando_voce', 'falhou', 'bloqueado'];
  const soPlaca = (chave) => escolhida === chave && inspetorAberto() && !estreita();
  const urgente = (a) => URGENTES.includes(a?.status);
  function desdeQuando(a) {
    const no = noDe(a.chave);
    if (no?.desde) return { de: Date.parse(no.desde), ate: no.ate ? Date.parse(no.ate) : null };
    const h = estado?.grafo?.historico || [];
    const fim = h.length ? Date.parse(h[h.length - 1].fim) : NaN;
    return { de: fim, ate: null };
  }
  function tempoDe(a) { const { de, ate } = desdeQuando(a); return duracao((ate ?? Date.now()) - de); }
  function preencher() {
    const a = agenteDe(emCartao);
    if (!a) { fecharCartao(); return; }
    // O inspetor e a placa já mostram este agente: o cartão fica só para o leitor de tela.
    cartao.className = `fab-cartao${estreita() ? ' folha' : soPlaca(a.chave) ? ' sr' : ''}`;
    const topo = el('div', 'fab-cartao-topo');
    if (MARCAS[a.motor]) { const img = el('img'); img.src = `marcas/${MARCAS[a.motor]}.svg`; img.alt = ''; img.width = 16; img.height = 16; topo.append(img); }
    topo.append(el('b', '', nomeDe(a)));
    const situacao = el('p', 'fab-cartao-status', statusDe(a)); situacao.dataset.status = a.status;
    const acao = textoDaAcao(ultimas.get(a.chave), t);
    topo.append(el('span', 'fab-cartao-papel', t(`fab.papel.${a.papel}`)));
    const dados = el('dl');
    const linha = (rotulo, valor, classe) => { if (valor) dados.append(el('dt', '', t(`fab.card.${rotulo}`)), el('dd', classe, valor)); };
    linha('acao', acao || (a.status === 'esperando_voce' ? a.espera : ''), 'mono');
    linha('demanda', estado?.grafo?.slug || t('fab.card.nenhuma'));
    linha('etapa', t(`fab.estacao.${a.estacao}`));
    linha('tempo', tempoDe(a), 'fab-tempo');
    linha('motor', [a.motor, a.modelo].filter(Boolean).join(' · '));
    const no = noDe(a.chave);
    if (a.papel === 'dev' && (estado?.grafo?.tentativa || 0) > 1) linha('rodada', String(estado.grafo.tentativa));
    if (no?.passos) linha('passos', String(no.passos));
    if (no?.negadas) linha('negadas', String(no.negadas), 'fab-alerta');
    if (no?.cutucadas || no?.relancados) linha('retries', `${no.cutucadas || 0} · ${no.relancados || 0}`, 'fab-alerta');
    if (no?.resumo) {
      const r = no.resumo; const v = r.veredito || (r.status === 'ok' ? 'ok' : r.status === 'bloqueado' ? 'bloqueado' : '');
      linha('resultado', [v && t(`fab.card.${v}`), r.placar, r.gaps ? t('fab.card.gaps', { n: r.gaps }) : ''].filter(Boolean).join(' · '));
    }
    const notas = [];
    if (no?.mesmoMotor) notas.push(el('p', 'fab-cartao-nota', t('fab.card.mesmoMotor')));
    if (no?.assumido) notas.push(el('p', 'fab-cartao-nota', t('fab.card.assumido')));
    const ultimos = (a.tela || []).slice(-3);
    const log = el('ol', 'fab-cartao-log');
    if (ultimos.length) { log.setAttribute('aria-label', t('fab.card.ultimas')); for (const l of ultimos) { const li = el('li', l.falhou || l.tipo === 'erro' ? 'falhou' : ''); li.append(el('span', 'fab-hora', String(l.h || '').slice(0, 5)), el('span', '', l.texto)); log.append(li); } }
    cartao.replaceChildren(topo, situacao, dados, ...notas, ...(ultimos.length ? [el('p', 'fab-cartao-sub', t('fab.card.ultimas')), log] : []));
    medCartao = { larg: cartao.offsetWidth, alt: cartao.offsetHeight };
  }
  let medCartao = { larg: 0, alt: 0 }; let ancora = -1;
  function abrirCartao(chave, foco) {
    if (emCartao && emCartao !== chave) { linhaDe(emCartao)?.removeAttribute('aria-describedby'); ancora = -1; }
    emCartao = chave; comFoco = foco;
    cartao.hidden = false;
    preencher();
    linhaDe(chave)?.setAttribute('aria-describedby', 'fab-cartao');
    relogio ??= setInterval(() => { const a = agenteDe(emCartao); const dd = cartao.querySelector('.fab-tempo'); if (a && dd) dd.textContent = tempoDe(a); }, 1000);
    if (estreita()) palco.margens?.({ base: medCartao.alt + 24 });
    reposicionar();
  }
  function fecharCartao() {
    if (!emCartao) return;
    linhaDe(emCartao)?.removeAttribute('aria-describedby');
    emCartao = null; comFoco = false; cartao.hidden = true; ancora = -1;
    clearInterval(relogio); relogio = null;
    palco.margens?.({ base });
    reposicionar();
  }
  // Clicou em outro lugar (do Estúdio ou da própria fábrica): fecha.
  ouvir(document, 'pointerdown', (e) => { if (emCartao && !equipe.contains(e.target) && !chao.contains(e.target)) fecharCartao(); });

  // ---------- posições (a cada quadro do palco) ----------
  const mover = (e, x, y) => { e.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`; };
  const cruza = (a, b, f = 0) => a.x < b.x + b.larg + f && b.x < a.x + a.larg + f && a.y < b.y + b.alt + f && b.y < a.y + a.alt + f;
  const area = (a, b) => Math.max(0, Math.min(a.x + a.larg, b.x + b.larg) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.alt, b.y + b.alt) - Math.max(a.y, b.y));
  const pontos = (s) => Array.from({ length: 9 }, (_, i) => ({ x: s.x0 + (s.x1 - s.x0) * i / 8 - 1, y: s.y0 + (s.y1 - s.y0) * i / 8 - 1, larg: 2, alt: 2 }));
  let fixos = []; // faixa da equipe, legenda e botões de câmera
  function medirFixos() {
    // Faixa e resumo na mesma linha só se couberem.
    raiz.classList.toggle('resumo-abaixo', equipe.offsetWidth + legenda.offsetWidth + 30 > raiz.clientWidth);
    const r = raiz.getBoundingClientRect();
    // As abas das laterais, no celular, ficam por cima da cena.
    fixos = [equipe, legenda, camera, orbita, ...(trilha.hidden ? [] : [trilha]), ...document.querySelectorAll('.lateral.fechada')].map((e) => { const q = e.getBoundingClientRect(); return { x: q.left - r.left, y: q.top - r.top, larg: q.width, alt: q.height }; });
    const acima = Math.max(0, ...fixos.slice(0, 2).map((q) => (q.alt < 90 ? q.y + q.alt : 0)));
    // Em tela estreita, zoom, ângulo e trilha empilham no pé da cena: a câmera centra acima da pilha inteira.
    const pe = fixos.slice(2, trilha.hidden ? 4 : 5);
    base = estreita() ? Math.round(r.height - Math.min(...pe.map((q) => q.y))) + 8 : Math.round(Math.max(fixos[2].alt, trilha.hidden ? 0 : trilha.offsetHeight)) + 28;
    palco.margens?.({ topo: Math.round(acima) + 24, ...(emCartao && estreita() ? {} : { base }) });
  }
  let base = 56;

  // Placa sempre presa ao próprio boneco: em cima da cabeça (um pouco de lado, um pouco acima) e nunca sobre o corpo de outro.
  const LADOS = [0, 0.18, -0.18, 0.34, -0.34];
  const SUBIDAS = [0, 10];
  const SUBIDAS_URGENTE = [0, 10, 26, 44, 64];
  /** A legenda acompanha quem ainda está saindo (o palco avisa a cada quadro, por reposicionar). */
  const legendaViva = criarLegendaViva(t);
  function pintarLegenda() {
    if (!cena) return;
    const { texto, anunciar, adiar } = legendaViva(cena, palco.saindo || 0);
    if (frase.textContent === texto) return;
    legenda.setAttribute('aria-live', anunciar ? 'polite' : 'off');
    if (adiar) { globalThis.requestAnimationFrame?.(pintarLegenda); return; } // a frase entra no próximo quadro, com a região já anunciando
    frase.textContent = texto;
  }
  function reposicionar() {
    pintarLegenda();
    if (!cena) return;
    const w = raiz.clientWidth; const h = raiz.clientHeight;
    const vistos = [];
    for (const [chave, m] of marcas) {
      const p = palco.projetar(chave);
      m.caixa.hidden = !p?.visivel;
      if (!p?.visivel) continue;
      const a = agenteDe(chave);
      const corpo = palco.corpo?.(chave) || { x: p.x - 14, y: p.y, larg: 28, alt: 60 };
      vistos.push({ m, a, p, corpo, coluna: { x: corpo.x, y: p.y, larg: corpo.larg, alt: corpo.y + corpo.alt - p.y }, alto: urgente(a) || chave === escolhida || chave === emCartao, posto: null });
    }
    // Quem precisa do dono escolhe o lugar primeiro; depois o escolhido, quem age, e os da frente.
    const peso = (v) => (v.a.status === 'esperando_voce' ? 0 : urgente(v.a) ? 1 : v.alto ? 2 : v.m.comAcao ? 3 : 4);
    vistos.sort((a, b) => peso(a) - peso(b) || b.p.y - a.p.y);
    const caixaDe = (v, n, lado, sobe) => { const { larg, alt } = v.m.tam[n]; return { x: Math.min(Math.max(4, v.p.x - larg / 2 + lado * larg), w - larg - 4), y: v.p.y - alt - 4 - sobe, larg, alt, v }; };
    const fioDe = (r, v) => ({ x: v.p.x - 2, y: r.y + r.alt, larg: 4, alt: Math.max(0, v.p.y - r.y - r.alt) });
    // O pé da placa tem de estar mais perto do próprio boneco que de qualquer outro.
    const longe = (r, p) => Math.hypot(Math.max(0, Math.abs(r.x + r.larg / 2 - p.x) - r.larg * 0.2), r.y + r.alt - p.y);
    // Telas dos monitores (de perto): a placa não cobre o log de ninguém.
    const telas = palco.telas?.() || [];
    const livre = (r, v) => { const fio = fioDe(r, v); return r.y >= 4 && Math.abs(r.x + r.larg / 2 - v.p.x) <= r.larg / 2 - 4 && !fixos.some((q) => cruza(r, q, 2)) && !telas.some((q) => cruza(r, q, 2))
      && !vistos.some((o) => o !== v && (cruza(r, o.coluna) || longe(r, o.p) <= longe(r, v.p) || (o.posto && (cruza(r, o.posto.r, 3) || cruza(fio, o.posto.r) || (o.posto.n < 2 && cruza(r, fioDe(o.posto.r, o))))))); };
    const tentar = (v, n, subidas = urgente(v.a) ? SUBIDAS_URGENTE : SUBIDAS) => {
      const ordem = v.m.lugar ? [v.m.lugar] : [];
      for (const sobe of subidas) for (const lado of LADOS) ordem.push([lado, sobe]);
      for (const l of ordem) { const r = caixaDe(v, n, ...l); if (livre(r, v)) return { n, r, l }; }
      return null;
    };
    // Até 4 devs em build: a ação de todos aparece, em qualquer largura. Sem lugar junto da cabeça, a placa sobe ou vai
    // para o lado presa por um fio; o texto encurta antes de faltar.
    const devs = vistos.filter((v) => v.a.estacao === 'build');
    // De longe (gente pequena na tela), a ação não é forçada: a placa curta não cobre os vizinhos nem o próprio corpo.
    const perto = (palco.tamanho || 0) >= 44;
    const exige = (v) => perto && devs.length <= 4 && v.a.estacao === 'build' && v.m.comAcao;
    const presoEm = (v, n, x, y, aperto) => {
      const { larg, alt } = v.m.tam[n]; const r = { x, y, larg, alt, v };
      if (x < 4 || x + larg > w - 4 || y < 4 || y + alt > h - 4 || cruza(r, v.coluna) || fixos.some((q) => cruza(r, q, 2)) || telas.some((q) => cruza(r, q, 2))) return null;
      // Acima, o fio sai da cabeça; ao lado ou abaixo, do corpo. Termina na borda mais perto da placa.
      const y0 = r.y + alt <= v.p.y ? v.p.y : v.corpo.y + v.corpo.alt * 0.5;
      const fio = { x0: v.p.x, y0, x1: Math.min(Math.max(x + 6, v.p.x), x + larg - 6), y1: Math.min(Math.max(r.y, y0), r.y + alt) };
      const traco = pontos(fio);
      if (vistos.some((o) => o !== v && o.posto && (cruza(r, o.posto.r, 3) || (!aperto && (traco.some((q) => cruza(q, o.posto.r, 1)) || (o.posto.fio && pontos(o.posto.fio).some((q) => cruza(q, r, 1)))))))) return null;
      let nota = Math.hypot(fio.x1 - fio.x0, fio.y1 - fio.y0) + (y > v.p.y - alt - 6 ? 30 : 0);
      for (const o of vistos) if (o !== v) nota += area(r, o.coluna) * (urgente(o.a) ? 3 : 1) + (traco.some((q) => cruza(q, o.coluna)) ? 25 : 0);
      return { nota, n, r, l: null, fio, aperto };
    };
    const comFio = (v, n, aperto = false) => {
      const { larg, alt } = v.m.tam[n]; let melhor = null;
      for (let sobe = -190; sobe <= 220; sobe += 10) for (let d = -2; d <= 2; d += 0.25) {
        const c = presoEm(v, n, Math.min(Math.max(4, v.p.x - larg / 2 + d * larg), w - larg - 4), v.p.y - alt - 6 - sobe, aperto);
        if (c && (!melhor || c.nota < melhor.nota)) melhor = c;
      }
      return melhor;
    };
    // A grade só é refeita quando o lugar anterior, acompanhando o boneco, deixa de caber ou piora.
    const fioDeAntes = (v) => {
      const f = v.m.lugarFio; const c = f && presoEm(v, f.n, v.p.x + f.dx, v.p.y + f.dy, f.aperto);
      return c && c.nota <= f.nota * 1.3 + 40 ? c : null;
    };
    const novoFio = (v) => {
      const c = [comFio(v, 0), comFio(v, 3)].filter(Boolean).sort((a, b) => a.nota - b.nota)[0] || comFio(v, 3, true);
      v.m.lugarFio = c && { n: c.n, dx: c.r.x - v.p.x, dy: c.r.y - v.p.y, aperto: c.aperto, nota: c.nota };
      return c;
    };
    for (const v of vistos) v.posto = exige(v) ? tentar(v, 0) || tentar(v, 3) || fioDeAntes(v) || novoFio(v) : tentar(v, 1);
    // No aperto, placa curta: acima da cabeça ou no peito do próprio boneco, onde menos encosta em alguém.
    for (const v of vistos) {
      if (v.posto) continue;
      const { larg, alt } = v.m.tam[2];
      const opcoes = [[v.p.x, v.p.y - alt - 2], [v.p.x, v.corpo.y - alt], [v.p.x, v.corpo.y + v.corpo.alt * 0.5], [v.p.x - v.corpo.larg * 0.35, v.corpo.y + v.corpo.alt * 0.62], [v.p.x + v.corpo.larg * 0.35, v.corpo.y + v.corpo.alt * 0.62]];
      let melhor = null;
      opcoes.forEach(([cx, y], k) => {
        const r = { x: cx - larg / 2, y, larg, alt, v };
        let nota = k * 8;
        for (const o of vistos) if (o !== v) nota += area(r, o.corpo) + (o.posto ? area(r, o.posto.r) * 4 : 0);
        for (const q of [...fixos, ...telas]) nota += area(r, q) * 4;
        if (!melhor || nota < melhor.nota) melhor = { nota, r };
      });
      v.posto = { n: 2, r: melhor.r, l: null };
    }
    // A ação entra onde couber, sem tirar o nome de ninguém.
    for (const v of vistos) if (v.posto.n === 1 && v.m.comAcao) v.posto = tentar(v, 0) || v.posto;
    const placas = []; const fios = [];
    for (const { m, p, posto } of vistos) {
      m.lugar = posto.l;
      if (m.nivel !== posto.n) { m.nivel = posto.n; m.caixa.dataset.nivel = posto.n; }
      mover(m.caixa, posto.r.x, posto.r.y);
      const sobe = p.y - posto.r.y - posto.r.alt - 4;
      m.fio.hidden = posto.n === 2 || (posto.fio ? Math.hypot(posto.fio.x1 - posto.fio.x0, posto.fio.y1 - posto.fio.y0) < 8 : sobe < 6);
      if (!m.fio.hidden && posto.fio) {
        const f = posto.fio; const dx = f.x0 - f.x1; const dy = f.y0 - f.y1;
        m.fio.style.height = `${Math.round(Math.hypot(dx, dy))}px`;
        m.fio.style.transform = `translate(${Math.round(f.x1 - posto.r.x)}px, ${Math.round(f.y1 - posto.r.y)}px) rotate(${(-Math.atan2(dx, dy)).toFixed(3)}rad)`;
      } else if (!m.fio.hidden) { m.fio.style.height = `${Math.round(sobe)}px`; m.fio.style.transform = `translate(${Math.round(p.x - posto.r.x)}px, ${Math.round(posto.r.alt)}px)`; }
      placas.push(posto.r);
      // O fio da placa também é dela: nome de estação não passa por cima.
      if (!m.fio.hidden) fios.push(...(posto.fio ? pontos(posto.fio) : [{ x: p.x - 2, y: posto.r.y + posto.r.alt, larg: 4, alt: Math.max(0, sobe) }]));
    }
    porNomes([...placas, ...fios, ...vistos.map((v) => v.corpo), ...fixos], w, h);
    porCartao(placas, w, h);
  }

  // Nome da estação na tela quando o do piso está pequeno demais.
  const nomes = new Map();
  function porNomes(ocupados, w, h) {
    const lista = palco.estacoes?.() || [];
    const vivos = new Set(lista.map((e) => e.id));
    for (const [id, n] of nomes) if (!vivos.has(id)) n.e.hidden = true;
    const medidos = lista.map((e) => {
      let n = nomes.get(e.id);
      const texto = t(`fab.estacao.${e.id}`);
      if (!n) { n = { e: el('span', 'fab-estacao') }; nomes.set(e.id, n); sobre.prepend(n.e); }
      n.e.hidden = false;
      if (n.texto !== texto) { n.texto = texto; n.e.textContent = texto; n.larg = n.e.offsetWidth; n.alt = n.e.offsetHeight; }
      return { id: e.id, x: e.x, y: e.y, larg: n.larg, alt: n.alt };
    });
    // As placas dos agentes (com fio e corpo) e as faixas fixas escolhem primeiro; o nome se desloca ou some.
    for (const [id, lugar] of lugaresDosNomes(medidos, { ocupados, w, h })) { const n = nomes.get(id); n.e.hidden = !lugar; if (lugar) mover(n.e, lugar.x, lugar.y); }
  }

  function porCartao(placas, w, h) {
    if (!emCartao || cartao.classList.contains('folha') || cartao.classList.contains('sr')) { cartao.style.transform = ''; return; }
    const { larg, alt } = medCartao;
    const b = palco.corpo?.(emCartao) || { x: w / 2, y: h / 2, larg: 0, alt: 0 };
    const cx = b.x + b.larg / 2;
    const opcoes = [[b.x + b.larg + 14, b.y], [b.x - larg - 14, b.y], [cx - larg / 2, b.y + b.alt + 12], [b.x + b.larg + 14, b.y + b.alt - alt], [b.x - larg - 14, b.y + b.alt - alt], [cx - larg / 2, b.y - alt - 64], [w - larg - 10, 60], [10, 60], [w - larg - 10, h - alt - 56], [10, h - alt - 56]];
    const corpos = cena.agentes.map((a) => ({ a, r: palco.projetar(a.chave)?.visivel ? palco.corpo?.(a.chave) : null })).filter((x) => x.r);
    let melhor = null;
    opcoes.forEach(([x0, y0], k) => {
      const r = { x: Math.min(Math.max(8, x0), Math.max(8, w - larg - 8)), y: Math.min(Math.max(8, y0), Math.max(8, h - alt - 8)), larg, alt };
      let nota = k * 60 - (k === ancora ? 400 : 0) + Math.hypot(r.x + larg / 2 - cx, r.y + alt / 2 - b.y - b.alt / 2) * 2;
      for (const c of corpos) nota += area(r, c.r) * (c.a.chave === emCartao ? 4 : urgente(c.a) ? 20 : 2);
      for (const q of placas) nota += area(r, q) * (urgente(q.v.a) ? 20 : 2);
      for (const q of fixos) nota += area(r, q) * 6;
      if (!melhor || nota < melhor.nota) melhor = { nota, r, k };
    });
    ancora = melhor.k;
    mover(cartao, melhor.r.x, melhor.r.y);
  }

  /** "dev-7" → "7"; os outros, a inicial. O nome inteiro está no cartão. */
  const curto = (a) => (/^dev-(\d+)$/.exec(a.chave)?.[1] || nomeDe(a)[0].toUpperCase());
  /** Mede a placa nos quatro níveis: nome e ação, só o nome, curta, nome e ação encurtada. */
  function medir(m) {
    m.caixa.hidden = false; m.comAcao = !!m.acao.textContent;
    m.tam = [0, 1, 2, 3].map((n) => { m.caixa.dataset.nivel = n; return { larg: m.caixa.offsetWidth, alt: m.caixa.offsetHeight }; });
    m.nivel = 2; m.caixa.dataset.nivel = 2; m.lugarFio = null;
  }
  function novaMarca() {
    const caixa = el('div', 'fab-marca'); const placa = el('div', 'fab-placa'); const fio = el('span', 'fab-fio'); const acao = el('span', 'fab-acao');
    const nome = el('span', 'fab-nome');
    const topo = el('span', 'fab-placa-topo'); const curta = el('span', 'fab-curto'); const situacao = el('span', 'fab-sit'); topo.append(el('span', 'fab-ponto'), nome, curta, situacao);
    placa.append(topo, acao); fio.hidden = true;
    caixa.append(fio, placa); sobre.append(caixa);
    const m = { caixa, fio, acao, nome, curta, situacao, tam: [], nivel: 2, lugar: null, comAcao: false, medida: '' };
    m.trocador = criarTrocador((texto) => { acao.textContent = texto; medir(m); reposicionar(); });
    return m;
  }

  // ---------- mouse e toque ----------
  const ponto = (e) => { const r = chao.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  const chaves = () => (cena?.agentes || []).map((a) => a.chave);
  const dedos = new Set();
  let inicio = null; let agendado = 0;
  // Clicar (ou começar a arrastar, ou a girar) na cena leva o foco para ela: daí em diante as teclas da câmera valem.
  // Quem está escrevendo num campo ou no terminal não perde o foco.
  const ESCRITA = 'input, textarea, select, [contenteditable], .xterm';
  const escrevendo = () => !!document.activeElement?.closest?.(ESCRITA);
  chao.tabIndex = -1;
  ouvir(chao, 'mousedown', (e) => { if (escrevendo()) e.preventDefault(); });
  ouvir(chao, 'pointerdown', (e) => { if (!escrevendo()) chao.focus({ preventScroll: true }); });
  ouvir(chao, 'pointerdown', (e) => { dedos.add(e.pointerId); inicio = dedos.size === 1 && e.button === 0 && !e.altKey ? { id: e.pointerId, x: e.clientX, y: e.clientY } : null; }); // Alt+arrastar e o botão direito giram a câmera: não são clique
  ouvir(chao, 'pointerup', (e) => {
    dedos.delete(e.pointerId);
    const de = inicio; inicio = null;
    if (!de || de.id !== e.pointerId || Math.hypot(e.clientX - de.x, e.clientY - de.y) > CLIQUE_PX) return;
    const chave = alvoPerto(palco, chaves(), ...ponto(e), e.pointerType === 'touch' ? FOLGA_TOQUE : 0);
    if (chave) escolher(chave); else { escolhida = null; palco.selecionar(null); marcarEscolhida(); refazerSituacoes(); fecharCartao(); reposicionar(); }
  });
  ouvir(chao, 'pointercancel', (e) => { dedos.delete(e.pointerId); inicio = null; });
  ouvir(chao, 'pointermove', (e) => {
    if (e.pointerType === 'touch' || e.buttons || agendado) return;
    const onde = ponto(e);
    agendado = requestAnimationFrame(() => {
      agendado = 0;
      const chave = palco.alvo(...onde);
      chao.classList.toggle('sobre-agente', !!chave);
      if (chave) { if (chave !== emCartao) abrirCartao(chave, false); } else if (emCartao && !comFoco) fecharCartao();
    });
  });
  ouvir(chao, 'pointerleave', (e) => { if (e.pointerType === 'touch') return; cancelAnimationFrame(agendado); agendado = 0; chao.classList.remove('sobre-agente'); if (emCartao && !comFoco) fecharCartao(); });

  // ---------- escolha ----------
  function refazerSituacoes() { for (const a of cena?.agentes || []) { const m = marcas.get(a.chave); const texto = soPlaca(a.chave) ? statusDe(a) : ''; if (m && m.situacao.textContent !== texto) { m.situacao.textContent = texto; medir(m); } } }
  function marcarEscolhida() { for (const b of botoes()) if (b.dataset.chave === escolhida) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current'); }
  function escolher(chave) {
    const a = agenteDe(chave);
    if (!a) return;
    escolhida = chave; marcarEscolhida();
    palco.selecionar(chave);
    aoEscolher(a);
    // Depois de abrir o inspetor, que muda o espaço e o tamanho do cartão. O orquestrador troca de modo.
    if (raiz.hidden || a.chave === 'orq') return;
    refazerSituacoes();
    abrirCartao(chave, comFoco && emCartao === chave);
    palco.focar(chave);
  }

  // ---------- trilha ----------
  let trilhaAntes = '';
  function pintarTrilha() {
    const tr = cena?.trilha;
    trilha.hidden = !tr;
    const ass = JSON.stringify(tr);
    if (!tr || ass === trilhaAntes) return;
    trilhaAntes = ass;
    trilha.setAttribute('aria-label', `${t('fab.trilha')}: ${tr.slug}`);
    trilha.replaceChildren(...tr.etapas.map((e) => {
      const li = el('li', 'fab-etapa'); li.dataset.estado = e.estado;
      if (e.estado === 'atual' || e.estado === 'falhou') li.setAttribute('aria-current', 'step');
      li.append(el('span', 'fab-etapa-ponto'), el('span', 'fab-etapa-nome', e.nome));
      if (e.detalhe) li.append(el('span', 'fab-etapa-det', e.detalhe));
      li.append(el('span', 'sr', ` (${t(`fab.etapa.${e.estado}`)})`));
      return li;
    }));
  }

  // ---------- atualização ----------
  function textos() {
    raiz.setAttribute('aria-label', t('fab.cena'));
    abrir.textContent = ''; abrir.append(el('span', 'fab-seta'), el('span', 'fab-rotulo', t('fab.equipe')), el('span', 'fab-total', String(cena?.agentes.length || 0)));
    equipe.setAttribute('aria-label', t('fab.equipe'));
    camera.setAttribute('aria-label', t('fab.camera'));
    menos.setAttribute('aria-label', t('fab.afastar')); mais.setAttribute('aria-label', t('fab.aproximar')); todo.textContent = t('fab.enquadrar');
    menos.title = t('fab.afastar'); mais.title = t('fab.aproximar');
    orbita.setAttribute('aria-label', t('fab.angulo'));
    for (const [b, nome] of botoesAngulo) { b.setAttribute('aria-label', t(`fab.${nome}`)); b.title = t(`fab.${nome}`); }
    ajuda.textContent = t('fab.ajuda');
  }
  function atualizar(novaCena, novoEstado) {
    if (estado?.grafo?.slug !== novoEstado.grafo?.slug) {
      // Outra demanda: o dev-1 de agora não é o que estava escolhido.
      ultimas.clear();
      if (escolhida) { escolhida = null; palco.selecionar(null); }
      fecharCartao();
    }
    cena = novaCena; estado = novoEstado;
    textos();
    const vivos = new Set(chaves());
    for (const [chave, m] of marcas) if (!vivos.has(chave)) { m.trocador.parar(); m.caixa.remove(); marcas.delete(chave); }
    if (escolhida && !vivos.has(escolhida)) { escolhida = null; palco.selecionar(null); }
    for (const a of cena.agentes) {
      if (a.acao) ultimas.set(a.chave, a.acao);
      const m = marcas.get(a.chave) || novaMarca();
      marcas.set(a.chave, m);
      m.caixa.dataset.status = a.status;
      m.nome.textContent = nomeDe(a); m.curta.textContent = curto(a);
      // Escolhido com o inspetor aberto: a própria placa diz nome, status e ação, e o cartão não repete.
      m.situacao.textContent = soPlaca(a.chave) ? statusDe(a) : '';
      m.trocador.definir(textoDaAcao(a.acao, t) || (a.status === 'esperando_voce' ? a.espera || '' : ''));
      const medida = `${nomeDe(a)}|${m.acao.textContent}|${a.status}|${m.situacao.textContent}`;
      if (m.medida !== medida) { m.medida = medida; medir(m); }
    }
    // Lista: só mexe na ordem quando ela muda, para o foco não cair.
    const ordem = chaves();
    if (botoes().map((b) => b.dataset.chave).join() !== ordem.join()) {
      const foco = linhas.contains(document.activeElement) ? document.activeElement.dataset.chave : null;
      const velhas = new Map(botoes().map((b) => [b.dataset.chave, b.parentElement]));
      linhas.replaceChildren(...ordem.map((c) => velhas.get(c) || novaLinha(c)));
      // O foco volta para a mesma linha, sem abrir cartão: quem mudou foi a lista, não o dono.
      devolvendo = true; if (foco) linhaDe(foco)?.focus(); devolvendo = false;
      if (!botoes().some((b) => b.tabIndex === 0) && ordem.length) marcarParada(ordem[0]);
    }
    for (const a of cena.agentes) {
      const b = linhaDe(a.chave);
      b.dataset.status = a.status;
      b.querySelector('.fab-nome').textContent = nomeDe(a);
      b.querySelector('.fab-situacao').textContent = statusDe(a);
      b.querySelector('.fab-linha-acao').textContent = textoDaAcao(a.acao, t);
    }
    marcarEscolhida();
    pintarTrilha();
    pintarLegenda();
    legenda.dataset.status = ['esperando_voce', 'falhou', 'bloqueado'].find((x) => cena.agentes.some((a) => a.status === x)) || (cena.freios?.grave ? 'bloqueado' : cena.freios ? 'freio' : cena.placar.trabalhando ? 'trabalhando' : 'ocioso');
    medirFixos();
    if (emCartao) preencher();
    reposicionar();
  }

  mostrarEquipe();
  textos();
  const obs = new ResizeObserver(() => { medirFixos(); refazerSituacoes(); if (emCartao) preencher(); reposicionar(); });
  obs.observe(raiz);
  return {
    atualizar, reposicionar,
    destruir() {
      obs.disconnect(); fios.abort(); fecharCartao(); cancelAnimationFrame(agendado);
      for (const m of marcas.values()) m.trocador.parar();
      marcas.clear();
      for (const e of [sobre, equipe, legenda, trilha, orbita, camera, cartao, ajuda]) e.remove();
    },
  };
}
