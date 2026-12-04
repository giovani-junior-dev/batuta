// Fábrica 3D, camada de tela com palco e DOM de mentira: teclas, botões de ângulo, foco e clique.
import './home-temp.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { criarCamada } from '../plugin/estudio/public/fabrica/camada.js';
import { emPortugues } from '../plugin/estudio/public/fabrica/textos.js';

/** Elemento de mentira: o bastante do DOM para a camada montar a barra, ouvir eventos e mover o foco. */
class Elemento {
  constructor(tag, doc) {
    this.tagName = tag.toUpperCase(); this.doc = doc; this.children = []; this.parentElement = null; this.dataset = {}; this.style = {}; this.atributos = {}; this.ouvintes = {};
    this.className = ''; this.textContent = ''; this.hidden = false; this.tabIndex = undefined;
    const classes = () => this.className.split(/\s+/).filter(Boolean);
    this.classList = { contains: (c) => classes().includes(c), add: (c) => { if (!classes().includes(c)) this.className = [...classes(), c].join(' '); }, remove: (c) => { this.className = classes().filter((x) => x !== c).join(' '); }, toggle: (c, sim = !classes().includes(c)) => { this.classList[sim ? 'add' : 'remove'](c); return sim; } };
  }
  append(...f) { for (const e of f) { if (typeof e === 'string') continue; e.remove?.(); e.parentElement = this; this.children.push(e); } }
  prepend(...f) { for (const e of f.reverse()) { e.remove?.(); e.parentElement = this; this.children.unshift(e); } }
  remove() { const p = this.parentElement; if (p) p.children = p.children.filter((x) => x !== this); this.parentElement = null; }
  replaceChildren(...f) { for (const c of this.children) c.parentElement = null; this.children = []; this.append(...f); }
  setAttribute(n, v) { this.atributos[n] = String(v); } getAttribute(n) { return this.atributos[n] ?? null; } removeAttribute(n) { delete this.atributos[n]; }
  addEventListener(tipo, fn, op = {}) { (this.ouvintes[tipo] ||= []).push(fn); op.signal?.addEventListener('abort', () => { this.ouvintes[tipo] = this.ouvintes[tipo].filter((x) => x !== fn); }); }
  /** Dispara no elemento e sobe pelos pais, como um evento que borbulha. */
  disparar(tipo, props = {}) {
    const e = { type: tipo, target: this, key: '', shiftKey: false, altKey: false, ctrlKey: false, metaKey: false, button: 0, buttons: 0, pointerId: 1, pointerType: 'mouse', clientX: 0, clientY: 0, parou: false, defaultPrevented: false, preventDefault() { this.defaultPrevented = true; }, stopPropagation() { this.parou = true; }, ...props };
    for (let el = this; el && !e.parou; el = el.parentElement) for (const fn of [...(el.ouvintes[tipo] || [])]) fn(e);
    return e;
  }
  casa(seletor) { return seletor.split(',').map((s) => s.trim()).some((s) => (s.startsWith('.') ? this.classList.contains(s.slice(1)) : s.startsWith('[') ? s.slice(1, -1) in this.atributos : this.tagName === s.toUpperCase())); }
  closest(seletor) { for (let el = this; el; el = el.parentElement) if (el.casa(seletor)) return el; return null; }
  matches() { return false; }
  contains(o) { for (let el = o; el; el = el.parentElement) if (el === this) return true; return false; }
  todos(filtro, saida = []) { for (const c of this.children) { if (filtro(c)) saida.push(c); c.todos(filtro, saida); } return saida; }
  querySelectorAll(seletor) { return this.todos((c) => c.casa(seletor)); }
  querySelector(seletor) { return this.querySelectorAll(seletor)[0] || null; }
  getBoundingClientRect() { return { left: 0, top: 0, width: 800, height: 600, right: 800, bottom: 600 }; }
  get clientWidth() { return 800; } get clientHeight() { return 600; } get offsetWidth() { return 80; } get offsetHeight() { return 30; }
  focus(op) { this.doc.activeElement = this; this.focoCom = op; this.onfocus?.(); }
  click() { this.onclick?.({ target: this }); }
  dispatchEvent() { return true; }
}

