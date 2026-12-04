// Fábrica 3D, órbita da câmera: limites, giro, enquadre em qualquer ângulo, paredes, rótulos, monitores e o ângulo lembrado.
import './home-temp.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  AZ_PADRAO, AZ_EM_PE, EL_MAX, EL_MIN, EL_PADRAO, anguloLembrado, anguloPadrao, encaixar, giroMonitor, guardarAngulo, intermediario,
  limitarAngulo, normalizar, paredesOcultas, projetar, rotulosNoPiso, telaDeFrente, vetores,
} from '../plugin/estudio/public/fabrica/orbita.js';
import { MUNDO } from '../plugin/estudio/public/fabrica/movimento.js';
import { TEXTOS } from '../plugin/estudio/public/fabrica/textos.js';
import { lugaresDosNomes } from '../plugin/estudio/public/fabrica/camada.js';

const perto = (a, b, e = 1e-9) => Math.abs(a - b) < e;
const G = Math.PI / 180;

test('ângulo: azimute livre e normalizado; elevação presa entre o piso e o pino', () => {
  assert.ok(perto(normalizar(Math.PI * 3), Math.PI) || perto(normalizar(Math.PI * 3), -Math.PI));
  assert.ok(perto(normalizar(-7), -7 + Math.PI * 2));
  for (const az of [-20, -3, 0, 2, 9, 400]) { const a = limitarAngulo({ az, el: 0.7 }); assert.ok(a.az > -Math.PI - 1e-9 && a.az <= Math.PI + 1e-9, `az ${az}`); assert.ok(perto(Math.sin(a.az), Math.sin(az), 1e-6)); }
  assert.equal(limitarAngulo({ az: 0, el: -1 }).el, EL_MIN, 'nunca por baixo do piso');
  assert.equal(limitarAngulo({ az: 0, el: 0 }).el, EL_MIN);
  assert.equal(limitarAngulo({ az: 0, el: 9 }).el, EL_MAX, 'nem a pino');
  assert.ok(EL_MIN > 0.2 && EL_MAX < Math.PI / 2 - 0.1 && EL_PADRAO > EL_MIN && EL_PADRAO < EL_MAX);
  assert.deepEqual(anguloPadrao(false), { az: AZ_PADRAO, el: EL_PADRAO }); assert.deepEqual(anguloPadrao(true), { az: AZ_EM_PE, el: EL_PADRAO });
});

test('vetores: a câmera fica acima do piso, e direita, frente e cima são ortogonais em qualquer ângulo', () => {
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  for (const az of [0, 0.8, 90 * G, 180 * G, 270 * G, -2]) for (const el of [EL_MIN, EL_PADRAO, EL_MAX]) {
    const v = vetores(az, el);
    assert.ok(v.olhar[1] > 0.2, 'câmera acima do piso'); assert.ok(perto(dot(v.olhar, v.olhar), 1, 1e-9));
    assert.ok(perto(dot(v.olhar, v.direita), 0, 1e-9) && perto(dot(v.cima, v.direita), 0, 1e-9) && perto(dot(v.cima, v.olhar), 0, 1e-9));
    assert.ok(v.cima[1] > 0, 'o que é alto no mundo fica alto na tela'); assert.ok(perto(dot(v.frente, v.cima), Math.sin(el), 1e-9), 'andar para o fundo sobe na tela');
  }
});

test('giro de 90°: sempre pelo caminho curto, sem dar a volta', () => {
  // De 170° para −100° (= 260°) são 90° para a frente, não 270° para trás.
  const de = 170 * G; const para = normalizar(de + 90 * G);
  const meio = intermediario({ az: de, el: 0.6 }, { az: para, el: 0.9 }, 0.5);
  assert.ok(perto(normalizar(meio.az - de), 45 * G, 1e-9), 'meio do giro a 45°'); assert.ok(perto(meio.el, 0.75));
  assert.ok(perto(intermediario({ az: de, el: 0.6 }, { az: para, el: 0.9 }, 1).az, para, 1e-9));
  assert.ok(perto(intermediario({ az: -3, el: 0.6 }, { az: 3, el: 0.6 }, 0.5).az, Math.PI, 1e-9) || perto(intermediario({ az: -3, el: 0.6 }, { az: 3, el: 0.6 }, 0.5).az, -Math.PI, 1e-9));
  // Quatro giros de 90° voltam ao começo.
  let az = AZ_PADRAO; for (let i = 0; i < 4; i++) az = normalizar(az + Math.PI / 2);
  assert.ok(perto(az, AZ_PADRAO, 1e-9));
});

