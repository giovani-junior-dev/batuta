// Gente do escritório e caixas em trânsito. O orquestrador é o mascote do Claude Code em voxel (mascote.js); o hub é o
// rack de integração; devs, reviewer, tester e document são pessoas de proporção humana, articuladas no cotovelo e no
// joelho, com rosto, cabelo, pele e roupa variando por agente e por papel. Cada um posa por status (digitando, pensando, andando, parado, bloqueado, esperando, concluído, falhou),
// com sinal acima da cabeça, anel no chão e, na virada para entregue ou falhou, confete ou fumaça.
import { DOCA, ESTACOES, ESTEIRA, MESA_REVISAO, bancadas, lugarDoAgente, roteiro } from './movimento.js';
import { ASSENTO, TAMPO, criarCaixa, criarMontador } from './mundo.js';
import { moldarMascote, VOXEL } from './mascote.js';

const TAM = 1.5; // gente maior que a escala do escritório, para ler de longe
export const ALTURA = 1.72 * TAM;
const EM_LACO = new Set(['trabalhando', 'pensando', 'esperando_voce']);
const CONFETE_MS = 1800; // quem entrega fica na mesa enquanto o confete cai, e só então levanta para ir jogar
const SAIR = 'porta'; // por onde quem terminou vai embora
const motorDe = (a) => { const m = `${a.motor || ''}`.toLowerCase(); return a.chave === 'hub' || a.papel === 'hub' ? 'hub' : /claude/.test(m) ? 'claude' : /opencode/.test(m) ? 'opencode' : /codex/.test(m) ? 'codex' : /agy|antigravity/.test(m) ? 'agy' : 'hub'; };
const papelDe = (a) => (a.chave === 'orq' ? 'orq' : a.chave === 'hub' ? 'hub' : /^dev/.test(a.papel || a.chave) ? 'dev' : a.papel || a.chave);

// ---------- aparência ----------
export const PELES = ['#f3d3b3', '#e8b88f', '#c48a5c', '#a86f47', '#6f4a33'];
export const CABELOS = ['curto', 'cacheado', 'coque', 'rabo', 'careca', 'longo', 'topete', 'black'];
const TENIS = ['#f2efe8', '#d9534f', '#2f6fd0', '#2b2b2b', '#e0b252'];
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
/** Aparência de um agente: cabelo, barba, pele e cores pela chave; peça de roupa e acessório pelo papel. */
export function aparencia(chave, papel) {
  const h = fnv(chave); const r = ROUPAS[papel] || ROUPAS.dev; const cabelo = CABELOS[h % CABELOS.length];
  return {
    cabelo, barba: (h >>> 18) % 3 === 0 && !['coque', 'rabo', 'longo'].includes(cabelo), tenis: TENIS[(h >>> 21) % TENIS.length], corCabelo: CORES_CABELO[(h >>> 3) % CORES_CABELO.length], pele: PELES[(h >>> 6) % PELES.length],
    peca: r.peca, roupa: r.cores[(h >>> 9) % r.cores.length], calca: CALCAS[(h >>> 12) % CALCAS.length], acessorio: r.acessorio, fase: (h >>> 15) % 7,
  };
}

/**
 * Medidas da pessoa, em unidades do boneco (antes de `TAM`): alturas das juntas a partir do chão, comprimento dos membros
 * e meia largura dos ombros e do quadril. Perto de 6 cabeças de altura, com pescoço, cotovelo e joelho.
 */
export const MEDIDAS = { altura: 1.72, cabeca: 0.315, pescoco: 1.385, ombro: 1.33, quadril: 0.84, joelho: 0.45, braco: 0.27, antebraco: 0.25, mao: 0.09, ombros: 0.235, pernas: 0.085 };
const FUNDO_DA_BACIA = 0.125; // do quadril ao ponto mais baixo da bacia
const SENTADO = MEDIDAS.quadril - FUNDO_DA_BACIA - ASSENTO / TAM; // quanto o quadril desce na cadeira, em unidades do boneco: a bacia apoia no assento
const DIGITA = 0.88; // flexão do cotovelo de quem digita sentado: a mão pousa no teclado, logo acima do tampo
const SOLA = [-0.08, 0.17]; // calcanhar e ponta do sapato, à frente do eixo da canela
/** Distância vertical do quadril ao ponto mais baixo do sapato, com a coxa em `p` e o joelho dobrado `j`. */
export function alcance(p, j) { const a = p + j; return (MEDIDAS.quadril - MEDIDAS.joelho) * Math.cos(p) + MEDIDAS.joelho * Math.cos(a) + Math.max(SOLA[0] * Math.sin(a), SOLA[1] * Math.sin(a)); }
/** Quanto o quadril sobe ou desce para o pé de apoio (calcanhar ou ponta) tocar o chão, sem flutuar nem afundar. */
export const apoio = (r) => Math.max(alcance(r.pd, r.jd), alcance(r.pe, r.je)) - MEDIDAS.quadril;
const ESC_CABECA = MEDIDAS.cabeca / 0.3; // a cabeça é modelada com 0,30 e entra um pouco maior (5,5 cabeças), para o rosto ser lido de longe

// Tronco em torno (raio, altura a partir do quadril), achatado na profundidade: cintura, costelas, peito, ombros e base do pescoço.
const TRONCO = [[0, -0.03], [0.13, -0.03], [0.168, 0], [0.164, 0.1], [0.172, 0.2], [0.195, 0.32], [0.212, 0.42], [0.214, 0.47], [0.188, 0.512], [0.12, 0.536], [0.062, 0.548], [0, 0.55]];
const FUNDO_TRONCO = 0.6;
const raioDoTronco = (y) => { for (let i = 2; i < TRONCO.length; i++) { const [r0, y0] = TRONCO[i - 1]; const [r1, y1] = TRONCO[i]; if (y <= y1) return r0 + (r1 - r0) * Math.max(0, (y - y0) / (y1 - y0 || 1)); } return 0; };
/** Profundidade (z) da frente do tronco no ponto (x, y): onde botão, bolso e crachá encostam. */
const peito = (x, y) => FUNDO_TRONCO * Math.sqrt(Math.max(0, raioDoTronco(y) ** 2 - x * x));

