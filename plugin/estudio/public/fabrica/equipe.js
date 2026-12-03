// Bonecos da equipe e caixas em trânsito. Cada boneco: tronco e cabeça (cor do motor, acessório do papel), braços e pernas que
// posam por status, sinal acima da cabeça e anel no chão. As geometrias são compartilhadas por papel e motor.
import { DOCA, ESTACOES, ESTEIRA, MESA_REVISAO, bancadas, roteiro } from './movimento.js';
import { criarCaixa, criarMontador } from './mundo.js';

const TAM = 1.5; // bonecos maiores que a escala do galpão, para ler de longe
export const ALTURA = 1.72 * TAM;
const EM_LACO = new Set(['trabalhando', 'pensando', 'esperando_voce']);
const PELE = ['#f0c8a0', '#d9a273', '#a86f47', '#f3d3b3', '#c48a5c'];
const motorDe = (a) => { const m = `${a.motor || ''}`.toLowerCase(); return a.chave === 'hub' || a.papel === 'hub' ? 'hub' : /claude/.test(m) ? 'claude' : /opencode/.test(m) ? 'opencode' : /agy|antigravity/.test(m) ? 'agy' : 'hub'; };
const papelDe = (a) => (a.chave === 'orq' ? 'orq' : a.chave === 'hub' ? 'hub' : /^dev/.test(a.papel || a.chave) ? 'dev' : a.papel || a.chave);