// Mesmos pontos do "Enquadrar" do palco: os cantos do escritório, com a altura das paredes, e a van.
const cantos = [];
for (const x of [MUNDO.x0 - 0.4, MUNDO.x1 + 0.4]) for (const z of [MUNDO.z0 - 0.4, MUNDO.z1 + 0.4]) for (const y of [-0.6, 3.6]) cantos.push([x, y, z]);
cantos.push([22.9, 0, 6], [22.9, 0, 2.5], [22.9, 2.3, 4.3]);

test('enquadrar: em 0°, 90°, 180°, 270° e na vista baixa, o escritório inteiro cabe na área livre', () => {
  for (const [larg, alt] of [[1280, 800], [600, 650], [390, 700]]) {
    const bordas = { topo: 64, base: 56, esq: 26, dir: 26 };
    for (const [az, el] of [[0, EL_PADRAO], [90 * G, EL_PADRAO], [180 * G, EL_PADRAO], [270 * G, EL_PADRAO], [AZ_PADRAO, EL_MIN], [2.3, EL_MAX], [-1.1, 0.4]]) {
      const v = encaixar(cantos, { az, el, larg, alt, bordas });
      assert.ok(v.alt >= 11 && Number.isFinite(v.x) && Number.isFinite(v.z));
      const ps = cantos.map((p) => projetar(p, { ...v, az, el }, larg, alt));
      const x0 = Math.min(...ps.map((p) => p.x)); const x1 = Math.max(...ps.map((p) => p.x)); const y0 = Math.min(...ps.map((p) => p.y)); const y1 = Math.max(...ps.map((p) => p.y));
      const rot = `${larg}x${alt} az ${az.toFixed(2)} el ${el.toFixed(2)}`;
      assert.ok(x0 >= bordas.esq - 0.5 && x1 <= larg - bordas.dir + 0.5, `${rot}: cabe na largura (${x0.toFixed(1)}..${x1.toFixed(1)})`);
      assert.ok(y0 >= bordas.topo - 0.5 && y1 <= alt - bordas.base + 0.5, `${rot}: cabe na altura (${y0.toFixed(1)}..${y1.toFixed(1)})`);
      // Centrado na área livre e sem folga à toa: encosta em pelo menos um par de bordas.
      assert.ok(perto((x0 + x1) / 2, (bordas.esq + larg - bordas.dir) / 2, 1) && perto((y0 + y1) / 2, (bordas.topo + alt - bordas.base) / 2, 1), `${rot}: centrado`);
      assert.ok(x0 - bordas.esq < 1 || y0 - bordas.topo < 1 || v.alt === 11, `${rot}: justo`);
    }
  }
});

test('projetar: o alvo da vista cai no centro da tela em qualquer ângulo', () => {
  for (const az of [0, 1, 3, -2]) { const p = projetar([3, 0, -2], { x: 3, z: -2, alt: 20, az, el: 0.5 }, 800, 600); assert.ok(perto(p.x, 400, 1e-6) && perto(p.y, 300, 1e-6)); }
  // Mais alto no mundo, mais alto na tela; e a escala é a da altura visível.
  const a = projetar([0, 0, 0], { x: 0, z: 0, alt: 20, az: 2, el: 0.5 }, 800, 600); const b = projetar([0, 2, 0], { x: 0, z: 0, alt: 20, az: 2, el: 0.5 }, 800, 600);
  assert.ok(perto(a.y - b.y, 2 * Math.cos(0.5) * 600 / 20, 1e-6));
});

