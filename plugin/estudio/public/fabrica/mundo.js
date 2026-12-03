// O galpão: piso, paredes, as 9 estações e o que se acende nelas. Tudo geometria própria, fundida em poucas malhas com cor
// por vértice. Recebe o three por parâmetro (o teste usa o do node) e as telas 2D por `novaTela`.
import { CABINE, DOCA, ESTEIRA, MESA_REVISAO, MUNDO, PALETE, ZONAS, bancadas } from './movimento.js';

/** Nomes pintados no piso, por idioma. */
const NOMES = {
  en: { entrada: 'Intake', build: 'Build', integracao: 'Integration', revisao: 'Review', e2e: 'E2E', docs: 'Docs', aprovacao: 'Approval', entrega: 'Delivery', conserto: 'Repair' },
  pt: { entrada: 'Entrada', build: 'Build', integracao: 'Integração', revisao: 'Revisão', e2e: 'E2E', docs: 'Docs', aprovacao: 'Aprovação', entrega: 'Entrega', conserto: 'Conserto' },
  es: { entrada: 'Entrada', build: 'Build', integracao: 'Integración', revisao: 'Revisión', e2e: 'E2E', docs: 'Docs', aprovacao: 'Aprobación', entrega: 'Entrega', conserto: 'Arreglo' },
};
const FONTE = '"IBM Plex Sans", system-ui, "Segoe UI", sans-serif';