/** Geometrias de um boneco: corpo, cabeça, braço, perna e o que vai em cada mão. */
function moldar(THREE, p, papel, cor, pele) {
  const m = () => criarMontador(THREE); const escura = cor.clone().multiplyScalar(0.72); const r = {};
  const metronomo = papel === 'hub';
  if (metronomo) {
    const c = m();
    c.por(new THREE.CylinderGeometry(0.24, 0.52, 1.2, 4, 1), cor, { y: 0.8, ry: Math.PI / 4 }); c.caixa(0.86, 0.16, 0.86, p.madeiraEscura, { y: 0.14, r: 0.05 }); c.caixa(0.4, 0.1, 0.4, p.latao, { y: 1.43, r: 0.04 });
    const face = new THREE.Matrix4().makeRotationX(-0.158).setPosition(0, 0.82, 0.275);
    c.caixa(0.36, 0.86, 0.05, p.creme, { pai: face, r: 0.03 }); for (let i = 0; i < 6; i++) c.caixa(i % 2 ? 0.1 : 0.16, 0.016, 0.01, p.tinta, { y: -0.3 + i * 0.09, z: 0.028, r: 0, pai: face });
    for (const x of [-0.085, 0.085]) c.bola(0.042, p.tinta, { x, y: 0.31, z: 0.02, pai: face, lados: 10, sy: 1.25 });
    for (const x of [-0.34, 0.34]) for (const z of [-0.34, 0.34]) c.bola(0.09, p.tinta, { x, y: 0.07, z, lados: 10 });
    r.corpo = c.montar();
    const b = m(); b.barra([0, 0, 0], [0, 0.95, 0], 0.022, p.latao); b.caixa(0.15, 0.13, 0.06, p.vinho, { y: 0.62, r: 0.02 }); r.pendulo = b.montar();
    return r;
  }
  const orq = papel === 'orq';
  const c = m();
  // Casaca em sino, com abas atrás, peitilho e gravata.
  c.torno([[0, 0.42], [0.27, 0.42], [0.315, 0.5], [0.29, 0.72], [0.27, 0.95], [0.235, 1.08], [0.13, 1.15], [0, 1.16]], cor, { lados: 20, sz: 0.84 });
  for (const x of [-0.095, 0.095]) c.caixa(0.18, orq ? 0.56 : 0.42, 0.06, cor, { x, y: orq ? 0.4 : 0.47, z: -0.235, rx: 0.1, r: 0.028 });
  c.por(new THREE.CylinderGeometry(0.135, 0.035, 0.42, 3, 1), p.creme, { y: 0.93, z: 0.175, ry: 0, sz: 0.5, rx: -0.12 });
  for (const x of [-0.055, 0.055]) c.por(new THREE.ConeGeometry(0.055, 0.1, 8), orq ? p.vinho : escura, { x, y: 1.09, z: 0.225, rz: x > 0 ? Math.PI / 2 : -Math.PI / 2 });
  for (const y of [0.64, 0.76]) c.bola(0.026, p.latao, { y, z: 0.262, lados: 8 });
  if (papel === 'dev') { c.caixa(0.5, 0.1, 0.45, p.madeiraEscura, { y: 0.56, r: 0.04 }); c.caixa(0.1, 0.16, 0.08, p.latao, { x: 0.26, y: 0.5, z: 0.1, r: 0.02 }); }
  if (papel === 'document') c.caixa(0.06, 0.62, 0.05, p.madeiraEscura, { y: 0.82, z: 0.22, rz: 0.62, r: 0.02 });
  r.corpo = c.montar();
  // Cabeça (origem no pescoço).
  const h = m();
  h.cil(0.09, 0.1, 0.12, pele, { y: 0.03, lados: 12 }); h.bola(0.285, pele, { y: 0.28, sy: 0.96, lados: 24, aneis: 18 });
  for (const x of [-0.1, 0.1]) { h.bola(0.036, p.tinta, { x, y: 0.29, z: 0.262, sy: 1.35, sz: 0.5, lados: 10 }); h.bola(0.06, pele, { x: x * 2.8, y: 0.26, lados: 10 }); h.bola(0.045, new THREE.Color('#e58f78'), { x: x * 1.65, y: 0.2, z: 0.225, sz: 0.35, lados: 10 }); }
  h.bola(0.032, pele.clone().multiplyScalar(0.9), { y: 0.24, z: 0.285, lados: 8 });
  const cabelo = new THREE.Color({ orq: '#e9e6e1', reviewer: '#3a2a22', tester: '#7a3b1e', document: '#2a2430' }[papel] || '#4a3223');
  if (orq) for (const [x, y, z, t] of [[0, 0.5, -0.06, 0.2], [-0.2, 0.42, -0.06, 0.17], [0.2, 0.42, -0.06, 0.17], [-0.27, 0.27, -0.1, 0.14], [0.27, 0.27, -0.1, 0.14], [0, 0.34, -0.22, 0.2], [-0.15, 0.2, -0.24, 0.14], [0.15, 0.2, -0.24, 0.14], [0.08, 0.53, 0.1, 0.12]]) h.bola(t, cabelo, { x, y, z, lados: 12, aneis: 9 });
  else h.bola(0.3, cabelo, { y: 0.3, z: -0.03, ate: 1.5, rx: -0.45, lados: 22 });
  if (papel === 'dev') {
    h.bola(0.325, p.latao, { y: 0.4, ate: Math.PI / 2, lados: 24 }); h.cil(0.365, 0.365, 0.035, p.latao, { y: 0.405, z: 0.015, lados: 26 });
    h.anel(0.318, 0.032, p.creme, { y: 0.4, ry: Math.PI / 2, arco: Math.PI, lados: 18 }); h.caixa(0.12, 0.1, 0.04, p.creme, { y: 0.52, z: 0.3, rx: -0.35, r: 0.02 });
  } else if (papel === 'reviewer') {
    for (const x of [-0.11, 0.11]) h.anel(0.078, 0.017, p.tinta, { x, y: 0.29, z: 0.28, lados: 18 }); h.caixa(0.07, 0.02, 0.02, p.tinta, { y: 0.3, z: 0.3, r: 0 });
    h.bola(0.13, cabelo, { y: 0.57, z: -0.12, lados: 12 });
  } else if (papel === 'tester') {
    h.bola(0.315, p.verde.clone().multiplyScalar(0.62), { y: 0.33, ate: Math.PI / 2, lados: 22 }); h.caixa(0.34, 0.035, 0.22, p.verde.clone().multiplyScalar(0.5), { y: 0.36, z: 0.36, r: 0.015 }); h.bola(0.035, p.creme, { y: 0.645, lados: 8 });
  } else if (papel === 'document') {
    h.bola(0.33, p.vinho, { y: 0.45, x: 0.05, sy: 0.42, rz: -0.22, lados: 22 }); h.bola(0.035, p.vinho, { x: 0.1, y: 0.61, lados: 8 }); h.barra([0.27, 0.36, 0.14], [0.31, 0.3, -0.18], 0.02, p.laranja);
  }
  r.cabeca = h.montar();
  // Braço e perna (origem na junta).
  const b = m(); b.capsula(0.082, 0.25, cor, { y: -0.17 }); b.cil(0.088, 0.088, 0.05, p.creme, { y: -0.32, lados: 14 }); b.bola(0.088, pele, { y: -0.41, lados: 14 }); r.braco = b.montar();
  const q = m(); q.capsula(0.1, 0.22, p.tinta, { y: -0.18 }); q.caixa(0.19, 0.12, 0.3, p.tinta, { y: -0.36, z: 0.05, r: 0.05 }); r.perna = q.montar();
  // Na mão direita e na esquerda (origem na mão).
  const d = m(); const e = m();
  if (orq) { d.barra([0, 0, 0], [0, 0.05, 0.62], 0.016, p.creme); d.barra([0, -0.01, -0.08], [0, 0.01, 0.1], 0.036, p.latao); }
  if (papel === 'tester') { d.barra([0, 0, -0.03], [0, 0.02, 0.24], 0.03, p.madeiraEscura); d.anel(0.15, 0.028, p.latao, { y: 0.03, z: 0.4, rx: Math.PI / 2, lados: 24 }); d.cil(0.14, 0.14, 0.012, new THREE.Color('#cfe4ff'), { y: 0.03, z: 0.4, lados: 20 }); }
  if (papel === 'reviewer') { e.caixa(0.4, 0.03, 0.52, p.madeiraEscura, { x: -0.06, y: 0.06, z: 0.1, r: 0.012 }); e.caixa(0.34, 0.02, 0.44, p.papel, { x: -0.06, y: 0.08, z: 0.09, r: 0.004 }); e.caixa(0.16, 0.05, 0.07, p.latao, { x: -0.06, y: 0.09, z: 0.33, r: 0.015 }); d.barra([0, 0.02, 0], [0.02, 0.14, 0.12], 0.018, p.vermelho); }
  if (papel === 'document') { e.caixa(0.36, 0.07, 0.46, p.vinho, { x: -0.05, y: 0.07, z: 0.08, r: 0.02 }); e.caixa(0.31, 0.075, 0.42, p.papel, { x: -0.03, y: 0.075, z: 0.08, r: 0.006 }); d.barra([0, 0.02, 0], [0.02, 0.16, 0.1], 0.02, p.laranja); }
  if (!d.vazio) r.maoD = d.montar();
  if (!e.vazio) r.maoE = e.montar();
  return r;
}