test('paredes: some a que fica entre a câmera e a cena, com histerese para não piscar no limite', () => {
  assert.deepEqual(paredesOcultas(AZ_PADRAO), { fundo: false, lateral: false }, 'vista padrão: as duas de pé');
  assert.deepEqual(paredesOcultas(AZ_EM_PE), { fundo: false, lateral: false });
  assert.deepEqual(paredesOcultas(180 * G), { fundo: true, lateral: false }, 'por trás: some a do fundo');
  assert.deepEqual(paredesOcultas(-90 * G), { fundo: false, lateral: true }, 'pela esquerda: some a lateral');
  assert.deepEqual(paredesOcultas(-135 * G), { fundo: true, lateral: true }, 'pelo canto das duas: somem as duas');
  assert.deepEqual(paredesOcultas(90 * G), { fundo: false, lateral: false });
  // No limite (a câmera rente à parede do fundo, az ≈ 90°), o estado anterior decide.
  const quase = 90 * G + 0.06;
  assert.equal(paredesOcultas(quase, { fundo: false, lateral: false }).fundo, false, 'ainda não passou o limiar de sumir');
  assert.equal(paredesOcultas(quase, { fundo: true, lateral: false }).fundo, true, 'já sumida, não volta antes do limiar de voltar');
  assert.equal(paredesOcultas(90 * G + 0.3, { fundo: false, lateral: false }).fundo, true); assert.equal(paredesOcultas(90 * G - 0.05, { fundo: true, lateral: false }).fundo, false);
  // Varrer para lá e para cá perto do limite troca uma vez em cada sentido.
  let estado = paredesOcultas(1.4); let trocas = 0;
  for (const az of [1.6, 1.64, 1.6, 1.66, 1.62, 1.68, 1.63, 1.75, 1.66, 1.72, 1.62, 1.5]) { const n = paredesOcultas(az, estado); if (n.fundo !== estado.fundo) trocas++; estado = n; }
  assert.equal(trocas, 2);
});

test('rótulos do piso: só de frente; de lado e por trás a camada escreve os nomes', () => {
  assert.equal(rotulosNoPiso(AZ_PADRAO), true); assert.equal(rotulosNoPiso(AZ_EM_PE), true); assert.equal(rotulosNoPiso(0), true);
  assert.equal(rotulosNoPiso(90 * G), false); assert.equal(rotulosNoPiso(180 * G), false); assert.equal(rotulosNoPiso(-100 * G), false);
});

test('monitor: vira para a câmera até um limite e não bloqueia placa quando visto por trás', () => {
  assert.ok(perto(giroMonitor(AZ_PADRAO), 0.35, 1e-9), 'na vista padrão, o giro de sempre');
  for (let az = -Math.PI; az <= Math.PI; az += 0.1) assert.ok(Math.abs(giroMonitor(az)) <= 0.7 + 1e-9, `limite em ${az.toFixed(1)}`);
  assert.ok(giroMonitor(-0.8) < 0 && giroMonitor(0.8) > 0, 'segue o lado da câmera'); assert.ok(perto(giroMonitor(Math.PI), 0, 1e-9), 'por trás, volta ao centro');
  assert.equal(telaDeFrente(AZ_PADRAO), true); assert.equal(telaDeFrente(0), true); assert.equal(telaDeFrente(AZ_EM_PE), true);
  assert.equal(telaDeFrente(180 * G), false, 'por trás só se vê a carcaça'); assert.equal(telaDeFrente(125 * G), false); assert.equal(telaDeFrente(-150 * G), false);
});

test('ângulo lembrado: vale por projeto; valor estranho ou armazenamento que falha cai no padrão', () => {
  const caixa = new Map();
  const lembrar = (k, v) => caixa.set(k, JSON.stringify(v)); const lembrado = (k, padrao) => (caixa.has(k) ? JSON.parse(caixa.get(k)) : padrao);
  assert.equal(anguloLembrado(lembrado), null, 'nada guardado');
  guardarAngulo(lembrar, { az: 2, el: 0.9 }); assert.deepEqual(anguloLembrado(lembrado), { az: 2, el: 0.9 });
  guardarAngulo(lembrar, { az: 9, el: 5 }); assert.deepEqual(anguloLembrado(lembrado), limitarAngulo({ az: 9, el: 5 }), 'guarda já dentro dos limites');
  guardarAngulo(lembrar, null); assert.equal(anguloLembrado(lembrado), null, 'voltar à vista padrão apaga');
  for (const ruim of ['x', 3, [], {}, { az: 'a', el: 1 }, { az: 1 }, { az: NaN, el: 1 }, { az: 1, el: Infinity }, null]) { caixa.set('fab-angulo', JSON.stringify(ruim)); assert.equal(anguloLembrado(lembrado), null, JSON.stringify(ruim)); }
  const quebra = () => { throw new Error('armazenamento bloqueado'); };
  assert.equal(anguloLembrado(quebra), null); assert.doesNotThrow(() => guardarAngulo(quebra, { az: 1, el: 1 }));
});