/** Cabelo de cada estilo, sobre o crânio (origem na base do pescoço). */
function pentear(THREE, h, estilo, cor) {
  const casquete = (o = {}) => h.bola(0.142, cor, { y: 0.205, z: -0.012, sx: 0.83, sz: 0.94, ate: 1.55, rx: -0.4, lados: 22, aneis: 12, ...o });
  if (estilo === 'careca') return;
  if (estilo === 'black') { h.bola(0.178, cor, { y: 0.235, z: -0.02, sx: 0.92, ate: 1.72, rx: -0.38, lados: 22, aneis: 14 }); for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI * 2; h.bola(0.05, cor, { x: Math.cos(a) * 0.13, y: 0.34 + Math.sin(i * 2.3) * 0.02, z: Math.sin(a) * 0.12 - 0.03, lados: 8, aneis: 6 }); } return; }
  casquete();
  if (estilo === 'curto') for (const x of [-0.104, 0.104]) h.caixa(0.016, 0.055, 0.045, cor, { x, y: 0.215, z: 0.012, r: 0.007 });
  if (estilo === 'topete') { h.bola(0.062, cor, { y: 0.318, z: 0.078, sx: 1.35, sy: 0.72, lados: 12, aneis: 8 }); h.bola(0.045, cor, { x: 0.03, y: 0.335, z: 0.04, sx: 1.4, sy: 0.7, lados: 10, aneis: 6 }); }
  if (estilo === 'cacheado') for (let i = 0; i < 14; i++) { const a = i / 14 * Math.PI * 2; const alto = i % 2; h.bola(0.046, cor, { x: Math.cos(a) * (alto ? 0.06 : 0.108), y: (alto ? 0.335 : 0.285) + Math.sin(i * 1.7) * 0.012, z: Math.sin(a) * (alto ? 0.06 : 0.11) - 0.02, lados: 8, aneis: 6 }); }
  if (estilo === 'coque') { h.bola(0.058, cor, { y: 0.35, z: -0.07, lados: 12, aneis: 8 }); h.anel(0.03, 0.008, cor.clone().multiplyScalar(0.7), { y: 0.318, z: -0.06, rx: Math.PI / 2 - 0.5, lados: 12 }); }
  if (estilo === 'rabo') { h.capsula(0.032, 0.13, cor, { y: 0.15, z: -0.165, rx: 0.3 }); h.anel(0.03, 0.008, cor.clone().multiplyScalar(0.7), { y: 0.235, z: -0.135, rx: 0.3, lados: 12 }); }
  if (estilo === 'longo') {
    // Solto nas costas até o ombro, com duas mechas à frente das orelhas.
    h.por(new THREE.SphereGeometry(0.146, 16, 12, Math.PI, Math.PI), cor, { y: 0.135, z: -0.005, sx: 0.86, sy: 1.3 });
    for (const x of [-0.104, 0.104]) h.capsula(0.03, 0.16, cor, { x, y: 0.1, z: 0.012 });
  }
}

/**
 * Geometrias de uma pessoa, cada uma com a origem na própria junta: bacia e corpo (no quadril), cabeça (na base do
 * pescoço), olhos (na linha deles), braço (no ombro), antebraço com a mão (no cotovelo), coxa (no quadril), canela com o
 * sapato (no joelho), o que vai em cada mão e a caneca de quem está parado. Braços e pernas servem aos dois lados.
 */
