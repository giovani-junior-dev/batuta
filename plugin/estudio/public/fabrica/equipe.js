// Gente do escritório e caixas em trânsito. O orquestrador é o mascote do Claude Code em voxel (mascote.js); o hub é o
// rack de integração; devs, reviewer, tester e document são pessoas low-poly com cabelo, pele e roupa variando por agente
// e por papel. Cada um posa por status (digitando, pensando, andando, parado, bloqueado, esperando, concluído, falhou),
// com sinal acima da cabeça, anel no chão e, na virada para entregue ou falhou, confete ou fumaça.
import { DOCA, ESTACOES, ESTEIRA, MESA_REVISAO, bancadas, roteiro } from './movimento.js';
import { criarCaixa, criarMontador } from './mundo.js';
import { moldarMascote, VOXEL } from './mascote.js';

const TAM = 1.5; // gente maior que a escala do escritório, para ler de longe
export const ALTURA = 1.72 * TAM;
const EM_LACO = new Set(['trabalhando', 'pensando', 'esperando_voce']);
const motorDe = (a) => { const m = `${a.motor || ''}`.toLowerCase(); return a.chave === 'hub' || a.papel === 'hub' ? 'hub' : /claude/.test(m) ? 'claude' : /opencode/.test(m) ? 'opencode' : /agy|antigravity/.test(m) ? 'agy' : 'hub'; };
const papelDe = (a) => (a.chave === 'orq' ? 'orq' : a.chave === 'hub' ? 'hub' : /^dev/.test(a.papel || a.chave) ? 'dev' : a.papel || a.chave);

// ---------- aparência ----------
export const PELES = ['#f3d3b3', '#e8b88f', '#c48a5c', '#a86f47', '#6f4a33'];
export const CABELOS = ['curto', 'cacheado', 'coque', 'rabo', 'careca'];
const CORES_CABELO = ['#2a1d16', '#4a3223', '#8a5a2b', '#c9a15a', '#1b1b1b', '#7a3b1e', '#a3a3a3'];
const CALCAS = ['#2c3e5c', '#3a3a3a', '#4b3b2e', '#22334d'];
/** Roupa de cada papel: peça, cores possíveis e o acessório fixo do papel. */
export const ROUPAS = {
  dev: { peca: 'moletom', cores: ['#3b4a6b', '#2f5d50', '#5a3d6b', '#4a4f57', '#7a4b2a'], acessorio: 'capuz' },
  reviewer: { peca: 'camisa', cores: ['#cfe0f2', '#e6e6e6', '#f0dcc8'], acessorio: 'oculos' },
  tester: { peca: 'colete', cores: ['#2b2f36', '#3b4a6b', '#4a4f57'], acessorio: 'headset' },
  document: { peca: 'cardiga', cores: ['#8a5a2b', '#5a6e3a', '#6b3b4a'], acessorio: 'livro' },
};
/** Hash FNV-1a da chave: a mesma chave sempre gera a mesma pessoa. */
const fnv = (s) => { let h = 0x811c9dc5; for (const c of String(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 0x01000193) >>> 0; } return h; };
/** Aparência de um agente: cabelo, pele e cores pela chave; peça de roupa e acessório pelo papel. */
export function aparencia(chave, papel) {
  const h = fnv(chave); const r = ROUPAS[papel] || ROUPAS.dev;
  return {
    cabelo: CABELOS[h % CABELOS.length], corCabelo: CORES_CABELO[(h >>> 3) % CORES_CABELO.length], pele: PELES[(h >>> 6) % PELES.length],
    peca: r.peca, roupa: r.cores[(h >>> 9) % r.cores.length], calca: CALCAS[(h >>> 12) % CALCAS.length], acessorio: r.acessorio, fase: (h >>> 15) % 7,
  };
}

