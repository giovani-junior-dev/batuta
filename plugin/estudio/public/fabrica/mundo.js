// O escritório: piso, paredes, as 9 áreas e o que se acende nelas. Tudo geometria própria, fundida em poucas malhas com cor
// por vértice. Recebe o three por parâmetro (o teste usa o do node) e as telas 2D por `novaTela`. As telas com dado real
// (monitor de cada mesa, trilha, fila e freios) são pintadas por telas.js e só repintam quando o conteúdo muda.
import { CABINE, DOCA, ESTEIRA, JOGOS, MESA_REVISAO, MUNDO, PALETE, PLACA_FREIO, ZONAS, bancadas } from './movimento.js';
import { AZ_PADRAO, escalaDaPlaca, giroMonitor } from './orbita.js';
import { FONTE, MONITOR, assinaturaMonitor, pintarFila, pintarFreios, pintarMonitor, pintarPlacar, pintarTrilha } from './telas.js';

/** Nomes pintados no piso, por idioma. */
export const NOMES_PISO = {
  en: { entrada: 'Reception', build: 'Dev desks', integracao: 'Integration', revisao: 'Review room', e2e: 'Test lab', docs: 'Docs', aprovacao: 'Orchestrator', entrega: 'Delivery', conserto: 'Support', jogos: 'Game room' },
  pt: { entrada: 'Recepção', build: 'Mesas dos devs', integracao: 'Integração', revisao: 'Sala de revisão', e2e: 'Testes', docs: 'Docs', aprovacao: 'Orquestrador', entrega: 'Entrega', conserto: 'Suporte', jogos: 'Sala de jogos' },
  es: { entrada: 'Recepción', build: 'Mesas de devs', integracao: 'Integración', revisao: 'Sala de revisión', e2e: 'Pruebas', docs: 'Docs', aprovacao: 'Orquestador', entrega: 'Entrega', conserto: 'Soporte', jogos: 'Sala de juegos' },
};

/** Paleta a partir das variáveis de cor do Estúdio, nos temas claro e escuro: escritório em cinza, madeira e um azul petróleo. */
export function lerPaleta(THREE, ler) {
  const v = (nome, reserva) => { try { const t = String(ler(nome) || '').trim(); return new THREE.Color(/^(#|rgb|hsl)/.test(t) ? t : reserva); } catch { return new THREE.Color(reserva); } };
  const fundo = v('--fundo', '#0d1117');
  const claro = fundo.r * 0.21 + fundo.g * 0.72 + fundo.b * 0.07 > 0.35;
  const mistura = (a, b, k) => new THREE.Color(a).lerp(new THREE.Color(b), k);
  return {
    claro, fundo,
    claude: v('--claude', '#d97757'), agy: v('--agy', '#3186ff'), agyClaro: v('--agy-claro', '#749bff'), verde: v('--verde', '#3fb950'),
    vermelho: v('--vermelho', '#f85149'), laranja: v('--laranja', '#f5a524'), espera: v('--espera', '#e0b252'), destaque: v('--destaque', '#7fb0ff'), texto: v('--texto', '#e6eaf0'), mut: v('--mut', '#8b96a5'),
    opencode: new THREE.Color(claro ? '#4b4848' : '#dcd6cf'), codex: new THREE.Color(claro ? '#0b7a5e' : '#3fbf9d'), hub: new THREE.Color('#8f98a6'),
    acento: new THREE.Color(claro ? '#2f6a80' : '#3a7891'), aluminio: new THREE.Color(claro ? '#b9c0c9' : '#8d96a1'), creme: new THREE.Color('#f3ece0'), tinta: new THREE.Color('#1b1d22'),
    piso: claro ? mistura(fundo, '#cfd4da', 0.7) : mistura(fundo, '#3b434e', 0.6), zona: claro ? mistura(fundo, '#e9edf1', 0.85) : mistura(fundo, '#525c69', 0.5),
    carpete: claro ? new THREE.Color('#aab6c2') : mistura(fundo, '#46586a', 0.7),
    laje: claro ? new THREE.Color('#9aa3ad') : mistura(fundo, '#3a4049', 0.75),
    parede: claro ? new THREE.Color('#eef0f2') : mistura(fundo, '#5d6672', 0.6), rodape: claro ? new THREE.Color('#c3c9d0') : new THREE.Color('#3b424c'),
    madeira: claro ? new THREE.Color('#d2b48c') : new THREE.Color('#a58561'), madeiraEscura: claro ? new THREE.Color('#8f7356') : new THREE.Color('#5e4a38'),
    metal: claro ? new THREE.Color('#7d8694') : new THREE.Color('#59626f'), escuro: new THREE.Color('#22262d'), papel: new THREE.Color('#f7f6f2'),
    vidro: new THREE.Color(claro ? '#cfe6f2' : '#8fb8d0'), planta: new THREE.Color('#4f8a5b'),
  };
}
const css = (c) => `#${c.getHexString()}`;

/** Junta peças de geometria, cada uma com sua cor, em uma malha só. */
export function criarMontador(THREE) {
  const pos = []; const nor = []; const cor = []; const ind = [];
  const M = new THREE.Matrix4(); const E = new THREE.Euler(); const Q = new THREE.Quaternion(); const P = new THREE.Vector3(); const S = new THREE.Vector3(1, 1, 1); const v = new THREE.Vector3();
  const por = (g, c, o = {}) => {
    M.compose(P.set(o.x || 0, o.y || 0, o.z || 0), Q.setFromEuler(E.set(o.rx || 0, o.ry || 0, o.rz || 0, 'YXZ')), S.set(o.sx || o.s || 1, o.sy || o.s || 1, o.sz || o.s || 1));
    if (o.pai) M.premultiply(o.pai);
    const N = new THREE.Matrix3().getNormalMatrix(M); const base = pos.length / 3; const p = g.attributes.position; const n = g.attributes.normal;
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(M); pos.push(v.x, v.y, v.z);
      v.fromBufferAttribute(n, i).applyMatrix3(N).normalize(); nor.push(v.x, v.y, v.z);
      cor.push(c.r, c.g, c.b);
    }
    if (g.index) for (let i = 0; i < g.index.count; i++) ind.push(g.index.getX(i) + base); else for (let i = 0; i < p.count; i++) ind.push(base + i);
    g.dispose();
    return m;
  };
  /** Caixa de cantos arredondados: três faixas por face, a do meio plana e as das pontas viradas para a quina. */
  const caixaRedonda = (w, h, d, r) => {
    const g = new THREE.BoxGeometry(w, h, d, 3, 3, 3); const p = g.attributes.position; const n = g.attributes.normal;
    const eixo = (val, meia) => (Math.abs(val) > meia * 0.9 ? Math.sign(val) * meia : Math.sign(val) * (meia - r));
    for (let i = 0; i < p.count; i++) {
      v.set(eixo(p.getX(i), w / 2), eixo(p.getY(i), h / 2), eixo(p.getZ(i), d / 2));
      const c = new THREE.Vector3(Math.max(-w / 2 + r, Math.min(w / 2 - r, v.x)), Math.max(-h / 2 + r, Math.min(h / 2 - r, v.y)), Math.max(-d / 2 + r, Math.min(d / 2 - r, v.z)));
      const dir = v.clone().sub(c).normalize();
      p.setXYZ(i, c.x + dir.x * r, c.y + dir.y * r, c.z + dir.z * r); n.setXYZ(i, dir.x, dir.y, dir.z);
    }
    return g;
  };
  const m = {
    por,
    caixa: (w, h, d, c, o = {}) => por(o.r === 0 ? new THREE.BoxGeometry(w, h, d) : caixaRedonda(w, h, d, Math.min(o.r || 0.03, w / 2.2, h / 2.2, d / 2.2)), c, o),
    cil: (r1, r2, h, c, o = {}) => por(new THREE.CylinderGeometry(r1, r2, h, o.lados || 16, 1, !!o.aberto), c, o),
    bola: (r, c, o = {}) => por(new THREE.SphereGeometry(r, o.lados || 18, o.aneis || 12, 0, Math.PI * 2, 0, o.ate || Math.PI), c, o),
    anel: (r, t, c, o = {}) => por(new THREE.TorusGeometry(r, t, 8, o.lados || 28, o.arco || Math.PI * 2), c, o),
    capsula: (r, h, c, o = {}) => por(new THREE.CapsuleGeometry(r, h, 5, 12), c, o),
    torno: (pontos, c, o = {}) => por(new THREE.LatheGeometry(pontos.map(([x, y]) => new THREE.Vector2(x, y)), o.lados || 24), c, o),
    /** Tubo entre dois pontos. */
    barra: (a, b, r, c) => {
      const A = new THREE.Vector3(...a); const B = new THREE.Vector3(...b); const dir = B.clone().sub(A);
      const pai = new THREE.Matrix4().compose(A.clone().add(B).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize()), new THREE.Vector3(1, 1, 1));
      return por(new THREE.CylinderGeometry(r, r, dir.length(), 8), c, { pai });
    },
    get vazio() { return !pos.length; },
    montar() {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(cor, 3));
      g.setIndex(ind);
      return g;
    },
  };
  return m;
}

function redondo(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }

const PX = 56; // pixels por unidade na textura do piso
const TELA = { larg: 1.36, alt: 0.85 }; // tela do monitor da mesa, em unidades do mundo (proporção do canvas)
/** Tela do monitor na mesa (centro, no espaço da mesa; o giro vem da câmera, em orbita.js): a camada evita pôr placa em cima dela. */
/** Altura do tampo do assento da cadeira dos devs, no mundo: é onde a bacia de quem senta apoia (equipe.js). */
export const ASSENTO = 0.54;
/** Lugar da cadeira no espaço da mesa (o mesmo do assento do dev, em movimento.js). */
const CADEIRA = { x: -0.3, z: 0.95 };
export const MONITOR_MESA = { x: 0.3, y: 1.46, z: -0.26, ...TELA };
/** Altura do tampo da mesa dos devs, no mundo. Não muda com o aperto das baias: quem digita tem sempre o mesmo tamanho. */
export const TAMPO = 0.89;
/**
 * Monitor de uma baia no mundo: centro e escala. Quando as baias encolhem (muitos devs), a mesa encolhe só na largura e
 * na profundidade; o monitor encolhe inteiro, para caber nela, e continua de pé sobre o tampo.
 */
export function monitorDaMesa(b) {
  const base = TAMPO + 0.01; // pé do monitor, logo acima do tampo
  return { x: b.x + MONITOR_MESA.x * b.escala, y: base + (MONITOR_MESA.y - base) * b.escala, z: b.z + MONITOR_MESA.z * b.escala, escala: b.escala };
}
function pintarPiso(ctx, p) {
  const L = MUNDO.x1 - MUNDO.x0; const A = MUNDO.z1 - MUNDO.z0;
  const X = (x) => (x - MUNDO.x0) * PX; const Z = (z) => (z - MUNDO.z0) * PX;
  ctx.fillStyle = css(p.piso); ctx.fillRect(0, 0, L * PX, A * PX);
  // Placas de piso grandes, com rejunte discreto.
  ctx.strokeStyle = p.claro ? 'rgba(0,0,0,.06)' : 'rgba(255,255,255,.04)'; ctx.lineWidth = 2;
  for (let x = 0; x < L * PX; x += PX * 1.6) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, A * PX); ctx.stroke(); }
  for (let z = 0; z < A * PX; z += PX * 1.6) { ctx.beginPath(); ctx.moveTo(0, z); ctx.lineTo(L * PX, z); ctx.stroke(); }
  // Faixa de circulação: duas linhas finas no corredor.
  ctx.strokeStyle = css(p.acento); ctx.globalAlpha = p.claro ? 0.5 : 0.45; ctx.lineWidth = 3;
  for (const z of [0.15, 1.05]) { ctx.beginPath(); ctx.moveTo(X(-17.2), Z(z)); ctx.lineTo(X(12.9), Z(z)); ctx.stroke(); }
  ctx.globalAlpha = 1;
  // Áreas: carpete com borda, e faixa de cuidado no suporte.
  for (const [id, z] of Object.entries(ZONAS)) {
    redondo(ctx, X(z.x0), Z(z.z0), (z.x1 - z.x0) * PX, (z.z1 - z.z0) * PX, 10);
    ctx.fillStyle = css(id === 'build' || id === 'revisao' || id === 'docs' || id === 'jogos' ? p.carpete : p.zona); ctx.fill();
    ctx.strokeStyle = p.claro ? 'rgba(30,50,70,.22)' : 'rgba(200,225,255,.1)'; ctx.lineWidth = 2; ctx.stroke();
    ctx.save(); ctx.clip();
    // Trama do carpete.
    if (id === 'build' || id === 'revisao' || id === 'docs') { ctx.fillStyle = p.claro ? 'rgba(255,255,255,.08)' : 'rgba(0,0,0,.08)'; for (let y = Z(z.z0); y < Z(z.z1); y += 8) ctx.fillRect(X(z.x0), y, (z.x1 - z.x0) * PX, 3); }
    if (id === 'conserto') {
      ctx.fillStyle = css(p.laranja); ctx.globalAlpha = 0.85; ctx.fillRect(X(z.x0), Z(z.z0), (z.x1 - z.x0) * PX, 10);
      ctx.fillStyle = css(p.tinta); for (let x = X(z.x0) - 20; x < X(z.x1); x += 30) { ctx.beginPath(); ctx.moveTo(x, Z(z.z0) + 10); ctx.lineTo(x + 10, Z(z.z0)); ctx.lineTo(x + 24, Z(z.z0)); ctx.lineTo(x + 14, Z(z.z0) + 10); ctx.fill(); }
    } else if (id !== 'aprovacao') { ctx.fillStyle = css(p.acento); ctx.globalAlpha = 0.7; ctx.fillRect(X(z.x0), Z(z.z1) - 5, (z.x1 - z.x0) * PX, 5); }
    ctx.restore(); ctx.globalAlpha = 1;
  }
}