/** Sinal acima da cabeça: forma diferente por status, além da cor. */
function sinal(THREE, status) {
  const m = criarMontador(THREE); const c = new THREE.Color('#ffffff');
  if (status === 'trabalhando') m.bola(0.085, c, { lados: 14 });
  else if (status === 'pensando') for (let i = 0; i < 3; i++) m.bola(0.05 + i * 0.016, c, { x: -0.16 + i * 0.16, lados: 12 });
  else if (status === 'esperando_voce') { m.capsula(0.062, 0.2, c, { y: 0.14 }); m.bola(0.075, c, { y: -0.11, lados: 12 }); }
  else if (status === 'bloqueado') { m.anel(0.15, 0.04, c, { lados: 26 }); m.caixa(0.22, 0.07, 0.06, c, { r: 0.02 }); }
  else if (status === 'falhou') { m.caixa(0.34, 0.08, 0.07, c, { rz: 0.78, r: 0.03 }); m.caixa(0.34, 0.08, 0.07, c, { rz: -0.78, r: 0.03 }); }
  else if (status === 'entregou') { m.barra([-0.15, 0, 0], [-0.04, -0.12, 0], 0.042, c); m.barra([-0.04, -0.12, 0], [0.17, 0.14, 0], 0.042, c); m.bola(0.042, c, { x: -0.04, y: -0.12, lados: 8 }); }
  else return null;
  return m.montar();
}

/** Ângulos da pose: braços (frente, abertura), cabeça (baixa, vira), tronco e balanço. `t` em segundos. */
function pose(f, t) {
  const { status, papel, andando, levando } = f; const o = Math.sin(t * 2.2 + f.fase);
  let r = { dx: 0.05, dz: 0.12, ex: 0.05, ez: -0.12, cx: 0, cy: 0, inc: 0, pd: 0, pe: 0, y: 0, dl: 1 };
  if (status === 'trabalhando') {
    if (papel === 'orq') { const b = t * 3.1; r = { ...r, dx: -1.55 + Math.sin(b * 2) * 0.42, dz: 0.2 + Math.sin(b) * 0.55, ex: -0.95 + Math.sin(b * 2 + 0.6) * 0.22, ez: -0.4, cy: Math.sin(b / 2) * 0.22, y: Math.abs(Math.sin(b)) * 0.02 }; }
    else if (papel === 'tester') r = { ...r, dx: -1.35 + o * 0.12, dz: 0.1 + o * 0.22, ex: -0.5, ez: -0.25, cy: o * 0.15, inc: 0.08 };
    else if (papel === 'dev') { const b = t * 11 + f.fase; r = { ...r, dx: -1.12 + Math.sin(b) * 0.09, dz: -0.16, ex: -1.12 + Math.sin(b + 2.1) * 0.09, ez: 0.16, cx: 0.14 + o * 0.03, inc: 0.07 }; }
    else r = { ...r, dx: -1.2 + Math.sin(t * 7 + f.fase) * 0.1, dz: -0.35 + Math.sin(t * 3.4) * 0.12, ex: -1.05, ez: 0.1, cx: 0.22, cy: o * 0.08 };
  } else if (status === 'pensando') r = { ...r, dx: -2.15, dz: -0.42, ex: -0.75, ez: 0.45, cx: -0.1 + o * 0.04, cy: 0.22 + o * 0.12 };
  else if (status === 'esperando_voce') r = { ...r, dx: -2.95, dz: 0.5 + Math.sin(t * 5.5) * 0.2, dl: 1.35, ex: 0.1, ez: -0.18, cx: -0.14, y: Math.max(0, Math.sin(t * 5.5)) * 0.025 };
  else if (status === 'bloqueado') r = { ...r, dx: -1.15, dz: -0.95, ex: -1.15, ez: 0.95, cx: 0.12 };
  else if (status === 'falhou') r = { ...r, dx: -0.42, dz: 0.02, ex: -0.42, ez: -0.02, cx: 0.28, inc: 0.2, y: -0.03 };
  else if (status === 'entregou') r = { ...r, dx: -1.75, dz: 0.2, ex: 0.1, ez: -0.35, cx: -0.12 };
  else r = { ...r, dx: 0.32, ex: 0.32 };
  if (andando) { const b = Math.sin(t * 10 + f.fase); r = { ...r, pd: b * 0.7, pe: -b * 0.7, dx: -b * 0.6, ex: b * 0.6, dz: 0.1, ez: -0.1, cx: 0, cy: 0, inc: 0.05, y: Math.abs(Math.cos(t * 10 + f.fase)) * 0.035 }; }
  if (levando) r = { ...r, dx: -1.25, dz: -0.1, ex: -1.25, ez: 0.1 };
  return r;
}