/** Geometrias de uma pessoa: corpo, cabeça, braço, perna, o que vai em cada mão e a caneca de quem está parado. */
function moldarPessoa(THREE, p, papel, look, cracha) {
  const m = () => criarMontador(THREE); const C = (c) => new THREE.Color(c); const r = {};
  const roupa = C(look.roupa); const escura = roupa.clone().multiplyScalar(0.78); const pele = C(look.pele); const cabelo = C(look.corCabelo);
  const c = m();
  // Tronco: blusa em sino curto, com o detalhe de cada papel.
  c.torno([[0, 0.42], [0.25, 0.42], [0.29, 0.5], [0.28, 0.72], [0.27, 0.95], [0.235, 1.08], [0.13, 1.15], [0, 1.16]], roupa, { lados: 18, sz: 0.82 });
  c.cil(0.27, 0.25, 0.08, C(look.calca), { y: 0.44, sz: 0.82, lados: 18 });
  if (look.peca === 'moletom') { c.anel(0.15, 0.06, escura, { y: 1.1, z: -0.1, rx: 1.2, lados: 18 }); c.caixa(0.3, 0.14, 0.04, escura, { y: 0.62, z: 0.22, r: 0.02 }); for (const x of [-0.04, 0.04]) c.barra([x, 1.08, 0.18], [x, 0.9, 0.22], 0.008, p.creme); }
  if (look.peca === 'camisa') { for (const x of [-0.06, 0.06]) c.por(new THREE.ConeGeometry(0.06, 0.11, 6), C('#ffffff'), { x, y: 1.1, z: 0.17, rz: x > 0 ? Math.PI / 2 : -Math.PI / 2 }); for (const y of [0.62, 0.76, 0.9]) c.bola(0.018, escura, { y, z: 0.245, lados: 6 }); }
  if (look.peca === 'colete') {
    // Colete em casca fina, encostada no tronco: costas inteiras e frente aberta no meio, com a faixa refletiva.
    const casca = (pts, cor, ini, comp) => c.por(new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), 18, ini, comp), cor, { sz: 0.82 });
    const corpoColete = [[0.302, 0.52], [0.296, 0.72], [0.286, 0.95], [0.25, 1.05]]; const faixa = [[0.306, 0.64], [0.304, 0.7]];
    const v = C('#f08a24'); const refletiva = C('#e9eef2');
    for (const [ini, comp] of [[Math.PI / 2, Math.PI], [-Math.PI / 2, Math.PI / 2 - 0.3], [0.3, Math.PI / 2 - 0.3]]) { casca(corpoColete, v, ini, comp); casca(faixa, refletiva, ini, comp); }
  }
  if (look.peca === 'cardiga') { const cd = roupa; for (const x of [-0.13, 0.13]) c.caixa(0.15, 0.6, 0.05, cd.clone().multiplyScalar(0.85), { x, y: 0.75, z: 0.2, ry: x > 0 ? -0.3 : 0.3, r: 0.02 }); c.caixa(0.1, 0.55, 0.04, p.creme, { y: 0.78, z: 0.235, r: 0.01 }); }
  // Crachá na cor do motor.
  c.caixa(0.1, 0.13, 0.015, cracha, { x: 0.13, y: 0.86, z: 0.245, r: 0.01 }); c.caixa(0.06, 0.02, 0.016, C('#ffffff'), { x: 0.13, y: 0.9, z: 0.25, r: 0 });
  r.corpo = c.montar();
  // Cabeça (origem no pescoço).
  const h = m();
  h.cil(0.09, 0.1, 0.12, pele, { y: 0.03, lados: 12 }); h.bola(0.27, pele, { y: 0.28, sy: 0.98, lados: 22, aneis: 16 });
  for (const x of [-0.095, 0.095]) { h.bola(0.034, p.tinta, { x, y: 0.29, z: 0.25, sy: 1.3, sz: 0.5, lados: 10 }); h.bola(0.055, pele, { x: x * 2.8, y: 0.26, lados: 10 }); }
  h.bola(0.03, pele.clone().multiplyScalar(0.9), { y: 0.23, z: 0.27, lados: 8 }); h.caixa(0.09, 0.014, 0.01, C('#8a4a3a'), { y: 0.15, z: 0.255, r: 0 });
  if (look.cabelo !== 'careca') h.bola(0.285, cabelo, { y: 0.3, z: -0.03, ate: 1.45, rx: -0.45, lados: 20 });
  else for (const x of [-0.24, 0.24]) h.caixa(0.06, 0.12, 0.22, cabelo, { x, y: 0.27, z: -0.05, r: 0.03 });
  if (look.cabelo === 'cacheado') for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI * 2; h.bola(0.09, cabelo, { x: Math.cos(a) * 0.2, y: 0.47 + Math.sin(i * 1.7) * 0.03, z: Math.sin(a) * 0.17 - 0.04, lados: 8, aneis: 6 }); }
  if (look.cabelo === 'coque') h.bola(0.11, cabelo, { y: 0.56, z: -0.12, lados: 12 });
  if (look.cabelo === 'rabo') h.capsula(0.06, 0.22, cabelo, { y: 0.24, z: -0.3, rx: 0.35 });
  if (look.acessorio === 'oculos') { for (const x of [-0.1, 0.1]) h.anel(0.07, 0.014, p.tinta, { x, y: 0.29, z: 0.27, lados: 16 }); h.caixa(0.06, 0.016, 0.016, p.tinta, { y: 0.3, z: 0.285, r: 0 }); }
  if (look.acessorio === 'headset') { h.anel(0.29, 0.02, p.tinta, { y: 0.3, arco: Math.PI, lados: 18 }); for (const x of [-0.29, 0.29]) h.cil(0.07, 0.07, 0.05, p.tinta, { x, y: 0.27, rz: Math.PI / 2, lados: 12 }); h.barra([0.29, 0.22, 0.03], [0.14, 0.14, 0.24], 0.012, p.tinta); }
  if (look.acessorio === 'livro') h.barra([0.25, 0.36, 0.12], [0.3, 0.3, -0.18], 0.018, p.laranja);
  r.cabeca = h.montar();
  // Braço e perna (origem na junta).
  const b = m(); b.capsula(0.078, 0.25, roupa, { y: -0.17 }); b.bola(0.08, pele, { y: -0.4, lados: 12 }); r.braco = b.montar();
  const q = m(); q.capsula(0.095, 0.22, C(look.calca), { y: -0.18 }); q.caixa(0.17, 0.1, 0.28, p.tinta, { y: -0.37, z: 0.05, r: 0.04 }); r.perna = q.montar();
  // Na mão direita e na esquerda (origem na mão).
  const d = m(); const e = m();
  if (papel === 'reviewer') { e.caixa(0.36, 0.03, 0.46, p.madeiraEscura, { x: -0.06, y: 0.06, z: 0.1, r: 0.012 }); e.caixa(0.3, 0.02, 0.38, p.papel, { x: -0.06, y: 0.08, z: 0.09, r: 0.004 }); d.barra([0, 0.02, 0], [0.02, 0.14, 0.12], 0.016, p.vermelho); }
  if (papel === 'tester') e.caixa(0.1, 0.02, 0.18, p.tinta, { y: 0.04, z: 0.08, r: 0.01 });
  if (papel === 'document') { e.caixa(0.34, 0.07, 0.44, p.acento, { x: -0.05, y: 0.07, z: 0.08, r: 0.02 }); e.caixa(0.3, 0.075, 0.4, p.papel, { x: -0.03, y: 0.075, z: 0.08, r: 0.006 }); }
  if (!d.vazio) r.maoD = d.montar();
  if (!e.vazio) r.maoE = e.montar();
  const k = m(); k.cil(0.06, 0.052, 0.13, p.creme, { y: 0.06, z: 0.04, lados: 12 }); k.anel(0.035, 0.012, p.creme, { x: 0.07, y: 0.06, z: 0.04, lados: 10 }); r.caneca = k.montar();
  return r;
}