function pintarApp(ctx, w, h, p) {
  ctx.fillStyle = '#f4f6f8'; ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = css(p.acento); ctx.fillRect(0, 0, w, 34); ['#f5a524', '#f3ece0', '#3fb950'].forEach((c, i) => { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(20 + i * 20, 17, 6, 0, 7); ctx.fill(); });
  ctx.fillStyle = 'rgba(255,255,255,.22)'; redondo(ctx, 96, 8, w - 180, 18, 9); ctx.fill();
  ctx.fillStyle = '#e3e7ec'; ctx.fillRect(0, 34, 104, h); for (let i = 0; i < 6; i++) { redondo(ctx, 16, 56 + i * 32, i === 1 ? 72 : 56, 10, 5); ctx.fillStyle = i === 1 ? css(p.claude) : '#b9c1ca'; ctx.fill(); }
  for (let i = 0; i < 3; i++) { ctx.fillStyle = '#fff'; redondo(ctx, 124 + i * 126, 54, 112, 72, 10); ctx.fill(); ctx.fillStyle = ['#3186ff', '#3fb950', '#d97757'][i]; redondo(ctx, 136 + i * 126, 68, 44, 20, 5); ctx.fill(); ctx.fillStyle = '#cfd5dc'; redondo(ctx, 136 + i * 126, 100, 78, 8, 4); ctx.fill(); }
  ctx.fillStyle = '#fff'; redondo(ctx, 124, 140, 364, 160, 10); ctx.fill();
  ctx.strokeStyle = css(p.agy); ctx.lineWidth = 5; ctx.beginPath(); [270, 240, 252, 206, 216, 178, 186, 160].forEach((y, i) => (i ? ctx.lineTo(146 + i * 46, y) : ctx.moveTo(146, y))); ctx.stroke();
}

