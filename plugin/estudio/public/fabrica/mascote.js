// Orquestrador: o mascote do Claude Code do site (site/palco-pixel.js), em voxel. Mesma grade de 12 x 9 (pixel de 6),
// mesmas cores e proporções; cada retângulo do desenho vira uma caixa com profundidade. O braço direito, as pernas e os
// olhos ficam em peças separadas para animar (acenar, andar, piscar).

export const CORES_MASCOTE = { terra: '#D97757', claro: '#EB9675', sombra: '#B85F40', lado: '#C96B4B', olho: '#1c070b', brilho: '#fff6df' };
const C = CORES_MASCOTE;
const PERNAS = [18, 27, 39, 48];
const OLHOS = [24, 45];

/**
 * Retângulos do mascote em pixels do site ({ x, y, w, h, cor, parte }), na ordem em que o site pinta. `pisca` fecha os
 * olhos. A parte diz a peça 3D: corpo, bracoD (o que o site anima à parte), perna0..3, olhos.
 */
export function retangulosMascote(pisca = false) {
  const out = [];
  const r = (x, y, w, h, cor, parte = 'corpo') => out.push({ x, y, w, h, cor, parte });
  r(12, 6, 48, 30, C.terra); r(12, 6, 48, 3, C.claro); r(12, 32, 48, 4, C.sombra); r(57, 9, 3, 23, C.lado);
  r(0, 18, 12, 12, C.terra); r(0, 18, 12, 2, C.claro); r(0, 27, 12, 3, C.sombra);
  PERNAS.forEach((lx, i) => { r(lx, 36, 6, 12, C.terra, `perna${i}`); r(lx, 44, 6, 4, C.sombra, `perna${i}`); r(lx + 5, 36, 1, 12, C.lado, `perna${i}`); });
  if (pisca) for (const ex of OLHOS) r(ex, 20, 6, 2, C.olho, 'olhos');
  else for (const ex of OLHOS) { r(ex, 12, 6, 12, C.olho, 'olhos'); r(ex, 12, 2, 3, C.brilho, 'olhos'); }
  // Braço direito em repouso: espelho do esquerdo (o site o desenha à parte, na mesma altura quando não acena).
  r(60, 18, 12, 12, C.terra, 'bracoD'); r(60, 18, 12, 2, C.claro, 'bracoD'); r(60, 27, 12, 3, C.sombra, 'bracoD');
  return out;
}

/** Tamanho de um pixel do site no mundo 3D (um voxel). O mascote tem 8 de altura ≈ 1,7 unidade, perto da altura das pessoas. */
export const VOXEL = 0.21;
const PROF = { corpo: 4, bracoD: 2, perna: 2 }; // profundidade em voxels, por peça

/**
 * Geometrias do mascote, cada uma com a origem na junta da peça:
 *   corpo (no chão, centrado), bracoD (no ombro), perna (no quadril, uma só para as quatro), olhos (no centro deles).
 * `montador()` devolve um criarMontador novo; `cor(hex)` devolve uma THREE.Color.
 */
export function moldarMascote(montador, cor, u = VOXEL) {
  const X = (px) => (px - 36) / 6 * u; const Y = (py) => (54 - py) / 6 * u;
  const pecas = { corpo: montador(), bracoD: montador(), perna: montador(), olhos: montador() };
  const ombro = { x: X(60), y: Y(18) }; const quadril = Y(36); const olhosY = Y(18);
  // Camadas de realce (claro, sombra, lado) ficam um fio à frente da base para não brigar com ela na mesma face.
  const camada = (r) => (r.cor === C.terra ? 0 : 0.004);
  for (const r of retangulosMascote(false)) {
    const w = r.w / 6 * u; const h = r.h / 6 * u; const cx = X(r.x) + w / 2; const cy = Y(r.y) - h / 2; const c = cor(r.cor);
    if (r.parte === 'corpo') {
      // O realce do topo também cobre o tampo; a sombra de baixo, o fundo. O lado direito é só a face lateral.
      const d = PROF.corpo * u + camada(r) * 2;
      pecas.corpo.caixa(w + camada(r) * 2, h, d, c, { x: cx, y: cy, r: 0 });
    } else if (r.parte === 'bracoD') {
      pecas.bracoD.caixa(w + camada(r) * 2, h, PROF.bracoD * u + camada(r) * 2, c, { x: cx - ombro.x, y: cy - ombro.y, r: 0 });
    } else if (r.parte === 'perna0') {
      pecas.perna.caixa(w + camada(r) * 2, h, PROF.perna * u + camada(r) * 2, c, { x: cx - (X(PERNAS[0]) + u / 2), y: cy - quadril, r: 0 });
    } else if (r.parte === 'olhos') {
      // Olhos pintados na face da frente (um fio para fora), centrados no meio do rosto.
      pecas.olhos.caixa(w, h, 0.02 + (r.cor === C.brilho ? 0.01 : 0), c, { x: cx, y: cy - olhosY, z: PROF.corpo / 2 * u + 0.006 + (r.cor === C.brilho ? 0.004 : 0), r: 0 });
    }
  }
  return {
    corpo: pecas.corpo.montar(), bracoD: pecas.bracoD.montar(), perna: pecas.perna.montar(), olhos: pecas.olhos.montar(),
    ombro: { x: ombro.x, y: ombro.y }, quadril, olhosY, pernasX: PERNAS.map((lx) => X(lx) + u / 2), altura: Y(0), largura: 12 * u,
  };
}