/** Rack do hub (não é gente): gabinete, painel e a fileira de LEDs que pisca enquanto integra. */
function moldarRack(THREE, p) {
  const c = criarMontador(THREE); const l = criarMontador(THREE);
  c.caixa(0.62, 1.15, 0.5, p.escuro, { y: 0.62, r: 0.04 }); c.caixa(0.66, 0.06, 0.54, p.aluminio, { y: 1.22, r: 0.02 }); c.caixa(0.66, 0.06, 0.54, p.aluminio, { y: 0.05, r: 0.02 });
  for (let i = 0; i < 4; i++) c.caixa(0.54, 0.2, 0.02, p.metal, { y: 0.28 + i * 0.25, z: 0.255, r: 0 });
  for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) l.caixa(0.04, 0.03, 0.01, [p.verde, p.agyClaro, p.verde][j], { x: -0.2 + j * 0.07, y: 0.28 + i * 0.25, z: 0.27, r: 0 });
  return { corpo: c.montar(), luzes: l.montar() };
}

/** Sinal acima da cabeça: forma diferente por status e, no bloqueio, pelo motivo (cota, permissão, pergunta, infra). */
function sinal(THREE, status, por) {
  const m = criarMontador(THREE); const c = new THREE.Color('#ffffff');
  const parou = status === 'bloqueado' || status === 'falhou';
  if (parou && por === 'cota') { m.por(new THREE.ConeGeometry(0.13, 0.17, 12), c, { y: 0.09, rx: Math.PI }); m.por(new THREE.ConeGeometry(0.13, 0.17, 12), c, { y: -0.09 }); m.caixa(0.32, 0.04, 0.06, c, { y: 0.19, r: 0.015 }); m.caixa(0.32, 0.04, 0.06, c, { y: -0.19, r: 0.015 }); }
  else if (parou && por === 'permissao') { m.caixa(0.3, 0.24, 0.1, c, { y: -0.06, r: 0.03 }); m.anel(0.09, 0.03, c, { y: 0.08, arco: Math.PI, lados: 16 }); }
  else if (parou && por === 'pergunta') { m.anel(0.1, 0.035, c, { y: 0.12, arco: Math.PI * 1.35, rz: -0.6, lados: 18 }); m.caixa(0.06, 0.1, 0.06, c, { y: -0.04, r: 0.02 }); m.bola(0.045, c, { y: -0.17, lados: 10 }); }
  else if (parou && por === 'infra') { m.caixa(0.26, 0.07, 0.07, c, { rz: 0.78, r: 0.025 }); m.anel(0.07, 0.03, c, { x: 0.12, y: 0.12, arco: Math.PI * 1.5, lados: 14 }); m.anel(0.07, 0.03, c, { x: -0.12, y: -0.12, arco: Math.PI * 1.5, rz: Math.PI, lados: 14 }); }
  else if (status === 'trabalhando') m.bola(0.085, c, { lados: 14 });
  else if (status === 'pensando') for (let i = 0; i < 3; i++) m.bola(0.05 + i * 0.016, c, { x: -0.16 + i * 0.16, lados: 12 });
  else if (status === 'esperando_voce') { m.capsula(0.062, 0.2, c, { y: 0.14 }); m.bola(0.075, c, { y: -0.11, lados: 12 }); }
  else if (status === 'bloqueado') { m.anel(0.15, 0.04, c, { lados: 26 }); m.caixa(0.22, 0.07, 0.06, c, { r: 0.02 }); }
  else if (status === 'falhou') { m.caixa(0.34, 0.08, 0.07, c, { rz: 0.78, r: 0.03 }); m.caixa(0.34, 0.08, 0.07, c, { rz: -0.78, r: 0.03 }); }
  else if (status === 'entregou') { m.barra([-0.15, 0, 0], [-0.04, -0.12, 0], 0.042, c); m.barra([-0.04, -0.12, 0], [0.17, 0.14, 0], 0.042, c); m.bola(0.042, c, { x: -0.04, y: -0.12, lados: 8 }); }
  else return null;
  return m.montar();
}