/** Camada montada sobre um DOM e um palco de mentira; `chamadas` guarda o que ela pediu ao palco. */
function montar() {
  const doc = { activeElement: null, querySelectorAll: () => [], addEventListener() {} };
  const antes = { document: globalThis.document, ResizeObserver: globalThis.ResizeObserver, requestAnimationFrame: globalThis.requestAnimationFrame, cancelAnimationFrame: globalThis.cancelAnimationFrame, WheelEvent: globalThis.WheelEvent };
  Object.assign(globalThis, { document: doc, ResizeObserver: class { observe() {} disconnect() {} }, requestAnimationFrame: () => 1, cancelAnimationFrame: () => {}, WheelEvent: class { constructor(tipo, o) { Object.assign(this, { type: tipo }, o); } } });
  const el = (tag, cls, texto) => { const e = new Elemento(tag, doc); if (cls) e.className = cls; if (texto !== undefined) e.textContent = texto; return e; };
  const raiz = el('section', 'fabrica'); const chao = el('div', 'fab-chao'); raiz.append(chao);
  const chamadas = [];
  const palco = { canvas: el('canvas') };
  for (const n of ['girar', 'padrao', 'mover', 'enquadrar', 'selecionar', 'focar', 'margens']) palco[n] = (...a) => { chamadas.push([n, ...a]); };
  Object.assign(palco, { alvo: () => null, projetar: () => null, corpo: () => null, telas: () => [], estacoes: () => [], tamanho: 60 });
  const guardado = new Map();
  const camada = criarCamada({ raiz, chao, palco, el, t: emPortugues, lembrar: (k, v) => guardado.set(k, v), lembrado: (k, p) => (guardado.has(k) ? guardado.get(k) : p), aoEscolher: (a) => chamadas.push(['aoEscolher', a.chave]), inspetorAberto: () => false });
  const so = (nome) => chamadas.filter((c) => c[0] === nome);
  return { doc, el, raiz, chao, palco, camada, chamadas, so, limpar: () => { chamadas.length = 0; }, desfazer: () => { camada.destruir(); Object.assign(globalThis, antes); } };
}
const perto = (a, b) => Math.abs(a - b) < 1e-9;

test('F5: Q/E giram, R/F inclinam, H volta ao padrão e Shift+setas andam, com o foco na cena', () => {
  const c = montar();
  try {
    const tecla = (key, extra = {}) => c.chao.disparar('keydown', { key, ...extra });
    for (const [key, daz, del] of [['e', Math.PI / 12, 0], ['q', -Math.PI / 12, 0], ['r', 0, Math.PI / 36], ['f', 0, -Math.PI / 36], ['E', Math.PI / 12, 0]]) {
      c.limpar(); const e = tecla(key);
      assert.equal(c.so('girar').length, 1, key); assert.ok(perto(c.so('girar')[0][1], daz) && perto(c.so('girar')[0][2], del), key); assert.equal(e.defaultPrevented, true);
    }
    c.limpar(); tecla('h'); assert.equal(c.so('padrao').length, 1); assert.equal(c.so('girar').length, 0);
    c.limpar(); tecla('ArrowLeft', { shiftKey: true }); assert.deepEqual(c.so('mover'), [['mover', 60, 0]]);
    c.limpar(); tecla('0'); assert.deepEqual(c.so('enquadrar'), [['enquadrar', true]]);
    // Com Ctrl, Alt ou Meta a tecla é do navegador; com Shift, Q/E/R/F/H não giram.
    c.limpar(); for (const extra of [{ ctrlKey: true }, { altKey: true }, { metaKey: true }, { shiftKey: true }]) { const e = tecla('e', extra); assert.equal(e.defaultPrevented, false); }
    tecla('x'); assert.equal(c.chamadas.length, 0);
  } finally { c.desfazer(); }
});

test('F5: quem escreve fica com as teclas (input, textarea, select, contenteditable e terminal)', () => {
  const c = montar();
  try {
    const terminal = c.el('div', 'xterm'); const dentro = c.el('textarea'); terminal.append(dentro); const editavel = c.el('div'); editavel.setAttribute('contenteditable', '');
    const campos = [c.el('input'), c.el('textarea'), c.el('select'), editavel, dentro]; c.raiz.append(...campos.slice(0, 4), terminal);
    for (const campo of campos) for (const key of ['q', 'e', 'r', 'f', 'h', '0', '+']) { const e = campo.disparar('keydown', { key }); assert.equal(e.defaultPrevented, false, `${campo.tagName} ${key}`); }
    campos[0].disparar('keydown', { key: 'ArrowLeft', shiftKey: true });
    assert.equal(c.chamadas.length, 0, 'nada chegou ao palco');
  } finally { c.desfazer(); }
});

test('F5: os botões da barra giram 90°, inclinam e voltam à vista padrão, com nome e dica', () => {
  const c = montar();
  try {
    const barra = c.raiz.querySelector('.fab-orbita'); assert.ok(barra); assert.equal(barra.getAttribute('role'), 'group'); assert.ok(barra.getAttribute('aria-label'));
    const botao = (acao) => barra.children.find((b) => b.dataset.acao === acao);
    for (const [acao, ...args] of [['girarEsq', -Math.PI / 2], ['girarDir', Math.PI / 2], ['inclinarMais', 0, 0.2], ['inclinarMenos', 0, -0.2]]) {
      c.limpar(); const b = botao(acao); assert.equal(b.tagName, 'BUTTON'); assert.equal(b.type, 'button'); b.click();
      assert.deepEqual(c.so('girar'), [['girar', ...args]], acao);
      assert.ok(b.getAttribute('aria-label')?.length > 3 && b.title === b.getAttribute('aria-label'), `${acao}: aria-label e title`);
    }
    c.limpar(); botao('vistaPadrao').click(); assert.deepEqual(c.chamadas, [['padrao']]); assert.ok(botao('vistaPadrao').title);
    assert.equal(barra.children.length, 5);
  } finally { c.desfazer(); }
});