// ---------- o cenário acompanha o ângulo (mundo sem WebGL) ----------
async function mundoDeTeste() {
  const THREE = await import('../plugin/estudio/node_modules/three/build/three.module.js');
  const { criarMundo, lerPaleta } = await import('../plugin/estudio/public/fabrica/mundo.js');
  const { criarMovimento } = await import('../plugin/estudio/public/fabrica/movimento.js');
  const ctx = new Proxy({}, { get: (o, k) => (k in o ? o[k] : /Gradient$/.test(String(k)) ? () => ({ addColorStop() {} }) : () => {}), set: (o, k, v) => { o[k] = v; return true; } });
  const mov = criarMovimento({});
  const mundo = criarMundo(THREE, { paleta: lerPaleta(THREE, () => ''), idioma: 'pt', novaTela: (width, height) => ({ width, height, getContext: () => ctx }) });
  const cena = (extra = {}) => ({ demanda: 'd', parada: false, agentes: [], caixas: [], fila: { total: 0, mostradas: 0, itens: [] }, conserto: [], placar: {}, trilha: null, freios: null, painel: {}, textos: {}, ...extra });
  const aVista = (o) => { for (let x = o; x; x = x.parent) if (!x.visible) return false; return true; };
  const plano = (w, h) => { let r = null; mundo.grupo.traverse((o) => { if (o.geometry?.parameters?.width === w && o.geometry?.parameters?.height === h) r = o; }); return r; };
  return { THREE, mundo, mov, cena, aVista, plano };
}

test('paredes no cenário: a oculta leva junto o que mora nela e deixa o piso e o resto de pé', async () => {
  const { mundo, mov, cena, aVista, plano } = await mundoDeTeste();
  mov.definirEstacoes({ build: 2 }); mundo.atualizar(cena(), mov.contagens);
  const placar = plano(4.7, 1.76); const trilha = plano(5.2, 1.3); const fila = plano(2.6, 1.625); const piso = plano(36, 16); const app = plano(3.26, 2.04);
  assert.ok(placar && trilha && fila && piso && app);
  for (const o of [placar, trilha, fila, piso, app]) assert.equal(aVista(o), true, 'vista padrão: tudo à vista');
  const visiveis = () => { let n = 0; mundo.grupo.traverse((o) => { if (o.isMesh && aVista(o)) n++; }); return n; };
  const todas = visiveis();
  mundo.paredes({ fundo: true, lateral: false });
  for (const o of [placar, trilha, fila]) assert.equal(aVista(o), false, 'painéis da parede do fundo somem com ela');
  assert.equal(aVista(piso), true); assert.equal(aVista(app), true, 'o telão dos testes fica (tem pé próprio)');
  const semFundo = visiveis(); assert.ok(semFundo < todas);
  mundo.paredes({ fundo: true, lateral: true }); assert.ok(visiveis() < semFundo, 'a lateral leva a porta e a janela');
  mundo.paredes({ fundo: false, lateral: false }); assert.equal(visiveis(), todas, 'voltam inteiras');
  mundo.destruir();
});

test('monitores e placa dos freios no cenário: viram com a câmera', async () => {
  const { mundo, mov, cena, plano } = await mundoDeTeste();
  mov.definirEstacoes({ build: 3 }); mundo.atualizar(cena({ freios: { titulo: 'Parado', sub: 'x', grave: true, luz: 'vermelho', protegidas: [] } }), mov.contagens);
  const telas = () => { const r = []; mundo.grupo.traverse((o) => { if (o.geometry?.parameters?.width === 1.36 && o.geometry?.parameters?.height === 0.85) r.push(o); }); return r; };
  assert.equal(telas().length, 3);
  for (const t of telas()) assert.ok(perto(t.parent.rotation.y, 0.35, 1e-9), 'vista padrão');
  mundo.virar(-1.2);
  for (const t of telas()) assert.ok(perto(t.parent.rotation.y, giroMonitor(-1.2), 1e-9), 'a tela vira para o outro lado');
  // A carcaça gira junto com a tela (mesmo grupo), senão a tela atravessa o monitor.
  for (const t of telas()) assert.ok(t.parent.children.some((o) => o.isMesh && o !== t && o.geometry.attributes.color), 'carcaça no grupo da tela');
  assert.ok(perto(plano(2.4, 0.9).rotation.y, -1.2, 1e-9), 'a placa dos freios olha para a câmera');
  // Mesas refeitas (outro número de devs) nascem já viradas.
  mov.definirEstacoes({ build: 5 }); mundo.atualizar(cena(), mov.contagens);
  assert.equal(telas().length, 5); for (const t of telas()) assert.ok(perto(t.parent.rotation.y, giroMonitor(-1.2), 1e-9));
  mundo.destruir();
});