/** Ângulos da pose: braços (frente, abertura), cabeça (baixa, vira), tronco, pernas e balanço. `t` em segundos. */
export function pose(f, t) {
  const { status, papel, andando, levando, sentado } = f; const o = Math.sin(t * 2.2 + f.fase);
  let r = { dx: 0.05, dz: 0.12, ex: 0.05, ez: -0.12, cx: 0, cy: 0, inc: 0, pd: 0, pe: 0, y: 0, dl: 1 };
  if (status === 'trabalhando') {
    if (papel === 'tester') r = { ...r, dx: -1.2 + o * 0.12, dz: 0.1, ex: -1.25, ez: -0.1, cx: 0.25, cy: o * 0.1, inc: 0.06 };
    else if (papel === 'dev') { const b = t * 11 + f.fase; r = { ...r, dx: -1.12 + Math.sin(b) * 0.09, dz: -0.16, ex: -1.12 + Math.sin(b + 2.1) * 0.09, ez: 0.16, cx: 0.14 + o * 0.03, inc: 0.07 }; }
    else r = { ...r, dx: -1.2 + Math.sin(t * 7 + f.fase) * 0.1, dz: -0.35 + Math.sin(t * 3.4) * 0.12, ex: -1.05, ez: 0.1, cx: 0.22, cy: o * 0.08 };
  } else if (status === 'pensando') r = { ...r, dx: -2.15, dz: -0.42, ex: -0.75, ez: 0.45, cx: -0.1 + o * 0.04, cy: 0.22 + o * 0.12 };
  else if (status === 'esperando_voce') r = { ...r, dx: -2.95, dz: 0.5 + Math.sin(t * 5.5) * 0.2, dl: 1.35, ex: 0.1, ez: -0.18, cx: -0.14, y: Math.max(0, Math.sin(t * 5.5)) * 0.025 };
  else if (status === 'bloqueado') r = { ...r, dx: -1.35, dz: -0.75, ex: -1.35, ez: 0.75, cx: 0.1 }; // braços cruzados
  else if (status === 'falhou') r = { ...r, dx: -0.2, dz: 0.02, ex: -0.2, ez: -0.02, cx: 0.42, inc: 0.22, y: -0.03 };
  else if (status === 'entregou') r = { ...r, dx: -2.9, dz: 0.25, ex: 0.1, ez: -0.35, cx: -0.18 };
  else r = { ...r, dx: -0.85, dz: 0.05, ex: 0.1, ez: -0.1, cx: 0.05 + o * 0.02 }; // parado, com a caneca
  if (sentado) r = { ...r, pd: -1.45, pe: -1.45, y: r.y * 0.3 - 0.16, inc: Math.min(r.inc, 0.05) };
  if (andando) { const b = Math.sin(t * 10 + f.fase); r = { ...r, pd: b * 0.7, pe: -b * 0.7, dx: -b * 0.6, ex: b * 0.6, dz: 0.1, ez: -0.1, cx: 0, cy: 0, inc: 0.05, y: Math.abs(Math.cos(t * 10 + f.fase)) * 0.035 }; }
  if (levando) r = { ...r, dx: -1.25, dz: -0.1, ex: -1.25, ez: 0.1 };
  return r;
}

/** Pose do mascote: pernas que andam, braço direito que acena ou trabalha, pulo e piscada. */
export function poseMascote(f, t) {
  const { status, andando } = f;
  const r = { pernas: 0, braco: 0, y: 0, inc: 0, olhos: 1, olharX: 0 };
  if (andando) { r.pernas = Math.sin(t * 10) * 0.55; r.y = Math.abs(Math.cos(t * 10)) * 0.03; }
  if (status === 'trabalhando') { r.braco = 0.35 + Math.sin(t * 5.2) * 0.35; r.y += Math.abs(Math.sin(t * 2.6)) * 0.03; }
  else if (status === 'pensando') { r.olharX = Math.sin(t * 0.9) * 0.03; r.inc = 0.05; }
  else if (status === 'esperando_voce') r.braco = 1.9 + Math.sin(t * 6) * 0.35;
  else if (status === 'entregou') r.braco = 1.4;
  else if (status === 'falhou') { r.inc = 0.28; r.olhos = 0.17; }
  else if (status === 'bloqueado') r.inc = -0.1;
  if (EM_LACO.has(status) && (t % 4.2) < 0.15) r.olhos = 0.17; // pisca só quando há quadros correndo
  return r;
}