export function criarEquipe(THREE, { paleta: p, mov, reduzido = false, azimute: rumoDaCamera = 0.7 }) {
  let azimute = rumoDaCamera;
  const grupo = new THREE.Group(); const lixo = []; const guardar = (x) => { lixo.push(x); return x; };
  const matCorpo = guardar(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72 }));
  const CORES = { trabalhando: p.verde, pensando: p.destaque, esperando_voce: p.espera, bloqueado: p.vermelho, falhou: p.vermelho, entregou: p.verde, ocioso: p.mut };
  const sinais = {}; const aneis = {};
  const geoAnel = guardar(new THREE.RingGeometry(0.4, 0.52, 40)); const geoDisco = guardar(new THREE.CircleGeometry(0.4, 32)); const geoSel = guardar(new THREE.RingGeometry(0.72, 0.84, 48));
  for (const [st, c] of Object.entries(CORES)) {
    const g = sinal(THREE, st); const cor = p.claro && st !== 'ocioso' ? c.clone().multiplyScalar(0.92) : c;
    if (g) sinais[st] = { geo: guardar(g), mat: guardar(new THREE.MeshBasicMaterial({ color: cor, toneMapped: false })) };
    aneis[st] = { anel: guardar(new THREE.MeshBasicMaterial({ color: cor, transparent: true, opacity: st === 'ocioso' ? 0.35 : 0.95, depthWrite: false, toneMapped: false })), disco: guardar(new THREE.MeshBasicMaterial({ color: cor, transparent: true, opacity: st === 'ocioso' ? 0.08 : 0.24, depthWrite: false, toneMapped: false })) };
  }
  const matSel = guardar(new THREE.MeshBasicMaterial({ color: p.claro ? p.vinho : p.creme, transparent: true, opacity: 0.95, depthWrite: false, toneMapped: false }));
  const anelSel = new THREE.Mesh(geoSel, matSel); anelSel.rotation.x = -Math.PI / 2; anelSel.visible = false; anelSel.renderOrder = 3; grupo.add(anelSel);
  // Facho âmbar sobre quem espera o dono: some para cima.
  const geoFacho = guardar(new THREE.CylinderGeometry(0.95, 0.8, 5.5, 32, 1, true)); geoFacho.translate(0, 2.75, 0);
  geoFacho.setAttribute('color', new THREE.Float32BufferAttribute([...geoFacho.attributes.position.array].flatMap((_, i, v) => (i % 3 ? [] : v[i + 1] > 1 ? [0, 0, 0] : [p.espera.r, p.espera.g, p.espera.b])), 3));
  const facho = new THREE.Mesh(geoFacho, guardar(new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.26, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false, toneMapped: false }))); facho.visible = false; facho.renderOrder = 4; grupo.add(facho);
  const moldes = new Map(); const figuras = new Map();
  let selecionado = null; let parada = false; let t = 0;
  // Parada com a caixa aprovada ainda a caminho: ela sai pela doca primeiro, e só então todos param.
  let saideira = null; let demanda;

  const moldeDe = (papel, motor, i) => { const k = `${papel}|${motor}|${i}`; if (!moldes.has(k)) { const r = moldar(THREE, p, papel, p[motor], new THREE.Color(PELE[i])); Object.values(r).forEach(guardar); moldes.set(k, r); } return moldes.get(k); };
  const peca = (geo, pai, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, matCorpo); m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; pai.add(m); return m; };

  function montar(a) {
    const papel = papelDe(a); const motor = motorDe(a); const n = [...a.chave].reduce((s, c) => s + c.charCodeAt(0), 0);
    const g = moldeDe(papel, motor, n % PELE.length); const raiz = new THREE.Group(); const f = { raiz, papel, motor, fase: n % 7, escala: reduzido ? 1 : 0, p: null, rumo: 0, sinalDe: null };
    f.tronco = new THREE.Group(); raiz.add(f.tronco); peca(g.corpo, f.tronco);
    if (g.pendulo) f.pendulo = peca(g.pendulo, f.tronco, 0, 0.42, 0.42);
    else {
      f.cabeca = peca(g.cabeca, f.tronco, 0, 1.14, 0.01);
      f.bd = peca(g.braco, f.tronco, -0.3, 1.03, 0); f.be = peca(g.braco, f.tronco, 0.3, 1.03, 0);
      f.pd = peca(g.perna, raiz, -0.12, 0.43, 0); f.pe = peca(g.perna, raiz, 0.12, 0.43, 0);
      if (g.maoD) peca(g.maoD, f.bd, 0, -0.43, 0); if (g.maoE) peca(g.maoE, f.be, 0, -0.43, 0);
    }
    f.sinal = new THREE.Mesh(geoDisco, matSel); f.sinal.visible = false; grupo.add(f.sinal);
    f.anel = new THREE.Mesh(geoAnel, aneis.ocioso.anel); f.disco = new THREE.Mesh(geoDisco, aneis.ocioso.disco);
    for (const [m, o] of [[f.disco, 1], [f.anel, 2]]) { m.rotation.x = -Math.PI / 2; m.renderOrder = o; grupo.add(m); }
    grupo.add(raiz);
    return f;
  }
  function desmontar(chave) { const f = figuras.get(chave); if (!f) return; grupo.remove(f.raiz, f.sinal, f.anel, f.disco); figuras.delete(chave); }

  // ---- Caixas em trânsito
  const geoCaixas = { tarefa: guardar(criarCaixa(THREE, p, p.madeira, p.agy)), entrega: guardar(criarCaixa(THREE, p, p.madeira, p.latao)), gaps: guardar(criarCaixa(THREE, p, p.madeira, p.vermelho)), aprovada: guardar(criarCaixa(THREE, p, p.vinho, p.latao)) };
  const geoCarro = (() => { const m = criarMontador(THREE); m.caixa(0.74, 0.09, 0.6, p.metal, { y: 0.17, r: 0.03 }); m.caixa(0.1, 0.05, 0.5, p.agyClaro, { x: 0.35, y: 0.19, r: 0.015 }); for (const x of [-0.26, 0.26]) for (const z of [-0.24, 0.24]) m.cil(0.09, 0.09, 0.08, p.tinta, { x, y: 0.09, z, rx: Math.PI / 2, lados: 12 }); return guardar(m.montar()); })();
  const caixas = []; let vistas = null;
  const lugarXZ = (id) => mov.planta.lugares.get(id);
  function pontoDoSalto(id) {
    if (id === 'mesa') return { x: MESA_REVISAO.x - 0.1, y: MESA_REVISAO.y + 0.24, z: MESA_REVISAO.z - 0.1 };
    const [e, i] = String(id).split(':');
    if (e === 'build') { const b = bancadas(mov.contagens.build)[Number(i)]; if (b) return { x: b.x - 0.62 * b.escala, y: 1.14 * b.escala, z: b.z + 0.05 * b.escala }; }
    const l = lugarXZ(id);
    return l ? { x: l.x + Math.sin(l.rumo) * 0.5, y: 1, z: l.z + Math.cos(l.rumo) * 0.5 } : null;
  }
  function novaCaixa(c, cena) {
    const alvoDe = (ref) => { const a = cena.agentes.find((x) => x.chave === ref); return a ? `${a.estacao}:${a.assento}` : null; };
    const lugarDe = (ref, ponta) => {
      const atual = ponta === 'de' && mov.tem(ref) ? mov.posicao(ref).lugar : null;
      const id = atual && !atual.startsWith('espera:') && !atual.startsWith('carga:') ? atual : alvoDe(ref) || (ESTACOES.includes(ref) ? { entrada: 'porta', entrega: 'doca', integracao: 'carga:2' }[ref] || `${ref}:0` : null);
      return id && mov.planta.lugares.has(id) ? id : null;
    };
    const raiz = new THREE.Group(); const m = new THREE.Mesh(geoCaixas[c.tipo] || geoCaixas.tarefa, matCorpo); m.castShadow = true; m.receiveShadow = true; raiz.add(m);
    const carro = new THREE.Mesh(geoCarro, matCorpo); carro.castShadow = true; carro.visible = false; raiz.add(carro); raiz.visible = false; grupo.add(raiz);
    caixas.push({ id: c.id, de: c.de, para: c.para, aprovada: c.tipo === 'aprovada', chave: `caixa:${c.id}`, passos: roteiro(c, lugarDe), i: 0, t: 0, raiz, caixa: m, carro, pos: null, origem: null });
  }
  const porEm = (c, x, y, z, ry = 0) => { c.pos = { x, y, z }; c.raiz.visible = true; c.raiz.position.set(x, 0, z); c.raiz.rotation.y = ry; c.caixa.position.y = y; };
  const seguir = (c) => { c.i++; c.t = 0; c.comecou = false; c.carro.visible = false; };
  /** Um passo do roteiro de uma caixa. Devolve false quando ela acabou. */
  function passoCaixa(c, dt, agora, eventos) {
    const s = c.passos[c.i];
    if (!s) return false;
    c.t += dt;
    if (s.tipo === 'levar') {
      const f = figuras.get(s.chave);
      if (!c.comecou) { c.comecou = true; if (!f || !mov.missao(s.chave, ['carga:0', 'carga:1', 'carga:2'], agora)) { if (f?.pendente) { mov.ir(s.chave, f.pendente, agora); f.pendente = null; } seguir(c); return true; } f.levando = c; }
      const ch = eventos.find((e) => e.tipo === 'chegou' && e.chave === s.chave && e.lugar.startsWith('carga:'));
      if (ch || c.t > 30000 || !f || f.levando !== c) { if (f?.levando === c) { f.levando = null; if (f.pendente) { mov.ir(s.chave, f.pendente, agora); f.pendente = null; } } const l = lugarXZ(ch?.lugar || 'carga:1'); porEm(c, l.x, ESTEIRA.y + 0.24, ESTEIRA.z); seguir(c); }
      else { const r = f.raiz; porEm(c, r.position.x + Math.sin(f.rumo) * 0.6, r.position.y + 1.05, r.position.z + Math.cos(f.rumo) * 0.6, f.rumo); }
    } else if (s.tipo === 'esteira' || s.tipo === 'doca') {
      const E = s.tipo === 'esteira' ? { x0: ESTEIRA.x0 + 0.5, x1: ESTEIRA.x1 - 0.1, y: ESTEIRA.y, z: ESTEIRA.z } : { x0: DOCA.x0 + 0.3, x1: DOCA.fim, y: DOCA.y, z: DOCA.z };
      if (!c.comecou) { c.comecou = true; c.x0 = s.desde ? ESTEIRA.portico : s.tipo === 'esteira' && c.pos ? c.pos.x : E.x0; }
      if (s.ate) E.x1 = ESTEIRA.portico;
      const x = c.x0 + c.t * 0.0011; porEm(c, Math.min(x, E.x1), E.y + 0.24, E.z);
      if (x >= E.x1) seguir(c);
    } else if (s.tipo === 'carrinho') {
      if (!c.comecou) { c.comecou = true; if (!mov.carrinho(c.chave, s.de, s.para)) { seguir(c); return true; } }
      if (eventos.some((e) => e.tipo === 'sumiu' && e.chave === c.chave) || !mov.tem(c.chave)) { seguir(c); return true; }
      const q = mov.posicao(c.chave);
      if (q.visivel) { porEm(c, q.x, 0.45, q.z, q.rumo - Math.PI / 2); c.raiz.position.y = q.y; c.carro.visible = true; }
    } else if (s.tipo === 'salto') {
      const fim = pontoDoSalto(s.para);
      if (!fim || !c.pos) { seguir(c); return true; }
      if (!c.comecou) { c.comecou = true; c.origem = { ...c.pos }; c.raiz.position.y = 0; }
      const k = Math.min(1, c.t / 520); const s2 = k * k * (3 - 2 * k);
      porEm(c, c.origem.x + (fim.x - c.origem.x) * s2, c.origem.y + (fim.y - c.origem.y) * s2 + Math.sin(k * Math.PI) * 0.8, c.origem.z + (fim.z - c.origem.z) * s2);
      if (k >= 1) seguir(c);
    } else { const k = Math.max(0, Math.min(1, (c.t - 1100) / 260)); c.raiz.scale.setScalar(1 - k); if (k >= 1) return false; }
    return true;
  }
  /** A caixa que sai de onde outra, mais antiga, ainda vai chegar espera por ela; e só 12 andam de cada vez. */
  const presa = (i) => i >= 12 || caixas[i].i === 0 && !caixas[i].comecou && caixas.slice(0, i).some((o) => o.para === caixas[i].de);
  const tirarCaixa = (c) => { mov.remover(c.chave); grupo.remove(c.raiz); const f = [...figuras.values()].find((x) => x.levando === c); if (f) f.levando = null; };

  return {
    grupo,
    /** Aplica a cena: quem entrou, saiu, mudou de lugar ou de status, e as caixas novas. */
    atualizar(cena, agora) {
      // Outra demanda na tela vale como abrir o modo: todos já no lugar, sem bancada, caixa nem caminhada da anterior.
      if (vistas && cena.demanda !== demanda) { for (const c of caixas.splice(0)) tirarCaixa(c); for (const k of [...figuras.keys()]) desmontar(k); mov.limpar(); vistas = null; saideira = null; selecionado = null; }
      demanda = cena.demanda;
      const primeira = vistas === null;
      if (primeira) vistas = new Set();
      const usados = new Set();
      // Assento é de agente: a fila da entrada e as demandas do conserto são caixas e não mexem na planta. Um lugar por estação, sempre.
      const contagens = Object.fromEntries(ESTACOES.map((e) => [e, e === 'build' ? 0 : 1]));
      for (const a of cena.agentes) contagens[a.estacao] = Math.max(contagens[a.estacao] || 0, a.assento + 1);
      mov.definirEstacoes(contagens);
      // Caixas antes das caminhadas: o dev que entrega ainda está na bancada. Na primeira cena nada é reencenado.
      const novas = (cena.caixas || []).filter((c) => !vistas.has(c.id) && vistas.add(c.id));
      saideira = cena.parada && !primeira && !reduzido && (novas.some((c) => c.tipo === 'aprovada') || caixas.some((c) => c.aprovada)) ? cena : null;
      parada = !!cena.parada && !saideira;
      if (!primeira && !reduzido && !parada) for (const c of novas) novaCaixa(c, cena);
      if (parada) for (const c of caixas.splice(0)) tirarCaixa(c);
      for (const a of cena.agentes) {
        usados.add(a.chave);
        let f = figuras.get(a.chave); const alvo = `${a.estacao}:${a.assento}`;
        if (f && (f.papel !== papelDe(a) || f.motor !== motorDe(a))) { desmontar(a.chave); f = null; }
        if (!f) { f = montar(a); figuras.set(a.chave, f); if (mov.tem(a.chave)) f.escala = 1; }
        if (!mov.tem(a.chave)) { if (primeira || parada || reduzido) { mov.colocar(a.chave, alvo); f.escala = 1; } else mov.surgir(a.chave, 'porta', alvo, agora); }
        else if (parada) { if (f.alvo !== alvo || mov.posicao(a.chave).lugar !== alvo) mov.colocar(a.chave, alvo); }
        else if (f.alvo !== alvo) { if (f.levando || caixas.some((c) => c.passos[c.i]?.tipo === 'levar' && c.passos[c.i].chave === a.chave)) f.pendente = alvo; else mov.ir(a.chave, alvo, agora); }
        f.alvo = alvo; f.status = CORES[a.status] ? a.status : 'ocioso'; f.saindo = false;
      }
      for (const [chave, f] of figuras) if (!usados.has(chave)) { if (reduzido || parada) { desmontar(chave); mov.remover(chave); } else f.saindo = true; }
      if (selecionado && !usados.has(selecionado)) selecionado = null;
    },
    /** Avança o relógio da equipe e posiciona tudo. */
    passo(dt, agora) {
      const fixo = reduzido || parada;
      if (!fixo) t += dt / 1000;
      const eventos = parada ? [] : mov.passo(agora);
      for (let i = caixas.length - 1; i >= 0; i--) if (!presa(i) && !passoCaixa(caixas[i], dt, agora, eventos)) { tirarCaixa(caixas[i]); caixas.splice(i, 1); }
      if (saideira && !caixas.some((c) => c.aprovada)) { const c = saideira; this.atualizar(c, agora); return this.passo(0, agora); }
      let mexendo = false;
      anelSel.visible = facho.visible = false;
      for (const [chave, f] of [...figuras]) {
        const q = mov.posicao(chave);
        f.raiz.visible = f.anel.visible = f.disco.visible = !!q;
        if (!q) { f.sinal.visible = false; continue; }
        const passoEsc = fixo ? 1 : Math.min(1, dt / 220);
        f.escala = f.saindo ? f.escala - passoEsc : Math.min(1, f.escala + passoEsc);
        if (f.escala <= 0 && f.saindo) { desmontar(chave); mov.remover(chave); mexendo = true; continue; }
        if (f.escala < 1) mexendo = true;
        f.andando = q.andando;
        // Quem trabalha olha para a estação; quem precisa ser lido olha para a câmera.
        const praCamera = !q.andando && q.lugar && !(f.status === 'trabalhando' || f.status === 'pensando') && f.papel !== 'orq';
        const alvoRumo = praCamera ? azimute : f.status === 'pensando' && !q.andando && f.papel === 'dev' ? q.rumo - 1.2 : q.rumo; const dif = Math.atan2(Math.sin(alvoRumo - f.rumo), Math.cos(alvoRumo - f.rumo)); const k = fixo || !f.p ? 1 : Math.min(1, dt / 120);
        f.rumo += dif * k; if (Math.abs(dif) > 0.02) mexendo = true;
        const alvo = pose({ ...f, levando: !!f.levando }, fixo ? 0.35 : t);
        if (!f.p) f.p = { ...alvo }; else for (const n of Object.keys(alvo)) { const d = alvo[n] - f.p[n]; f.p[n] += d * k; if (Math.abs(d) > 0.02) mexendo = true; }
        const v = f.p;
        f.raiz.position.set(q.x, q.y + (f.papel === 'hub' ? 0 : v.y), q.z); f.raiz.rotation.y = f.rumo; f.raiz.scale.setScalar(Math.max(0.001, f.escala * TAM));
        f.tronco.rotation.x = v.inc;
        if (f.pendulo) f.pendulo.rotation.z = f.status === 'trabalhando' && !fixo ? Math.sin(t * 4.2) * 0.42 : f.status === 'falhou' ? 0.5 : 0;
        else { f.bd.rotation.set(v.dx, 0, -v.dz); f.bd.scale.y = v.dl; f.be.rotation.set(v.ex, 0, -v.ez); f.cabeca.rotation.set(v.cx, v.cy, 0); f.pd.rotation.x = v.pd; f.pe.rotation.x = v.pe; }
        if (f.sinalDe !== f.status) { f.sinalDe = f.status; const s = sinais[f.status]; f.sinal.visible = !!s; if (s) { f.sinal.geometry = s.geo; f.sinal.material = s.mat; } f.anel.material = aneis[f.status].anel; f.disco.material = aneis[f.status].disco; }
        const pulso = f.status === 'esperando_voce' && !fixo ? 1 + (Math.sin(t * 5.5) + 1) * 0.11 : 1;
        f.sinal.visible = !!sinais[f.status] && f.escala >= 1; f.sinal.position.set(q.x, q.y + ALTURA + 0.42 + (fixo || !EM_LACO.has(f.status) ? 0 : Math.sin(t * 2.6 + f.fase) * 0.035), q.z); f.sinal.rotation.y = azimute; f.sinal.scale.setScalar(pulso * 1.45);
        f.anel.position.set(q.x, q.y + 0.022, q.z); f.disco.position.set(q.x, q.y + 0.018, q.z); const chao = Math.max(0.001, pulso * f.escala * (f.papel === 'hub' ? 1.75 : f.status === 'esperando_voce' ? 1.7 : 1.3)); f.anel.scale.setScalar(chao); f.disco.scale.setScalar(chao);
        if (f.status === 'esperando_voce' && f.escala >= 1) { facho.visible = true; facho.position.set(q.x, q.y, q.z); }
        if (chave === selecionado) { anelSel.visible = true; anelSel.position.set(q.x, q.y + 0.026, q.z); }
      }
      this.mexendo = mexendo;
    },
    mexendo: false,
    /** Precisa de mais quadros? */
    get ativo() { return !parada && (this.mexendo || mov.ativo() || caixas.length > 0 || (!reduzido && [...figuras.values()].some((f) => EM_LACO.has(f.status)))); },
    get caixaNaEsteira() { return caixas.some((c) => c.passos[c.i]?.tipo === 'esteira'); },
    get caixas() { return caixas.length; },
    get parada() { return parada; },
    /** A câmera mudou de lado: os sinais e quem olha para ela acompanham. */
    virar(a) { azimute = a; },
    get espera() { return [...figuras.values()].some((f) => f.status === 'esperando_voce'); },
    chaves: () => [...figuras.keys()],
    selecionar(chave) { selecionado = figuras.has(chave) ? chave : null; },
    get selecionado() { return selecionado; },
    /** Pé e topo (acima do sinal) do boneco, no mundo. */
    pontos(chave) { const f = figuras.get(chave); const q = f && mov.posicao(chave); return q ? { pe: new THREE.Vector3(q.x, q.y, q.z), topo: new THREE.Vector3(q.x, q.y + ALTURA + (sinais[f.status] ? 0.82 : 0.15), q.z) } : null; },
    destruir() { for (const c of caixas.splice(0)) tirarCaixa(c); for (const [k, f] of figuras) if (f.saindo) mov.remover(k); for (const x of lixo) x.dispose(); grupo.clear(); figuras.clear(); },
  };
}