test('câmera: botões e teclas novos com nome nos três idiomas, e a ajuda cita Q/E, R/F e H', () => {
  for (const [lingua, tx] of Object.entries(TEXTOS)) {
    for (const k of ['fab.girarEsq', 'fab.girarDir', 'fab.inclinarMais', 'fab.inclinarMenos', 'fab.vistaPadrao']) assert.ok(tx[k]?.length > 3, `${lingua}: ${k}`);
    for (const tecla of ['Q', 'E', 'R', 'F', 'H']) assert.match(tx['fab.ajuda'], new RegExp(`\\b${tecla}\\b`), `${lingua}: ajuda cita ${tecla}`);
  }
  const camada = readFileSync(new URL('../plugin/estudio/public/fabrica/camada.js', import.meta.url), 'utf8');
  for (const k of ['fab.girarEsq', 'fab.girarDir', 'fab.inclinarMais', 'fab.inclinarMenos', 'fab.vistaPadrao']) assert.ok(camada.includes(`'${k.slice(4)}'`), `a barra usa ${k}`);
  assert.match(camada, /input, textarea/, 'teclas não valem com o foco num campo de texto');
});

test('nomes das estações: entram na colisão das placas; a placa do agente tem prioridade, e o nome se desloca ou some', () => {
  const tela = { w: 600, h: 500 };
  const nome = (id, x, y, larg = 60, alt = 18) => ({ id, x, y, larg, alt });
  const cruza = (a, b) => a.x < b.x + b.larg && b.x < a.x + a.larg && a.y < b.y + b.alt && b.y < a.y + a.alt;
  const caixa = (n, l) => ({ x: l.x, y: l.y, larg: n.larg, alt: n.alt });
  // Livre: fica centrado no ponto da estação.
  const livre = lugaresDosNomes([nome('build', 300, 250)], { ocupados: [], ...tela });
  assert.deepEqual(livre.get('build'), { x: 270, y: 241 });
  // Uma placa de agente em cima do ponto: o nome sai de baixo dela, com folga, e a placa não é tocada.
  const placa = { x: 250, y: 236, larg: 120, alt: 40 }; const copia = { ...placa };
  const n = nome('entrada', 300, 250); const desviou = lugaresDosNomes([n], { ocupados: [placa], ...tela }).get('entrada');
  assert.ok(desviou, 'achou outro lugar'); assert.ok(!cruza(caixa(n, desviou), placa)); assert.deepEqual(placa, copia);
  const folga = (r, q) => Math.max(q.x - (r.x + r.larg), r.x - (q.x + q.larg), q.y - (r.y + r.alt), r.y - (q.y + q.alt));
  assert.ok(folga(caixa(n, desviou), placa) >= 3, 'não encosta na placa'); assert.ok(Math.hypot(desviou.x + 30 - 300, desviou.y + 9 - 250) < 90, 'continua perto da estação');
  // Encostado (sem cruzar) também não vale: era o caso da "Entrada" sob a placa do dev-1 na vista baixa.
  const rente = lugaresDosNomes([nome('entrada', 300, 250)], { ocupados: [{ x: 262, y: 260, larg: 120, alt: 40 }], ...tela }).get('entrada');
  assert.ok(rente.y + 18 <= 257 || rente.x >= 385 || rente.x + 60 <= 259);
  // Sem lugar nenhum (placas por toda a volta): o nome some.
  assert.equal(lugaresDosNomes([nome('docs', 300, 250)], { ocupados: [{ x: 100, y: 150, larg: 400, alt: 200 }], ...tela }).get('docs'), null);
  // Fio da placa e corpo de agente contam como ocupados (qualquer retângulo da lista).
  const fio = { x: 298, y: 200, larg: 4, alt: 100 }; const comFio = lugaresDosNomes([n], { ocupados: [fio], ...tela }).get('entrada'); assert.ok(comFio && !cruza(caixa(n, comFio), fio));
  // Dois nomes no mesmo ponto não se sobrepõem; fora da tela, some.
  const a = nome('revisao', 300, 250); const b = nome('integracao', 310, 252, 80); const dois = lugaresDosNomes([a, b], { ocupados: [], ...tela });
  assert.ok(dois.get('revisao') && dois.get('integracao') && !cruza(caixa(a, dois.get('revisao')), caixa(b, dois.get('integracao'))));
  assert.equal(lugaresDosNomes([nome('entrega', -200, 250)], { ocupados: [], ...tela }).get('entrega'), null);
  // Muitos nomes juntos (vista baixa, estações em fila): nenhum par se cruza e nenhum cruza placa.
  const fila = ['a', 'b', 'c', 'd', 'e', 'f'].map((id, i) => nome(id, 280 + i * 14, 240 + i * 5)); const placas = [{ x: 200, y: 180, larg: 150, alt: 40 }, { x: 330, y: 270, larg: 60, alt: 22 }];
  const r = lugaresDosNomes(fila, { ocupados: placas, ...tela }); const postos = fila.filter((f) => r.get(f.id)).map((f) => caixa(f, r.get(f.id)));
  assert.ok(postos.length >= 2); for (let i = 0; i < postos.length; i++) { assert.ok(!placas.some((q) => cruza(postos[i], q))); for (let j = 0; j < i; j++) assert.ok(!cruza(postos[i], postos[j])); }
});