export function criarEquipe(THREE, { paleta: p, mov, reduzido = false, azimute: rumoDaCamera = 0.7 }) {
  let azimute = rumoDaCamera;
  const grupo = new THREE.Group(); const lixo = []; const guardar = (x) => { lixo.push(x); return x; };
  const matCorpo = guardar(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72 }));
  const matLed = guardar(new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }));
  const CORES = { trabalhando: p.verde, pensando: p.destaque, esperando_voce: p.espera, bloqueado: p.vermelho, falhou: p.vermelho, entregou: p.verde, ocioso: p.mut };
  const sinais = new Map(); const aneis = {};
  const geoAnel = guardar(new THREE.RingGeometry(0.4, 0.52, 40)); const geoDisco = guardar(new THREE.CircleGeometry(0.4, 32)); const geoSel = guardar(new THREE.RingGeometry(0.72, 0.84, 48));
  const matSinal = {};
  for (const [st, c] of Object.entries(CORES)) {
    const cor = p.claro && st !== 'ocioso' ? c.clone().multiplyScalar(0.92) : c;
    matSinal[st] = guardar(new THREE.MeshBasicMaterial({ color: cor, toneMapped: false }));
    aneis[st] = { anel: guardar(new THREE.MeshBasicMaterial({ color: cor, transparent: true, opacity: st === 'ocioso' ? 0.35 : 0.95, depthWrite: false, toneMapped: false })), disco: guardar(new THREE.MeshBasicMaterial({ color: cor, transparent: true, opacity: st === 'ocioso' ? 0.08 : 0.24, depthWrite: false, toneMapped: false })) };
  }
  /** Sinal do status (e do motivo do bloqueio), feito uma vez por combinação. */
  const sinalDe = (status, por) => {
    const k = `${status}|${status === 'bloqueado' || status === 'falhou' ? por || '' : ''}`;
    if (!sinais.has(k)) { const g = sinal(THREE, status, por); sinais.set(k, g ? { geo: guardar(g), mat: matSinal[status] } : null); }
    return sinais.get(k);
  };
  const matSel = guardar(new THREE.MeshBasicMaterial({ color: p.claro ? p.acento : p.creme, transparent: true, opacity: 0.95, depthWrite: false, toneMapped: false }));
  const anelSel = new THREE.Mesh(geoSel, matSel); anelSel.rotation.x = -Math.PI / 2; anelSel.visible = false; anelSel.renderOrder = 3; grupo.add(anelSel);
  // Facho âmbar sobre quem espera o dono: some para cima.
  const geoFacho = guardar(new THREE.CylinderGeometry(0.95, 0.8, 5.5, 32, 1, true)); geoFacho.translate(0, 2.75, 0);
  geoFacho.setAttribute('color', new THREE.Float32BufferAttribute([...geoFacho.attributes.position.array].flatMap((_, i, v) => (i % 3 ? [] : v[i + 1] > 1 ? [0, 0, 0] : [p.espera.r, p.espera.g, p.espera.b])), 3));
  const facho = new THREE.Mesh(geoFacho, guardar(new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.26, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false, toneMapped: false }))); facho.visible = false; facho.renderOrder = 4; grupo.add(facho);
  const moldes = new Map(); const figuras = new Map();
  let selecionado = null; let parada = false; let t = 0;
  // Parada com a caixa aprovada ainda a caminho: ela sai pela doca primeiro, e só então todos param.
  let saideira = null; let demanda;

  const moldeDe = (k, fazer) => { if (!moldes.has(k)) { const r = fazer(); for (const g of Object.values(r)) if (g?.isBufferGeometry) guardar(g); moldes.set(k, r); } return moldes.get(k); };
  const peca = (geo, pai, x = 0, y = 0, z = 0, mat = matCorpo) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; pai.add(m); return m; };
  const cor = (c) => new THREE.Color(c);

  function montar(a) {
    const papel = papelDe(a); const motor = motorDe(a); const look = aparencia(a.chave, papel);
    const raiz = new THREE.Group(); const f = { raiz, papel, motor, fase: look.fase, escala: reduzido ? 1 : 0, p: null, rumo: 0, sinalDe: null };
    f.tronco = new THREE.Group(); raiz.add(f.tronco);
    if (papel === 'orq') {
      // O mascote é medido em unidades do mundo; a raiz escala por TAM, então ele entra dividido.
      const g = moldeDe('orq', () => moldarMascote(criarMontador.bind(null, THREE), cor, VOXEL / TAM));
      f.mascote = g; peca(g.corpo, f.tronco);
      f.olhos = peca(g.olhos, f.tronco, 0, g.olhosY, 0); f.bd = peca(g.bracoD, f.tronco, g.ombro.x, g.ombro.y, 0);
      f.pernas = g.pernasX.map((x) => peca(g.perna, raiz, x, g.quadril, 0));
    } else if (papel === 'hub') {
      const g = moldeDe('hub', () => moldarRack(THREE, p));
      peca(g.corpo, f.tronco); f.luzes = peca(g.luzes, f.tronco, 0, 0, 0, matLed);
    } else {
      const g = moldeDe(`${papel}|${motor}|${JSON.stringify(look)}`, () => moldarPessoa(THREE, p, papel, look, p[motor] || p.hub));
      peca(g.corpo, f.tronco);
      f.cabeca = peca(g.cabeca, f.tronco, 0, 1.14, 0.01);
      f.bd = peca(g.braco, f.tronco, -0.3, 1.03, 0); f.be = peca(g.braco, f.tronco, 0.3, 1.03, 0);
      f.pd = peca(g.perna, raiz, -0.12, 0.43, 0); f.pe = peca(g.perna, raiz, 0.12, 0.43, 0);
      if (g.maoD) peca(g.maoD, f.bd, 0, -0.43, 0); if (g.maoE) peca(g.maoE, f.be, 0, -0.43, 0);
      f.caneca = peca(g.caneca, f.bd, 0, -0.43, 0); f.caneca.visible = false;
    }
    f.sinal = new THREE.Mesh(geoDisco, matSel); f.sinal.visible = false; grupo.add(f.sinal);
    f.anel = new THREE.Mesh(geoAnel, aneis.ocioso.anel); f.disco = new THREE.Mesh(geoDisco, aneis.ocioso.disco);
    for (const [m, o] of [[f.disco, 1], [f.anel, 2]]) { m.rotation.x = -Math.PI / 2; m.renderOrder = o; grupo.add(m); }
    grupo.add(raiz);
    return f;
  }
  function desmontar(chave) { const f = figuras.get(chave); if (!f) return; grupo.remove(f.raiz, f.sinal, f.anel, f.disco); figuras.delete(chave); }

  // ---- Momentos: confete quando alguém entrega, fumaça quando falha. Só na virada de status e nunca com menos movimento.
  // Confete grande o bastante para aparecer na vista do escritório todo.
  const geoConfete = guardar(new THREE.PlaneGeometry(0.17, 0.1)); const matConfete = guardar(new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, toneMapped: false }));
  // A fumaça apaga aos poucos: cada uma tem o próprio material (duas ao mesmo tempo não brigam pela opacidade), descartado no fim.
  const geoFumaca = guardar(new THREE.SphereGeometry(0.22, 10, 8)); const corFumaca = p.claro ? '#7d8590' : '#aab2bd';
  const CORES_CONFETE = [p.verde, p.agyClaro, p.espera, p.claude, p.creme];
  const momentos = [];
  function momento(tipo, x, y, z) {
    if (reduzido || momentos.length > 12) return;
    const n = tipo === 'confete' ? 32 : 5;
    const mat = tipo === 'confete' ? matConfete : new THREE.MeshBasicMaterial({ color: corFumaca, transparent: true, opacity: 0.5, depthWrite: false });
    const inst = new THREE.InstancedMesh(tipo === 'confete' ? geoConfete : geoFumaca, mat, n);
    inst.frustumCulled = false; grupo.add(inst);
    const pecas = Array.from({ length: n }, (_, i) => {
      const a = i / n * Math.PI * 2 + i * 0.7;
      return tipo === 'confete' ? { x, y: y + 0.2, z, vx: Math.cos(a) * (0.8 + (i % 3) * 0.45), vy: 3.2 + (i % 4) * 0.5, vz: Math.sin(a) * (0.8 + (i % 2) * 0.5), giro: i } : { x: x + Math.cos(a) * 0.15, y: y + 0.1 * i, z: z + Math.sin(a) * 0.15, atraso: i * 0.12 };
    });
    if (tipo === 'confete') pecas.forEach((_, i) => inst.setColorAt(i, CORES_CONFETE[i % CORES_CONFETE.length]));
    momentos.push({ tipo, inst, pecas, t: 0, dura: tipo === 'confete' ? 1.8 : 1.6 });
  }
  const tirarMomento = (mo) => { grupo.remove(mo.inst); mo.inst.dispose(); if (mo.tipo === 'fumaca') mo.inst.material.dispose(); };
  const m4 = new THREE.Matrix4(); const q4 = new THREE.Quaternion(); const e4 = new THREE.Euler(); const v4 = new THREE.Vector3(); const s4 = new THREE.Vector3();
  function passoMomentos(dt) {
    const seg = dt / 1000;
    for (let i = momentos.length - 1; i >= 0; i--) {
      const mo = momentos[i]; mo.t += seg;
      if (mo.t >= mo.dura) { tirarMomento(mo); momentos.splice(i, 1); continue; }
      mo.pecas.forEach((pc, j) => {
        if (mo.tipo === 'confete') {
          pc.vy -= 6 * seg; pc.x += pc.vx * seg; pc.y = Math.max(0.02, pc.y + pc.vy * seg); pc.z += pc.vz * seg;
          m4.compose(v4.set(pc.x, pc.y, pc.z), q4.setFromEuler(e4.set(mo.t * 7 + pc.giro, mo.t * 5, pc.giro)), s4.setScalar(1));
        } else {
          const k = Math.max(0, mo.t - pc.atraso) / (mo.dura - pc.atraso);
          m4.compose(v4.set(pc.x, pc.y + k * 1.1, pc.z), q4.identity(), s4.setScalar(0.4 + k * 1.2));
        }
        mo.inst.setMatrixAt(j, m4);
      });
      mo.inst.instanceMatrix.needsUpdate = true;
      if (mo.tipo === 'fumaca') mo.inst.material.opacity = 0.5 * (1 - mo.t / mo.dura);
    }
  }

  // ---- Caixas em trânsito
  const geoCaixas = { tarefa: guardar(criarCaixa(THREE, p, p.madeira, p.agy)), entrega: guardar(criarCaixa(THREE, p, p.madeira, p.aluminio)), gaps: guardar(criarCaixa(THREE, p, p.madeira, p.vermelho)), aprovada: guardar(criarCaixa(THREE, p, p.acento, p.aluminio)) };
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
      // Outra demanda na tela vale como abrir o modo: todos já no lugar, sem mesa, caixa nem caminhada da anterior.
      if (vistas && cena.demanda !== demanda) { for (const c of caixas.splice(0)) tirarCaixa(c); for (const k of [...figuras.keys()]) desmontar(k); mov.limpar(); vistas = null; saideira = null; selecionado = null; }
      demanda = cena.demanda;
      const primeira = vistas === null;
      if (primeira) vistas = new Set();
      const usados = new Set();
      // Assento é de agente: a fila da recepção e as demandas do suporte são caixas e não mexem na planta. Um lugar por área, sempre.
      const contagens = Object.fromEntries(ESTACOES.map((e) => [e, e === 'build' ? 0 : 1]));
      for (const a of cena.agentes) contagens[a.estacao] = Math.max(contagens[a.estacao] || 0, a.assento + 1);
      mov.definirEstacoes(contagens);
      // Caixas antes das caminhadas: o dev que entrega ainda está na mesa. Na primeira cena nada é reencenado.
      const novas = (cena.caixas || []).filter((c) => !vistas.has(c.id) && vistas.add(c.id));
      saideira = cena.parada && !primeira && !reduzido && (novas.some((c) => c.tipo === 'aprovada') || caixas.some((c) => c.aprovada)) ? cena : null;
      parada = !!cena.parada && !saideira;
      if (!primeira && !reduzido && !parada) for (const c of novas) novaCaixa(c, cena);
      if (parada) for (const c of caixas.splice(0)) tirarCaixa(c);
      for (const a of cena.agentes) {
        usados.add(a.chave);
        let f = figuras.get(a.chave); const alvo = `${a.estacao}:${a.assento}`;
        if (f && (f.papel !== papelDe(a) || f.motor !== motorDe(a))) { desmontar(a.chave); f = null; }
        const nova = !f;
        if (!f) { f = montar(a); figuras.set(a.chave, f); if (mov.tem(a.chave)) f.escala = 1; }
        if (!mov.tem(a.chave)) { if (primeira || parada || reduzido) { mov.colocar(a.chave, alvo); f.escala = 1; } else mov.surgir(a.chave, 'porta', alvo, agora); }
        else if (parada) { if (f.alvo !== alvo || mov.posicao(a.chave).lugar !== alvo) mov.colocar(a.chave, alvo); }
        else if (f.alvo !== alvo) { if (f.levando || caixas.some((c) => c.passos[c.i]?.tipo === 'levar' && c.passos[c.i].chave === a.chave)) f.pendente = alvo; else mov.ir(a.chave, alvo, agora); }
        const status = CORES[a.status] ? a.status : 'ocioso';
        // Virada para entregue ou falhou (não na primeira cena, nem em quem acabou de chegar): o momento da vez.
        if (!primeira && !nova && f.status && f.status !== status && (status === 'entregou' || status === 'falhou')) f.momento = status === 'entregou' ? 'confete' : 'fumaca';
        f.alvo = alvo; f.status = status; f.por = a.bloqueadoPor || null; f.saindo = false;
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
      passoMomentos(reduzido ? 0 : dt); // com a fábrica parada o momento termina (e é descartado) do mesmo jeito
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
        if (f.momento) { momento(f.momento, q.x, q.y + ALTURA * (f.momento === 'confete' ? 0.9 : 0.75), q.z); f.momento = null; }
        f.andando = q.andando;
        f.sentado = f.papel === 'dev' && !q.andando && String(q.lugar || '').startsWith('build:');
        // Quem trabalha olha para a própria área; quem precisa ser lido olha para a câmera. Sentado, olha o monitor.
        const praCamera = !q.andando && q.lugar && !f.sentado && !(f.status === 'trabalhando' || f.status === 'pensando') && f.papel !== 'hub';
        const alvoRumo = praCamera ? azimute : q.rumo; const dif = Math.atan2(Math.sin(alvoRumo - f.rumo), Math.cos(alvoRumo - f.rumo)); const k = fixo || !f.p ? 1 : Math.min(1, dt / 120);
        f.rumo += dif * k; if (Math.abs(dif) > 0.02) mexendo = true;
        const tt = fixo ? 0.35 : t;
        const alvo = f.mascote ? poseMascote(f, tt) : pose({ ...f, levando: !!f.levando }, tt);
        if (f.mascote && fixo) { alvo.olhos = f.status === 'falhou' ? 0.17 : 1; }
        if (!f.p) f.p = { ...alvo }; else for (const n of Object.keys(alvo)) { const d = alvo[n] - f.p[n]; f.p[n] += n === 'olhos' ? d : d * k; if (Math.abs(d) > 0.02 && n !== 'olhos') mexendo = true; }
        const v = f.p;
        f.raiz.position.set(q.x, q.y + (f.papel === 'hub' ? 0 : v.y), q.z); f.raiz.rotation.y = f.rumo; f.raiz.scale.setScalar(Math.max(0.001, f.escala * TAM));
        f.tronco.rotation.x = v.inc;
        if (f.mascote) {
          f.pernas.forEach((pn, i) => { pn.rotation.x = i % 2 ? -v.pernas : v.pernas; });
          f.bd.rotation.z = v.braco; f.olhos.scale.y = v.olhos; f.olhos.position.x = v.olharX;
        } else if (f.luzes) f.luzes.visible = f.status !== 'trabalhando' || fixo || Math.floor(t * 4) % 2 === 0;
        else {
          f.bd.rotation.set(v.dx, 0, -v.dz); f.bd.scale.y = v.dl; f.be.rotation.set(v.ex, 0, -v.ez); f.cabeca.rotation.set(v.cx, v.cy, 0); f.pd.rotation.x = v.pd; f.pe.rotation.x = v.pe;
          f.caneca.visible = f.status === 'ocioso' && !q.andando && !f.levando;
        }
        const chaveSinal = `${f.status}|${f.por}`;
        if (f.sinalDe !== chaveSinal) { f.sinalDe = chaveSinal; const s = sinalDe(f.status, f.por); f.sinal.visible = !!s; if (s) { f.sinal.geometry = s.geo; f.sinal.material = s.mat; } f.anel.material = aneis[f.status].anel; f.disco.material = aneis[f.status].disco; }
        const temSinal = !!sinalDe(f.status, f.por);
        const pulso = f.status === 'esperando_voce' && !fixo ? 1 + (Math.sin(t * 5.5) + 1) * 0.11 : 1;
        f.sinal.visible = temSinal && f.escala >= 1; f.sinal.position.set(q.x, q.y + ALTURA + 0.42 + (fixo || !EM_LACO.has(f.status) ? 0 : Math.sin(t * 2.6 + f.fase) * 0.035), q.z); f.sinal.rotation.y = azimute; f.sinal.scale.setScalar(pulso * 1.45);
        f.anel.position.set(q.x, q.y + 0.022, q.z); f.disco.position.set(q.x, q.y + 0.018, q.z); const chao = Math.max(0.001, pulso * f.escala * (f.papel === 'hub' || f.papel === 'orq' ? 1.75 : f.status === 'esperando_voce' ? 1.7 : 1.3)); f.anel.scale.setScalar(chao); f.disco.scale.setScalar(chao);
        if (f.status === 'esperando_voce' && f.escala >= 1) { facho.visible = true; facho.position.set(q.x, q.y, q.z); }
        if (chave === selecionado) { anelSel.visible = true; anelSel.position.set(q.x, q.y + 0.026, q.z); }
      }
      this.mexendo = mexendo;
    },
    mexendo: false,
    /** Precisa de mais quadros? */
    get ativo() { return momentos.length > 0 || (!parada && (this.mexendo || mov.ativo() || caixas.length > 0 || (!reduzido && [...figuras.values()].some((f) => EM_LACO.has(f.status))))); },
    get caixaNaEsteira() { return caixas.some((c) => c.passos[c.i]?.tipo === 'esteira'); },
    get caixas() { return caixas.length; },
    /** Confetes e fumaças no ar agora. */
    get momentos() { return momentos.length + [...figuras.values()].filter((f) => f.momento).length; },
    get parada() { return parada; },
    /** A câmera mudou de lado: os sinais e quem olha para ela acompanham. */
    virar(a) { azimute = a; },
    get espera() { return [...figuras.values()].some((f) => f.status === 'esperando_voce'); },
    chaves: () => [...figuras.keys()],
    selecionar(chave) { selecionado = figuras.has(chave) ? chave : null; },
    get selecionado() { return selecionado; },
    /** Pé e topo (acima do sinal) da figura, no mundo. */
    pontos(chave) { const f = figuras.get(chave); const q = f && mov.posicao(chave); return q ? { pe: new THREE.Vector3(q.x, q.y, q.z), topo: new THREE.Vector3(q.x, q.y + ALTURA + (sinalDe(f.status, f.por) ? 0.82 : 0.15), q.z) } : null; },
    destruir() { for (const c of caixas.splice(0)) tirarCaixa(c); for (const mo of momentos.splice(0)) tirarMomento(mo); for (const [k, f] of figuras) if (f.saindo) mov.remover(k); for (const x of lixo) x.dispose(); grupo.clear(); figuras.clear(); },
  };
}