export function criarMundo(THREE, { paleta: p, idioma = 'en', novaTela }) {
  const grupo = new THREE.Group();
  const lixo = []; // tudo o que tem dispose()
  const guardar = (x) => { lixo.push(x); return x; };
  const tela = (w, h, pintar) => { const c = novaTela(w, h); const ctx = c.getContext('2d'); pintar(ctx); const t = guardar(new THREE.CanvasTexture(c)); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return Object.assign(t, { ctx }); };
  const matSolido = guardar(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78, metalness: 0.02 }));
  const matMetal = guardar(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.38, metalness: 0.35 }));
  const matLuz = guardar(new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }));
  const matVidro = guardar(new THREE.MeshStandardMaterial({ color: p.vidro, transparent: true, opacity: p.claro ? 0.28 : 0.2, roughness: 0.1, metalness: 0.1, depthWrite: false }));
  const malha = (g, mat, sombra = true) => { const m = new THREE.Mesh(guardar(g), mat); m.castShadow = sombra; m.receiveShadow = sombra; grupo.add(m); return m; };
  const plano = (w, h, mat, x, y, z, ry = 0) => { const m = new THREE.Mesh(guardar(new THREE.PlaneGeometry(w, h)), mat); m.position.set(x, y, z); m.rotation.y = ry; grupo.add(m); return m; };
  const s = criarMontador(THREE); const k = criarMontador(THREE); const l = criarMontador(THREE); const v = criarMontador(THREE); // sólido, metal, luz, vidro
  // Cada parede e o que mora nela (janelas, luminárias, quadros, painéis) ficam num grupo à parte: a que fica entre a
  // câmera e a cena some inteira, e sobra só uma mureta baixa.
  const novaParede = () => ({ grupo: new THREE.Group(), s: criarMontador(THREE), k: criarMontador(THREE), l: criarMontador(THREE) });
  const fundo = novaParede(); const lateral = novaParede(); grupo.add(fundo.grupo, lateral.grupo);
  const L = MUNDO.x1 - MUNDO.x0; const A = MUNDO.z1 - MUNDO.z0; const cx = (MUNDO.x0 + MUNDO.x1) / 2; const cz = (MUNDO.z0 + MUNDO.z1) / 2;
  const ALT = 3.5; const LUMINARIAS = [-15.6, -11.6, -7.6, -3.6, 3.2, 7.3];
  const vaso = (x, z, esc = 1) => { s.cil(0.24 * esc, 0.19 * esc, 0.46 * esc, p.escuro, { x, y: 0.23 * esc, z, lados: 14 }); for (let i = 0; i < 7; i++) { const a = i / 7 * Math.PI * 2; s.bola(0.18 * esc, p.planta.clone().multiplyScalar(i % 2 ? 0.75 : 1), { x: x + Math.cos(a) * 0.2 * esc * (i % 3 ? 1 : 0.3), y: (0.7 + (i % 3) * 0.14) * esc, z: z + Math.sin(a) * 0.2 * esc * (i % 3 ? 1 : 0.3), sy: 1.7, lados: 8, aneis: 6 }); } };

  // ---- Piso e casca
  const texPiso = tela(L * PX, A * PX, (ctx) => pintarPiso(ctx, p));
  const piso = new THREE.Mesh(guardar(new THREE.PlaneGeometry(L, A)), guardar(new THREE.MeshStandardMaterial({ map: texPiso, roughness: 0.7 })));
  piso.rotation.x = -Math.PI / 2; piso.position.set(cx, 0, cz); piso.receiveShadow = true; grupo.add(piso);
  s.caixa(L + 0.8, 0.55, A + 0.8, p.laje, { x: cx, y: -0.29, z: cz, r: 0.08 });
  fundo.s.caixa(L + 0.4, ALT, 0.3, p.parede, { x: cx - 0.05, y: ALT / 2, z: MUNDO.z0 - 0.16, r: 0.02 });
  lateral.s.caixa(0.3, ALT, A + 0.3, p.parede, { x: MUNDO.x0 - 0.16, y: ALT / 2, z: cz, r: 0.02 });
  // Muretas: ficam dentro das paredes e aparecem quando elas somem.
  s.caixa(L + 0.36, 0.35, 0.26, p.parede, { x: cx - 0.05, y: 0.175, z: MUNDO.z0 - 0.16, r: 0.02 }); s.caixa(0.26, 0.35, A + 0.26, p.parede, { x: MUNDO.x0 - 0.16, y: 0.175, z: cz, r: 0.02 });
  s.caixa(L + 0.4, 0.14, 0.06, p.rodape, { x: cx, y: 0.07, z: MUNDO.z0 + 0.02, r: 0 }); s.caixa(0.06, 0.14, A, p.rodape, { x: MUNDO.x0 + 0.02, y: 0.07, z: cz, r: 0 });
  // Janelas na parede do fundo, sobre as mesas dos devs, e na lateral.
  const paredeLateral = lateral;
  const janela = (x0, x1, z, lateral = false) => {
    const meio = (x0 + x1) / 2; const larg = x1 - x0; const { k, l } = lateral ? paredeLateral : fundo;
    if (lateral) l.caixa(0.03, 1.5, larg, p.vidro, { x: MUNDO.x0 + 0.03, y: 2.05, z: meio, r: 0 }); else l.caixa(larg, 1.5, 0.03, p.vidro, { x: meio, y: 2.05, z, r: 0 });
    for (let i = 0; i <= Math.round(larg / 1.2); i++) { const q = x0 + i * larg / Math.round(larg / 1.2); if (lateral) k.caixa(0.06, 1.56, 0.06, p.aluminio, { x: MUNDO.x0 + 0.05, y: 2.05, z: q, r: 0 }); else k.caixa(0.06, 1.56, 0.06, p.aluminio, { x: q, y: 2.05, z: z + 0.02, r: 0 }); }
    if (lateral) for (const y of [1.28, 2.82]) k.caixa(0.07, 0.06, larg, p.aluminio, { x: MUNDO.x0 + 0.05, y, z: meio, r: 0 }); else for (const y of [1.28, 2.82]) k.caixa(larg, 0.06, 0.07, p.aluminio, { x: meio, y, z: z + 0.02, r: 0 });
  };
  janela(-13, -3.4, MUNDO.z0 + 0.02); janela(0.2, 7, MUNDO.z1 - 0.1, true);
  // Luminárias de parede.
  for (const x of LUMINARIAS) { fundo.k.caixa(0.5, 0.06, 0.18, p.aluminio, { x, y: 3.05, z: MUNDO.z0 + 0.1 }); fundo.l.caixa(0.44, 0.03, 0.12, new THREE.Color('#fff4e0'), { x, y: 3.01, z: MUNDO.z0 + 0.12, r: 0 }); }

  // ---- Recepção: porta de vidro, carrinho de entrada (onde a fila se empilha) e balcão
  lateral.k.caixa(0.2, 2.6, 0.18, p.aluminio, { x: MUNDO.x0 + 0.06, y: 1.3, z: -4.95 }); lateral.k.caixa(0.2, 2.6, 0.18, p.aluminio, { x: MUNDO.x0 + 0.06, y: 1.3, z: -2.65 }); lateral.k.caixa(0.2, 0.2, 2.5, p.aluminio, { x: MUNDO.x0 + 0.06, y: 2.6, z: -3.8 });
  lateral.l.caixa(0.04, 2.45, 2.12, new THREE.Color(p.claro ? '#e8f4ff' : '#9fc6e0'), { x: MUNDO.x0 + 0.03, y: 1.25, z: -3.8, r: 0.01 });
  lateral.s.caixa(0.06, 2.45, 0.08, p.aluminio, { x: MUNDO.x0 + 0.07, y: 1.25, z: -3.8, r: 0.01 }); s.caixa(0.9, 0.02, 1.8, p.acento, { x: MUNDO.x0 + 0.75, y: 0.01, z: -3.8, r: 0.01 });
  s.caixa(1.7, 0.08, 1.6, p.aluminio, { x: PALETE.x, y: 0.2, z: PALETE.z, r: 0.02 }); for (const [dx, dz] of [[-0.78, -0.72], [0.78, -0.72], [-0.78, 0.72], [0.78, 0.72]]) { k.cil(0.03, 0.03, 0.16, p.metal, { x: PALETE.x + dx, y: 0.08, z: PALETE.z + dz, lados: 8 }); s.bola(0.05, p.tinta, { x: PALETE.x + dx, y: 0.04, z: PALETE.z + dz, lados: 8 }); }
  s.caixa(1.8, 1.0, 0.5, p.madeira, { x: -14.3, y: 0.5, z: -7.6, r: 0.04 }); s.caixa(1.9, 0.05, 0.6, p.parede, { x: -14.3, y: 1.02, z: -7.6, r: 0.02 });

  // ---- Integração: esteira de CI, portal do verify e o rack do hub (luz dos freios em cima)
  const compr = ESTEIRA.x1 - ESTEIRA.x0; const meioE = (ESTEIRA.x0 + ESTEIRA.x1) / 2;
  for (const z of [-0.46, 0.46]) k.caixa(compr, 0.16, 0.07, p.metal, { x: meioE, y: ESTEIRA.y - 0.06, z: ESTEIRA.z + z });
  for (const x of [ESTEIRA.x0 + 0.2, -0.6, 1.9, ESTEIRA.x1 - 0.15]) for (const z of [-0.4, 0.4]) s.caixa(0.09, ESTEIRA.y - 0.1, 0.09, p.escuro, { x, y: (ESTEIRA.y - 0.1) / 2, z: ESTEIRA.z + z, r: 0.02 });
  s.caixa(compr - 0.1, 0.05, 0.8, p.escuro, { x: meioE, y: ESTEIRA.y - 0.18, z: ESTEIRA.z, r: 0.01 });
  for (const z of [-0.68, 0.68]) s.caixa(0.4, 1.95, 0.16, p.escuro, { x: ESTEIRA.portico, y: 0.97, z: ESTEIRA.z + z, r: 0.05 });
  s.caixa(0.46, 0.36, 1.54, p.escuro, { x: ESTEIRA.portico, y: 2.02, z: ESTEIRA.z, r: 0.06 }); k.caixa(0.5, 0.05, 1.58, p.aluminio, { x: ESTEIRA.portico, y: 1.82, z: ESTEIRA.z });
  l.caixa(0.06, 0.05, 1.1, p.agyClaro, { x: ESTEIRA.portico, y: 1.78, z: ESTEIRA.z, r: 0.01 });
  s.caixa(0.62, 1.7, 0.4, p.escuro, { x: 0.7, y: 0.85, z: -2.7, r: 0.04 }); k.caixa(0.66, 0.05, 0.44, p.aluminio, { x: 0.7, y: 1.72, z: -2.7, r: 0.01 });
  for (let i = 0; i < 6; i++) { s.caixa(0.54, 0.2, 0.02, p.metal, { x: 0.7, y: 0.25 + i * 0.25, z: -2.49, r: 0 }); l.caixa(0.05, 0.03, 0.01, i % 2 ? p.verde : p.agyClaro, { x: 0.52, y: 0.25 + i * 0.25, z: -2.475, r: 0 }); }
  k.cil(0.04, 0.04, 0.14, p.metal, { x: 0.7, y: 1.8, z: -2.7, lados: 8 });
  const matFarol = guardar(new THREE.MeshBasicMaterial({ color: p.metal, toneMapped: false }));
  const farol = new THREE.Mesh(guardar(new THREE.SphereGeometry(0.12, 14, 10)), matFarol); farol.position.set(0.7, 1.96, -2.7); grupo.add(farol);

  // ---- Sala de revisão: mesa de reunião, cadeiras e quadro branco
  const R = MESA_REVISAO;
  s.caixa(3, 0.08, 1.3, p.madeira, { x: R.x, y: R.y - 0.04, z: R.z, r: 0.05 }); for (const x of [-1.2, 1.2]) k.caixa(0.08, R.y - 0.08, 0.9, p.metal, { x: R.x + x, y: (R.y - 0.08) / 2, z: R.z });
  const folha = (x, y, z, ry, esc = 1) => { s.caixa(0.4 * esc, 0.012, 0.54 * esc, p.papel, { x, y, z, ry, r: 0.004 }); const m = new THREE.Matrix4().makeRotationY(ry).setPosition(x, y, z); for (let i = 0; i < 5; i++) s.caixa((i === 4 ? 0.16 : 0.28) * esc, 0.006, 0.026 * esc, i === 1 ? p.vermelho : p.mut, { x: i === 4 ? -0.06 * esc : 0, y: 0.01, z: (-0.18 + i * 0.085) * esc, r: 0, pai: m }); };
  folha(R.x - 1.05, R.y + 0.012, R.z + 0.18, 0.2); folha(R.x - 0.5, R.y + 0.012, R.z + 0.22, -0.08); folha(R.x + 1.05, R.y + 0.012, R.z + 0.12, -0.25);
  s.caixa(0.42, 0.03, 0.3, p.escuro, { x: R.x + 0.4, y: R.y + 0.02, z: R.z - 0.1, r: 0.01 }); s.caixa(0.4, 0.26, 0.02, p.escuro, { x: R.x + 0.4, y: R.y + 0.15, z: R.z - 0.26, rx: -0.25, r: 0.01 });
  fundo.k.caixa(2.5, 1.4, 0.06, p.aluminio, { x: R.x, y: 1.75, z: -8.3, r: 0.02 }); fundo.s.caixa(2.4, 1.3, 0.04, p.papel, { x: R.x, y: 1.75, z: -8.27, r: 0 });
  [[-0.8, 0.25, '#f5c76a'], [-0.3, 0.28, '#9fd3a8'], [0.25, 0.22, '#f5c76a'], [0.75, 0.24, '#a5c8ff'], [-0.7, -0.25, '#ffb3ad'], [0.35, -0.28, '#f5c76a']].forEach(([x, y, c], i) => fundo.s.caixa(0.3, 0.3, 0.02, new THREE.Color(c), { x: R.x + x, y: 1.75 + y, z: -8.24, rz: (i % 3 - 1) * 0.06, r: 0.004 }));
  for (const [x0, y0, x1, y1] of [[-0.95, -0.55, 0.2, -0.55], [-0.95, -0.42, 0.7, -0.42]]) fundo.s.caixa(x1 - x0, 0.025, 0.01, p.acento, { x: R.x + (x0 + x1) / 2, y: 1.75 + (y0 + y1) / 2, z: -8.245, r: 0 });

  // ---- Testes: tela grande do app e bancada com celular
  s.caixa(3.5, 2.3, 0.18, p.escuro, { x: 9.75, y: 1.75, z: -7.6, r: 0.07 }); s.caixa(0.5, 0.8, 0.3, p.metal, { x: 9.75, y: 0.4, z: -7.62 }); s.caixa(2.2, 0.1, 0.9, p.metal, { x: 9.75, y: 0.05, z: -7.5 });
  const texApp = tela(512, 320, (ctx) => pintarApp(ctx, 512, 320, p));
  const matApp = guardar(new THREE.MeshBasicMaterial({ map: texApp, toneMapped: false }));
  plano(3.26, 2.04, matApp, 9.75, 1.76, -7.5);
  s.caixa(0.7, 0.95, 0.6, p.madeiraEscura, { x: 10.8, y: 0.47, z: -5.6, r: 0.05 }); s.caixa(0.78, 0.07, 0.68, p.madeira, { x: 10.8, y: 0.98, z: -5.6 });
  s.caixa(0.3, 0.56, 0.05, p.tinta, { x: 10.8, y: 1.28, z: -5.6, rx: -0.3, r: 0.03 }); l.caixa(0.25, 0.48, 0.02, new THREE.Color('#e8f0ff'), { x: 10.8, y: 1.285, z: -5.57, rx: -0.3, r: 0.01 }); l.caixa(0.2, 0.1, 0.022, p.agy, { x: 10.8, y: 1.4, z: -5.6, rx: -0.3, r: 0.01 });

  // ---- Sala do orquestrador: mezanino com vidro, tapete, mesa dele, mesa de aprovação e o painel da trilha
  const C = CABINE; const E = C.escada;
  s.caixa(6, C.altura, 7, p.madeiraEscura, { x: 15.05, y: C.altura / 2, z: -4.95, r: 0.05 }); s.caixa(5.7, 0.03, 6.7, p.carpete, { x: 15.05, y: C.altura + 0.005, z: -4.95, r: 0.01 });
  for (let i = 0; i < 3; i++) s.caixa(E.x1 - E.x0, C.altura * (3 - i) / 4, 0.34, i === 1 ? p.madeira : p.madeiraEscura, { x: (E.x0 + E.x1) / 2, y: C.altura * (3 - i) / 8, z: E.z0 + 0.16 + i * 0.33, r: 0.03 });
  s.cil(C.tapete.raio, C.tapete.raio, C.tapete.altura, p.acento, { x: C.tapete.x, y: C.altura + C.tapete.altura / 2, z: C.tapete.z, lados: 36 });
  const parapeito = (pts) => { for (let i = 0; i < pts.length; i++) { const [x, z] = pts[i]; k.caixa(0.07, 1, 0.07, p.aluminio, { x, y: C.altura + 0.5, z, r: 0.01 }); if (i) { const [x0, z0] = pts[i - 1]; const larg = Math.hypot(x - x0, z - z0); v.caixa(x0 === x ? 0.03 : larg, 0.86, x0 === x ? larg : 0.03, p.vidro, { x: (x + x0) / 2, y: C.altura + 0.48, z: (z + z0) / 2, r: 0 }); k.caixa(x0 === x ? 0.06 : larg + 0.06, 0.05, x0 === x ? larg + 0.06 : 0.06, p.aluminio, { x: (x + x0) / 2, y: C.altura + 1, z: (z + z0) / 2, r: 0 }); } } };
  parapeito([[12.2, -8], [12.2, -6.4], [12.2, -4.8], [12.2, -3.2], [12.2, -1.6], [13.25, -1.6]]); parapeito([[15.35, -1.6], [16.6, -1.6], [17.8, -1.6]]);
  vaso(14.1, -3.85, 0.85);
  // Mesa do orquestrador, encostada na parede, com dois monitores.
  s.caixa(1.6, 0.06, 0.8, p.madeira, { x: 17, y: C.altura + 0.8, z: -7.2, r: 0.02 }); for (const x of [-0.7, 0.7]) k.caixa(0.06, 0.78, 0.7, p.metal, { x: 17 + x, y: C.altura + 0.39, z: -7.2 });
  for (const x of [-0.38, 0.38]) { s.caixa(0.7, 0.44, 0.04, p.escuro, { x: 17 + x, y: C.altura + 1.2, z: -7.45, ry: x > 0 ? -0.15 : 0.15, r: 0.01 }); l.caixa(0.64, 0.38, 0.01, new THREE.Color('#1f2a37'), { x: 17 + x, y: C.altura + 1.2, z: -7.42, ry: x > 0 ? -0.15 : 0.15, r: 0 }); }
  // Mesa de aprovação com carimbo e abajur.
  s.caixa(0.95, 0.07, 2.5, p.madeira, { x: 17, y: C.altura + 0.86, z: -4.8, r: 0.03 }); s.caixa(0.7, 0.8, 2.2, p.madeiraEscura, { x: 17, y: C.altura + 0.4, z: -4.8 }); folha(16.85, C.altura + 0.91, -4.6, 1.3); folha(17.05, C.altura + 0.91, -5.4, 1.75);
  k.cil(0.06, 0.06, 0.2, p.metal, { x: 16.9, y: C.altura + 1.04, z: -4.05 }); s.caixa(0.26, 0.08, 0.2, p.acento, { x: 16.9, y: C.altura + 0.93, z: -4.05 });
  l.bola(0.12, new THREE.Color('#fff2d6'), { x: 17.1, y: C.altura + 1.35, z: -5.75, lados: 12 }); k.barra([17.1, C.altura + 0.9, -5.75], [17.1, C.altura + 1.28, -5.75], 0.025, p.metal);
  fundo.k.caixa(5.4, 1.5, 0.08, p.escuro, { x: 15.05, y: C.altura + 1.75, z: MUNDO.z0 + 0.06, r: 0.03 });

  // ---- Docs: escrivaninha, livros e estante
  s.caixa(2.6, 0.07, 1, p.madeira, { x: 5.7, y: 0.86, z: 4.5, r: 0.03 }); for (const x of [4.75, 6.65]) s.caixa(0.5, 0.82, 0.82, p.madeiraEscura, { x, y: 0.41, z: 4.5 });
  s.caixa(0.46, 0.05, 0.6, p.papel, { x: 5.5, y: 0.92, z: 4.5, ry: 0.1, r: 0.02 }); s.caixa(0.46, 0.05, 0.6, p.papel, { x: 5.97, y: 0.92, z: 4.54, ry: 0.1, r: 0.02 });
  [p.acento, p.agy, p.laranja].forEach((c, i) => s.caixa(0.56 - i * 0.05, 0.1, 0.4, c, { x: 4.75, y: 0.95 + i * 0.1, z: 4.45, ry: i * 0.25 }));
  k.barra([6.7, 0.9, 4.3], [6.7, 1.35, 4.3], 0.025, p.metal); s.cil(0.1, 0.24, 0.2, p.acento, { x: 6.7, y: 1.42, z: 4.3 }); l.cil(0.16, 0.16, 0.02, new THREE.Color('#fff2d6'), { x: 6.7, y: 1.31, z: 4.3 });
  s.caixa(0.6, 1.15, 4.3, p.madeiraEscura, { x: 3.62, y: 0.57, z: 4.4 });
  const lombos = [p.acento, p.agy, p.laranja, p.claude, p.verde, p.creme, p.metal]; for (let f = 0; f < 2; f++) for (let i = 0; i < 24; i++) { const h = 0.3 + ((i * 7 + f * 5) % 4) * 0.035; s.caixa(0.1, h, 0.13, lombos[(i * 3 + f * 2) % lombos.length], { x: 3.9, y: 0.15 + f * 0.52 + h / 2, z: 2.48 + i * 0.165, r: 0.012 }); }
  s.cil(0.16, 0.12, 0.24, p.escuro, { x: 3.62, y: 1.27, z: 5.6 }); s.bola(0.26, p.planta, { x: 3.62, y: 1.55, z: 5.6, lados: 10, aneis: 7 });

  // ---- Entrega: esteira de roletes, porta de expedição e a van
  for (const z of [-0.46, 0.46]) k.caixa(DOCA.x1 - DOCA.x0, 0.14, 0.07, p.metal, { x: (DOCA.x0 + DOCA.x1) / 2, y: DOCA.y - 0.05, z: DOCA.z + z });
  for (let x = DOCA.x0 + 0.12; x < DOCA.x1; x += 0.26) k.cil(0.075, 0.075, 0.86, p.mut, { x, y: DOCA.y - 0.06, z: DOCA.z, rx: Math.PI / 2, lados: 10 });
  for (const x of [DOCA.x0 + 0.2, 16.2, 17.7]) for (const z of [-0.38, 0.38]) s.caixa(0.09, DOCA.y - 0.1, 0.09, p.escuro, { x, y: (DOCA.y - 0.1) / 2, z: DOCA.z + z, r: 0.02 });
  for (const z of [-1.2, 1.2]) s.caixa(0.34, 2.5, 0.34, p.parede, { x: 18.1, y: 1.25, z: DOCA.z + z, r: 0.04 }); s.caixa(0.4, 0.5, 2.8, p.acento, { x: 18.1, y: 2.6, z: DOCA.z, r: 0.05 });
  for (let i = 0; i < 3; i++) k.caixa(0.08, 0.14, 2.06, p.aluminio, { x: 18.1, y: 2.24 - i * 0.16, z: DOCA.z, r: 0.02 });
  s.caixa(4.6, 0.3, 3.4, p.laje, { x: 20.7, y: -0.42, z: DOCA.z, r: 0.06 });
  const bau = p.parede; const tx = 19.75; const tz = DOCA.z;
  s.caixa(2.4, 0.12, 1.9, p.escuro, { x: tx, y: 0.4, z: tz }); s.caixa(2.4, 1.7, 0.08, bau, { x: tx, y: 1.3, z: tz - 0.92 }); s.caixa(2.4, 0.75, 0.08, bau, { x: tx, y: 0.8, z: tz + 0.92 }); s.caixa(0.08, 1.7, 1.9, bau, { x: tx + 1.18, y: 1.3, z: tz });
  s.caixa(2.4, 0.12, 0.09, p.acento, { x: tx, y: 1.05, z: tz + 0.93 });
  for (const [x, y] of [[tx - 1.16, 1.3], [tx + 1.16, 1.3]]) k.caixa(0.07, 1.75, 0.07, p.aluminio, { x, y, z: tz + 0.92 }); k.caixa(2.4, 0.07, 0.07, p.aluminio, { x: tx, y: 2.16, z: tz + 0.92 }); k.caixa(2.4, 0.07, 0.07, p.aluminio, { x: tx, y: 2.16, z: tz - 0.92 });
  s.caixa(1, 1.15, 1.8, p.acento, { x: tx + 1.85, y: 0.9, z: tz, r: 0.16 }); s.caixa(0.06, 0.45, 1.5, p.escuro, { x: tx + 2.34, y: 1.12, z: tz, r: 0.03 }); s.caixa(0.5, 0.42, 0.06, p.escuro, { x: tx + 1.95, y: 1.14, z: tz + 0.9, r: 0.02 });
  for (const x of [tx - 0.6, tx + 1.85]) for (const z of [-0.85, 0.85]) { s.cil(0.36, 0.36, 0.26, p.tinta, { x, y: 0.1, z: tz + z, rx: Math.PI / 2, lados: 20 }); k.cil(0.16, 0.16, 0.28, p.aluminio, { x, y: 0.1, z: tz + z, rx: Math.PI / 2, lados: 14 }); }
  k.barra([16.8, 0.1, 6.6], [16.8, 1.2, 6.75], 0.035, p.metal); k.barra([17.4, 0.1, 6.6], [17.4, 1.2, 6.75], 0.035, p.metal); k.barra([16.8, 1.2, 6.75], [17.4, 1.2, 6.75], 0.04, p.acento); s.caixa(0.8, 0.07, 0.7, p.acento, { x: 17.1, y: 0.14, z: 6.3 });

  // ---- Suporte: divisória baixa com faixa laranja, luzes de aviso e caixa de ferramentas
  const divisoria = (x0, z0, x1, z1) => { const larg = Math.hypot(x1 - x0, z1 - z0); const ao = x0 === x1; s.caixa(ao ? 0.08 : larg, 0.95, ao ? larg : 0.08, p.parede, { x: (x0 + x1) / 2, y: 0.47, z: (z0 + z1) / 2, r: 0.02 }); s.caixa(ao ? 0.09 : larg, 0.1, ao ? larg : 0.09, p.laranja, { x: (x0 + x1) / 2, y: 0.82, z: (z0 + z1) / 2, r: 0 }); };
  divisoria(-17.4, 1.68, -11.9, 1.68); divisoria(-10.1, 1.68, -9.57, 1.68); divisoria(-9.57, 1.68, -9.57, 7.1);
  for (const x of [-11.9, -10.1]) { s.cil(0.07, 0.09, 1.5, p.tinta, { x, y: 0.75, z: 1.68 }); l.bola(0.12, p.laranja, { x, y: 1.56, z: 1.68, lados: 12 }); }
  s.caixa(0.75, 0.42, 0.42, p.vermelho, { x: -10.5, y: 0.21, z: 6.7, ry: 0.2, r: 0.05 }); k.barra([-10.75, 0.5, 6.72], [-10.25, 0.5, 6.62], 0.03, p.metal);

  // ---- Saguão: sofá, mesa de centro e luminária (área de descanso)
  s.caixa(0.9, 0.42, 2.6, p.acento, { x: 10.7, y: 0.21, z: 3.95, r: 0.08 }); s.caixa(0.3, 0.9, 2.6, p.acento.clone().multiplyScalar(0.85), { x: 11.05, y: 0.45, z: 3.95, r: 0.08 }); for (const z of [2.7, 5.2]) s.caixa(0.9, 0.62, 0.22, p.acento.clone().multiplyScalar(0.85), { x: 10.7, y: 0.31, z, r: 0.06 });
  s.caixa(0.6, 0.06, 1.2, p.madeira, { x: 9.65, y: 0.42, z: 3.95, r: 0.02 }); for (const dz of [-0.5, 0.5]) k.caixa(0.5, 0.39, 0.04, p.metal, { x: 9.65, y: 0.2, z: 3.95 + dz });
  k.barra([9.5, 0, 5.5], [9.5, 1.7, 5.5], 0.025, p.metal); s.cil(0.12, 0.22, 0.25, p.creme, { x: 9.5, y: 1.75, z: 5.5 });
  for (const [x, z] of [[2.7, 7], [9.6, 6.8]]) vaso(x, z);

  // ---- Sala de jogos: sinuca, ping-pong e totó, e o banco da espera no fundo
  const FELTRO = new THREE.Color('#2f7d4f'); const MESA_PP = new THREE.Color('#2b5d9e'); const BRANCO = new THREE.Color('#f4f1ea');
  {
    const j = JOGOS.sinuca; const A = 0.82; const W = j.larg; const D = j.prof;
    for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) s.caixa(0.16, A - 0.12, 0.16, p.madeiraEscura, { x: j.x + dx * (W / 2 - 0.16), y: (A - 0.12) / 2, z: j.z + dz * (D / 2 - 0.14), r: 0.03 });
    s.caixa(W, 0.18, D, p.madeiraEscura, { x: j.x, y: A - 0.1, z: j.z, r: 0.04 });
    s.caixa(W - 0.2, 0.04, D - 0.2, FELTRO, { x: j.x, y: A + 0.01, z: j.z, r: 0.01 });
    for (const dz of [-1, 1]) s.caixa(W, 0.07, 0.1, p.madeira, { x: j.x, y: A + 0.04, z: j.z + dz * (D / 2 - 0.05), r: 0.02 });
    for (const dx of [-1, 1]) s.caixa(0.1, 0.07, D, p.madeira, { x: j.x + dx * (W / 2 - 0.05), y: A + 0.04, z: j.z, r: 0.02 });
    for (const dx of [-1, 0, 1]) for (const dz of [-1, 1]) s.cil(0.055, 0.055, 0.02, p.tinta, { x: j.x + dx * (W / 2 - 0.11), y: A + 0.035, z: j.z + dz * (D / 2 - 0.11), lados: 12 });
    const cores = [p.laranja, p.vermelho, p.agy, p.verde, p.claude, p.tinta, p.espera, p.acento, p.agyClaro, p.laranja];
    let i = 0; for (let f = 0; f < 4; f++) for (let k = 0; k <= f; k++) s.bola(0.045, cores[i++ % cores.length], { x: j.x + 0.35 + f * 0.078, y: A + 0.075, z: j.z + (k - f / 2) * 0.092, lados: 12, aneis: 8 });
    s.bola(0.045, BRANCO, { x: j.x - 0.45, y: A + 0.075, z: j.z + 0.05, lados: 12, aneis: 8 });
    s.caixa(0.04, 0.06, 0.3, p.creme, { x: j.x - 0.75, y: A + 0.05, z: j.z - 0.28, ry: 0.3, r: 0.01 }); // giz
  }
  {
    const j = JOGOS.pingpong; const A = 0.76; const W = j.larg; const D = j.prof;
    for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) k.caixa(0.06, A - 0.04, 0.06, p.metal, { x: j.x + dx * (W / 2 - 0.15), y: (A - 0.04) / 2, z: j.z + dz * (D / 2 - 0.12), r: 0.01 });
    s.caixa(W, 0.04, D, MESA_PP, { x: j.x, y: A, z: j.z, r: 0.01 });
    for (const dz of [-1, 1]) s.caixa(W, 0.006, 0.025, BRANCO, { x: j.x, y: A + 0.022, z: j.z + dz * (D / 2 - 0.015), r: 0 });
    for (const dx of [-1, 1]) s.caixa(0.025, 0.006, D, BRANCO, { x: j.x + dx * (W / 2 - 0.015), y: A + 0.022, z: j.z, r: 0 });
    s.caixa(W, 0.006, 0.012, BRANCO, { x: j.x, y: A + 0.022, z: j.z, r: 0 });
    v.caixa(0.012, 0.11, D + 0.08, BRANCO, { x: j.x, y: A + 0.075, z: j.z, r: 0 }); k.caixa(0.02, 0.012, D + 0.1, BRANCO, { x: j.x, y: A + 0.135, z: j.z, r: 0 });
    for (const dz of [-1, 1]) k.cil(0.012, 0.012, 0.15, p.metal, { x: j.x, y: A + 0.07, z: j.z + dz * (D / 2 + 0.05), lados: 8 });
  }
  {
    const j = JOGOS.toto; const A = 0.86; const W = j.larg; const D = j.prof;
    for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) s.caixa(0.1, A - 0.2, 0.1, p.madeiraEscura, { x: j.x + dx * (W / 2 - 0.08), y: (A - 0.2) / 2, z: j.z + dz * (D / 2 - 0.08), r: 0.02 });
    s.caixa(W, 0.12, D, p.madeira, { x: j.x, y: A - 0.24, z: j.z, r: 0.03 });
    s.caixa(W - 0.1, 0.02, D - 0.1, FELTRO, { x: j.x, y: A - 0.17, z: j.z, r: 0 });
    for (const dz of [-1, 1]) s.caixa(W, 0.22, 0.05, p.madeira, { x: j.x, y: A - 0.07, z: j.z + dz * (D / 2 - 0.025), r: 0.015 });
    for (const dx of [-1, 1]) { s.caixa(0.05, 0.22, D, p.madeira, { x: j.x + dx * (W / 2 - 0.025), y: A - 0.07, z: j.z, r: 0.015 }); s.caixa(0.03, 0.08, 0.2, p.tinta, { x: j.x + dx * (W / 2 - 0.04), y: A - 0.12, z: j.z, r: 0 }); }
    s.caixa(0.01, 0.004, D - 0.12, BRANCO, { x: j.x, y: A - 0.155, z: j.z, r: 0 });
  }
  // Banco da espera, no fundo da sala, e um placar de jogos na ponta.
  s.caixa(9.8, 0.08, 0.42, p.madeira, { x: -3.4, y: 0.44, z: 7.62, r: 0.03 });
  for (const x of [-8.1, -5.2, -2.2, 0.8]) k.caixa(0.06, 0.4, 0.36, p.metal, { x, y: 0.2, z: 7.62, r: 0.01 });

  malha(s.montar(), matSolido); malha(k.montar(), matMetal); malha(l.montar(), matLuz, false);
  for (const pr of [fundo, lateral]) pr.grupo.add(malha(pr.s.montar(), matSolido), malha(pr.k.montar(), matMetal), malha(pr.l.montar(), matLuz, false));
  const vidros = malha(v.montar(), matVidro, false); vidros.renderOrder = 2;

  // ---- Roletes da esteira, que giram
  const geoRolete = (() => { const m = criarMontador(THREE); m.cil(0.07, 0.07, 0.84, p.mut, { rx: Math.PI / 2, lados: 10 }); m.caixa(0.02, 0.03, 0.8, p.escuro, { y: 0.065, r: 0 }); return guardar(m.montar()); })();
  const nRol = Math.floor((compr - 0.1) / 0.2);
  const roletes = new THREE.InstancedMesh(geoRolete, matMetal, nRol); roletes.receiveShadow = true; grupo.add(roletes); lixo.push(roletes);
  const mr = new THREE.Matrix4(); let giro = 0;
  const girar = () => { for (let i = 0; i < nRol; i++) { mr.makeRotationZ(giro).setPosition(ESTEIRA.x0 + 0.12 + i * 0.2, ESTEIRA.y - 0.05, ESTEIRA.z); roletes.setMatrixAt(i, mr); } roletes.instanceMatrix.needsUpdate = true; };
  girar();

  // ---- Peças que mexem na sala de jogos: a bolinha do ping-pong e as barras do totó (com os bonequinhos)
  const PP = JOGOS.pingpong; const TT = JOGOS.toto;
  const bolinha = new THREE.Mesh(guardar(new THREE.SphereGeometry(0.035, 12, 8)), guardar(new THREE.MeshStandardMaterial({ color: '#ff9a3c', roughness: 0.4 })));
  bolinha.name = 'bolinha'; bolinha.castShadow = true; bolinha.position.set(PP.x - 0.55, 0.92, PP.z + 0.15); grupo.add(bolinha);
  const geoBarra = (() => {
    const m = criarMontador(THREE);
    m.cil(0.012, 0.012, TT.prof + 0.5, p.aluminio, { rx: Math.PI / 2, lados: 8 });
    for (const z of [-0.36, 0.36]) m.cil(0.028, 0.028, 0.12, p.tinta, { z: z * (TT.prof + 0.5) / 0.86 + Math.sign(z) * 0.02, rx: Math.PI / 2, lados: 10 });
    return guardar(m.montar());
  })();
  const geoBoneco = (cor) => { const m = criarMontador(THREE); m.caixa(0.05, 0.07, 0.03, cor, { y: -0.035, r: 0.01 }); m.bola(0.025, p.creme, { y: 0.02, lados: 8, aneis: 6 }); m.caixa(0.04, 0.05, 0.02, cor, { y: -0.1, r: 0.008 }); return guardar(m.montar()); };
  const bonecos = [geoBoneco(p.vermelho), geoBoneco(p.agy)];
  const barras = [-0.39, -0.13, 0.13, 0.39].map((dx, i) => {
    const g = new THREE.Group(); g.name = 'barra-toto'; g.position.set(TT.x + dx * TT.larg / 1.2, 0.86 - 0.02, TT.z);
    g.add(new THREE.Mesh(geoBarra, matMetal));
    for (const z of [-0.17, 0, 0.17]) { const b = new THREE.Mesh(bonecos[i % 2], matSolido); b.position.z = z; b.castShadow = true; g.add(b); }
    grupo.add(g); return g;
  });
  let emJogo = new Set(); let tJogo = 0;
  /** Bolinha indo e voltando por cima da rede, e barras girando: só enquanto a dupla joga. */
  const jogar = (dt) => {
    tJogo += dt;
    if (emJogo.has('pingpong')) {
      const k = (tJogo / 1200) % 2; const ida = k < 1 ? k : 2 - k; // vai e volta numa linha
      bolinha.position.set(PP.x - 0.72 + ida * 1.44, 0.8 + Math.sin((k % 1) * Math.PI) * 0.28, PP.z + Math.sin(tJogo / 900) * 0.25);
    }
    if (emJogo.has('toto')) barras.forEach((b, i) => { b.rotation.z = Math.sin(tJogo / 160 + i * 1.7) * 0.9 + (Math.sin(tJogo / 1100 + i) > 0.85 ? (tJogo / 40) % (Math.PI * 2) : 0); });
  };

  // ---- Luz do verify (faixa de luz no portal)
  const matVerify = guardar(new THREE.MeshBasicMaterial({ color: p.agyClaro, transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide }));
  const faixaVerify = new THREE.Mesh(guardar(new THREE.PlaneGeometry(1.1, 0.95)), matVerify); faixaVerify.rotation.y = Math.PI / 2; faixaVerify.position.set(ESTEIRA.portico, 1.28, ESTEIRA.z); grupo.add(faixaVerify);

  // ---- Clarão das luminárias e dos monitores
  const texClarao = tela(64, 64, (ctx) => { const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.4, 'rgba(255,255,255,.35)'); g.addColorStop(1, 'rgba(255,255,255,0)'); ctx.fillStyle = g; ctx.fillRect(0, 0, 64, 64); });
  const clarao = (cor, opacity) => guardar(new THREE.MeshBasicMaterial({ map: texClarao, color: cor, transparent: true, opacity, depthWrite: false, blending: p.claro ? THREE.NormalBlending : THREE.AdditiveBlending, toneMapped: false }));
  const matLuminaria = clarao('#fff1d6', p.claro ? 0.4 : 0.34); const geoClarao = guardar(new THREE.PlaneGeometry(1, 1));
  for (const x of LUMINARIAS) { const m = new THREE.Mesh(geoClarao, matLuminaria); m.position.set(x, 2.7, MUNDO.z0 + 0.28); m.scale.set(3.2, 2.6, 1); fundo.grupo.add(m); }
  const matPorta = clarao('#dff0ff', p.claro ? 0.35 : 0.3); const raio = new THREE.Mesh(geoClarao, matPorta); raio.rotation.x = -Math.PI / 2; raio.position.set(MUNDO.x0 + 1.6, 0.02, -3.8); raio.scale.set(4.6, 4, 1); grupo.add(raio);
  const matBrilho = clarao(p.agyClaro, p.claro ? 0.22 : 0.36);

  // ---- Nomes no piso (um atlas, um material)
  const ids = Object.keys(ZONAS); const texNomes = tela(1024, ids.length * 128, () => {}); texNomes.generateMipmaps = true;
  const matNomes = guardar(new THREE.MeshBasicMaterial({ map: texNomes, transparent: true, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  const pintarNomes = (lingua) => {
    const ctx = texNomes.ctx; ctx.clearRect(0, 0, 1024, ids.length * 128); ctx.textBaseline = 'middle'; ctx.textAlign = 'left'; ctx.font = `600 76px ${FONTE}`;
    ids.forEach((id, i) => { ctx.fillStyle = css(p.claro ? p.tinta : p.creme); ctx.globalAlpha = p.claro ? 0.8 : 0.88; ctx.fillText((NOMES_PISO[lingua] || NOMES_PISO.en)[id], 12, i * 128 + 68); });
    ctx.globalAlpha = 1; texNomes.needsUpdate = true;
  };
  pintarNomes(idioma);
  const nomesPiso = [];
  ids.forEach((id, i) => {
    const g = new THREE.PlaneGeometry(7.2, 0.9); const uv = g.attributes.uv; for (let j = 0; j < 4; j++) uv.setY(j, 1 - (i + (1 - uv.getY(j))) / ids.length);
    const z = ZONAS[id]; const pl = new THREE.Mesh(guardar(g), matNomes); pl.rotation.x = -Math.PI / 2; pl.renderOrder = 1;
    pl.position.set(z.x0 + 3.75 + ({ aprovacao: 0.2, docs: 0.85 }[id] || 0), id === 'aprovacao' ? C.altura + 0.03 : 0.012, z.z1 - (id === 'aprovacao' ? 1.7 : z.z1 > 5 ? 0.75 : 0.55)); grupo.add(pl); nomesPiso.push(pl);
  });

  // ---- Telas com dado real: painel da parede, trilha da demanda, fila da recepção e placa dos freios
  const telaViva = (w, h, larg, alt, x, y, z, ry = 0, basico = true) => {
    const t = tela(w, h, () => {}); const mat = guardar(new THREE.MeshBasicMaterial({ map: t, toneMapped: false, transparent: !basico }));
    return { t, mat, m: plano(larg, alt, mat, x, y, z, ry), antes: null };
  };
  const quadro = criarMontador(THREE); quadro.caixa(4.9, 1.98, 0.16, p.aluminio, { x: 0, y: 2.3, z: MUNDO.z0 + 0.06, r: 0.04 }); quadro.caixa(2.8, 1.8, 0.1, p.aluminio, { x: -15.6, y: 2.2, z: MUNDO.z0 + 0.05, r: 0.03 });
  fundo.grupo.add(malha(quadro.montar(), matMetal));
  const placar = telaViva(640, 240, 4.7, 1.76, 0, 2.3, MUNDO.z0 + 0.16);
  const trilha = telaViva(1024, 256, 5.2, 1.3, 15.05, C.altura + 1.75, MUNDO.z0 + 0.11);
  const fila = telaViva(512, 320, 2.6, 1.625, -15.6, 2.2, MUNDO.z0 + 0.11);
  fundo.grupo.add(placar.m, trilha.m, fila.m);
  // Placa dos freios: em pé na recepção, num poste, sempre virada para a câmera.
  let azimute = AZ_PADRAO;
  const freio = telaViva(512, 192, 2.4, 0.9, PLACA_FREIO.x, 2.05, PLACA_FREIO.z, azimute, false);
  const poste = new THREE.Mesh(guardar(new THREE.BoxGeometry(0.08, 1.6, 0.08)), guardar(new THREE.MeshStandardMaterial({ color: p.metal, roughness: 0.4, metalness: 0.4 }))); poste.position.set(PLACA_FREIO.x, 0.8, PLACA_FREIO.z); grupo.add(poste);
  const basePoste = new THREE.Mesh(guardar(new THREE.CylinderGeometry(0.3, 0.34, 0.06, 18)), poste.material); basePoste.position.set(PLACA_FREIO.x, 0.03, PLACA_FREIO.z); grupo.add(basePoste);
  const mostrarFreio = (sim) => { freio.m.visible = poste.visible = basePoste.visible = sim; };
  mostrarFreio(false);
  const repintar = (q, dado, pintar) => { const a = JSON.stringify(dado); if (a === q.antes) return; q.antes = a; pintar(q.t.ctx); q.t.needsUpdate = true; };

  // ---- Mesas dos devs (refeitas quando muda o número de devs), cada uma com o monitor do seu agente
  const geoMesa = (() => {
    const b = criarMontador(THREE); const m = criarMontador(THREE);
    b.caixa(2, 0.06, 0.92, p.madeira, { y: 0.86, r: 0.02 }); for (const x of [-0.9, 0.9]) m.caixa(0.06, 0.83, 0.8, p.metal, { x, y: 0.415 }); b.caixa(1.7, 0.36, 0.04, p.metal, { y: 0.62, z: -0.36 });
    m.caixa(0.08, 0.2, 0.08, p.metal, { x: 0.3, y: 0.98, z: -0.3 }); m.caixa(0.36, 0.03, 0.24, p.metal, { x: 0.3, y: 0.9, z: -0.26 });
    b.caixa(0.56, 0.03, 0.2, p.escuro, { x: 0.2, y: 0.905, z: 0.12, r: 0.01 }); b.caixa(0.1, 0.03, 0.15, p.escuro, { x: 0.62, y: 0.905, z: 0.14, r: 0.012 });
    b.cil(0.065, 0.055, 0.14, p.creme, { x: -0.75, y: 0.96, z: 0.12 }); b.caixa(0.34, 0.04, 0.44, p.papel, { x: -0.5, y: 0.91, z: 0.02, ry: 0.2, r: 0.01 });
    return [guardar(b.montar()), guardar(m.montar())];
  })();
  // Cadeira do dev (atrás da mesa, virada para o monitor), à parte da mesa: quando as baias encolhem (muitos devs), a
  // mesa encolhe e a cadeira não, porque quem senta nela tem sempre o mesmo tamanho.
  const geoCadeira = (() => {
    const b = criarMontador(THREE); const m = criarMontador(THREE);
    b.caixa(0.56, 0.08, 0.52, p.tinta, { y: ASSENTO - 0.04, r: 0.04 }); b.caixa(0.52, 0.62, 0.08, p.tinta, { y: 0.9, z: 0.27, rx: -0.08, r: 0.04 });
    m.cil(0.035, 0.035, 0.42, p.metal, { y: 0.25, lados: 8 }); for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2; m.caixa(0.32, 0.04, 0.05, p.metal, { x: Math.cos(a) * 0.15, y: 0.05, z: Math.sin(a) * 0.15, ry: -a, r: 0 }); }
    return [guardar(b.montar()), guardar(m.montar())];
  })();
  // Carcaça do monitor: gira com a tela, em torno da base.
  const geoMonitor = (() => { const m = criarMontador(THREE); m.caixa(1.46, 0.94, 0.05, p.escuro, { r: 0.02 }); return guardar(m.montar()); })();
  const geoTela = guardar(new THREE.PlaneGeometry(TELA.larg, TELA.alt)); const geoCursor = guardar(new THREE.PlaneGeometry(0.035, 0.07));
  const matCursor = guardar(new THREE.MeshBasicMaterial({ color: p.verde, toneMapped: false }));
  const geoCaixa = guardar(criarCaixa(THREE, p, p.madeira));
  const grupoMesas = new THREE.Group(); grupo.add(grupoMesas);
  const soltas = { fila: new THREE.InstancedMesh(geoCaixa, matSolido, 9), conserto: new THREE.InstancedMesh(guardar(criarCaixa(THREE, p, p.vermelho.clone().multiplyScalar(0.75))), matSolido, 9) };
  for (const i of Object.values(soltas)) { i.castShadow = true; i.receiveShadow = true; i.count = 0; grupo.add(i); lixo.push(i); }
  let monitores = []; let nMesas = -1;
  function refazerMesas(n) {
    if (n === nMesas) return;
    nMesas = n; grupoMesas.clear();
    for (const mon of monitores) { mon.t.dispose(); mon.mat.dispose(); }
    monitores = [];
    for (const b of bancadas(n)) {
      // Baia apertada: a mesa encolhe na largura e na profundidade, nunca na altura (tampo e teclado ficam onde a mão alcança).
      const g = new THREE.Group(); g.position.set(b.x, 0, b.z); g.scale.set(b.escala, 1, b.escala); grupoMesas.add(g);
      geoMesa.forEach((geo, i) => { const m = new THREE.Mesh(geo, [matSolido, matMetal][i]); m.name = i ? 'pe-da-mesa' : 'mesa'; m.castShadow = true; m.receiveShadow = true; g.add(m); });
      geoCadeira.forEach((geo, i) => { const m = new THREE.Mesh(geo, [matSolido, matMetal][i]); m.name = i ? 'pe-da-cadeira' : 'cadeira'; m.position.set(b.x + CADEIRA.x * b.escala, 0, b.z + CADEIRA.z * b.escala); m.castShadow = true; m.receiveShadow = true; grupoMesas.add(m); });
      const c = novaTela(MONITOR.larg, MONITOR.alt); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
      const mat = new THREE.MeshBasicMaterial({ map: t, toneMapped: false });
      // Carcaça, tela e cursor num grupo que vira para o lado da câmera, para o log ser lido.
      const mm = monitorDaMesa(b);
      const giro = new THREE.Group(); giro.position.set(mm.x, mm.y, mm.z); giro.scale.setScalar(mm.escala); giro.rotation.y = giroMonitor(azimute); grupoMesas.add(giro);
      const carcaca = new THREE.Mesh(geoMonitor, matSolido); carcaca.name = 'monitor'; carcaca.castShadow = true; carcaca.receiveShadow = true; giro.add(carcaca);
      const tela3d = new THREE.Mesh(geoTela, mat); tela3d.position.set(0, 0, 0.028); giro.add(tela3d);
      const cursor = new THREE.Mesh(geoCursor, matCursor); cursor.visible = false; giro.add(cursor);
      const brilho = new THREE.Mesh(geoClarao, matBrilho); brilho.rotation.x = -Math.PI / 2; brilho.position.set(0.3, 0.895, 0.05); brilho.scale.set(1.5, 0.9, 1); g.add(brilho);
      monitores.push({ t, ctx: c.getContext('2d'), mat, cursor, brilho, giro, antes: null });
    }
  }
  /** Ponto do canvas do monitor → posição local na mesa. */
  const noMonitor = (px, py) => ({ x: -TELA.larg / 2 + px / MONITOR.larg * TELA.larg, y: TELA.alt / 2 - py / MONITOR.alt * TELA.alt });
  const pilha = (inst, n, onde) => { inst.count = Math.min(n, 9); for (let i = 0; i < inst.count; i++) { const [x, y, z, ry] = onde(i); mr.makeRotationY(ry).setPosition(x, y, z); inst.setMatrixAt(i, mr); } inst.instanceMatrix.needsUpdate = true; };
  let esteiraAtiva = false; let cursores = []; let parada = false; let tempo = 0;

  return {
    grupo,
    /** Reflete a cena nos objetos: monitores, pilhas, painéis e freios. `contagens` vem do movimento (assentos em uso). */
    atualizar(cena, contagens) {
      parada = !!cena.parada; if (parada) emJogo = new Set();
      refazerMesas(contagens.build || 0);
      const naMesa = new Map(cena.agentes.filter((a) => a.estacao === 'build').map((a) => [a.assento, a]));
      cursores = [];
      monitores.forEach((mon, i) => {
        const a = naMesa.get(i); const ativo = !!a && a.status === 'trabalhando' && !parada;
        const dado = a ? { nome: a.chave, status: a.status, ativo, tela: a.tela || [], vazio: cena.textos?.telaVazia || '' } : null;
        const ass = assinaturaMonitor(dado);
        if (ass !== mon.antes) {
          mon.antes = ass;
          if (dado) pintarMonitor(mon.ctx, dado); else { mon.ctx.fillStyle = '#0b0e12'; mon.ctx.fillRect(0, 0, MONITOR.larg, MONITOR.alt); }
          mon.t.needsUpdate = true;
        }
        mon.brilho.visible = ativo;
        mon.cursor.visible = ativo;
        if (ativo) { const q = noMonitor(42, MONITOR.y0 + Math.min((a.tela || []).length, MONITOR.linhas) * MONITOR.passo); mon.cursor.position.set(q.x, q.y, 0.032); cursores.push(mon.cursor); }
      });
      const hub = cena.agentes.find((a) => a.chave === 'hub');
      esteiraAtiva = !parada && ['trabalhando', 'pensando'].includes(hub?.status) && cena.placar?.estagio !== 'e2e';
      matVerify.opacity = esteiraAtiva ? 0.42 : 0.16;
      matApp.color.setScalar(cena.agentes.some((a) => a.estacao === 'e2e') && !parada ? 1 : 0.42);
      pilha(soltas.fila, cena.fila?.mostradas || 0, (i) => [PALETE.x - 0.42 + (i % 2) * 0.84, 0.47 + Math.floor(i / 4) * 0.5, PALETE.z - 0.36 + (Math.floor(i / 2) % 2) * 0.74, (i * 37 % 7 - 3) * 0.04]);
      pilha(soltas.conserto, cena.conserto?.length || 0, (i) => [-16.6 + (i % 3) * 1.05, 0.24 + Math.floor(i / 6) * 0.5, 5 - (Math.floor(i / 3) % 2) * 0.95, (i * 53 % 9 - 4) * 0.09]);
      const painel = { ...(cena.placar || {}), titulo: cena.painel?.titulo || '', rodada: cena.painel?.rodada || '' };
      repintar(placar, painel, (ctx) => pintarPlacar(ctx, painel));
      const tr = { titulo: cena.trilha?.slug || '', etapas: cena.trilha?.etapas || [] };
      repintar(trilha, tr, (ctx) => pintarTrilha(ctx, tr));
      const fl = { titulo: cena.textos?.fila || '', vazia: cena.textos?.filaVazia || '', total: cena.fila?.total || 0, itens: cena.fila?.itens || [] };
      repintar(fila, fl, (ctx) => pintarFila(ctx, fl));
      const f = cena.freios;
      mostrarFreio(!!f);
      if (f) repintar(freio, f, (ctx) => pintarFreios(ctx, f));
      matFarol.color.set(f?.luz === 'vermelho' ? p.vermelho : f?.luz === 'ambar' ? p.espera : p.metal);
    },
    idioma: pintarNomes,
    /** A câmera mudou de lado: os monitores e a placa dos freios viram para ela. */
    virar(az) { azimute = az; freio.m.rotation.y = az; const g = giroMonitor(az); for (const mon of monitores) mon.giro.rotation.y = g; },
    /** Zoom da câmera, em pixels por unidade do mundo: de perto a placa dos freios para de crescer na tela e encolhe para o topo do poste. */
    zoom(px) { const s = escalaDaPlaca(px, 2.4); freio.m.scale.set(s, s, 1); freio.m.position.y = 1.6 + 0.45 * s; },
    /** Esconde a parede que ficou entre a câmera e a cena (`{ fundo, lateral }`: true some). */
    paredes(ocultas) { fundo.grupo.visible = !ocultas.fundo; lateral.grupo.visible = !ocultas.lateral; },
    /** Nomes no piso só quando dá para ler; de longe, a camada escreve os nomes na tela. */
    nomes(visiveis) { for (const m of nomesPiso) m.visible = visiveis; },
    /**
     * Liga a esteira por causa de uma caixa passando, mesmo com o hub quieto; o cursor dos monitores pisca. `jogos`: mesas
     * da sala de jogos com dupla jogando (a bolinha e as barras do totó mexem).
     */
    animar(dt, caixaNaEsteira, jogos = new Set()) {
      if (esteiraAtiva || caixaNaEsteira) { giro -= dt * 0.006; girar(); }
      emJogo = parada ? new Set() : jogos; if (emJogo.size) jogar(dt);
      tempo += dt; const aceso = Math.floor(tempo / 530) % 2 === 0;
      for (const c of cursores) c.visible = aceso;
    },
    get emLaco() { return !parada && (esteiraAtiva || cursores.length > 0 || emJogo.size > 0); },
    destruir() { for (const mon of monitores) { mon.t.dispose(); mon.mat.dispose(); } for (const x of lixo) x.dispose(); grupo.clear(); },
  };
}

/** Caixa de papelão com fita e etiqueta, usada nas pilhas e nas entregas. */
export function criarCaixa(THREE, p, cor, fita = p.creme) {
  const m = criarMontador(THREE);
  m.caixa(0.62, 0.46, 0.5, cor, { r: 0.025 }); m.caixa(0.635, 0.475, 0.1, fita, { r: 0.01 }); m.caixa(0.16, 0.13, 0.012, p.papel, { x: 0.18, y: -0.06, z: 0.251, r: 0 });
  return m.montar();
}