test('F4: o menu de contexto fica barrado na janela durante o giro e por 300 ms depois de soltar, mesmo fora do canvas', async () => {
  const { criarBarreiraDoMenu } = await import('../plugin/estudio/public/fabrica/orbita.js');
  const ouvintes = new Set(); const janela = { addEventListener: (tipo, fn, captura) => { assert.equal(tipo, 'contextmenu'); assert.equal(captura, true, 'na captura: antes de qualquer outro'); ouvintes.add(fn); }, removeEventListener: (tipo, fn) => ouvintes.delete(fn) };
  let agora = 0; const fila = new Map(); let seq = 0;
  const em = (fn, ms) => { fila.set(++seq, { fn, quando: agora + ms }); return seq; }; const cancelar = (id) => fila.delete(id);
  const passar = (ms) => { agora += ms; for (const [id, x] of [...fila]) if (x.quando <= agora) { fila.delete(id); x.fn(); } };
  const menu = () => { const e = { barrado: false, preventDefault() { this.barrado = true; } }; for (const fn of ouvintes) fn(e); return e.barrado; };
  const b = criarBarreiraDoMenu(janela, { em, cancelar });
  assert.equal(menu(), false, 'sem giro, o menu do navegador é do dono');
  b.ligar(); assert.equal(menu(), true, 'durante o giro'); assert.equal(ouvintes.size, 1);
  b.soltar(); assert.equal(menu(), true, 'o menu sai no soltar: ainda barrado'); passar(290); assert.equal(menu(), true);
  passar(20); assert.equal(menu(), false, 'depois de 300 ms, volta ao normal'); assert.equal(ouvintes.size, 0);
  // Outro giro antes de vencer o prazo: segue barrado e não empilha ouvintes.
  b.ligar(); b.soltar(); passar(200); b.ligar(); passar(200); assert.equal(menu(), true); assert.equal(ouvintes.size, 1); b.soltar(); passar(301); assert.equal(menu(), false);
  // Fechar a fábrica no meio do giro não deixa nada preso na janela.
  b.ligar(); b.destruir(); assert.equal(ouvintes.size, 0); assert.equal(fila.size, 0);
  // O palco usa a barreira na janela, no começo e no fim do giro com o botão direito.
  const palco = readFileSync(new URL('../plugin/estudio/public/fabrica/palco.js', import.meta.url), 'utf8');
  assert.match(palco, /criarBarreiraDoMenu\(window\)/); assert.match(palco, /menu\.ligar\(\)/); assert.match(palco, /menu\.soltar\(\)/); assert.match(palco, /menu\.destruir\(\)/);
});