test('F5: clique simples na cena chega à escolha; botão direito não', () => {
  const c = montar();
  try {
    const clique = (extra = {}) => { c.limpar(); c.chao.disparar('pointerdown', { clientX: 100, clientY: 100, ...extra }); c.chao.disparar('pointerup', { clientX: 101, clientY: 100, ...extra }); return c.so('selecionar').length; };
    assert.equal(clique(), 1, 'clique no vazio tira a seleção');
    assert.equal(clique({ button: 2 }), 0, 'o botão direito é do giro');
    // Arrastar não é clique.
    c.limpar(); c.chao.disparar('pointerdown', { clientX: 100, clientY: 100 }); c.chao.disparar('pointerup', { clientX: 160, clientY: 100 }); assert.equal(c.so('selecionar').length, 0);
  } finally { c.desfazer(); }
});

test('F2: clicar na cena leva o foco para ela, e as teclas da câmera passam a valer', () => {
  const c = montar();
  try {
    assert.equal(c.chao.tabIndex, -1, 'a cena aceita foco por código, sem entrar na ordem do Tab');
    // Como no navegador: a tecla vai para quem tem o foco; sem foco em ninguém, vai para o corpo da página (fora da fábrica).
    const corpo = c.el('body'); corpo.append(c.raiz);
    const tecla = (key, extra = {}) => (c.doc.activeElement || corpo).disparar('keydown', { key, ...extra });
    tecla('e'); assert.equal(c.so('girar').length, 0, 'antes de clicar, a tecla nem chega à fábrica');
    c.chao.disparar('pointerdown', { clientX: 100, clientY: 100 }); c.chao.disparar('pointerup', { clientX: 100, clientY: 100 });
    assert.equal(c.doc.activeElement, c.chao, 'foco na cena depois do clique'); assert.deepEqual(c.chao.focoCom, { preventScroll: true });
    c.limpar(); tecla('e'); tecla('r'); tecla('h'); tecla('ArrowUp', { shiftKey: true });
    assert.equal(c.so('girar').length, 2); assert.equal(c.so('padrao').length, 1); assert.equal(c.so('mover').length, 1);
    // O botão direito (giro) também traz o foco: quem gira com o mouse segue no teclado.
    c.doc.activeElement = null; c.chao.disparar('pointerdown', { button: 2 }); assert.equal(c.doc.activeElement, c.chao);
  } finally { c.desfazer(); }
});

test('F2: o clique na cena não tira o foco de quem está escrevendo', () => {
  const c = montar();
  try {
    const terminal = c.el('div', 'xterm'); const dentro = c.el('textarea'); terminal.append(dentro);
    for (const campo of [c.el('input'), c.el('textarea'), dentro]) {
      c.doc.activeElement = campo; c.chao.disparar('pointerdown', { clientX: 100, clientY: 100 });
      assert.equal(c.doc.activeElement, campo, campo.tagName);
      // A cena aceita foco, então o navegador o levaria para ela no mousedown: com alguém escrevendo, isso é barrado.
      assert.equal(c.chao.disparar('mousedown').defaultPrevented, true, `${campo.tagName}: mousedown barrado`);
    }
    c.doc.activeElement = null; assert.equal(c.chao.disparar('mousedown').defaultPrevented, false, 'sem ninguém escrevendo, o clique segue normal');
  } finally { c.desfazer(); }
});

test('F3: Alt+clique é do giro: não escolhe agente nem tira a seleção', () => {
  const c = montar();
  try {
    c.palco.alvo = () => 'dev-1';
    c.camada.atualizar({ demanda: 'd', parada: false, agentes: [], caixas: [], legenda: '', placar: {}, trilha: null, freios: null }, { grafo: null });
    const clique = (extra = {}) => { c.limpar(); c.chao.disparar('pointerdown', { clientX: 100, clientY: 100, ...extra }); c.chao.disparar('pointerup', { clientX: 102, clientY: 101, ...extra }); return c.chamadas.filter((x) => x[0] === 'selecionar' || x[0] === 'aoEscolher').length; };
    c.palco.alvo = () => null;
    assert.equal(clique(), 1, 'clique simples no vazio tira a seleção');
    assert.equal(clique({ altKey: true }), 0, 'Alt+clique não mexe na seleção');
    assert.equal(clique({ button: 2 }), 0);
    // Soltar o Alt no meio do gesto não transforma o giro em clique.
    c.limpar(); c.chao.disparar('pointerdown', { clientX: 100, clientY: 100, altKey: true }); c.chao.disparar('pointerup', { clientX: 100, clientY: 100 });
    assert.equal(c.so('selecionar').length, 0);
  } finally { c.desfazer(); }
});