export function moldarPessoa(THREE, p, papel, look, cracha) {
  const m = () => criarMontador(THREE); const C = (c) => new THREE.Color(c); const r = {}; const M = MEDIDAS;
  const roupa = C(look.roupa); const escura = roupa.clone().multiplyScalar(0.78); const pele = C(look.pele); const cabelo = C(look.corCabelo); const calca = C(look.calca);
  const torno = (mont, pontos, cor, ini = 0, comp = Math.PI * 2, lados = 24) => mont.por(new THREE.LatheGeometry(pontos.map(([x, y]) => new THREE.Vector2(x, y)), lados, ini, comp), cor, { sz: FUNDO_TRONCO });
  /** Peça vestida por cima do tronco (colete, cardigã): o mesmo perfil, um fio para fora, aberta na frente. */
  const casca = (mont, y0, y1, cor, folga, abre) => {
    const pts = [[raioDoTronco(y0) + folga, y0], ...TRONCO.filter(([, y]) => y > y0 && y < y1).map(([x, y]) => [x + folga, y]), [raioDoTronco(y1) + folga, y1]];
    torno(mont, pts, cor, abre, Math.PI * 2 - abre * 2);
  };

  // ---- Tronco: a peça de cada papel, com gola, bolso, botão ou capuz.
  const c = m(); const base = look.peca === 'cardiga' ? p.creme : roupa;
  torno(c, TRONCO, base);
  let porCima = 0.004; // quanto o crachá fica à frente do tecido
  if (look.peca === 'moletom') {
    c.cil(0.178, 0.172, 0.055, escura, { y: -0.002, sz: FUNDO_TRONCO, lados: 22 }); // barra
    c.caixa(0.2, 0.09, 0.03, escura, { y: 0.115, z: peito(0, 0.115) + 0.004, r: 0.02 }); // bolso canguru
    c.bola(0.115, roupa.clone().multiplyScalar(0.88), { y: 0.5, z: -0.1, sx: 1.2, sy: 0.72, sz: 0.72, lados: 16, aneis: 10 }); // capuz caído nas costas
    c.anel(0.078, 0.024, roupa.clone().multiplyScalar(0.9), { y: 0.532, rx: Math.PI / 2, lados: 18 });
    for (const x of [-0.03, 0.03]) { c.barra([x, 0.51, peito(x, 0.5) + 0.008], [x * 1.25, 0.36, peito(x, 0.36) + 0.008], 0.006, p.creme); c.bola(0.009, p.creme, { x: x * 1.25, y: 0.355, z: peito(x, 0.36) + 0.008, lados: 6, aneis: 4 }); }
  }
  if (look.peca === 'camisa') {
    const clara = roupa.clone().lerp(C('#ffffff'), 0.5);
    c.anel(0.066, 0.016, clara, { y: 0.54, rx: Math.PI / 2, lados: 18 });
    for (const x of [-0.042, 0.042]) c.caixa(0.075, 0.034, 0.016, clara, { x, y: 0.522, z: 0.082, rz: x > 0 ? -0.55 : 0.55, rx: -0.45, r: 0.006 });
    for (const y of [0.14, 0.24, 0.34, 0.44]) c.bola(0.011, escura, { y, z: peito(0, y) + 0.002, lados: 8, aneis: 6 });
    c.caixa(0.065, 0.06, 0.008, roupa.clone().multiplyScalar(0.93), { x: 0.09, y: 0.4, z: peito(0.09, 0.4) + 0.002, r: 0.003 });
    c.cil(0.174, 0.172, 0.034, p.tinta, { y: 0.004, sz: FUNDO_TRONCO, lados: 22 }); c.caixa(0.03, 0.03, 0.01, p.aluminio, { y: 0.004, z: 0.172 * FUNDO_TRONCO + 0.002, r: 0.004 }); // cinto e fivela
  }
  if (look.peca === 'colete') {
    casca(c, 0.07, 0.5, C('#f08a24'), 0.008, 0.2); porCima = 0.014;
    for (const y of [0.2, 0.36]) casca(c, y, y + 0.035, C('#e9eef2'), 0.011, 0.2);
    c.anel(0.066, 0.014, escura, { y: 0.538, rx: Math.PI / 2, lados: 18 });
  }
  if (look.peca === 'cardiga') {
    casca(c, -0.03, 0.525, roupa, 0.008, 0.42); porCima = 0.014;
    casca(c, -0.03, 0.02, escura, 0.011, 0.42); // barra canelada
    c.anel(0.064, 0.013, p.creme.clone().multiplyScalar(0.9), { y: 0.538, rx: Math.PI / 2, lados: 18 });
    for (const y of [0.12, 0.22, 0.32]) c.bola(0.011, p.madeiraEscura, { x: -0.07, y, z: peito(-0.07, y) + 0.012, lados: 8, aneis: 6 });
  }
  // Crachá na cor do motor, preso ao peito.
  c.caixa(0.058, 0.076, 0.01, cracha, { x: -0.095, y: 0.335, z: peito(-0.095, 0.335) + porCima + 0.004, r: 0.006 }); c.caixa(0.036, 0.012, 0.011, C('#ffffff'), { x: -0.095, y: 0.352, z: peito(-0.095, 0.335) + porCima + 0.006, r: 0 });
  r.corpo = c.montar();

  // ---- Bacia: calça da cintura à virilha.
  const b = m();
  torno(b, [[0, -FUNDO_DA_BACIA], [0.1, -0.12], [0.16, -0.06], [0.172, 0], [0.168, 0.045], [0, 0.045]], calca, 0, Math.PI * 2, 20);
  r.bacia = b.montar();

  // ---- Cabeça (origem na base do pescoço): pescoço, crânio com queixo, orelhas, sobrancelhas, nariz e boca.
  const h = m(); const sombra = pele.clone().multiplyScalar(0.9);
  h.cil(0.05, 0.058, 0.11, pele, { y: 0.025, lados: 14 });
  h.bola(0.135, pele, { y: 0.2, sx: 0.8, sz: 0.9, lados: 24, aneis: 18 });
  h.bola(0.085, pele, { y: 0.115, z: 0.018, sx: 0.95, sy: 0.95, lados: 20, aneis: 14 });
  for (const x of [-0.106, 0.106]) h.bola(0.03, sombra, { x, y: 0.185, z: -0.005, sx: 0.45, sy: 1.2, lados: 10, aneis: 8 });
  for (const x of [-0.046, 0.046]) h.caixa(0.046, 0.011, 0.012, cabelo.clone().multiplyScalar(0.8), { x, y: 0.232, z: 0.106, rz: x > 0 ? -0.1 : 0.1, ry: x > 0 ? 0.35 : -0.35, r: 0.004 });
  h.por(new THREE.ConeGeometry(0.02, 0.06, 6), sombra, { y: 0.165, z: 0.112, rx: -0.42 }); h.bola(0.017, sombra, { y: 0.142, z: 0.119, sx: 1.2, sy: 0.8, lados: 8, aneis: 6 });
  if (look.barba) {
    // Barba cheia: cobre o queixo e sobe até a costeleta; a boca fica por cima.
    h.bola(0.092, cabelo, { y: 0.108, z: 0.018, sx: 0.98, ate: 1.8, rx: Math.PI, lados: 18, aneis: 10 });
    h.caixa(0.07, 0.016, 0.014, cabelo, { y: 0.122, z: 0.107, r: 0.005 });
    h.caixa(0.04, 0.008, 0.008, C('#7a3b34'), { y: 0.1, z: 0.111, r: 0.002 });
  } else h.caixa(0.05, 0.011, 0.01, pele.clone().lerp(C('#7a3b34'), 0.62), { y: 0.094, z: 0.095, r: 0.003 });
  pentear(THREE, h, look.cabelo, cabelo);
  if (look.acessorio === 'oculos') { for (const x of [-0.046, 0.046]) { h.anel(0.031, 0.0055, p.tinta, { x, y: 0.195, z: 0.119, lados: 16 }); h.barra([x * 1.68, 0.198, 0.112], [x * 2.32, 0.202, 0.005], 0.004, p.tinta); } h.caixa(0.032, 0.007, 0.007, p.tinta, { y: 0.199, z: 0.121, r: 0 }); }
  if (look.acessorio === 'headset') { h.anel(0.152, 0.012, p.tinta, { y: 0.2, sx: 0.8, arco: Math.PI, lados: 20 }); for (const x of [-0.117, 0.117]) h.cil(0.042, 0.042, 0.034, p.tinta, { x, y: 0.188, rz: Math.PI / 2, lados: 14 }); h.barra([0.117, 0.17, 0.02], [0.06, 0.108, 0.108], 0.006, p.tinta); h.bola(0.013, p.tinta, { x: 0.06, y: 0.108, z: 0.108, lados: 8, aneis: 6 }); }
  if (look.acessorio === 'livro') h.barra([0.112, 0.218, 0.065], [0.119, 0.192, -0.075], 0.007, p.laranja); // lápis atrás da orelha
  r.cabeca = h.montar();
  // Olhos à parte (origem na linha deles), para piscar: branco e íris.
  const o = m();
  for (const x of [-0.046, 0.046]) { o.bola(0.02, C('#f4f1ea'), { x, z: 0.105, sx: 1.2, sy: 0.85, sz: 0.45, lados: 12, aneis: 8 }); o.bola(0.0118, C('#2a1a12'), { x, z: 0.112, sz: 0.45, lados: 10, aneis: 6 }); }
  r.olhos = o.montar();

  // ---- Braço (origem no ombro) e antebraço com a mão (origem no cotovelo).
  const manga = look.peca === 'colete' ? roupa.clone().multiplyScalar(0.92) : roupa; const dobrada = look.peca === 'camisa';
  const ba = m(); ba.bola(0.07, manga, { lados: 14, aneis: 10 }); ba.cil(0.064, 0.055, M.braco, manga, { y: -M.braco / 2, lados: 14 }); ba.bola(0.055, manga, { y: -M.braco, lados: 12, aneis: 8 }); r.braco = ba.montar();
  const an = m(); const corAnte = dobrada ? pele : manga;
  an.bola(0.054, dobrada ? manga : corAnte, { lados: 12, aneis: 8 }); an.cil(0.053, 0.04, M.antebraco - 0.01, corAnte, { y: -(M.antebraco - 0.01) / 2, lados: 14 });
  if (dobrada) an.cil(0.058, 0.058, 0.04, roupa.clone().lerp(C('#ffffff'), 0.5), { y: -0.03, lados: 14 }); else an.cil(0.045, 0.045, 0.032, look.peca === 'moletom' ? escura : manga.clone().multiplyScalar(0.85), { y: -M.antebraco + 0.022, lados: 14 });
  an.bola(0.046, pele, { y: -M.antebraco - 0.036, sx: 0.58, sy: 1.25, sz: 0.95, lados: 12, aneis: 10 }); an.capsula(0.012, 0.03, pele, { y: -M.antebraco - 0.018, z: 0.04, rx: -0.5 });
  r.antebraco = an.montar();

  // ---- Coxa (origem no quadril) e canela com o sapato (origem no joelho).
  const comp = M.quadril - M.joelho; const cx = m();
  cx.bola(0.084, calca, { lados: 14, aneis: 10 }); cx.cil(0.084, 0.064, comp, calca, { y: -comp / 2, lados: 14 }); cx.bola(0.064, calca, { y: -comp, lados: 12, aneis: 8 }); r.coxa = cx.montar();
  const cn = m(); const tenis = look.peca === 'moletom';
  const sapato = tenis ? C(look.tenis) : look.peca === 'colete' ? p.tinta : C('#3a2a20'); const sola = tenis ? C('#f2efe8') : C('#16130f');
  cn.bola(0.063, calca, { lados: 12, aneis: 8 }); cn.cil(0.062, 0.05, 0.34, calca, { y: -0.17, lados: 14 }); cn.cil(0.055, 0.055, 0.025, calca.clone().multiplyScalar(0.82), { y: -0.345, lados: 14 });
  cn.cil(0.036, 0.04, 0.05, tenis ? C('#f2efe8') : p.tinta, { y: -0.372, lados: 12 }); // meia
  cn.caixa(0.1, 0.072, 0.24, sapato, { y: -0.396, z: 0.045, r: 0.034 }); cn.caixa(0.104, 0.024, 0.25, sola, { y: -M.joelho + 0.012, z: 0.045, r: 0.01 });
  if (tenis) cn.caixa(0.07, 0.012, 0.1, C('#f2efe8'), { y: -0.362, z: 0.075, rx: 0.25, r: 0.004 }); // cadarço
  r.canela = cn.montar();

  // ---- Na mão direita e na esquerda (origem na mão).
  const d = m(); const e = m();
  // Acompanham o antebraço: y ao longo dele (além da mão é negativo), z para o lado de cima quando o antebraço está na horizontal.
  if (papel === 'reviewer') { e.caixa(0.25, 0.33, 0.02, p.madeiraEscura, { x: -0.07, y: -0.02, z: 0.05, r: 0.008 }); e.caixa(0.21, 0.28, 0.012, p.papel, { x: -0.07, y: -0.03, z: 0.062, r: 0.004 }); e.caixa(0.08, 0.03, 0.02, p.aluminio, { x: -0.07, y: 0.125, z: 0.066, r: 0.006 }); d.barra([0, 0.01, 0.03], [0.012, -0.1, 0.06], 0.008, p.vermelho); }
  if (papel === 'tester') { e.caixa(0.078, 0.155, 0.014, p.tinta, { x: -0.01, y: -0.03, z: 0.048, r: 0.006 }); e.caixa(0.066, 0.138, 0.004, C('#9fc6e0'), { x: -0.01, y: -0.03, z: 0.056, r: 0 }); }
  if (papel === 'document') { e.caixa(0.24, 0.32, 0.05, p.acento, { x: -0.07, y: -0.02, z: 0.062, r: 0.014 }); e.caixa(0.215, 0.3, 0.054, p.papel, { x: -0.058, y: -0.02, z: 0.062, r: 0.005 }); }
  if (!d.vazio) r.maoD = d.montar();
  if (!e.vazio) r.maoE = e.montar();
  // Taco (sinuca) e raquete (ping-pong), na mão direita. Com o antebraço na vertical, o z da mão aponta para a frente:
  // o taco sai para a frente, rumo à mesa; a raquete continua o antebraço.
  const tc = m(); tc.cil(0.012, 0.022, 1.1, p.madeira, { z: 0.38, rx: Math.PI / 2, lados: 8 }); tc.cil(0.013, 0.013, 0.03, p.creme, { z: 0.945, rx: Math.PI / 2, lados: 8 }); r.taco = tc.montar();
  const rq = m(); rq.cil(0.016, 0.016, 0.1, p.madeira, { y: -0.03, lados: 8 }); rq.cil(0.085, 0.085, 0.012, C('#c0392b'), { y: -0.15, rx: Math.PI / 2, lados: 18 }); r.raquete = rq.montar();
  // Caneca: de pé no mundo com o antebraço erguido de quem está parado (a pose "ocioso").
  const k = m(); const emPe = new THREE.Matrix4().makeRotationX(1.92).setPosition(0.035, -0.015, 0.045);
  k.cil(0.045, 0.039, 0.1, p.creme, { lados: 14, pai: emPe }); k.cil(0.037, 0.037, 0.004, C('#3b2416'), { y: 0.049, lados: 12, pai: emPe }); k.anel(0.027, 0.009, p.creme, { x: 0.05, lados: 10, pai: emPe }); r.caneca = k.montar();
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
  if (status === 'aguardando_revisao') { m.por(new THREE.ConeGeometry(0.13, 0.17, 12), c, { y: 0.09, rx: Math.PI }); m.por(new THREE.ConeGeometry(0.13, 0.17, 12), c, { y: -0.09 }); m.caixa(0.32, 0.04, 0.06, c, { y: 0.19, r: 0.015 }); m.caixa(0.32, 0.04, 0.06, c, { y: -0.19, r: 0.015 }); } // ampulheta: espera o veredito
  else if (parou && por === 'cota') { m.por(new THREE.ConeGeometry(0.13, 0.17, 12), c, { y: 0.09, rx: Math.PI }); m.por(new THREE.ConeGeometry(0.13, 0.17, 12), c, { y: -0.09 }); m.caixa(0.32, 0.04, 0.06, c, { y: 0.19, r: 0.015 }); m.caixa(0.32, 0.04, 0.06, c, { y: -0.19, r: 0.015 }); }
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

/**
 * Ângulos da pose de uma pessoa, em radianos; `t` em segundos.
 * Braços: `dx`/`ex` (frente e trás no ombro), `dz`/`ez` (abertura), `cd`/`ce` (flexão do cotovelo).
 * Pernas: `pd`/`pe` (quadril), `jd`/`je` (flexão do joelho). Cabeça: `cx` (baixa), `cy` (vira), `olhos` (1 aberto).
 * Tronco: `inc` (inclina), `gy` (torce), `gz` (pende para o lado), `resp` (respiração, −1 a 1).
 * `y`: quanto o quadril sobe ou desce, em unidades do boneco (o mundo multiplica por `TAM`); em pé, já com o pé no chão.
 */
export function pose(f, t) {
  const { status, papel, andando, levando, sentado } = f; const o = Math.sin(t * 2.2 + f.fase);
  // Em pé e solto: braços ao longo do corpo, cotovelo e joelho de leve.
  let r = { dx: 0.04, dz: 0.1, cd: 0.16, ex: 0.04, ez: -0.1, ce: 0.16, cx: 0, cy: 0, inc: 0, gy: 0, gz: 0, pd: 0, pe: 0, jd: 0.04, je: 0.04, y: 0, resp: Math.sin(t * 1.55 + f.fase * 0.9), olhos: 1 };
  if (status === 'trabalhando') {
    if (papel === 'dev') {
      // Digitando: braço à frente, antebraço sobre o teclado, alternando; a cabeça corre as linhas do monitor.
      const b = t * 11 + f.fase;
      r = { ...r, dx: -0.5, dz: -0.1, cd: DIGITA + Math.max(0, Math.sin(b)) * 0.03, ex: -0.5, ez: 0.1, ce: DIGITA + Math.max(0, Math.sin(b + 2.4)) * 0.03, cx: 0.1 + o * 0.025, cy: Math.sin(t * 0.7 + f.fase) * 0.07, inc: 0.1 };
    } else if (papel === 'tester') r = { ...r, ex: -0.75, ez: 0.12, ce: 1.5, dx: -0.8, dz: -0.28, cd: 1.3 + Math.max(0, Math.sin(t * 6 + f.fase)) * 0.14, cx: 0.3, cy: 0.12 + o * 0.05, inc: 0.05 }; // toca no celular
    else r = { ...r, ex: -0.6, ez: 0.14, ce: 1.25, dx: -0.72 + Math.sin(t * 7 + f.fase) * 0.05, dz: -0.3 + Math.sin(t * 3.4) * 0.08, cd: 1.25 + Math.sin(t * 7 + f.fase + 1) * 0.06, cx: 0.28, cy: 0.1 + o * 0.05, inc: 0.04 }; // anota na prancheta
  } else if (status === 'pensando') r = { ...r, dx: -0.95, dz: -0.34, cd: 2.15 + o * 0.03, ex: -0.3, ez: 0.42, ce: 1.35, cx: -0.08 + o * 0.04, cy: 0.2 + o * 0.12, gz: o * 0.02 }; // mão no queixo
  else if (status === 'esperando_voce') { const a = Math.sin(t * 5.5); r = { ...r, dx: -2.7, dz: 0.32 + a * 0.16, cd: 0.55 + a * 0.4, ex: 0.08, ez: -0.16, cx: -0.14, y: Math.max(0, a) * 0.022, gz: a * 0.02 }; } // acena
  else if (status === 'bloqueado') r = { ...r, dx: -0.72, dz: -0.52, cd: 1.75, ex: -0.72, ez: 0.52, ce: 1.75, cx: 0.08, gz: 0.03 }; // braços cruzados
  else if (status === 'falhou') r = { ...r, dx: -1.02, dz: -0.3, cd: 2.25, ex: 0.08, ez: -0.06, ce: 0.1, cx: 0.44, inc: 0.2, jd: 0.16, je: 0.16 }; // mão na testa, joelhos frouxos
  else if (status === 'aguardando_revisao') r = { ...r, dx: -2.6, dz: 0.55, cd: 2.25, ex: -2.6, ez: -0.55, ce: 2.25, cx: -0.12, inc: -0.05 }; // mãos atrás da cabeça, esperando o veredito
  else if (status === 'entregou') r = { ...r, dx: -2.85, dz: 0.28, cd: 0.4, ex: 0.22, ez: -0.5, ce: 0.95, cx: -0.16 }; // punho no ar, mão na cintura
  else r = { ...r, dx: -0.42, dz: -0.06, cd: 1.5, ex: 0.05, ez: -0.11, ce: 0.2, cx: 0.04, gz: 0.025, pd: 0.03, jd: 0.1 }; // parado, com a caneca, o peso numa perna
  if (f.jogo && !andando) r = jogar(r, f, t);
  if (sentado) r = { ...r, pd: -1.5, pe: -1.5, jd: 1.5, je: 1.5, y: r.y * 0.3 - SENTADO, inc: Math.min(r.inc, 0.1), gz: 0, gy: status === 'trabalhando' ? -0.22 : 0 };
  if (andando) {
    // Passo: a perna que vem para a frente dobra o joelho; os braços balançam ao contrário, com o cotovelo solto.
    const fa = t * 9 + f.fase; const b = Math.sin(fa); const c = Math.cos(fa);
    r = { ...r, pd: b * 0.45, pe: -b * 0.45, jd: 0.1 + Math.max(0, c) * 0.8, je: 0.1 + Math.max(0, -c) * 0.8, dx: -b * 0.5, ex: b * 0.5, dz: 0.09, ez: -0.09, cd: 0.35 + Math.max(0, b) * 0.4, ce: 0.35 + Math.max(0, -b) * 0.4, cx: 0, cy: 0, inc: 0.06, gy: b * 0.07, gz: c * 0.02, y: 0 };
  }
  if (levando) r = { ...r, dx: -0.55, dz: -0.1, cd: 1.15, ex: -0.55, ez: 0.1, ce: 1.15 };
  // Em pé ou andando, o quadril sobe e desce o que as pernas pedem: o pé de apoio fica no chão.
  if (!sentado) r.y += apoio(r);
  // Pisca só quando há quadros correndo (senão congelaria de olho fechado).
  if ((EM_LACO.has(status) || andando) && (t + f.fase * 0.9) % 3.7 < 0.13) r.olhos = 0.1;
  return r;
}

/** Vez de quem joga sinuca: alterna a cada 3,2 s (no relógio parado, o lado 0 tacando e o 1 esperando). */
const vezNaSinuca = (lado, t) => Math.floor((t + 0.6) / 3.2) % 2 === lado;
/**
 * Pose na sala de jogos, por jogo: sinuca (inclinado sobre a mesa, o taco recua e avança; quem espera fica em pé com o
 * taco), ping-pong (base baixa, raquete batendo de um lado e do outro), totó (as duas mãos nas barras, girando) e torcida
 * (bate palmas).
 */
function jogar(r, f, t) {
  const lado = f.lado || 0; const fase = f.fase || 0;
  if (f.jogo === 'sinuca') {
    if (!vezNaSinuca(lado, t)) { const o = Math.sin(t * 0.9 + fase); return { ...r, dx: -0.35, dz: -0.15, cd: 1.45 + o * 0.04, ex: -0.3, ez: 0.15, ce: 1.5, cx: 0.05, cy: o * 0.15, inc: 0, gy: 0, gz: 0.02, pd: 0, pe: 0.05, jd: 0.05, je: 0.1 }; }
    const s = Math.sin(t * 3.4 + fase); // o taco recua e avança antes da tacada
    return { ...r, inc: 0.75, dx: 0.55 + s * 0.08, dz: -0.05, cd: 1.3 + s * 0.3, ex: -1.55, ez: 0.15, ce: 0.45, cx: -0.4, cy: 0, gy: 0, gz: 0, pd: -0.3, pe: 0.15, jd: 0.3, je: 0.12 };
  }
  if (f.jogo === 'pingpong') {
    const s = Math.sin(t * 5.2 + lado * Math.PI);
    return { ...r, inc: 0.25, pd: -0.35, pe: -0.35, jd: 0.6, je: 0.6, dx: -0.55 + s * 0.45, dz: -0.2 - s * 0.25, cd: 1 + s * 0.2, ex: -0.5, ez: 0.25, ce: 1.1, gy: s * 0.25, gz: 0, cx: 0.05, cy: 0 };
  }
  if (f.jogo === 'toto') {
    const s = Math.sin(t * 9 + fase + lado);
    return { ...r, inc: 0.3, dx: -0.45, dz: -0.05, cd: 1 + s * 0.15, ex: -0.45, ez: 0.05, ce: 1 - s * 0.15, gy: s * 0.08, gz: 0, pd: -0.15, pe: -0.15, jd: 0.3, je: 0.3, cx: 0.25, cy: 0 };
  }
  const c = Math.max(0, Math.sin(t * 7 + fase)); // torcida: palmas
  return { ...r, dx: -0.85, dz: -0.1 - c * 0.25, cd: 1.35, ex: -0.85, ez: 0.1 + c * 0.25, ce: 1.35, cx: -0.05, cy: 0, inc: 0, gz: 0 };
}

/**
 * Pose do mascote: pernas que andam em diagonal, braço direito que acena ou trabalha, pulo com achatada, balanço e olhar
 * que passeia. Parado (ocioso, entregou, bloqueado, falhou), não depende do relógio.
 */
export function poseMascote(f, t) {
  const { status, andando } = f;
  const r = { pernas: 0, braco: 0, y: 0, inc: 0, gz: 0, esc: 1, olhos: 1, olharX: 0, olharY: 0 };
  if (andando) { const c = Math.cos(t * 10); r.pernas = Math.sin(t * 10) * 0.55; r.y = Math.abs(c) * 0.035; r.gz = Math.sin(t * 10) * 0.05; r.esc = 1 + (Math.abs(c) - 0.6) * 0.04; }
  if (status === 'trabalhando') { r.braco = 0.35 + Math.sin(t * 5.2) * 0.35; r.y += Math.abs(Math.sin(t * 2.6)) * 0.03; r.olharX = Math.sin(t * 1.3) * 0.018; r.inc = 0.04; }
  else if (status === 'pensando') { r.olharX = Math.sin(t * 0.9) * 0.03; r.olharY = 0.012 + Math.sin(t * 0.45) * 0.012; r.inc = 0.05; r.gz += Math.sin(t * 0.9) * 0.05; }
  else if (status === 'esperando_voce') { const p = Math.abs(Math.sin(t * 3)); r.braco = 1.9 + Math.sin(t * 6) * 0.35; r.y += p * 0.07; r.esc *= 0.95 + p * 0.09; } // pula e acena
  else if (status === 'entregou') r.braco = 1.4;
  else if (status === 'falhou') { r.inc = 0.28; r.olhos = 0.17; r.olharY = -0.01; }
  else if (status === 'bloqueado') r.inc = -0.1;
  if (EM_LACO.has(status) && (t % 4.2) < 0.15) r.olhos = 0.17; // pisca só quando há quadros correndo
  return r;
}

export function criarEquipe(THREE, { paleta: p, mov, reduzido = false, azimute: rumoDaCamera = 0.7 }) {
  let azimute = rumoDaCamera;
  const grupo = new THREE.Group(); const lixo = []; const guardar = (x) => { lixo.push(x); return x; };
  const matCorpo = guardar(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72 }));
  const matLed = guardar(new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }));
  const CORES = { trabalhando: p.verde, pensando: p.destaque, esperando_voce: p.espera, bloqueado: p.vermelho, falhou: p.vermelho, entregou: p.verde, aguardando_revisao: p.verde.clone().lerp(p.destaque, 0.55), ocioso: p.mut };
  const sinais = new Map(); const aneis = {};
  // Sombra de contato: um disco escuro que some para a borda, sob cada figura (a sombra do sol é larga e suave demais para prender o pé ao chão).
  const geoSombra = guardar(new THREE.CircleGeometry(0.5, 24)); geoSombra.rotateX(-Math.PI / 2);
  geoSombra.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: geoSombra.attributes.position.count }, (_, i) => [0, 0, 0, i ? 0 : 0.5]).flat(), 4));
  const matSombra = guardar(new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, toneMapped: false }));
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
      // Esqueleto: bacia no quadril, com as coxas (e as canelas no joelho) e o tronco; no tronco, a cabeça (com os olhos) e
      // os braços (com os antebraços no cotovelo). O lado direito do boneco é o x negativo.
      const M = MEDIDAS; const nomeada = (nome, ...a) => Object.assign(peca(...a), { name: nome });
      f.bacia = new THREE.Group(); f.bacia.position.y = M.quadril; raiz.add(f.bacia); f.bacia.add(f.tronco);
      nomeada('bacia', g.bacia, f.bacia); f.corpo = nomeada('corpo', g.corpo, f.tronco);
      f.cabeca = nomeada('cabeca', g.cabeca, f.tronco, 0, M.pescoco - M.quadril, 0); f.cabeca.scale.setScalar(ESC_CABECA);
      f.olhos = nomeada('olhos', g.olhos, f.cabeca, 0, 0.195, 0); f.olhos.castShadow = false;
      [f.bd, f.be] = [-1, 1].map((l) => nomeada('braco', g.braco, f.tronco, l * M.ombros, M.ombro - M.quadril, 0));
      [f.ad, f.ae] = [f.bd, f.be].map((b) => nomeada('antebraco', g.antebraco, b, 0, -M.braco, 0));
      [f.pd, f.pe] = [-1, 1].map((l) => nomeada('coxa', g.coxa, f.bacia, l * M.pernas, 0, 0));
      [f.jd, f.je] = [f.pd, f.pe].map((c) => nomeada('canela', g.canela, c, 0, M.joelho - M.quadril, 0));
      const mao = -M.antebraco - 0.036;
      // O que o papel leva nas mãos (prancheta, celular, livro) fica guardado enquanto joga.
      f.objetos = [g.maoD && peca(g.maoD, f.ad, 0, mao, 0), g.maoE && peca(g.maoE, f.ae, 0, mao, 0)].filter(Boolean); for (const o of f.objetos) o.name = 'objeto';
      f.caneca = peca(g.caneca, f.ad, 0, mao, 0); f.caneca.visible = false;
      // Taco e raquete num cotovelo à parte, que acompanha o antebraço: não entram na medida da mão de quem digita.
      f.pega = new THREE.Group(); f.pega.position.y = -M.braco; f.bd.add(f.pega);
      f.taco = Object.assign(peca(g.taco, f.pega, 0, mao, 0), { name: 'taco', visible: false }); f.raquete = Object.assign(peca(g.raquete, f.pega, 0, mao, 0), { name: 'raquete', visible: false });
    }
    f.sinal = new THREE.Mesh(geoDisco, matSel); f.sinal.visible = false; grupo.add(f.sinal);
    f.sombra = new THREE.Mesh(geoSombra, matSombra); grupo.add(f.sombra);
    f.anel = new THREE.Mesh(geoAnel, aneis.ocioso.anel); f.disco = new THREE.Mesh(geoDisco, aneis.ocioso.disco);
    for (const [m, o] of [[f.disco, 1], [f.anel, 2]]) { m.rotation.x = -Math.PI / 2; m.renderOrder = o; grupo.add(m); }
    grupo.add(raiz);
    return f;
  }
  function desmontar(chave) { const f = figuras.get(chave); if (!f) return; grupo.remove(f.raiz, f.sinal, f.sombra, f.anel, f.disco); figuras.delete(chave); }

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
    if (e === 'build') { const b = bancadas(mov.contagens.build)[Number(i)]; if (b) return { x: b.x - 0.62 * b.escala, y: TAMPO + 0.25, z: b.z + 0.05 * b.escala }; }
    const l = lugarXZ(id);
    return l ? { x: l.x + Math.sin(l.rumo) * 0.5, y: 1, z: l.z + Math.cos(l.rumo) * 0.5 } : null;
  }
  function novaCaixa(c, cena) {
    const alvoDe = (ref) => { const a = cena.agentes.find((x) => x.chave === ref); return a ? lugarDoAgente(a) : null; };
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
      if (!c.comecou) { c.comecou = true; if (!f || !mov.missao(s.chave, ['carga:0', 'carga:1', 'carga:2'], agora)) { if (f?.pendente) despachar(s.chave, f, agora); seguir(c); return true; } f.levando = c; }
      const ch = eventos.find((e) => e.tipo === 'chegou' && e.chave === s.chave && e.lugar.startsWith('carga:'));
      if (ch || c.t > 30000 || !f || f.levando !== c) { if (f?.levando === c) { f.levando = null; if (f.pendente) despachar(s.chave, f, agora); } const l = lugarXZ(ch?.lugar || 'carga:1'); porEm(c, l.x, ESTEIRA.y + 0.24, ESTEIRA.z); seguir(c); }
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
  /** Há caixa esperando este agente levar à esteira? */
  const vaiLevar = (chave) => caixas.some((c) => c.passos[c.i]?.tipo === 'levar' && c.passos[c.i].chave === chave);
  /** Manda o agente ao lugar que ficou pendente (a sala de jogos, a bancada ou a porta, para ir embora). */
  function despachar(chave, f, agora) {
    const para = f.pendente; f.pendente = null; f.adiar = 0;
    if (f.embora) mov.sair(chave, SAIR, agora); else mov.ir(chave, para, agora);
  }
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
      // A bancada de quem foi jogar (ou embora) continua de pé: conta a casa de todos, e a vaga na sala de quem joga.
      for (const a of cena.agentes) { contagens[a.estacao] = Math.max(contagens[a.estacao] || 0, a.assento + 1); if (a.sala && a.sala.banco === undefined) contagens.jogos = Math.max(contagens.jogos, a.sala.n + 1); }
      mov.definirEstacoes(contagens);
      // Caixas antes das caminhadas: o dev que entrega ainda está na mesa. Na primeira cena nada é reencenado.
      const novas = (cena.caixas || []).filter((c) => !vistas.has(c.id) && vistas.add(c.id));
      // Fim da demanda: quem estava na tela vai embora andando; a parada espera o último passar pela porta.
      const vaoSair = !primeira && !reduzido && cena.agentes.some((a) => a.foi && figuras.has(a.chave) && mov.tem(a.chave));
      saideira = cena.parada && !primeira && !reduzido && (novas.some((c) => c.tipo === 'aprovada') || caixas.some((c) => c.aprovada) || vaoSair) ? cena : null;
      parada = !!cena.parada && !saideira;
      if (!primeira && !reduzido && !parada) for (const c of novas) novaCaixa(c, cena);
      if (parada) for (const c of caixas.splice(0)) tirarCaixa(c);
      for (const a of cena.agentes) {
        let f = figuras.get(a.chave); const alvo = lugarDoAgente(a);
        if (a.foi) {
          // Já foi (ou abriu com a demanda acabada, ou sem animação): some de uma vez. Senão, anda até a porta e sai por ela.
          if (!f || !mov.tem(a.chave) || primeira || reduzido) { if (f) { desmontar(a.chave); mov.remover(a.chave); } continue; }
          usados.add(a.chave); f.saindo = false;
          if (!f.embora) { f.embora = true; f.adiar = 0; if (f.levando || vaiLevar(a.chave)) f.pendente = SAIR; else despachar(a.chave, f, agora); }
          continue;
        }
        // A demanda voltou a viver no meio da saída: desiste de ir embora (quem já saiu volta pela porta, com surgir).
        if (f?.embora) { f.embora = false; f.pendente = null; f.adiar = 0; f.alvo = null; f.saindo = false; f.naPorta = null; }
        usados.add(a.chave);
        if (f && (f.papel !== papelDe(a) || f.motor !== motorDe(a))) { desmontar(a.chave); f = null; }
        const nova = !f;
        if (!f) { f = montar(a); figuras.set(a.chave, f); if (mov.tem(a.chave)) f.escala = 1; }
        const tinha = mov.tem(a.chave);
        if (!tinha) { if (primeira || parada || reduzido) { mov.colocar(a.chave, alvo); f.escala = 1; } else mov.surgir(a.chave, 'porta', alvo, agora); }
        else if (parada) { if (f.alvo !== alvo || mov.posicao(a.chave).lugar !== alvo) mov.colocar(a.chave, alvo); }
        const status = CORES[a.status] ? a.status : 'ocioso';
        if (tinha && !parada && f.alvo !== alvo) {
          if (f.levando || vaiLevar(a.chave)) f.pendente = alvo;
          // Acabou de entregar e vai jogar: fica na mesa enquanto o confete cai, depois levanta.
          else if (a.sala && !reduzido && !nova && f.status && f.status !== status && status === 'entregou') { f.pendente = alvo; f.adiar = agora + CONFETE_MS; }
          else { f.pendente = null; f.adiar = 0; mov.ir(a.chave, alvo, agora); }
        }
        // Virada para entregue ou falhou (não na primeira cena, nem em quem acabou de chegar): o momento da vez.
        if (!primeira && !nova && f.status && f.status !== status && (status === 'entregou' || status === 'falhou')) f.momento = status === 'entregou' ? 'confete' : 'fumaca';
        f.alvo = alvo; f.status = status; f.por = a.bloqueadoPor || null; f.saindo = false; f.jogo = a.sala?.jogo || null; f.lado = a.sala?.lado || 0;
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
      if (saideira && !caixas.some((c) => c.aprovada) && ![...figuras.values()].some((f) => f.embora)) { const c = saideira; this.atualizar(c, agora); return this.passo(0, agora); }
      for (const e of eventos) if (e.tipo === 'saiu' && figuras.has(e.chave)) Object.assign(figuras.get(e.chave), { saindo: true, naPorta: { x: e.x, z: e.z } });
      for (const [chave, f] of figuras) if (f.pendente && f.adiar && agora >= f.adiar && !f.levando && !vaiLevar(chave)) despachar(chave, f, agora);
      passoMomentos(reduzido ? 0 : dt); // com a fábrica parada o momento termina (e é descartado) do mesmo jeito
      let mexendo = false;
      anelSel.visible = facho.visible = false;
      for (const [chave, f] of [...figuras]) {
        // Quem passou pela porta encolhe ali, já fora da planta.
        const q = mov.posicao(chave) || (f.naPorta && { ...f.naPorta, y: 0, rumo: f.rumo, andando: false, lugar: SAIR });
        f.raiz.visible = f.anel.visible = f.disco.visible = f.sombra.visible = !!q;
        if (!q) { f.sinal.visible = false; continue; }
        const passoEsc = fixo ? 1 : Math.min(1, dt / 220);
        f.escala = f.saindo ? f.escala - passoEsc : Math.min(1, f.escala + passoEsc);
        if (f.escala <= 0 && f.saindo) { desmontar(chave); mov.remover(chave); f.embora = false; mexendo = true; continue; }
        if (f.escala < 1) mexendo = true;
        if (f.momento) { momento(f.momento, q.x, q.y + ALTURA * (f.momento === 'confete' ? 0.9 : 0.75), q.z); f.momento = null; }
        f.andando = q.andando;
        f.jogando = !q.andando && String(q.lugar || '').startsWith('jogos:') ? f.jogo : null;
        f.sentado = f.papel === 'dev' && !q.andando && String(q.lugar || '').startsWith('build:');
        // Quem trabalha olha para a própria área; quem precisa ser lido olha para a câmera. Sentado, olha o monitor.
        const praCamera = !q.andando && q.lugar && !f.sentado && !f.jogando && !(f.status === 'trabalhando' || f.status === 'pensando') && f.papel !== 'hub';
        const alvoRumo = praCamera ? azimute : q.rumo; const dif = Math.atan2(Math.sin(alvoRumo - f.rumo), Math.cos(alvoRumo - f.rumo)); const k = fixo || !f.p ? 1 : Math.min(1, dt / 120);
        f.rumo += dif * k; if (Math.abs(dif) > 0.02) mexendo = true;
        const tt = fixo ? 0.35 : t;
        const alvo = f.mascote ? poseMascote(f, tt) : pose({ ...f, levando: !!f.levando, jogo: f.jogando }, tt);
        if (f.mascote && fixo) { alvo.olhos = f.status === 'falhou' ? 0.17 : 1; }
        // Em pé, o `y` da pose já traz o apoio do pé; aqui fica só o balanço, e o apoio é refeito abaixo com os ângulos
        // já suavizados (senão o pé descola do chão enquanto a pose muda).
        const emPe = !!f.bacia && !f.sentado; if (emPe) alvo.y -= apoio(alvo);
        // Olhos e respiração seguem o relógio direto (não pedem quadro por si); o resto chega aos poucos.
        if (!f.p) f.p = { ...alvo }; else for (const n of Object.keys(alvo)) { const d = alvo[n] - f.p[n]; const direto = n === 'olhos' || n === 'resp'; f.p[n] += direto ? d : d * k; if (Math.abs(d) > 0.02 && !direto) mexendo = true; }
        const v = f.p;
        // A pose das pessoas é em unidades do boneco: no mundo, vezes TAM. O mascote já vem em unidades do mundo.
        const sobe = f.papel === 'hub' ? 0 : f.mascote ? v.y : (emPe ? v.y + apoio(v) : v.y) * TAM;
        f.raiz.position.set(q.x, q.y + sobe, q.z); f.raiz.rotation.y = f.rumo; f.raiz.scale.setScalar(Math.max(0.001, f.escala * TAM));
        f.tronco.rotation.x = v.inc;
        if (f.mascote) {
          f.pernas.forEach((pn, i) => { pn.rotation.x = i % 2 ? -v.pernas : v.pernas; });
          f.bd.rotation.z = v.braco; f.olhos.scale.y = v.olhos; f.olhos.position.set(v.olharX, f.mascote.olhosY + v.olharY, 0);
          f.tronco.rotation.z = v.gz; f.raiz.scale.y *= v.esc;
        } else if (f.luzes) f.luzes.visible = f.status !== 'trabalhando' || fixo || Math.floor(t * 4) % 2 === 0;
        else {
          f.tronco.rotation.set(v.inc, v.gy, v.gz); f.corpo.scale.set(1 + v.resp * 0.008, 1, 1 + v.resp * 0.03);
          f.bd.rotation.set(v.dx, 0, -v.dz); f.be.rotation.set(v.ex, 0, -v.ez); f.ad.rotation.x = -v.cd; f.ae.rotation.x = -v.ce; f.pega.rotation.x = -v.cd;
          f.pd.rotation.x = v.pd; f.pe.rotation.x = v.pe; f.jd.rotation.x = v.jd; f.je.rotation.x = v.je;
          f.cabeca.rotation.set(v.cx, v.cy, 0); f.olhos.scale.y = v.olhos;
          f.caneca.visible = f.status === 'ocioso' && !q.andando && !f.levando;
          f.taco.visible = f.jogando === 'sinuca'; f.raquete.visible = f.jogando === 'pingpong';
          for (const o of f.objetos) o.visible = !f.jogando || f.jogando === 'torcida';
        }
        const chaveSinal = `${f.status}|${f.por}`;
        if (f.sinalDe !== chaveSinal) { f.sinalDe = chaveSinal; const s = sinalDe(f.status, f.por); f.sinal.visible = !!s; if (s) { f.sinal.geometry = s.geo; f.sinal.material = s.mat; } f.anel.material = aneis[f.status].anel; f.disco.material = aneis[f.status].disco; }
        const temSinal = !!sinalDe(f.status, f.por);
        const pulso = f.status === 'esperando_voce' && !fixo ? 1 + (Math.sin(t * 5.5) + 1) * 0.11 : 1;
        f.baixo = f.sentado ? SENTADO * TAM : 0; // sentado, a cabeça (e o que fica acima dela) desce
        f.sombra.position.set(q.x, q.y + 0.014, q.z); f.sombra.scale.setScalar(Math.max(0.001, f.escala * TAM * (f.papel === 'hub' || f.papel === 'orq' ? 1.5 : 1)));
        f.sinal.visible = temSinal && f.escala >= 1; f.sinal.position.set(q.x, q.y + ALTURA - f.baixo + 0.42 + (fixo || !EM_LACO.has(f.status) ? 0 : Math.sin(t * 2.6 + f.fase) * 0.035), q.z); f.sinal.rotation.y = azimute; f.sinal.scale.setScalar(pulso * 1.45);
        f.anel.position.set(q.x, q.y + 0.022, q.z); f.disco.position.set(q.x, q.y + 0.018, q.z); const chao = Math.max(0.001, pulso * f.escala * (f.papel === 'hub' || f.papel === 'orq' ? 1.75 : f.status === 'esperando_voce' ? 1.7 : 1.3)); f.anel.scale.setScalar(chao); f.disco.scale.setScalar(chao);
        if (f.status === 'esperando_voce' && f.escala >= 1) { facho.visible = true; facho.position.set(q.x, q.y, q.z); }
        if (chave === selecionado) { anelSel.visible = true; anelSel.position.set(q.x, q.y + 0.026, q.z); }
      }
      this.mexendo = mexendo;
    },
    mexendo: false,
    /** Precisa de mais quadros? */
    get ativo() { return momentos.length > 0 || (!parada && (this.mexendo || mov.ativo() || caixas.length > 0 || (!reduzido && [...figuras.values()].some((f) => EM_LACO.has(f.status) || f.jogando)))); },
    /** Mesas da sala de jogos com a dupla inteira jogando (a bolinha e as barras do totó só mexem assim). */
    get emJogo() {
      const lados = {}; for (const f of figuras.values()) if (f.jogando && f.jogando !== 'torcida') (lados[f.jogando] ||= new Set()).add(f.lado);
      return new Set(reduzido || parada ? [] : Object.keys(lados).filter((j) => lados[j].size === 2));
    },
    get caixaNaEsteira() { return caixas.some((c) => c.passos[c.i]?.tipo === 'esteira'); },
    get caixas() { return caixas.length; },
    /** Confetes e fumaças no ar agora. */
    get momentos() { return momentos.length + [...figuras.values()].filter((f) => f.momento).length; },
    get parada() { return parada; },
    /** Quantos ainda vão embora (andando até a porta ou passando por ela). */
    get saindo() { return [...figuras.values()].filter((f) => f.embora).length; },
    /** A câmera mudou de lado: os sinais e quem olha para ela acompanham. */
    virar(a) { azimute = a; },
    get espera() { return [...figuras.values()].some((f) => f.status === 'esperando_voce'); },
    chaves: () => [...figuras.keys()],
    selecionar(chave) { selecionado = figuras.has(chave) ? chave : null; },
    get selecionado() { return selecionado; },
    /** Pé e topo (acima do sinal) da figura, no mundo. */
    pontos(chave) { const f = figuras.get(chave); const q = f && mov.posicao(chave); return q ? { pe: new THREE.Vector3(q.x, q.y, q.z), topo: new THREE.Vector3(q.x, q.y + ALTURA - (f.baixo || 0) + (sinalDe(f.status, f.por) ? 0.82 : 0.15), q.z) } : null; },
    destruir() { for (const c of caixas.splice(0)) tirarCaixa(c); for (const mo of momentos.splice(0)) tirarMomento(mo); for (const [k, f] of figuras) if (f.saindo) mov.remover(k); for (const x of lixo) x.dispose(); grupo.clear(); figuras.clear(); },
  };
}
