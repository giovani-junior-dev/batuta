// Palco da Fábrica 3D: renderizador, câmera (alvo no piso, zoom e órbita), luz, gestos e o laço sob demanda. Quem decide o que existe é a cena (cena.js);
// quem cuida de hover, clique, teclado e textos é a camada.
import * as THREE from '../vendor/three/three.module.js';
import { criarLaco } from './laco.js';
import { MUNDO, ZONAS, bancadas, criarMovimento, lugarDoAgente } from './movimento.js';
import { MONITOR_MESA, criarMundo, lerPaleta, monitorDaMesa } from './mundo.js';
import { ALTURA, criarEquipe } from './equipe.js';
import { anguloPadrao, centrar, criarBarreiraDoMenu, encaixar, giroMonitor, intermediario, limitarAngulo, normalizar, paredesOcultas, pivotar, rotulosNoPiso, telaDeFrente, vetores } from './orbita.js';

const ALT_MIN = 2.4; // zoom máximo: dá para ler o monitor de uma mesa e ver o rosto de quem trabalha
const VOO_MS = 520; const LER_PISO = 40; const PERDA_MS = 3000;
const GIRO_PX = 0.008; const INCLINA_PX = 0.006; // rad por pixel arrastado na órbita
const TORCE_DE = 0.12; // rad de torção a dois dedos antes de começar a girar (a pinça sempre torce um pouco)
const EM_PE = 0.85; // proporção abaixo da qual a tela é "em pé"
const VAZIA = { parada: true, estacoes: [], agentes: [], caixas: [], fila: { total: 0, mostradas: 0 }, conserto: [], placar: {} };
const RELOGIO = { agora: () => performance.now(), pedir: (f) => requestAnimationFrame(f), cancelar: (id) => cancelAnimationFrame(id) };

/** Testa o WebGL antes de criar o renderizador, que escreveria erro no console. */
function exigirWebGL() {
  let ctx = null;
  try { ctx = document.createElement('canvas').getContext('webgl2'); } catch { /* tratado abaixo */ }
  if (!ctx) throw Object.assign(new Error('sem WebGL'), { codigo: 'SEM_WEBGL' });
  ctx.getExtension('WEBGL_lose_context')?.loseContext();
}

/**
 * `angulo` é o ângulo que o dono deixou da última vez (`{ az, el }`, ou null para o padrão); `aoAngulo` avisa quando ele
 * muda de ângulo (null: voltou ao padrão).
 */