test('F6: a torção a dois dedos gira em torno do ponto entre os dedos, não do centro da tela', async () => {
  const { pivotar } = await import('../plugin/estudio/public/fabrica/orbita.js');
  const larg = 390; const alt = 700;
  /** Ponto do piso sob um pixel da tela, na vista dada (o inverso de `projetar` para y = 0). */
  const noPiso = (v, px) => { const { direita, frente } = vetores(v.az, v.el); const k = v.alt / alt; const u = (px.x - larg / 2) * k; const w = (alt / 2 - px.y) * k / Math.sin(v.el); return [v.x + direita[0] * u + frente[0] * w, 0, v.z + direita[2] * u + frente[2] * w]; };
  for (const vista of [{ x: 2, z: -3, alt: 18, az: AZ_PADRAO, el: EL_PADRAO }, { x: -9, z: 4, alt: 30, az: 2.9, el: EL_MIN }, { x: 0, z: 0, alt: 12, az: -1.3, el: EL_MAX }]) {
    for (const em of [{ x: 300, y: 180 }, { x: 60, y: 600 }, { x: larg / 2, y: alt / 2 }]) for (const d of [0.05, -0.4, 1.2]) {
      const debaixo = noPiso(vista, em); const nova = pivotar(vista, d, em, larg, alt);
      assert.ok(perto(nova.az, vista.az + d, 1e-12) && nova.el === vista.el && nova.alt === vista.alt, 'só gira e desloca');
      const depois = projetar(debaixo, nova, larg, alt);
      assert.ok(perto(depois.x, em.x, 1e-6) && perto(depois.y, em.y, 1e-6), `o piso sob os dedos ficou sob os dedos (${depois.x.toFixed(2)}, ${depois.y.toFixed(2)})`);
      // Sem a compensação (girar em torno do alvo), um ponto fora do centro escorrega.
      if (em.x !== larg / 2) { const cru = projetar(debaixo, { ...vista, az: vista.az + d }, larg, alt); assert.ok(Math.hypot(cru.x - em.x, cru.y - em.y) > 1); }
    }
    // No centro da tela, é o giro de sempre: o alvo não sai do lugar.
    const c = pivotar(vista, 0.7, { x: larg / 2, y: alt / 2 }, larg, alt); assert.ok(perto(c.x, vista.x, 1e-9) && perto(c.z, vista.z, 1e-9));
  }
  const palco = readFileSync(new URL('../plugin/estudio/public/fabrica/palco.js', import.meta.url), 'utf8');
  assert.match(palco, /pivotar\(vista, d, m, larg, alt\)/, 'o palco gira em torno do meio dos dedos');
});

test('placa dos freios: de perto para de crescer na tela (como as placas dos agentes) e segue presa ao poste', async () => {
  const { escalaDaPlaca } = await import('../plugin/estudio/public/fabrica/orbita.js');
  // De longe, tamanho do mundo; de perto, a largura na tela fica no teto.
  assert.equal(escalaDaPlaca(10, 2.4), 1); assert.equal(escalaDaPlaca(60, 2.4), 1, 'até o teto, cresce com o zoom');
  for (const px of [100, 160, 270]) { const s = escalaDaPlaca(px, 2.4); assert.ok(s < 1 && perto(s * 2.4 * px, 180, 1e-9), `${px} px por unidade: ${(s * 2.4 * px).toFixed(0)} px de largura`); }
  assert.ok(escalaDaPlaca(0, 2.4) === 1 && escalaDaPlaca(NaN, 2.4) === 1, 'sem medida, não mexe');
  const { mundo, mov, cena, plano, THREE } = await mundoDeTeste();
  mundo.atualizar(cena({ freios: { titulo: 'Parado', sub: 'x', grave: true, luz: 'vermelho', protegidas: [] } }), mov.contagens);
  const placa = plano(2.4, 0.9); const base = () => { mundo.grupo.updateMatrixWorld(true); return new THREE.Box3().setFromObject(placa).min.y; };
  const longe = base(); assert.ok(perto(placa.scale.x, 1) && perto(longe, 1.6, 1e-6), 'pé da placa no topo do poste');
  mundo.zoom(160); assert.ok(perto(placa.scale.x, escalaDaPlaca(160, 2.4)) && perto(placa.scale.y, placa.scale.x)); assert.ok(perto(base(), 1.6, 1e-6), 'encolhe para o poste, sem sair dele');
  mundo.zoom(12); assert.ok(perto(placa.scale.x, 1) && perto(base(), 1.6, 1e-6));
  mundo.destruir();
  const palco = readFileSync(new URL('../plugin/estudio/public/fabrica/palco.js', import.meta.url), 'utf8');
  assert.match(palco, /mundo\.zoom\(alt \/ vista\.alt\)/, 'o palco avisa o zoom ao cenário');
});