/** Paleta a partir das variáveis de cor do Estúdio. Vinho, creme e latão são a identidade do Batuta. */
export function lerPaleta(THREE, ler) {
  const v = (nome, reserva) => { try { const t = String(ler(nome) || '').trim(); return new THREE.Color(/^(#|rgb|hsl)/.test(t) ? t : reserva); } catch { return new THREE.Color(reserva); } };
  const fundo = v('--fundo', '#0d1117');
  const claro = fundo.r * 0.21 + fundo.g * 0.72 + fundo.b * 0.07 > 0.35;
  const mistura = (a, b, k) => new THREE.Color(a).lerp(new THREE.Color(b), k);
  return {
    claro, fundo,
    claude: v('--claude', '#d97757'), agy: v('--agy', '#3186ff'), agyClaro: v('--agy-claro', '#749bff'), verde: v('--verde', '#3fb950'),
    vermelho: v('--vermelho', '#f85149'), laranja: v('--laranja', '#f5a524'), espera: v('--espera', '#e0b252'), destaque: v('--destaque', '#7fb0ff'), texto: v('--texto', '#e6eaf0'), mut: v('--mut', '#8b96a5'),
    opencode: new THREE.Color(claro ? '#4b4848' : '#dcd6cf'), hub: new THREE.Color('#8f98a6'),
    vinho: new THREE.Color('#6d1f2c'), creme: new THREE.Color('#f3ece0'), latao: new THREE.Color('#d4a24c'), tinta: new THREE.Color('#1b1a1f'),
    piso: claro ? mistura(fundo, '#cbbfa9', 0.62) : mistura(fundo, '#6b5a4a', 0.52), zona: claro ? mistura(fundo, '#f1eadb', 0.75) : mistura(fundo, '#857a70', 0.44),
    laje: claro ? new THREE.Color('#a89a83') : mistura(fundo, '#4a443b', 0.75),
    parede: claro ? new THREE.Color('#e9e0d0') : mistura(fundo, '#6a625a', 0.6), ripa: claro ? new THREE.Color('#b98d5f') : new THREE.Color('#7a5436'),
    madeira: claro ? new THREE.Color('#c99f70') : new THREE.Color('#a97a50'), madeiraEscura: claro ? new THREE.Color('#8a6443') : new THREE.Color('#5f4230'),
    metal: claro ? new THREE.Color('#7d8694') : new THREE.Color('#59626f'), escuro: new THREE.Color('#20242c'), papel: new THREE.Color('#f7f2e6'),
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

/** A marca do Batuta (fundo vinho, batuta creme com cabo de latão) num quadrado da tela 2D. */
function marca(ctx, x, y, t) {
  ctx.save(); ctx.translate(x, y); ctx.scale(t / 32, t / 32); ctx.lineCap = 'round';
  for (const [cor, larg, x2, y2] of [['#f3ece0', 2.2, 24, 8], ['#d4a24c', 4.6, 12, 20]]) { ctx.strokeStyle = cor; ctx.lineWidth = larg; ctx.beginPath(); ctx.moveTo(8, 24); ctx.lineTo(x2, y2); ctx.stroke(); }
  ctx.restore();
}
function redondo(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }

const PX = 56; // pixels por unidade na textura do piso
function pintarPiso(ctx, p) {
  const L = MUNDO.x1 - MUNDO.x0; const A = MUNDO.z1 - MUNDO.z0;
  const X = (x) => (x - MUNDO.x0) * PX; const Z = (z) => (z - MUNDO.z0) * PX;
  ctx.fillStyle = css(p.piso); ctx.fillRect(0, 0, L * PX, A * PX);
  // Tacos em espinha, bem discretos.
  let s = 11; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let z = 0; z < A * PX; z += 18) for (let x = -(z / 18 % 2) * 60; x < L * PX; x += 120) { ctx.fillStyle = rnd() > 0.5 ? `rgba(255,240,215,${rnd() * 0.035})` : `rgba(0,0,0,${rnd() * 0.07})`; ctx.fillRect(x, z, 119, 17); }
  // Pauta: cinco linhas de latão no corredor, com compassos e notas na frente de cada estação.
  ctx.strokeStyle = css(p.latao); ctx.globalAlpha = p.claro ? 0.75 : 0.5; ctx.lineWidth = 2.4;
  const linha = (x0, z0, x1, z1) => { ctx.beginPath(); ctx.moveTo(X(x0), Z(z0)); ctx.lineTo(X(x1), Z(z1)); ctx.stroke(); };
  for (let i = 0; i < 5; i++) linha(-17.2, 0.12 + i * 0.22, 12.9, 0.12 + i * 0.22);
  for (const x of [-13.5, -3.2, 3, 7.6, 11.95]) linha(x, 0.12, x, 1);
  ctx.lineWidth = 7; linha(12.9, 0.12, 12.9, 1); ctx.lineWidth = 2.4; linha(12.7, 0.12, 12.7, 1);
  ctx.fillStyle = css(p.latao); ctx.globalAlpha = p.claro ? 0.95 : 0.8;
  [[-15.6, 3], [-11.6, 1], [-9.2, 2], [-6.8, 0], [-4.6, 3], [-0.6, 2], [1.2, 1], [4.6, 3], [6.2, 2], [9.2, 1], [10.6, 2]].forEach(([x, l]) => {
    const z = 0.23 + l * 0.22;
    ctx.save(); ctx.translate(X(x), Z(z)); ctx.rotate(-0.35); ctx.beginPath(); ctx.ellipse(0, 0, 9, 6.4, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore();
    ctx.lineWidth = 2.6; linha(x + 0.14, z - 0.03, x + 0.14, z - 0.62);
  });
  ctx.globalAlpha = 1;
  // Zonas.
  for (const [id, z] of Object.entries(ZONAS)) {
    redondo(ctx, X(z.x0), Z(z.z0), (z.x1 - z.x0) * PX, (z.z1 - z.z0) * PX, 16);
    ctx.fillStyle = css(p.zona); ctx.fill();
    ctx.strokeStyle = p.claro ? 'rgba(90,60,30,.22)' : 'rgba(255,235,200,.1)'; ctx.lineWidth = 2; ctx.stroke();
    ctx.save(); ctx.clip();
    // Poça de luz morna no meio da estação.
    const gx = X((z.x0 + z.x1) / 2); const gz = Z((z.z0 + z.z1) / 2 - 0.8); const gr = Math.max(z.x1 - z.x0, z.z1 - z.z0) * PX * 0.62;
    const g = ctx.createRadialGradient(gx, gz, 0, gx, gz, gr); g.addColorStop(0, p.claro ? 'rgba(255,250,235,.55)' : 'rgba(255,214,150,.26)'); g.addColorStop(1, 'rgba(255,214,150,0)'); ctx.fillStyle = g; ctx.fillRect(X(z.x0), Z(z.z0), (z.x1 - z.x0) * PX, (z.z1 - z.z0) * PX);
    if (id === 'conserto' || id === 'entrega') {
      // Faixa de segurança na frente.
      ctx.fillStyle = id === 'conserto' ? css(p.vermelho) : css(p.latao); ctx.globalAlpha = 0.85; ctx.fillRect(X(z.x0), Z(z.z0), (z.x1 - z.x0) * PX, 10);
      ctx.fillStyle = css(p.tinta); for (let x = X(z.x0) - 20; x < X(z.x1); x += 30) { ctx.beginPath(); ctx.moveTo(x, Z(z.z0) + 10); ctx.lineTo(x + 10, Z(z.z0)); ctx.lineTo(x + 24, Z(z.z0)); ctx.lineTo(x + 14, Z(z.z0) + 10); ctx.fill(); }
    } else if (id !== 'aprovacao') { ctx.fillStyle = css(p.latao); ctx.globalAlpha = 0.85; ctx.fillRect(X(z.x0), Z(z.z1) - 6, (z.x1 - z.x0) * PX, 6); }
    ctx.restore(); ctx.globalAlpha = 1;
  }
  // Medalhão do saguão.
  const mx = X(-3.2); const mz = Z(4.4);
  for (const [r, cor] of [[2.45, p.latao], [2.36, p.vinho], [2.12, p.latao], [2.07, p.vinho]]) { ctx.fillStyle = css(cor); ctx.beginPath(); ctx.arc(mx, mz, r * PX, 0, Math.PI * 2); ctx.fill(); }
  ctx.fillStyle = css(p.latao); for (let i = 0; i < 24; i++) { const a = i / 24 * Math.PI * 2; ctx.beginPath(); ctx.arc(mx + Math.cos(a) * 2.24 * PX, mz + Math.sin(a) * 2.24 * PX, 2.6, 0, Math.PI * 2); ctx.fill(); }
  marca(ctx, mx - 1.9 * PX, mz - 1.9 * PX, 3.8 * PX);
}

function pintarCodigo(ctx, w, h, p) {
  ctx.fillStyle = '#0c1220'; ctx.fillRect(0, 0, w, h);
  let s = 5; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const cores = [css(p.agyClaro), css(p.verde), css(p.claude), '#cfd7e3', '#8b96a5'];
  for (let y = 6; y < h; y += 13) { let x = 8 + Math.floor(rnd() * 3) * 12; for (let k = 0; k < 1 + rnd() * 3; k++) { const l = 12 + rnd() * 38; ctx.fillStyle = cores[Math.floor(rnd() * cores.length)]; ctx.fillRect(x, y, l, 6); x += l + 7; } }
}
function pintarApp(ctx, w, h, p) {
  ctx.fillStyle = '#f4f1ea'; ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = css(p.vinho); ctx.fillRect(0, 0, w, 34); ['#f5a524', '#f3ece0', '#3fb950'].forEach((c, i) => { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(20 + i * 20, 17, 6, 0, 7); ctx.fill(); });
  ctx.fillStyle = 'rgba(255,255,255,.22)'; redondo(ctx, 96, 8, w - 180, 18, 9); ctx.fill();
  ctx.fillStyle = '#e3dccd'; ctx.fillRect(0, 34, 104, h); ctx.fillStyle = '#b8ad97'; for (let i = 0; i < 6; i++) { redondo(ctx, 16, 56 + i * 32, i === 1 ? 72 : 56, 10, 5); ctx.fillStyle = i === 1 ? css(p.claude) : '#b8ad97'; ctx.fill(); }
  for (let i = 0; i < 3; i++) { ctx.fillStyle = '#fff'; redondo(ctx, 124 + i * 126, 54, 112, 72, 10); ctx.fill(); ctx.fillStyle = ['#3186ff', '#3fb950', '#d97757'][i]; redondo(ctx, 136 + i * 126, 68, 44, 20, 5); ctx.fill(); ctx.fillStyle = '#cfc7b6'; redondo(ctx, 136 + i * 126, 100, 78, 8, 4); ctx.fill(); }
  ctx.fillStyle = '#fff'; redondo(ctx, 124, 140, 364, 160, 10); ctx.fill();
  ctx.strokeStyle = css(p.agy); ctx.lineWidth = 5; ctx.beginPath(); [270, 240, 252, 206, 216, 178, 186, 160].forEach((y, i) => (i ? ctx.lineTo(146 + i * 46, y) : ctx.moveTo(146, y))); ctx.stroke();
  ctx.fillStyle = '#1b1a1f'; ctx.beginPath(); ctx.moveTo(392, 192); ctx.lineTo(392, 232); ctx.lineTo(402, 223); ctx.lineTo(410, 238); ctx.lineTo(417, 234); ctx.lineTo(409, 220); ctx.lineTo(422, 219); ctx.fill();
}
function pintarPlacar(ctx, w, h, p, placar) {
  ctx.fillStyle = '#14100f'; ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#d4a24c'; ctx.font = `600 34px ${FONTE}`; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillText(String(placar.estagio || 'Batuta').slice(0, 20), 28, 38); ctx.fillRect(28, 64, w - 56, 2);
  const num = (x, cor, valor, sinal) => {
    ctx.fillStyle = cor; sinal(x, 152);
    ctx.font = `700 104px ${FONTE}`; ctx.fillText(String(valor ?? 0), x + 46, 156);
  };
  num(34, css(p.verde), placar.trabalhando, (x, y) => { ctx.beginPath(); ctx.arc(x + 14, y, 14, 0, 7); ctx.fill(); });
  // Atenção: espera, bloqueio e falha, como no resumo da tela. Âmbar só quando tudo é espera pelo dono.
  num(212, css((placar.atencao || 0) > (placar.esperandoVoce || 0) ? p.vermelho : p.espera), placar.atencao, (x, y) => { ctx.beginPath(); ctx.moveTo(x, y + 14); ctx.lineTo(x + 15, y - 15); ctx.lineTo(x + 30, y + 14); ctx.fill(); });
  if (placar.tentativa > 1) { ctx.fillStyle = '#f3ece0'; ctx.font = `600 34px ${FONTE}`; ctx.textAlign = 'right'; ctx.fillText(`×${placar.tentativa}`, w - 28, 38); ctx.textAlign = 'left'; }
  // Medidor: ponteiro pela quantidade de gente trabalhando.
  const cx = 490; const cy = 206; ctx.lineWidth = 9; ctx.lineCap = 'butt';
  [['#3fb950', 1.15, 1.5], ['#d4a24c', 1.5, 1.72], ['#f85149', 1.72, 1.85]].forEach(([c, a, b]) => { ctx.strokeStyle = c; ctx.beginPath(); ctx.arc(cx, cy, 92, a * Math.PI, b * Math.PI); ctx.stroke(); });
  const a = Math.PI * (1.17 + Math.min(1, (placar.trabalhando || 0) / 8) * 0.66);
  ctx.strokeStyle = '#f3ece0'; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(a) * 84, cy + Math.sin(a) * 84); ctx.stroke();
  ctx.fillStyle = '#d4a24c'; ctx.beginPath(); ctx.arc(cx, cy, 10, 0, 7); ctx.fill();
}

export function criarMundo(THREE, { paleta: p, idioma = 'en', novaTela }) {
  const grupo = new THREE.Group();
  const lixo = []; // tudo o que tem dispose()
  const guardar = (x) => { lixo.push(x); return x; };
  const tela = (w, h, pintar) => { const c = novaTela(w, h); const ctx = c.getContext('2d'); pintar(ctx); const t = guardar(new THREE.CanvasTexture(c)); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return Object.assign(t, { ctx }); };
  const matSolido = guardar(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78, metalness: 0.02 }));
  const matMetal = guardar(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.38, metalness: 0.35 }));
  const matLuz = guardar(new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }));
  const malha = (g, mat, sombra = true) => { const m = new THREE.Mesh(guardar(g), mat); m.castShadow = sombra; m.receiveShadow = sombra; grupo.add(m); return m; };
  const s = criarMontador(THREE); const k = criarMontador(THREE); const l = criarMontador(THREE); // sólido, metal, luz
  const L = MUNDO.x1 - MUNDO.x0; const A = MUNDO.z1 - MUNDO.z0; const cx = (MUNDO.x0 + MUNDO.x1) / 2; const cz = (MUNDO.z0 + MUNDO.z1) / 2;
  const ALT = 3.5; const ARANDELAS = [-15.6, -11.6, -7.6, -3.6, 3.2, 7.3];

  // ---- Piso e casca
  const texPiso = tela(L * PX, A * PX, (ctx) => pintarPiso(ctx, p));
  const piso = new THREE.Mesh(guardar(new THREE.PlaneGeometry(L, A)), guardar(new THREE.MeshStandardMaterial({ map: texPiso, roughness: 0.85 })));
  piso.rotation.x = -Math.PI / 2; piso.position.set(cx, 0, cz); piso.receiveShadow = true; grupo.add(piso);
  s.caixa(L + 0.8, 0.55, A + 0.8, p.laje, { x: cx, y: -0.29, z: cz, r: 0.08 });
  s.caixa(L + 0.4, ALT, 0.3, p.parede, { x: cx - 0.05, y: ALT / 2, z: MUNDO.z0 - 0.16, r: 0.02 });
  s.caixa(0.3, ALT, A + 0.3, p.parede, { x: MUNDO.x0 - 0.16, y: ALT / 2, z: cz, r: 0.02 });
  // Ripas de madeira (painel acústico) e friso de latão no topo.
  for (let x = MUNDO.x0 + 0.3; x < 12; x += 0.42) if (x < -2.7 || x > 2.7) s.caixa(0.16, 2.5, 0.1, p.ripa, { x, y: 1.3, z: MUNDO.z0 + 0.04, r: 0 }); else s.caixa(0.16, 1.1, 0.1, p.ripa, { x, y: 0.6, z: MUNDO.z0 + 0.04, r: 0 });
  for (let z = MUNDO.z0 + 0.3; z < MUNDO.z1; z += 0.42) if (z < -5 || z > -2.6) s.caixa(0.1, 2.5, 0.16, p.ripa, { x: MUNDO.x0 + 0.04, y: 1.3, z, r: 0 });
  k.caixa(L + 0.5, 0.08, 0.34, p.latao, { x: cx - 0.05, y: ALT + 0.04, z: MUNDO.z0 - 0.16, r: 0.03 }); k.caixa(0.34, 0.08, A + 0.5, p.latao, { x: MUNDO.x0 - 0.16, y: ALT + 0.04, z: cz, r: 0.03 });
  // Mureta da frente, aberta na doca.
  s.caixa(L + 0.4, 0.24, 0.24, p.parede, { x: cx, y: 0.12, z: MUNDO.z1 + 0.14 }); k.caixa(L + 0.4, 0.05, 0.28, p.latao, { x: cx, y: 0.26, z: MUNDO.z1 + 0.14 });
  for (const [a, b] of [[MUNDO.z0, DOCA.z - 1.25], [DOCA.z + 1.25, MUNDO.z1 + 0.2]]) { s.caixa(0.24, 0.24, b - a, p.parede, { x: MUNDO.x1 + 0.14, y: 0.12, z: (a + b) / 2 }); k.caixa(0.28, 0.05, b - a, p.latao, { x: MUNDO.x1 + 0.14, y: 0.26, z: (a + b) / 2 }); }
  // Arandelas.
  for (const x of ARANDELAS) { k.caixa(0.1, 0.3, 0.16, p.latao, { x, y: 2.85, z: MUNDO.z0 + 0.1 }); l.bola(0.15, new THREE.Color('#ffd9a0'), { x, y: 2.95, z: MUNDO.z0 + 0.26, lados: 12 }); }

  // ---- Entrada: porta iluminada e palete
  k.caixa(0.2, 2.6, 0.18, p.latao, { x: MUNDO.x0 + 0.06, y: 1.3, z: -4.95 }); k.caixa(0.2, 2.6, 0.18, p.latao, { x: MUNDO.x0 + 0.06, y: 1.3, z: -2.65 }); k.caixa(0.2, 0.2, 2.5, p.latao, { x: MUNDO.x0 + 0.06, y: 2.6, z: -3.8 });
  l.caixa(0.04, 2.45, 2.12, new THREE.Color(p.claro ? '#fff3d8' : '#e9b76a'), { x: MUNDO.x0 + 0.03, y: 1.25, z: -3.8, r: 0.01 });
  s.caixa(0.06, 2.45, 0.08, p.madeiraEscura, { x: MUNDO.x0 + 0.07, y: 1.25, z: -3.8, r: 0.01 }); s.caixa(0.9, 0.03, 1.8, p.vinho, { x: MUNDO.x0 + 0.75, y: 0.015, z: -3.8, r: 0.01 });
  for (let i = 0; i < 4; i++) s.caixa(1.7, 0.07, 0.3, p.madeira, { x: PALETE.x, y: 0.19, z: PALETE.z - 0.6 + i * 0.4, r: 0.02 });
  for (let i = -1; i < 2; i++) s.caixa(0.14, 0.15, 1.6, p.madeiraEscura, { x: PALETE.x + i * 0.72, y: 0.08, z: PALETE.z, r: 0.02 });

  // ---- Integração: esteira de roletes e pórtico do verify
  const compr = ESTEIRA.x1 - ESTEIRA.x0; const meioE = (ESTEIRA.x0 + ESTEIRA.x1) / 2;
  for (const z of [-0.46, 0.46]) k.caixa(compr, 0.16, 0.07, p.metal, { x: meioE, y: ESTEIRA.y - 0.06, z: ESTEIRA.z + z });
  for (const x of [ESTEIRA.x0 + 0.2, -0.6, 1.9, ESTEIRA.x1 - 0.15]) for (const z of [-0.4, 0.4]) s.caixa(0.09, ESTEIRA.y - 0.1, 0.09, p.escuro, { x, y: (ESTEIRA.y - 0.1) / 2, z: ESTEIRA.z + z, r: 0.02 });
  s.caixa(compr - 0.1, 0.05, 0.8, p.escuro, { x: meioE, y: ESTEIRA.y - 0.18, z: ESTEIRA.z, r: 0.01 });
  for (const z of [-0.68, 0.68]) s.caixa(0.5, 1.95, 0.16, p.vinho, { x: ESTEIRA.portico, y: 0.97, z: ESTEIRA.z + z, r: 0.05 });
  s.caixa(0.56, 0.42, 1.54, p.vinho, { x: ESTEIRA.portico, y: 2.02, z: ESTEIRA.z, r: 0.08 }); k.caixa(0.6, 0.07, 1.58, p.latao, { x: ESTEIRA.portico, y: 1.8, z: ESTEIRA.z }); k.caixa(0.6, 0.07, 1.58, p.latao, { x: ESTEIRA.portico, y: 2.25, z: ESTEIRA.z });
  l.caixa(0.06, 0.05, 1.1, p.agyClaro, { x: ESTEIRA.portico, y: 1.75, z: ESTEIRA.z, r: 0.01 });
  // Quadro de comando do hub.
  s.caixa(0.62, 1, 0.34, p.escuro, { x: 0.7, y: 0.5, z: -2.7, r: 0.05 }); s.caixa(0.66, 0.06, 0.4, p.metal, { x: 0.7, y: 1.02, z: -2.68, rx: 0.5 });
  [p.verde, p.latao, p.claude].forEach((c, i) => l.bola(0.05, c, { x: 0.52 + i * 0.18, y: 1.1, z: -2.65, lados: 10 }));

  // ---- Revisão: mesa com folhas e quadro
  const R = MESA_REVISAO;
  s.caixa(3, 0.12, 1.3, p.madeira, { x: R.x, y: R.y - 0.06, z: R.z, r: 0.05 }); s.caixa(2.5, 0.7, 0.7, p.madeiraEscura, { x: R.x, y: 0.5, z: R.z, r: 0.04 }); s.caixa(2.7, 0.12, 0.95, p.madeiraEscura, { x: R.x, y: 0.06, z: R.z, r: 0.03 });
  const folha = (x, y, z, ry, esc = 1, rx = 0) => { s.caixa(0.4 * esc, 0.012, 0.54 * esc, p.papel, { x, y, z, ry, rx, r: 0.004 }); const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, 0, 'YXZ')).setPosition(x, y, z); for (let i = 0; i < 5; i++) s.caixa((i === 4 ? 0.16 : 0.28) * esc, 0.006, 0.026 * esc, i === 1 ? p.vermelho : p.mut, { x: i === 4 ? -0.06 * esc : 0, y: 0.01, z: (-0.18 + i * 0.085) * esc, r: 0, pai: m }); };
  folha(R.x - 1.05, R.y + 0.012, R.z + 0.18, 0.2); folha(R.x - 0.5, R.y + 0.012, R.z + 0.22, -0.08); folha(R.x + 1.05, R.y + 0.012, R.z + 0.12, -0.25); folha(R.x + 0.98, R.y + 0.028, R.z - 0.02, 0.12);
  s.caixa(0.46, 0.14, 0.58, p.papel, { x: R.x - 1.1, y: R.y + 0.07, z: R.z - 0.32, ry: 0.1, r: 0.02 });
  k.barra([R.x + 0.45, R.y + 0.03, R.z + 0.35], [R.x + 0.75, R.y + 0.03, R.z + 0.25], 0.025, p.vermelho);
  s.caixa(2.4, 1.3, 0.08, p.madeiraEscura, { x: R.x, y: 1.75, z: -8.28 }); s.caixa(2.24, 1.14, 0.06, new THREE.Color('#b48a5e'), { x: R.x, y: 1.75, z: -8.25 });
  [[-0.8, 0.2, p.papel], [-0.35, 0.22, new THREE.Color('#f5c76a')], [0.1, 0.18, p.papel], [0.6, 0.2, p.agyClaro], [-0.72, -0.28, new THREE.Color('#f5c76a')], [-0.2, -0.3, p.papel], [0.35, -0.28, p.claude], [0.82, -0.26, p.papel]].forEach(([x, y, c], i) => s.caixa(0.36, 0.38, 0.02, c, { x: R.x + x, y: 1.75 + y, z: -8.2, rz: (i % 3 - 1) * 0.06, r: 0.005 }));

  // ---- E2E: tela grande do app e console com celular
  s.caixa(3.5, 2.3, 0.18, p.escuro, { x: 9.75, y: 1.75, z: -7.6, r: 0.07 }); s.caixa(0.5, 0.8, 0.3, p.metal, { x: 9.75, y: 0.4, z: -7.62 }); s.caixa(2.2, 0.1, 0.9, p.metal, { x: 9.75, y: 0.05, z: -7.5 });
  const texApp = tela(512, 320, (ctx) => pintarApp(ctx, 512, 320, p));
  const matApp = guardar(new THREE.MeshBasicMaterial({ map: texApp, toneMapped: false }));
  const app = new THREE.Mesh(guardar(new THREE.PlaneGeometry(3.26, 2.04)), matApp); app.position.set(9.75, 1.76, -7.5); grupo.add(app);
  s.caixa(0.7, 0.95, 0.6, p.madeiraEscura, { x: 10.8, y: 0.47, z: -5.6, r: 0.05 }); s.caixa(0.78, 0.07, 0.68, p.madeira, { x: 10.8, y: 0.98, z: -5.6 });
  s.caixa(0.3, 0.56, 0.05, p.tinta, { x: 10.8, y: 1.28, z: -5.6, rx: -0.3, r: 0.03 }); l.caixa(0.25, 0.48, 0.02, new THREE.Color('#e8f0ff'), { x: 10.8, y: 1.285, z: -5.57, rx: -0.3, r: 0.01 }); l.caixa(0.2, 0.1, 0.022, p.agy, { x: 10.8, y: 1.4, z: -5.6, rx: -0.3, r: 0.01 });

  // ---- Cabine: estrado, pódio, guarda-corpo, cortina, gongo e mesa de aprovação
  const C = CABINE; const E = C.escada;
  s.caixa(6, C.altura, 7, p.madeiraEscura, { x: 15.05, y: C.altura / 2, z: -4.95, r: 0.05 }); s.caixa(5.7, 0.03, 6.7, p.vinho, { x: 15.05, y: C.altura + 0.005, z: -4.95, r: 0.01 });
  for (let i = 0; i < 3; i++) s.caixa(E.x1 - E.x0, C.altura * (3 - i) / 4, 0.34, i === 1 ? p.madeira : p.madeiraEscura, { x: (E.x0 + E.x1) / 2, y: C.altura * (3 - i) / 8, z: E.z0 + 0.16 + i * 0.33, r: 0.03 });
  s.torno([[0, 0], [1.02, 0], [1.02, 0.06], [0.95, 0.1], [0.95, C.podio.altura - 0.02], [0, C.podio.altura - 0.02]], p.madeira, { x: C.podio.x, y: C.altura, z: C.podio.z, lados: 36 }); k.anel(0.96, 0.035, p.latao, { x: C.podio.x, y: C.altura + C.podio.altura - 0.03, z: C.podio.z, rx: Math.PI / 2, lados: 40 });
  s.cil(0.86, 0.86, 0.02, p.vinho, { x: C.podio.x, y: C.altura + C.podio.altura - 0.01, z: C.podio.z, lados: 36 });
  const guarda = (pts) => { for (let i = 0; i < pts.length; i++) { const [x, z] = pts[i]; k.cil(0.04, 0.05, 0.75, p.latao, { x, y: C.altura + 0.37, z, lados: 10 }); k.bola(0.07, p.latao, { x, y: C.altura + 0.78, z, lados: 12 }); if (i) for (const y of [0.4, 0.68]) k.barra([pts[i - 1][0], C.altura + y, pts[i - 1][1]], [x, C.altura + y, z], 0.025, p.latao); } };
  guarda([[12.2, -8], [12.2, -6.4], [12.2, -4.8], [12.2, -3.2], [12.2, -1.6], [13.25, -1.6]]); guarda([[15.35, -1.6], [16.6, -1.6], [17.8, -1.6]]);
  // Estante de partitura do maestro.
  k.barra([14.1, C.altura, -3.85], [14.1, C.altura + 1.05, -3.85], 0.035, p.latao); for (const a of [0, 2.1, 4.2]) k.barra([14.1, C.altura + 0.12, -3.85], [14.1 + Math.sin(a) * 0.28, C.altura + 0.01, -3.85 + Math.cos(a) * 0.28], 0.025, p.latao);
  s.caixa(0.8, 0.04, 0.5, p.tinta, { x: 14.1, y: C.altura + 1.15, z: -3.85, ry: Math.PI - 0.35, rx: 0.75, r: 0.01 }); folha(14.24, C.altura + 1.2, -3.93, Math.PI - 0.35, 0.75, 0.75); folha(13.93, C.altura + 1.2, -3.84, Math.PI - 0.35, 0.75, 0.75);
  // Cortina em gomos, com sanefa.
  for (let i = 0; i < 22; i++) s.cil(0.17, 0.2, 2.75, i % 2 ? p.vinho : p.vinho.clone().multiplyScalar(0.82), { x: 12.3 + i * 0.27, y: C.altura + 1.38, z: MUNDO.z0 + 0.14, lados: 10 });
  s.caixa(6.1, 0.42, 0.34, p.vinho, { x: 15.1, y: 3.3, z: MUNDO.z0 + 0.2, r: 0.06 }); k.caixa(6.1, 0.07, 0.38, p.latao, { x: 15.1, y: 3.08, z: MUNDO.z0 + 0.2 });
  // Gongo.
  k.barra([16.35, C.altura, -7.2], [16.35, C.altura + 1.75, -7.2], 0.05, p.madeiraEscura); k.barra([17.65, C.altura, -7.2], [17.65, C.altura + 1.75, -7.2], 0.05, p.madeiraEscura); k.barra([16.2, C.altura + 1.75, -7.2], [17.8, C.altura + 1.75, -7.2], 0.055, p.madeiraEscura);
  k.cil(0.52, 0.52, 0.07, p.latao, { x: 17, y: C.altura + 1, z: -7.2, rx: Math.PI / 2, lados: 32 }); k.bola(0.14, p.latao, { x: 17, y: C.altura + 1, z: -7.16, lados: 14 });
  // Mesa da aprovação com carimbo.
  s.caixa(0.95, 0.09, 2.5, p.madeira, { x: 17, y: C.altura + 0.86, z: -4.8, r: 0.04 }); s.caixa(0.7, 0.8, 2.2, p.madeiraEscura, { x: 17, y: C.altura + 0.4, z: -4.8 }); folha(16.85, C.altura + 0.92, -4.6, 1.3); folha(17.05, C.altura + 0.92, -5.4, 1.75);
  k.cil(0.06, 0.06, 0.2, p.latao, { x: 16.9, y: C.altura + 1.06, z: -4.05 }); s.caixa(0.26, 0.08, 0.2, p.tinta, { x: 16.9, y: C.altura + 0.94, z: -4.05 });
  l.bola(0.12, new THREE.Color('#ffd9a0'), { x: 17.1, y: C.altura + 1.35, z: -5.75, lados: 12 }); k.barra([17.1, C.altura + 0.9, -5.75], [17.1, C.altura + 1.28, -5.75], 0.025, p.latao);

  // ---- Docs: escrivaninha, livros e estante baixa
  s.caixa(2.6, 0.09, 1, p.madeira, { x: 5.7, y: 0.86, z: 4.5, r: 0.04 }); for (const x of [4.75, 6.65]) s.caixa(0.5, 0.82, 0.82, p.madeiraEscura, { x, y: 0.41, z: 4.5 });
  s.caixa(0.46, 0.05, 0.6, p.papel, { x: 5.5, y: 0.93, z: 4.5, ry: 0.1, r: 0.02 }); s.caixa(0.46, 0.05, 0.6, p.papel, { x: 5.97, y: 0.93, z: 4.54, ry: 0.1, r: 0.02 });
  [p.vinho, p.agy, p.latao].forEach((c, i) => s.caixa(0.56 - i * 0.05, 0.1, 0.4, c, { x: 4.75, y: 0.96 + i * 0.1, z: 4.45, ry: i * 0.25 }));
  k.barra([6.7, 0.9, 4.3], [6.7, 1.35, 4.3], 0.025, p.latao); s.cil(0.1, 0.24, 0.2, p.verde.clone().multiplyScalar(0.7), { x: 6.7, y: 1.42, z: 4.3 }); l.cil(0.16, 0.16, 0.02, new THREE.Color('#ffe6b8'), { x: 6.7, y: 1.31, z: 4.3 });
  s.caixa(0.6, 1.15, 4.3, p.madeiraEscura, { x: 3.62, y: 0.57, z: 4.4 });
  const lombos = [p.vinho, p.agy, p.latao, p.claude, p.verde, p.creme, p.metal]; for (let f = 0; f < 2; f++) for (let i = 0; i < 24; i++) { const h = 0.3 + ((i * 7 + f * 5) % 4) * 0.035; s.caixa(0.1, h, 0.13, lombos[(i * 3 + f * 2) % lombos.length], { x: 3.9, y: 0.15 + f * 0.52 + h / 2, z: 2.48 + i * 0.165, r: 0.012 }); }
  s.caixa(0.5, 0.1, 0.36, p.vinho, { x: 3.62, y: 1.2, z: 3.2, ry: 0.3 }); s.caixa(0.44, 0.1, 0.34, p.agy, { x: 3.62, y: 1.3, z: 3.2, ry: 0.6 });
  s.cil(0.16, 0.12, 0.24, p.claude, { x: 3.62, y: 1.27, z: 5.6 }); s.bola(0.26, p.verde.clone().multiplyScalar(0.55), { x: 3.62, y: 1.55, z: 5.6, lados: 10, aneis: 7 });

  // ---- Entrega: roletes, portal e caminhão
  for (const z of [-0.46, 0.46]) k.caixa(DOCA.x1 - DOCA.x0, 0.14, 0.07, p.metal, { x: (DOCA.x0 + DOCA.x1) / 2, y: DOCA.y - 0.05, z: DOCA.z + z });
  for (let x = DOCA.x0 + 0.12; x < DOCA.x1; x += 0.26) k.cil(0.075, 0.075, 0.86, p.mut, { x, y: DOCA.y - 0.06, z: DOCA.z, rx: Math.PI / 2, lados: 10 });
  for (const x of [DOCA.x0 + 0.2, 16.2, 17.7]) for (const z of [-0.38, 0.38]) s.caixa(0.09, DOCA.y - 0.1, 0.09, p.escuro, { x, y: (DOCA.y - 0.1) / 2, z: DOCA.z + z, r: 0.02 });
  for (const z of [-1.2, 1.2]) s.caixa(0.34, 2.5, 0.34, p.parede, { x: 18.1, y: 1.25, z: DOCA.z + z, r: 0.04 }); s.caixa(0.4, 0.5, 2.8, p.vinho, { x: 18.1, y: 2.6, z: DOCA.z, r: 0.06 }); k.caixa(0.44, 0.07, 2.84, p.latao, { x: 18.1, y: 2.36, z: DOCA.z });
  for (let i = 0; i < 3; i++) k.caixa(0.08, 0.14, 2.06, p.metal, { x: 18.1, y: 2.24 - i * 0.16, z: DOCA.z, r: 0.02 });
  s.caixa(4.6, 0.3, 3.4, p.laje, { x: 20.7, y: -0.42, z: DOCA.z, r: 0.06 });
  // Caminhão: baú oco (dá para ver a caixa entrar), cabine e rodas.
  const bau = p.vinho; const tx = 19.75; const tz = DOCA.z;
  s.caixa(2.4, 0.12, 1.9, p.escuro, { x: tx, y: 0.4, z: tz }); s.caixa(2.4, 1.7, 0.08, bau, { x: tx, y: 1.3, z: tz - 0.92 }); s.caixa(2.4, 0.75, 0.08, bau, { x: tx, y: 0.8, z: tz + 0.92 }); s.caixa(0.08, 1.7, 1.9, bau, { x: tx + 1.18, y: 1.3, z: tz });
  for (const [x, y] of [[tx - 1.16, 1.3], [tx + 1.16, 1.3]]) k.caixa(0.07, 1.75, 0.07, p.latao, { x, y, z: tz + 0.92 }); k.caixa(2.4, 0.07, 0.07, p.latao, { x: tx, y: 2.16, z: tz + 0.92 }); k.caixa(2.4, 0.07, 0.07, p.latao, { x: tx, y: 2.16, z: tz - 0.92 });
  s.caixa(1, 1.15, 1.8, p.creme, { x: tx + 1.85, y: 0.9, z: tz, r: 0.16 }); s.caixa(0.06, 0.45, 1.5, p.escuro, { x: tx + 2.34, y: 1.12, z: tz, r: 0.03 }); s.caixa(0.5, 0.42, 0.06, p.escuro, { x: tx + 1.95, y: 1.14, z: tz + 0.9, r: 0.02 });
  for (const x of [tx - 0.6, tx + 1.85]) for (const z of [-0.85, 0.85]) { s.cil(0.36, 0.36, 0.26, p.tinta, { x, y: 0.1, z: tz + z, rx: Math.PI / 2, lados: 20 }); k.cil(0.16, 0.16, 0.28, p.latao, { x, y: 0.1, z: tz + z, rx: Math.PI / 2, lados: 14 }); }
  const texMarca = tela(128, 128, (ctx) => { ctx.fillStyle = css(p.vinho); ctx.fillRect(0, 0, 128, 128); marca(ctx, 4, 4, 120); });
  const selo = new THREE.Mesh(guardar(new THREE.PlaneGeometry(0.66, 0.66)), guardar(new THREE.MeshStandardMaterial({ map: texMarca, roughness: 0.7 }))); selo.position.set(tx - 0.3, 0.8, tz + 0.965); grupo.add(selo);
  // Carrinho de carga parado.
  k.barra([16.8, 0.1, 6.6], [16.8, 1.2, 6.75], 0.035, p.metal); k.barra([17.4, 0.1, 6.6], [17.4, 1.2, 6.75], 0.035, p.metal); k.barra([16.8, 1.2, 6.75], [17.4, 1.2, 6.75], 0.04, p.vinho); s.caixa(0.8, 0.07, 0.7, p.vinho, { x: 17.1, y: 0.14, z: 6.3 });

  // ---- Conserto: cerca, sinaleiro e ferramentas
  const cerca = (x0, z0, x1, z1) => { const n = Math.max(1, Math.round(Math.hypot(x1 - x0, z1 - z0) / 1.15)); for (let i = 0; i <= n; i++) { const x = x0 + (x1 - x0) * i / n; const z = z0 + (z1 - z0) * i / n; s.caixa(0.12, 0.95, 0.12, p.tinta, { x, y: 0.47, z, r: 0.03 }); } const m = 8 * n; for (let i = 0; i < m; i++) { const a = (i + 0.5) / m; s.caixa(Math.abs(x1 - x0) / m + (x1 === x0 ? 0.07 : 0), 0.13, Math.abs(z1 - z0) / m + (z1 === z0 ? 0.07 : 0), i % 2 ? p.latao : p.tinta, { x: x0 + (x1 - x0) * a, y: 0.86, z: z0 + (z1 - z0) * a, r: 0 }); } k.barra([x0, 0.45, z0], [x1, 0.45, z1], 0.025, p.metal); };
  cerca(-17.4, 1.68, -11.9, 1.68); cerca(-10.1, 1.68, -9.57, 1.68); cerca(-9.57, 1.68, -9.57, 7.1);
  for (const x of [-11.9, -10.1]) { s.cil(0.07, 0.09, 1.5, p.tinta, { x, y: 0.75, z: 1.68 }); l.bola(0.12, p.laranja, { x, y: 1.56, z: 1.68, lados: 12 }); }
  s.caixa(0.75, 0.42, 0.42, p.vermelho, { x: -10.5, y: 0.21, z: 6.7, ry: 0.2, r: 0.05 }); k.barra([-10.75, 0.5, 6.72], [-10.25, 0.5, 6.62], 0.03, p.metal);

  // ---- Piano de cauda do saguão
  const cauda = new THREE.Shape(); cauda.moveTo(-0.75, -0.95); cauda.lineTo(0.75, -0.95); cauda.lineTo(0.75, 0.1); cauda.bezierCurveTo(0.75, 0.7, 0.1, 0.5, 0.05, 1.05); cauda.bezierCurveTo(0, 1.4, -0.75, 1.4, -0.75, 1); cauda.closePath();
  const chapa = (esp) => new THREE.ExtrudeGeometry(cauda, { depth: esp, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 2, curveSegments: 12 });
  const piano = new THREE.Matrix4().makeRotationY(-0.35).setPosition(10.2, 0, 3.6);
  s.por(chapa(0.24), p.tinta, { y: 0.62, rx: -Math.PI / 2, pai: piano }); k.por(chapa(0.02), p.latao, { y: 0.9, s: 1.01, rx: -Math.PI / 2, pai: piano }); s.por(chapa(0.05), p.escuro, { y: 0.98, s: 0.98, rx: -Math.PI / 2, pai: piano }); s.caixa(0.6, 0.36, 0.03, p.papel, { y: 1.22, z: 0.72, rx: -0.3, r: 0.01, pai: piano });
  s.caixa(1.5, 0.12, 0.34, p.tinta, { y: 0.66, z: 1.1, pai: piano }); s.caixa(1.34, 0.04, 0.2, p.creme, { y: 0.73, z: 1.12, r: 0.01, pai: piano }); for (let i = 0; i < 12; i++) if (i % 7 !== 2 && i % 7 !== 6) s.caixa(0.05, 0.04, 0.11, p.tinta, { x: -0.6 + i * 0.108, y: 0.765, z: 1.08, r: 0, pai: piano });
  for (const [x, z] of [[-0.62, 0.8], [0.62, 0.8], [-0.4, -0.95]]) k.cil(0.06, 0.04, 0.62, p.latao, { x, y: 0.31, z, lados: 10, pai: piano });
  s.caixa(0.8, 0.1, 0.4, p.vinho, { y: 0.5, z: 1.75, pai: piano }); for (const x of [-0.32, 0.32]) s.caixa(0.07, 0.46, 0.3, p.tinta, { x, y: 0.23, z: 1.75, pai: piano });

  // ---- Vasos do saguão
  for (const [x, z] of [[2.5, 6.7], [-8.7, 6.8], [9.6, 6.8]]) { s.torno([[0, 0], [0.3, 0], [0.42, 0.55], [0.36, 0.55], [0.3, 0.5], [0, 0.5]], p.vinho, { x, z, lados: 18 }); for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI * 2; s.bola(0.2, p.verde.clone().multiplyScalar(i % 2 ? 0.42 : 0.55), { x: x + Math.cos(a) * 0.26 * (i % 3 ? 1 : 0.3), y: 0.85 + (i % 4) * 0.14, z: z + Math.sin(a) * 0.26 * (i % 3 ? 1 : 0.3), sy: 1.8, rz: Math.cos(a) * -0.4, rx: Math.sin(a) * 0.4, lados: 8, aneis: 6 }); } }

  malha(s.montar(), matSolido); malha(k.montar(), matMetal); malha(l.montar(), matLuz, false);

  // ---- Roletes da esteira, que giram
  const geoRolete = (() => { const m = criarMontador(THREE); m.cil(0.07, 0.07, 0.84, p.mut, { rx: Math.PI / 2, lados: 10 }); m.caixa(0.02, 0.03, 0.8, p.escuro, { y: 0.065, r: 0 }); return guardar(m.montar()); })();
  const nRol = Math.floor((compr - 0.1) / 0.2);
  const roletes = new THREE.InstancedMesh(geoRolete, matMetal, nRol); roletes.receiveShadow = true; grupo.add(roletes); lixo.push(roletes);
  const mr = new THREE.Matrix4(); let giro = 0;
  const girar = () => { for (let i = 0; i < nRol; i++) { mr.makeRotationZ(giro).setPosition(ESTEIRA.x0 + 0.12 + i * 0.2, ESTEIRA.y - 0.05, ESTEIRA.z); roletes.setMatrixAt(i, mr); } roletes.instanceMatrix.needsUpdate = true; };
  girar();

  // ---- Luz do verify e feixe do pódio (brilhos transparentes)
  const texFeixe = tela(4, 64, (ctx) => { const g = ctx.createLinearGradient(0, 0, 0, 64); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.35, 'rgba(255,255,255,1)'); g.addColorStop(1, 'rgba(255,255,255,.1)'); ctx.fillStyle = g; ctx.fillRect(0, 0, 4, 64); });
  const matFeixe = guardar(new THREE.MeshBasicMaterial({ map: texFeixe, color: '#ffd9a0', transparent: true, opacity: p.claro ? 0.16 : 0.14, depthWrite: false, side: THREE.DoubleSide }));
  const feixe = new THREE.Mesh(guardar(new THREE.CylinderGeometry(0.5, 1.35, 4.2, 32, 1, true)), matFeixe); feixe.position.set(C.podio.x, C.altura + 2.2, C.podio.z); grupo.add(feixe);
  const matVerify = guardar(new THREE.MeshBasicMaterial({ color: p.agyClaro, transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide }));
  const cortinaVerify = new THREE.Mesh(guardar(new THREE.PlaneGeometry(1.1, 0.95)), matVerify); cortinaVerify.rotation.y = Math.PI / 2; cortinaVerify.position.set(ESTEIRA.portico, 1.28, ESTEIRA.z); grupo.add(cortinaVerify);

  // ---- Clarão das arandelas e dos monitores
  const texClarao = tela(64, 64, (ctx) => { const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.4, 'rgba(255,255,255,.35)'); g.addColorStop(1, 'rgba(255,255,255,0)'); ctx.fillStyle = g; ctx.fillRect(0, 0, 64, 64); });
  const clarao = (cor, opacity) => guardar(new THREE.MeshBasicMaterial({ map: texClarao, color: cor, transparent: true, opacity, depthWrite: false, blending: p.claro ? THREE.NormalBlending : THREE.AdditiveBlending, toneMapped: false }));
  const matArandela = clarao('#ffcf8a', p.claro ? 0.5 : 0.42); const geoClarao = guardar(new THREE.PlaneGeometry(1, 1));
  for (const x of ARANDELAS) { const m = new THREE.Mesh(geoClarao, matArandela); m.position.set(x, 2.75, MUNDO.z0 + 0.28); m.scale.set(3.4, 3, 1); grupo.add(m); }
  const matPorta = clarao('#ffcf8a', p.claro ? 0.35 : 0.3); const raio = new THREE.Mesh(geoClarao, matPorta); raio.rotation.x = -Math.PI / 2; raio.position.set(MUNDO.x0 + 1.6, 0.02, -3.8); raio.scale.set(4.6, 4, 1); grupo.add(raio);
  const matBrilho = clarao(p.agyClaro, p.claro ? 0.25 : 0.4);

  // ---- Nomes no piso (um atlas, um material)
  const ids = Object.keys(ZONAS); const texNomes = tela(1024, ids.length * 128, () => {}); texNomes.generateMipmaps = true;
  const matNomes = guardar(new THREE.MeshBasicMaterial({ map: texNomes, transparent: true, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  const pintarNomes = (lingua) => {
    const ctx = texNomes.ctx; ctx.clearRect(0, 0, 1024, ids.length * 128); ctx.textBaseline = 'middle'; ctx.textAlign = 'left'; ctx.font = `600 84px ${FONTE}`;
    ids.forEach((id, i) => { ctx.fillStyle = id === 'aprovacao' ? '#f3ece0' : css(p.claro ? p.tinta : p.creme); ctx.globalAlpha = p.claro ? 0.82 : 0.9; ctx.fillText((NOMES[lingua] || NOMES.en)[id], 12, i * 128 + 68); });
    ctx.globalAlpha = 1; texNomes.needsUpdate = true;
  };
  pintarNomes(idioma);
  const nomesPiso = [];
  ids.forEach((id, i) => {
    const g = new THREE.PlaneGeometry(7.2, 0.9); const uv = g.attributes.uv; for (let j = 0; j < 4; j++) uv.setY(j, 1 - (i + (1 - uv.getY(j))) / ids.length);
    const z = ZONAS[id]; const pl = new THREE.Mesh(guardar(g), matNomes); pl.rotation.x = -Math.PI / 2; pl.renderOrder = 1;
    pl.position.set(z.x0 + 3.75 + ({ aprovacao: 0.2, docs: 0.85 }[id] || 0), id === 'aprovacao' ? C.altura + 0.03 : 0.012, z.z1 - (id === 'aprovacao' ? 1.7 : z.z1 > 5 ? 0.75 : 0.55)); grupo.add(pl); nomesPiso.push(pl);
  });

  // ---- Placar na parede do fundo
  const texPlacar = tela(640, 240, (ctx) => pintarPlacar(ctx, 640, 240, p, {}));
  const matPlacar = guardar(new THREE.MeshBasicMaterial({ map: texPlacar, toneMapped: false }));
  const quadro = criarMontador(THREE); quadro.caixa(4.9, 1.98, 0.16, p.latao, { x: 0, y: 2.3, z: MUNDO.z0 + 0.06, r: 0.05 });
  malha(quadro.montar(), matMetal);
  const pl = new THREE.Mesh(guardar(new THREE.PlaneGeometry(4.7, 1.76)), matPlacar); pl.position.set(0, 2.3, MUNDO.z0 + 0.16); grupo.add(pl);

  // ---- Bancadas (refeitas quando muda o número de devs) e caixas paradas
  const texCodigo = tela(160, 208, (ctx) => pintarCodigo(ctx, 160, 208, p)); texCodigo.wrapT = THREE.RepeatWrapping; texCodigo.repeat.set(1, 0.5);
  const matTela = guardar(new THREE.MeshBasicMaterial({ map: texCodigo, toneMapped: false }));
  const matTelaParada = guardar(new THREE.MeshBasicMaterial({ color: p.claro ? '#48536a' : '#1c2535' }));
  const geoTela = guardar(new THREE.PlaneGeometry(0.9, 0.56));
  const geoBancada = (() => {
    const b = criarMontador(THREE); const m = criarMontador(THREE); const z = criarMontador(THREE);
    b.caixa(2, 0.09, 0.92, p.madeira, { y: 0.86, r: 0.035 }); for (const x of [-0.86, 0.86]) b.caixa(0.1, 0.82, 0.8, p.madeiraEscura, { x, y: 0.41 }); b.caixa(1.7, 0.4, 0.06, p.madeiraEscura, { y: 0.6, z: -0.3 });
    b.caixa(0.98, 0.64, 0.07, p.escuro, { x: 0.42, y: 1.36, z: -0.22, ry: 0.12 }); m.caixa(0.08, 0.2, 0.08, p.metal, { x: 0.42, y: 0.98, z: -0.26 }); m.caixa(0.36, 0.03, 0.24, p.metal, { x: 0.42, y: 0.915, z: -0.22 });
    b.caixa(0.56, 0.035, 0.2, p.escuro, { x: -0.2, y: 0.92, z: 0.22, r: 0.012 }); b.caixa(0.1, 0.03, 0.15, p.escuro, { x: 0.28, y: 0.92, z: 0.24, r: 0.012 });
    b.cil(0.065, 0.055, 0.14, p.claude, { x: 0.78, y: 0.97, z: 0.22 }); b.caixa(0.34, 0.06, 0.44, p.papel, { x: -0.72, y: 0.93, z: 0.14, ry: 0.2, r: 0.01 });
    m.barra([-0.8, 0.9, -0.32], [-0.8, 1.4, -0.32], 0.022, p.latao); m.barra([-0.8, 1.4, -0.32], [-0.5, 1.52, -0.16], 0.022, p.latao); m.cil(0.05, 0.15, 0.15, p.latao, { x: -0.48, y: 1.48, z: -0.15, rz: -0.2 }); z.bola(0.085, new THREE.Color('#ffe2ae'), { x: -0.47, y: 1.41, z: -0.15, lados: 10 });
    return [guardar(b.montar()), guardar(m.montar()), guardar(z.montar())];
  })();
  const geoCaixa = guardar(criarCaixa(THREE, p, p.madeira));
  const grupoBancadas = new THREE.Group(); grupo.add(grupoBancadas);
  const soltas = { fila: new THREE.InstancedMesh(geoCaixa, matSolido, 9), conserto: new THREE.InstancedMesh(guardar(criarCaixa(THREE, p, p.vermelho.clone().multiplyScalar(0.75))), matSolido, 9) };
  for (const i of Object.values(soltas)) { i.castShadow = true; i.receiveShadow = true; i.count = 0; grupo.add(i); lixo.push(i); }
  let telas = []; let nBanc = -1;
  function refazerBancadas(n) {
    if (n === nBanc) return;
    nBanc = n; grupoBancadas.clear(); telas = [];
    for (const b of bancadas(n)) {
      const g = new THREE.Group(); g.position.set(b.x, 0, b.z); g.scale.setScalar(b.escala); grupoBancadas.add(g);
      geoBancada.forEach((geo, i) => { const m = new THREE.Mesh(geo, [matSolido, matMetal, matLuz][i]); m.castShadow = i < 2; m.receiveShadow = i < 2; g.add(m); });
      const t = new THREE.Mesh(geoTela, matTelaParada); t.position.set(0.424, 1.36, -0.18); t.rotation.y = 0.12; g.add(t); telas.push(t);
      const b2 = new THREE.Mesh(geoClarao, matBrilho); b2.rotation.x = -Math.PI / 2; b2.position.set(0.3, 0.915, 0.1); b2.scale.set(1.5, 0.9, 1); g.add(b2); t.brilho = b2;
    }
  }
  const pilha = (inst, n, onde) => { inst.count = Math.min(n, 9); for (let i = 0; i < inst.count; i++) { const [x, y, z, ry] = onde(i); mr.makeRotationY(ry).setPosition(x, y, z); inst.setMatrixAt(i, mr); } inst.instanceMatrix.needsUpdate = true; };
  let placarAntes = ''; let esteiraAtiva = false; let alguemNaTela = false; let parada = false;

  return {
    grupo,
    /** Reflete a cena nos objetos: telas acesas, pilhas, placar. `contagens` vem do movimento (assentos em uso). */
    atualizar(cena, contagens) {
      parada = !!cena.parada;
      refazerBancadas(contagens.build || 0);
      const acesas = new Set(cena.agentes.filter((a) => a.estacao === 'build' && a.status === 'trabalhando').map((a) => a.assento));
      telas.forEach((t, i) => { t.brilho.visible = acesas.has(i) && !parada; t.material = t.brilho.visible ? matTela : matTelaParada; });
      alguemNaTela = acesas.size > 0 && !parada;
      const hub = cena.agentes.find((a) => a.chave === 'hub');
      esteiraAtiva = !parada && ['trabalhando', 'pensando'].includes(hub?.status) && cena.placar?.estagio !== 'e2e';
      matVerify.opacity = esteiraAtiva ? 0.42 : 0.16;
      matApp.color.setScalar(cena.agentes.some((a) => a.estacao === 'e2e') && !parada ? 1 : 0.42);
      pilha(soltas.fila, cena.fila?.mostradas || 0, (i) => [PALETE.x - 0.42 + (i % 2) * 0.84, 0.46 + Math.floor(i / 4) * 0.5, PALETE.z - 0.36 + (Math.floor(i / 2) % 2) * 0.74, (i * 37 % 7 - 3) * 0.04]);
      pilha(soltas.conserto, cena.conserto?.length || 0, (i) => [-16.6 + (i % 3) * 1.05, 0.24 + Math.floor(i / 6) * 0.5, 5 - (Math.floor(i / 3) % 2) * 0.95, (i * 53 % 9 - 4) * 0.09]);
      const ass = JSON.stringify(cena.placar || {});
      if (ass !== placarAntes) { placarAntes = ass; pintarPlacar(texPlacar.ctx, 640, 240, p, cena.placar || {}); texPlacar.needsUpdate = true; }
    },
    idioma: pintarNomes,
    /** Nomes no piso só quando dá para ler; de longe, a camada escreve os nomes na tela. */
    nomes(visiveis) { for (const m of nomesPiso) m.visible = visiveis; },
    /** Liga a esteira por causa de uma caixa passando, mesmo com o hub quieto. */
    animar(dt, caixaNaEsteira) {
      if (esteiraAtiva || caixaNaEsteira) { giro -= dt * 0.006; girar(); }
      if (alguemNaTela) texCodigo.offset.y = (texCodigo.offset.y - dt * 0.00009) % 1;
    },
    get emLaco() { return !parada && (esteiraAtiva || alguemNaTela); },
    destruir() { for (const x of lixo) x.dispose(); grupo.clear(); },
  };
}

/** Caixa de papelão com fita e selo, usada nas pilhas e nas entregas. */
export function criarCaixa(THREE, p, cor, fita = p.creme) {
  const m = criarMontador(THREE);
  m.caixa(0.62, 0.46, 0.5, cor, { r: 0.025 }); m.caixa(0.635, 0.475, 0.1, fita, { r: 0.01 }); m.caixa(0.16, 0.13, 0.012, p.papel, { x: 0.18, y: -0.06, z: 0.251, r: 0 });
  return m.montar();
}