export function criarPalco(contenedor, { reduzido = false, aoQuadro = () => {}, aoPerder = () => {}, relogio = RELOGIO, angulo = null, aoAngulo = () => {} } = {}) {
  exigirWebGL();
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' }); } catch (e) { throw Object.assign(e, { codigo: 'SEM_WEBGL' }); }
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.shadowMap.autoUpdate = false;
  renderer.toneMapping = THREE.NeutralToneMapping;
  const canvas = renderer.domElement;
  Object.assign(canvas.style, { display: 'block', width: '100%', height: '100%', touchAction: 'none', cursor: 'grab' });
  contenedor.append(canvas);

  const cena3d = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 160);
  const ceu = new THREE.HemisphereLight(); const sol = new THREE.DirectionalLight(); const contra = new THREE.DirectionalLight();
  sol.position.set(-9, 22, 15); sol.target.position.set(0, 0, 0); sol.castShadow = true; contra.position.set(20, 9, 4);
  sol.shadow.mapSize.set(2048, 2048); sol.shadow.radius = 4; sol.shadow.bias = -0.0004; sol.shadow.normalBias = 0.03;
  Object.assign(sol.shadow.camera, { left: -23, right: 23, top: 17, bottom: -17, near: 2, far: 60 });
  cena3d.add(ceu, sol, sol.target, contra);

  const mov = criarMovimento({ reduzido });
  let nomesPiso = true;
  let paleta; let mundo; let equipe; let cena = null; let vivo = true;
  const lingua = () => window.I18N?.idioma || document.documentElement.lang?.slice(0, 2) || 'en';
  const novaTela = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });

  function luz() {
    // Quem espera o dono fica aceso; o resto do galpão escurece um pouco.
    const k = equipe.parada ? 0.5 : equipe.espera ? 0.68 : 1;
    ceu.color.set(paleta.claro ? '#ffffff' : '#c9d3ea'); ceu.groundColor.set(paleta.claro ? '#cdbfa8' : '#4a372b'); ceu.intensity = (paleta.claro ? 1.75 : 2.5) * k;
    sol.color.set('#ffe9c9'); sol.intensity = (paleta.claro ? 2 : 2.1) * k;
    contra.color.set('#b9c6ff'); contra.intensity = (paleta.claro ? 0.5 : 0.9) * k;
  }
  function construir() {
    const ler = getComputedStyle(contenedor); const sel = equipe?.selecionado;
    mundo?.destruir(); equipe?.destruir();
    if (mundo) cena3d.remove(mundo.grupo, equipe.grupo);
    paleta = lerPaleta(THREE, (n) => ler.getPropertyValue(n));
    mundo = criarMundo(THREE, { paleta, idioma: lingua(), novaTela }); nomesPiso = true;
    equipe = criarEquipe(THREE, { paleta, mov, reduzido, azimute: vista.az });
    cena3d.add(mundo.grupo, equipe.grupo);
    if (cena) { equipe.atualizar(cena, relogio.agora()); mundo.atualizar(cena, mov.contagens); equipe.selecionar(sel); } else mundo.atualizar(VAZIA, mov.contagens);
    luz(); ocultas = {}; orientar();
  }

  // ---- Câmera: alvo no chão, altura visível, azimute e elevação; o resto deriva daí.
  const olhar = new THREE.Vector3(); const direita = new THREE.Vector3(); const frente = new THREE.Vector3(); const cima = new THREE.Vector3();
  // `proprio`: o dono escolheu o ângulo (senão vale o padrão da orientação da tela). `mexeu`: ele mexeu no enquadre.
  const vista = { x: 0, z: 0, alt: 24, ...(angulo ? limitarAngulo(angulo) : anguloPadrao(false)) }; let proprio = !!angulo;
  let voo = null; let larg = 1; let alt = 1; let mexeu = false; let ocultas = {};
  /** Vetores da tela e tudo no cenário que depende do lado de onde se olha. */
  function orientar() {
    const v = vetores(vista.az, vista.el);
    olhar.fromArray(v.olhar); direita.fromArray(v.direita); frente.fromArray(v.frente); cima.fromArray(v.cima);
    equipe.virar(vista.az); mundo.virar(vista.az); mundo.zoom(alt / vista.alt);
    ocultas = paredesOcultas(vista.az, ocultas); mundo.paredes(ocultas);
  }
  /** Ângulo de agora, ou aquele para onde a câmera está indo. */
  const rumo = () => voo?.para || vista;
  function aplicar() {
    orientar();
    const a = vista.alt / 2; const l = a * larg / alt;
    Object.assign(camera, { left: -l, right: l, top: a, bottom: -a }); camera.updateProjectionMatrix();
    camera.position.set(vista.x, 0, vista.z).addScaledVector(olhar, 70); camera.lookAt(vista.x, 0, vista.z); camera.updateMatrixWorld();
  }
  /**
   * Vista do escritório inteiro (paredes, placa dos freios, a van) na proporção atual, no espaço que a camada deixa
   * livre (bordas) e com margem: é o "Enquadrar".
   */
  const CASCA = [];
  for (const x of [MUNDO.x0 - 0.4, MUNDO.x1 + 0.4]) for (const z of [MUNDO.z0 - 0.4, MUNDO.z1 + 0.4]) for (const y of [-0.6, x > 0 && z > 0 ? 0.8 : 3.6]) CASCA.push([x, y, z]);
  CASCA.push([22.9, 0, 6], [22.9, 0, 2.5], [22.9, 2.3, 4.3]);
  // Bordas da tela ocupadas pela camada (faixa da equipe, legenda, folha do celular), em px.
  let bordas = { topo: 64, base: 56, esq: 26, dir: 26 };
  const quadro = (ang, b = bordas) => ({ az: ang.az, el: ang.el, larg, alt, bordas: b });
  let todoDe = ''; let todoVista = null;
  /** O escritório inteiro no ângulo dado (por omissão, o de agora): refeito só quando o ângulo, a tela ou as bordas mudam. */
  function todo(ang = vista) {
    const chave = `${ang.az}|${ang.el}|${larg}|${alt}|${bordas.topo}|${bordas.base}|${bordas.esq}|${bordas.dir}`;
    if (chave !== todoDe) { const v = encaixar(CASCA, quadro(ang)); todoDe = chave; todoVista = { ...v, alt: v.alt * 1.06 }; }
    return todoVista;
  }
  // Altura do boneco em unidades de tela. Vista de cima ele encurta: o piso em 0,5 não deixa o zoom automático chegar perto demais.
  const altPx = (el) => ALTURA * Math.max(0.5, Math.cos(el));
  const altMaxima = (el) => altPx(el) * alt / (larg >= 740 ? 52 : larg >= 500 ? 46 : 40); // acima disso o boneco fica pequeno demais (com capacete, pés e largura ele ocupa 1,3 vez isso)
  const URGENCIA = ['esperando_voce', 'falhou', 'bloqueado', 'trabalhando', 'pensando', 'aguardando_revisao', 'entregou', 'ocioso'];
  /** Vista de todos os agentes (onde estão e aonde vão), com espaço para a placa. A cabine e a doca entram se o boneco seguir legível. */
  function calcularOcupado(ang = rumo()) {
    const V = (x, y, z) => [x, y, z]; const pontos = [];
    for (const a of cena?.agentes || []) for (const l of [mov.planta.lugares.get(lugarDoAgente(a)), mov.posicao(a.chave)]) if (l) pontos.push(V(l.x - 0.8, 0, l.z + 0.8), V(l.x + 0.8, 0, l.z - 0.8), V(l.x, ALTURA + 0.9, l.z));
    if (!pontos.length) return { ...todo(ang) };
    // A placa fica acima da cabeça e é mais larga que o corpo.
    const folga = larg < 500 ? { topo: 26, lado: 26 } : { topo: 40, lado: 40 };
    const q = quadro(ang, { topo: bordas.topo + folga.topo, base: bordas.base, esq: bordas.esq + folga.lado, dir: bordas.dir + folga.lado });
    let v = encaixar(pontos, q);
    const z = ZONAS.aprovacao;
    for (const extra of [[V(z.x0, 0.5, z.z1), V(z.x1, 0.5, z.z1), V(z.x1, 2.6, z.z0), V(z.x0, 2.6, z.z0)], [V(22.9, 0, 2.5), V(22.9, 0, 6), V(18, 0, 6.5)]]) {
      const c = encaixar([...pontos, ...extra], q);
      if (c.alt <= Math.max(v.alt * 1.12, altMaxima(ang.el))) { v = c; pontos.push(...extra); }
    }
    return v;
  }
  /** Reenquadra sem solavanco, se o dono não mexeu na câmera e a vista mudou de verdade. */
  function acompanhar() {
    if (mexeu || larg <= 1) return;
    const v = calcularOcupado(); const atual = voo?.para || vista;
    if (Math.abs(v.alt - atual.alt) < atual.alt * 0.03 && Math.hypot(v.x - atual.x, v.z - atual.z) < atual.alt * 0.03) return;
    voar(v, 900);
  }
  let caminhantes = ''; let conferidoEm = -Infinity;
  function conferirVista(agora) {
    const andando = (cena?.agentes || []).filter((a) => mov.posicao(a.chave)?.andando).map((a) => a.chave).join();
    if (andando !== caminhantes) { caminhantes = andando; acompanhar(); return; }
    if (!andando || agora - conferidoEm < 400) return;
    conferidoEm = agora;
    if ((cena.agentes || []).some((a) => { const r = palco.corpo(a.chave); return r && (r.x < 4 || r.x + r.larg > larg - 4 || r.y < 4 || r.y + r.alt > alt - 4); })) acompanhar();
  }
  const limitar = (v) => { Object.assign(v, limitarAngulo(v)); v.alt = Math.max(ALT_MIN, Math.min(todo(v).alt * 1.25, v.alt)); v.x = Math.max(MUNDO.x0 - 2, Math.min(MUNDO.x1 + 4, v.x)); v.z = Math.max(MUNDO.z0 - 3, Math.min(MUNDO.z1 + 3, v.z)); };
  /** Leva a câmera até `para` (o que faltar de ângulo fica como está). Com menos movimento, chega de uma vez. */
  function voar(destino, ms = VOO_MS) {
    const para = { az: rumo().az, el: rumo().el, ...destino };
    limitar(para);
    if (reduzido) { Object.assign(vista, para); voo = null; aplicar(); } else voo = { de: { ...vista }, para, ms, t0: relogio.agora() };
    laco.acordar();
  }
  let mexidoEm = -Infinity; // último gesto: a câmera ainda está em movimento
  const gesto = () => { voo = null; mexeu = true; limitar(vista); aplicar(); mexidoEm = relogio.agora(); laco.acordar(); };
  /** Gira e inclina em torno do alvo, na hora (arrastar). O enquadre automático segue valendo e se refaz ao soltar. */
  function orbitar(daz, del) { voo = null; proprio = true; vista.az += daz; vista.el += del; limitar(vista); aplicar(); mexidoEm = relogio.agora(); laco.acordar(); }
  /** Fim de um giro do dono: guarda o ângulo e, se ele não mexeu no enquadre, reenquadra para o lado novo. */
  function assentar() { aoAngulo(proprio ? { az: vista.az, el: vista.el } : null); if (!mexeu) acompanhar(); }

  const laco = criarLaco({
    relogio,
    passo(dt, agora) {
      if (voo) {
        const k = Math.min(1, (agora - voo.t0) / voo.ms); const s = 1 - (1 - k) ** 3;
        for (const n of ['x', 'z', 'alt']) vista[n] = voo.de[n] + (voo.para[n] - voo.de[n]) * s;
        Object.assign(vista, intermediario(voo.de, voo.para, s));
        if (k >= 1) { Object.assign(vista, voo.para); voo = null; }
        aplicar();
      }
      const parada = equipe.parada; equipe.passo(dt, agora); mundo.animar(dt, equipe.caixaNaEsteira, equipe.emJogo);
      if (parada !== equipe.parada) luz();
      conferirVista(agora);
      renderer.shadowMap.needsUpdate = true;
    },
    desenhar() { renderer.render(cena3d, camera); aoQuadro(); },
    ritmo: () => (voo || relogio.agora() - mexidoEm < 120 ? 'camera' : equipe.ativo || (!reduzido && mundo.emLaco) ? 'anima' : null),
  });

  // ---- Tamanho, visibilidade e contexto
  function medir() {
    const w = contenedor.clientWidth; const h = contenedor.clientHeight;
    laco.travar('fora', !w || !h || foraDaTela);
    if (!w || !h || (w === larg && h === alt)) return;
    larg = w; alt = h; renderer.setSize(w, h, false);
    // Em pé (celular), a câmera olha o escritório mais de ponta: ele é comprido e cabe melhor na altura. Só enquanto o dono não escolhe o ângulo.
    if (!proprio) { const p = anguloPadrao(w / h < EM_PE); if (p.az !== rumo().az || p.el !== rumo().el) { voo = null; Object.assign(vista, p); } }
    if (!mexeu) Object.assign(vista, calcularOcupado()); else limitar(vista);
    aplicar(); laco.acordar();
  }
  let foraDaTela = false; let perda = null;
  const obsTamanho = new ResizeObserver(medir); const obsTela = new IntersectionObserver((e) => { foraDaTela = !e[e.length - 1].isIntersecting; laco.travar('fora', foraDaTela || !contenedor.clientWidth); });
  const aoOcultar = () => laco.travar('aba', document.hidden);
  const aoIdioma = () => { mundo.idioma(lingua()); laco.acordar(); };
  const aoCair = (e) => { e.preventDefault(); laco.travar('contexto', true); clearTimeout(perda); perda = setTimeout(() => { perda = null; aoPerder(); }, PERDA_MS); };
  const aoVoltar = () => { clearTimeout(perda); perda = null; laco.travar('contexto', false); laco.acordar(); };

  // ---- Gestos: arrastar (anda), botão direito ou Alt+arrastar (gira e inclina), rolar, pinçar, torcer a dois dedos (gira) e duplo clique no piso
  const dedos = new Map(); let ultimoDedos = null; let arrastou = false;
  let giro = null; // arrasto de órbita com o mouse: { id, x, y }
  const menu = criarBarreiraDoMenu(window); // o botão direito gira: o menu do navegador não abre, nem se soltar fora do canvas
  let torcido = 0; let torcendo = false;
  const naTela = (e) => { const r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  function deslocar(dx, dy) { const u = vista.alt / alt; const s = Math.sin(vista.el); vista.x -= direita.x * dx * u - frente.x * dy * u / s; vista.z -= direita.z * dx * u - frente.z * dy * u / s; }
  function aproximar(fator, em) {
    const antes = vista.alt; vista.alt = Math.max(ALT_MIN, Math.min(todo().alt * 1.25, vista.alt * fator));
    // Mantém sob o ponteiro o mesmo ponto do piso.
    const k = vista.alt / antes; const u = antes / alt; const dx = (em.x - larg / 2) * u * (1 - k); const dy = (em.y - alt / 2) * u * (1 - k) / Math.sin(vista.el);
    vista.x += direita.x * dx - frente.x * dy; vista.z += direita.z * dx - frente.z * dy;
  }
  const media = () => { const l = [...dedos.values()]; return { x: l.reduce((s, d) => s + d.x, 0) / l.length, y: l.reduce((s, d) => s + d.y, 0) / l.length, abre: l.length > 1 ? Math.hypot(l[0].x - l[1].x, l[0].y - l[1].y) : 0, torce: l.length > 1 ? Math.atan2(l[1].y - l[0].y, l[1].x - l[0].x) : 0 }; };
  const eventos = {
    pointerdown(e) {
      // Órbita com o mouse: botão direito, ou Alt + botão esquerdo (trackpad). O arrastar simples continua andando.
      if (e.pointerType === 'mouse' && (e.button === 2 || (e.button === 0 && e.altKey)) && !giro && !dedos.size) { giro = { id: e.pointerId, x: e.clientX, y: e.clientY }; if (e.button === 2) menu.ligar(); canvas.setPointerCapture(e.pointerId); canvas.style.cursor = 'move'; return; }
      if (e.button > 0 || giro) return;
      dedos.set(e.pointerId, naTela(e)); ultimoDedos = media(); arrastou = false; torcido = 0; torcendo = false;
    },
    pointermove(e) {
      if (giro?.id === e.pointerId) { const dx = e.clientX - giro.x; const dy = e.clientY - giro.y; giro.x = e.clientX; giro.y = e.clientY; if (dx || dy) orbitar(-dx * GIRO_PX, dy * INCLINA_PX); return; }
      if (!dedos.has(e.pointerId)) return;
      const ini = dedos.get(e.pointerId); const p = naTela(e);
      // Tremor de clique não arrasta (e não captura o ponteiro, para a camada receber o clique).
      if (!arrastou) { if (dedos.size < 2 && Math.hypot(p.x - ini.x, p.y - ini.y) < 5) return; arrastou = true; canvas.setPointerCapture(e.pointerId); canvas.style.cursor = 'grabbing'; }
      dedos.set(e.pointerId, p);
      const m = media(); deslocar(m.x - ultimoDedos.x, m.y - ultimoDedos.y);
      if (m.abre && ultimoDedos.abre) {
        aproximar(ultimoDedos.abre / m.abre, m);
        // Torção: os dois dedos giram a cena junto com eles, depois de uma folga (a pinça nunca é reta).
        const d = normalizar(m.torce - ultimoDedos.torce);
        // O giro é em torno do ponto do piso entre os dedos, que fica sob eles.
        if (torcendo) { Object.assign(vista, pivotar(vista, d, m, larg, alt)); proprio = true; } else { torcido += d; torcendo = Math.abs(torcido) > TORCE_DE; }
      }
      ultimoDedos = m; gesto();
    },
    pointerup: soltar, pointercancel: soltar, pointerleave(e) { if (!arrastou && !giro) soltar(e); },
    contextmenu(e) { e.preventDefault(); }, // o botão direito gira
    wheel(e) { e.preventDefault(); aproximar(Math.exp(Math.max(-60, Math.min(60, e.deltaY * (e.deltaMode ? 16 : 1))) * (e.ctrlKey ? 0.009 : 0.0032)), naTela(e)); gesto(); },
    dblclick(e) { const p = naTela(e); if (!palco.alvo(p.x, p.y)) palco.enquadrar(true); },
  };
  function soltar(e) {
    if (giro?.id === e.pointerId) { giro = null; menu.soltar(); canvas.style.cursor = 'grab'; assentar(); return; }
    if (!dedos.delete(e.pointerId)) return;
    ultimoDedos = dedos.size ? media() : null; torcido = 0;
    if (!dedos.size) { canvas.style.cursor = 'grab'; if (torcendo) { torcendo = false; aoAngulo({ az: vista.az, el: vista.el }); } }
  }

  const v3 = new THREE.Vector3();
  const px = (v) => { v3.copy(v).project(camera); return { x: (v3.x + 1) / 2 * larg, y: (1 - v3.y) / 2 * alt }; };
  let ocupacao = '';
  const palco = {
    canvas,
    atualizar(nova) {
      if (!vivo) return;
      const primeira = !cena; const antes = `${equipe.parada}${equipe.espera}`; cena = nova || VAZIA;
      equipe.atualizar(cena, relogio.agora()); mundo.atualizar(cena, mov.contagens);
      if (antes !== `${equipe.parada}${equipe.espera}`) luz();
      // Enquanto o dono não mexe na câmera, ela acompanha as estações ocupadas e quem precisa de atenção.
      const o = cena.agentes.map((a) => `${a.chave}${lugarDoAgente(a)}`).join();
      if (o !== ocupacao && !mexeu && larg > 1) { if (primeira) { Object.assign(vista, calcularOcupado()); aplicar(); } else acompanhar(); }
      ocupacao = o;
      laco.acordar();
    },
    projetar(chave) {
      const p = equipe.pontos(chave);
      if (!p) return null;
      const t = px(p.topo);
      return { ...t, visivel: t.x >= 0 && t.x <= larg && t.y >= 0 && t.y <= alt };
    },
    /** Boneco sob o ponto: distância até o eixo pé–cabeça na tela; no empate, o mais perto da câmera. Alvo mínimo de 22 px. */
    alvo(x, y) {
      let melhor = null; let menor = Infinity;
      for (const chave of equipe.chaves()) {
        const p = equipe.pontos(chave);
        if (!p) continue;
        const a = px(p.pe); const b = px(v3.copy(p.pe).setY(p.pe.y + ALTURA)); const raio = Math.max(22, 0.42 * alt / vista.alt);
        const k = Math.max(0, Math.min(1, ((x - a.x) * (b.x - a.x) + (y - a.y) * (b.y - a.y)) / ((b.x - a.x) ** 2 + (b.y - a.y) ** 2 || 1)));
        const d = Math.hypot(x - a.x - (b.x - a.x) * k, y - a.y - (b.y - a.y) * k);
        if (d > raio) continue;
        const nota = d - p.pe.dot(olhar) * 2;
        if (nota < menor) { menor = nota; melhor = chave; }
      }
      return melhor;
    },
    selecionar(chave) { equipe.selecionar(chave); laco.acordar(); },
    focar(chave) { const p = equipe.pontos(chave); if (!p) return; mexeu = true; voar(centrar(p.pe.x + frente.x * 0.6, p.pe.z + frente.z * 0.6, Math.min(vista.alt, larg < 500 ? 15 : 12), quadro(rumo()))); },
    /** Áreas ocupadas; com `tudo`, o escritório inteiro com margem (o botão Enquadrar). */
    enquadrar(tudo = false) { mexeu = tudo; voar(tudo ? { ...todo(rumo()) } : calcularOcupado()); },
    /**
     * Gira em torno do escritório (`daz`, rad: positivo leva a câmera para a direita) e inclina (`del`, rad: positivo
     * olha mais de cima), com animação. O que estava enquadrado segue enquadrado no ângulo novo.
     */
    girar(daz, del = 0) {
      const ang = limitarAngulo({ az: rumo().az + daz, el: rumo().el + del }); const base = rumo();
      proprio = true; voar(mexeu ? { x: base.x, z: base.z, alt: base.alt, ...ang } : { ...calcularOcupado(ang), ...ang }); aoAngulo(ang);
    },
    /** Volta ao ângulo padrão da tela (deitada ou em pé) e ao enquadre automático. */
    padrao() { const ang = anguloPadrao(larg / alt < EM_PE); proprio = false; mexeu = false; voar({ ...calcularOcupado(ang), ...ang }); aoAngulo(null); },
    /** Ângulo da câmera agora (`{ az, el }`, rad). */
    get angulo() { return { az: vista.az, el: vista.el }; },
    /** Anda com a câmera, em px (o teclado faz o mesmo que arrastar). */
    mover(dx, dy) { deslocar(dx, dy); gesto(); },
    /** Bordas da tela que a camada ocupa (px): a câmera centra no que sobra. */
    margens(m) { if (Object.keys(m).every((n) => m[n] === bordas[n])) return; bordas = { ...bordas, ...m }; acompanhar(); },
    /** Retângulo do boneco na tela (px). */
    corpo(chave) { const p = equipe.pontos(chave); if (!p) return null; const a = px(p.pe); const b = px(v3.copy(p.pe).setY(p.pe.y + ALTURA)); const m = 0.42 * alt / vista.alt; return { x: a.x - m, y: b.y - m * 0.3, larg: m * 2, alt: a.y - b.y + m * 0.7 }; },
    /** Retângulos (px) das telas dos monitores das mesas ocupadas, quando grandes o bastante para ler: placa não vai em cima. */
    telas() {
      // De costas para a câmera não há log para proteger: aparece só a carcaça.
      if (!telaDeFrente(vista.az)) return [];
      const M = MONITOR_MESA; const g = giroMonitor(vista.az); const eixo = { x: Math.cos(g), z: -Math.sin(g) }; const out = [];
      for (const b of bancadas(mov.contagens.build || 0)) {
        const cs = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, w]) => { const c = monitorDaMesa(b); return px(v3.set(c.x + eixo.x * u * M.larg / 2 * c.escala, c.y + w * M.alt / 2 * c.escala, c.z + eixo.z * u * M.larg / 2 * c.escala)); });
        const x0 = Math.min(...cs.map((c) => c.x)); const x1 = Math.max(...cs.map((c) => c.x)); const y0 = Math.min(...cs.map((c) => c.y)); const y1 = Math.max(...cs.map((c) => c.y));
        if (x1 - x0 >= 60 && x1 > 0 && x0 < larg && y1 > 0 && y0 < alt) out.push({ x: x0, y: y0, larg: x1 - x0, alt: y1 - y0 });
      }
      return out;
    },
    /** Altura do boneco na tela (px). */
    get tamanho() { return altPx(vista.el) * alt / vista.alt; },
    /** Onde escrever o nome de cada estação na tela, ou [] quando o do piso já dá para ler. */
    estacoes() { const longe = alt / vista.alt < LER_PISO || !rotulosNoPiso(vista.az); if (longe === nomesPiso) { nomesPiso = !longe; mundo.nomes(nomesPiso); laco.acordar(); } return longe ? Object.entries(ZONAS).map(([id, z]) => ({ id, ...px(v3.set((z.x0 + z.x1) / 2, 0, z.z1 - 0.35)) })) : []; },
    tema() { if (vivo) { construir(); laco.acordar(); } },
    pausar(sim) { laco.travar('manual', !!sim); },
    /** Quantos ainda andam até a porta para ir embora. */
    get saindo() { return equipe.saindo; },
    /** Quadros desenhados até agora (medição). */
    get quadros() { return laco.quadros; },
    destruir() {
      if (!vivo) return;
      vivo = false; laco.destruir(); clearTimeout(perda); menu.destruir();
      obsTamanho.disconnect(); obsTela.disconnect();
      document.removeEventListener('visibilitychange', aoOcultar); window.removeEventListener('idioma', aoIdioma);
      canvas.removeEventListener('webglcontextlost', aoCair); canvas.removeEventListener('webglcontextrestored', aoVoltar);
      for (const [n, f] of Object.entries(eventos)) canvas.removeEventListener(n, f);
      mundo.destruir(); equipe.destruir(); cena3d.clear(); sol.shadow.dispose(); sol.dispose();
      renderer.dispose(); renderer.forceContextLoss(); canvas.remove();
    },
  };

  construir();
  for (const [n, f] of Object.entries(eventos)) canvas.addEventListener(n, f, n === 'wheel' ? { passive: false } : undefined);
  canvas.addEventListener('webglcontextlost', aoCair); canvas.addEventListener('webglcontextrestored', aoVoltar);
  document.addEventListener('visibilitychange', aoOcultar); window.addEventListener('idioma', aoIdioma);
  obsTamanho.observe(contenedor); obsTela.observe(contenedor);
  aoOcultar(); medir(); laco.acordar();
  // A fonte da página pode chegar depois da primeira pintura dos nomes.
  document.fonts?.ready?.then(() => { if (vivo) aoIdioma(); });
  return palco;
}
