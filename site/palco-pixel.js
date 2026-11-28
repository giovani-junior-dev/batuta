// O palco em pixel art: cortina, regente e músicos desenhados num canvas de 645 x 360, sem imagem nem vídeo.
// Lê o estado que o palco.js já mantém (classes das luzes, data-aim, .final, .erro.on) e só desenha.
// Ordem do quadro: cenário pronto (cache) -> personagens -> passe de luz com pontilhado -> brilhos -> cortina.
(() => {
  const hero = document.getElementById('hero');
  const cv = document.getElementById('pixel');
  if (!hero || !cv) return;
  const W = 645, H = 360, CHAO = 296; // abaixo de CHAO fica o balcão, fora do passe de luz
  cv.width = W; cv.height = H;
  let g = cv.getContext('2d', { willReadFrequently: true });
  const tela = g;
  const reduz = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const luzEl = Object.fromEntries([...document.querySelectorAll('.luz')].map((e) => [e.dataset.k, e]));
  const erroEl = document.querySelector('.erro');

  // Onde cada um fica (pés), em pixels do canvas.
  const P = { podio: { x: 322, y: 250 }, dev1: { x: 122, y: 238 }, dev2: { x: 523, y: 238 }, revisor: { x: 172, y: 178 }, tester: { x: 322, y: 178 }, doc: { x: 473, y: 178 } };
  const CHAVES = Object.keys(P);
  const nivel = Object.fromEntries(CHAVES.map((k) => [k, 0]));
  let geral = 0, abre = 0, sai = 0, abertoEm = 0, angulo = -1.1, erro = 0, antes = 0;

  // ---------- primitivas ----------
  const r = (x, y, w, h, c) => { g.fillStyle = c; g.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); };
  function linha(x0, y0, x1, y1, c, de = 0, cor2) {
    x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
    const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
    let e = dx + dy, n = 0;
    for (;;) {
      g.fillStyle = n < de ? cor2 : c; g.fillRect(x0, y0, 1, 1); n++;
      if (x0 === x1 && y0 === y1) break;
      const e2 = 2 * e;
      if (e2 >= dy) { e += dy; x0 += sx; }
      if (e2 <= dx) { e += dx; y0 += sy; }
    }
  }
  function elipse(cx, cy, rx, ry, cor) {
    g.fillStyle = cor; cx = Math.round(cx); cy = Math.round(cy);
    for (let y = -ry; y <= ry; y++) { const w = Math.round(rx * Math.sqrt(1 - (y * y) / (ry * ry))); g.fillRect(cx - w, cy + y, w * 2 + 1, 1); }
  }
  const acaso = (a, b, n) => (((a * 73856093) ^ (b * 19349663)) >>> 0) % n;
  const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
  const rgb = (c) => `rgb(${c[0]},${c[1]},${c[2]})`;
  const passo = (t, hz) => Math.floor(t * hz) % 2;
  function tela2(w, h, fn) { const c = Object.assign(document.createElement('canvas'), { width: w, height: h }); const a = g; g = c.getContext('2d'); fn(); g = a; return c; }

  // ---------- sprites (gerados uma vez) ----------
  // Arco do Antigravity: forma contínua, degradê em faixas, sombra interna, brilho e contorno.
  const RAMPA = [[52, 92, 240], [50, 124, 246], [44, 160, 236], [42, 190, 160], [118, 206, 82], [236, 208, 62], [246, 168, 58], [242, 118, 58], [232, 76, 64], [214, 56, 86]];
  const AW = 47, AH = 52;
  const dentroArco = (x, y) => {
    if (x < 0 || y < 0 || x >= AW || y >= AH) return false;
    const dx = Math.abs(x - 23), v = y / (AH - 1);
    let hw = 7 + 16 * Math.pow(v, 0.78);
    if (y < 10) hw = Math.min(hw, Math.sqrt(Math.max(0, 121 - (10 - y) * (10 - y))) + 0.5);
    if (dx > hw) return false;
    if (y >= 22 && dx < 2.5 + 10 * Math.pow((y - 22) / (AH - 23), 0.7)) return false;
    return true;
  };
  const ARCO = tela2(AW, AH, () => {
    for (let y = 0; y < AH; y++) for (let x = 0; x < AW; x++) {
      if (!dentroArco(x, y)) continue;
      const borda = !dentroArco(x - 1, y) || !dentroArco(x + 1, y) || !dentroArco(x, y - 1) || !dentroArco(x, y + 1);
      let c = RAMPA[Math.min(9, Math.floor((x / AW) * 10))];
      const dx = Math.abs(x - 23);
      if (y < 9) c = mix(c, [255, 255, 255], 0.2);
      if (y > 40) c = mix(c, [30, 8, 30], 0.2);
      if (y >= 22 && dx < 5.5 + 10 * Math.pow((y - 22) / (AH - 23), 0.7)) c = mix(c, [24, 6, 28], 0.3); // sombra do vão
      if (borda) c = mix(c, [26, 8, 22], 0.62);
      r(x, y, 1, 1, rgb(c));
    }
    // Brilho e rosto.
    for (const [x, y, w, h] of [[14, 6, 4, 2], [12, 8, 2, 4], [11, 12, 1, 3]]) r(x, y, w, h, 'rgba(255,255,255,.55)');
    for (const ex of [16, 28]) { r(ex, 13, 3, 6, '#1c070b'); r(ex, 13, 1, 2, '#fff6df'); }
  });
  // Marca do OpenCode: moldura clara chanfrada, miolo cinza.
  const BLOCO = tela2(40, 52, () => {
    r(0, 0, 40, 52, '#0b0808'); r(1, 1, 38, 50, '#151111'); r(1, 1, 38, 1, '#2c2525'); r(1, 1, 1, 50, '#2c2525');
    r(6, 6, 28, 40, '#f3ece0'); r(32, 6, 2, 40, '#cfc6b4'); r(6, 44, 28, 2, '#cfc6b4'); r(6, 6, 28, 1, '#ffffff');
    r(12, 12, 16, 10, '#151111'); r(12, 22, 16, 18, '#5a5858'); r(12, 22, 16, 1, '#757272'); r(12, 12, 16, 1, '#000');
    r(26, 23, 2, 17, '#4a4848');
  });
  // Mascote do Claude Code (grade de 12 x 9, pixel de 6), sem o braço direito, que é animado à parte.
  const TERRA = '#D97757', TERRA_L = '#EB9675', TERRA_S = '#B85F40';
  const mascote = (pisca) => tela2(72, 54, () => {
    r(12, 6, 48, 30, TERRA); r(12, 6, 48, 3, TERRA_L); r(12, 32, 48, 4, TERRA_S); r(57, 9, 3, 23, '#C96B4B');
    r(0, 18, 12, 12, TERRA); r(0, 18, 12, 2, TERRA_L); r(0, 27, 12, 3, TERRA_S);
    for (const lx of [18, 27, 39, 48]) { r(lx, 36, 6, 12, TERRA); r(lx, 44, 6, 4, TERRA_S); r(lx + 5, 36, 1, 12, '#C96B4B'); }
    if (pisca) { r(24, 20, 6, 2, '#1c070b'); r(45, 20, 6, 2, '#1c070b'); }
    else { for (const ex of [24, 45]) { r(ex, 12, 6, 12, '#1c070b'); r(ex, 12, 2, 3, '#fff6df'); } }
  });
  const MASCOTE = mascote(false), MASCOTE_P = mascote(true);

  // ---------- cenário (cache) ----------
  const VELAS = [108, 215, 430, 537];
  const VAZIAS = [[214, 228], [268, 216], [376, 216], [430, 228], [58, 230], [587, 230], [246, 178], [398, 178]];
  const ESTANTES = [[196, 232], [448, 232], [160, 222], [486, 222], [214, 170], [434, 170], [290, 226], [354, 226]];
  function cadeira(x, y) {
    elipse(x, y, 10, 2, 'rgba(0,0,0,.3)');
    r(x - 8, y - 27, 16, 13, '#101014'); r(x - 7, y - 26, 14, 11, '#1b1b22'); r(x - 7, y - 26, 14, 1, '#2c2c36');
    r(x - 8, y - 14, 1, 14, '#0d0d10'); r(x + 7, y - 14, 1, 14, '#0d0d10');
    r(x - 9, y - 12, 18, 3, '#23232c'); r(x - 9, y - 12, 18, 1, '#34343f');
    r(x - 9, y - 9, 1, 9, '#141418'); r(x + 8, y - 9, 1, 9, '#141418');
  }
  function estante(x, y) {
    r(x, y - 22, 1, 22, '#26262c'); r(x - 4, y, 9, 1, '#26262c'); r(x - 3, y - 1, 7, 1, '#1a1a1e');
    r(x - 7, y - 31, 15, 10, '#2e2014'); r(x - 6, y - 30, 13, 8, '#e9dfc8'); r(x - 6, y - 30, 13, 1, '#fff6df');
    for (let i = 0; i < 3; i++) r(x - 4, y - 28 + i * 2, 9, 1, '#9c8f74');
    r(x - 7, y - 32, 15, 1, '#d4a24c');
  }
  const CENARIO = tela2(W, H, () => {
    // Parede de madeira em painéis.
    r(0, 0, W, 162, '#1d0e0a');
    for (let x = -6, i = 0; x < W; x += 43, i++) {
      r(x + 3, 16, 37, 128, '#2c160f'); r(x + 3, 16, 37, 44, '#32190f'); r(x + 3, 104, 37, 40, '#26120c');
      r(x + 3, 16, 37, 1, '#4a2616'); r(x + 3, 16, 1, 128, '#3a1d12'); r(x + 39, 16, 1, 128, '#160a07');
      r(x + 8, 22, 27, 116, '#2a140d'); r(x + 8, 22, 27, 1, '#1a0c08'); r(x + 8, 137, 27, 1, '#3d2014');
      for (let y = 26; y < 136; y += 3) if (acaso(i, y, 5) === 0) r(x + 10 + acaso(y, i, 18), y, 6, 1, '#311810');
    }
    r(0, 146, W, 16, '#34190f'); r(0, 146, W, 1, '#5a3018'); r(0, 150, W, 1, '#8a6a2a'); r(0, 160, W, 2, '#150906');
    // Arandelas.
    for (const x of VELAS) { r(x - 1, 96, 3, 8, '#6e5320'); r(x - 5, 93, 11, 3, '#b8892e'); r(x - 5, 93, 11, 1, '#f0cc70'); r(x - 4, 96, 9, 1, '#7a5a1c'); r(x - 2, 82, 5, 11, '#efe6d0'); r(x + 1, 82, 2, 11, '#cdbf9f'); r(x - 2, 82, 5, 1, '#fffaf0'); r(x - 3, 86, 1, 3, '#efe6d0'); }
    // Piso de tábuas.
    for (let y = 162, i = 0; y < 288; y += 9, i++) {
      const tons = ['#a9692e', '#b27134', '#a1622a', '#b97a3a', '#ac6c30'];
      for (let x = -(acaso(i, 7, 70)), j = 0; x < W; x += 70, j++) {
        r(x, y, 70, 9, tons[acaso(i, j, 5)]); r(x, y, 1, 9, '#7d4a1e');
        if (acaso(j, i, 3) === 0) r(x + 12 + acaso(i, j, 30), y + 4, 14, 1, 'rgba(90,50,20,.45)');
      }
      r(0, y, W, 1, '#8a5222'); r(0, y + 1, W, 1, 'rgba(255,220,160,.07)');
    }
    // Praticável do fundo.
    r(96, 156, 453, 28, '#b9783a');
    for (let y = 156, i = 0; y < 184; y += 7, i++) { r(96, y, 453, 1, '#96592a'); for (let x = 96 + acaso(i, 3, 60); x < 549; x += 60) r(x, y, 1, 7, '#96592a'); }
    r(96, 156, 453, 1, '#e0a45c'); r(96, 184, 453, 8, '#6e4019'); r(96, 184, 453, 1, '#8a5424'); r(96, 190, 453, 2, '#472810');
    r(96, 192, 453, 3, 'rgba(0,0,0,.28)');
    // Cadeiras e estantes vazias.
    VAZIAS.filter((v) => v[1] < 200).forEach(([x, y]) => cadeira(x, y));
    ESTANTES.filter((v) => v[1] < 200).forEach(([x, y]) => estante(x, y));
    VAZIAS.filter((v) => v[1] >= 200).forEach(([x, y]) => cadeira(x, y));
    ESTANTES.filter((v) => v[1] >= 200).forEach(([x, y]) => estante(x, y));
    // Pódio.
    const { x, y } = P.podio;
    elipse(x, y + 12, 36, 4, 'rgba(0,0,0,.35)');
    r(x - 30, y, 60, 8, '#8e2a2a'); r(x - 30, y, 60, 2, '#c04444'); r(x - 30, y + 6, 60, 2, '#6a1c1c');
    r(x - 33, y + 8, 66, 5, '#5a3a1c'); r(x - 33, y + 8, 66, 1, '#8a5c2c'); r(x - 33, y + 12, 66, 1, '#3a2410');
    // Boca de cena.
    r(0, 288, W, 8, '#6b4320'); r(0, 288, W, 1, '#e0b060'); r(0, 289, W, 1, '#d4a24c'); r(0, 294, W, 2, '#3a2410');
    // Balcão.
    r(0, CHAO, W, H - CHAO, '#0b0305'); r(0, 300, W, 5, '#241014'); r(0, 300, W, 1, '#4a2028'); r(0, 304, W, 1, '#12070a');
    for (let bx = 4; bx < W; bx += 13) { r(bx + 1, 306, 3, 4, '#1b0c0f'); r(bx, 310, 5, 10, '#1b0c0f'); r(bx + 1, 320, 3, 5, '#1b0c0f'); r(bx, 325, 5, 5, '#1b0c0f'); r(bx, 311, 1, 8, '#2c1418'); }
    r(0, 330, W, 4, '#241014'); r(0, 330, W, 1, '#3a1820');
  });

  // ---------- instrumentos ----------
  function violino(x, y, t, toca, s) {
    const o = toca ? Math.round(Math.sin(t * 7) * 5) : 0;
    elipse(x + s * 20, y - 24, 8, 6, '#5a2c12'); elipse(x + s * 27, y - 30, 6, 5, '#5a2c12');
    elipse(x + s * 20, y - 24, 7, 5, '#9a5226'); elipse(x + s * 27, y - 30, 5, 4, '#9a5226');
    elipse(x + s * 21, y - 26, 3, 2, '#c7773a');
    linha(x + s * 30, y - 33, x + s * 41, y - 41, '#2a140a'); linha(x + s * 30, y - 34, x + s * 41, y - 42, '#3a1c0e');
    r(x + s * 41 - 1, y - 44, 3, 3, '#3a1c0e');
    linha(x + s * 17, y - 22, x + s * 31, y - 32, '#e8dcc0');
    linha(x + s * (8 + o), y - 44, x + s * (36 + o), y - 18, '#fff6df'); linha(x + s * (8 + o), y - 43, x + s * (12 + o), y - 40, '#3a1c0e');
  }
  function cello(x, y, t, toca) {
    const o = toca ? Math.round(Math.sin(t * 4) * 5) : 0, cx = x + 30;
    elipse(cx, y - 14, 11, 13, '#4a2410'); elipse(cx, y - 30, 8, 8, '#4a2410');
    elipse(cx, y - 14, 10, 12, '#8a4420'); elipse(cx, y - 30, 7, 7, '#8a4420'); elipse(cx - 2, y - 17, 4, 5, '#b5662e');
    r(cx - 1, y - 56, 3, 20, '#2a140a'); r(cx - 2, y - 60, 5, 5, '#3a1c0e'); r(cx, y - 1, 1, 5, '#d4a24c');
    r(cx, y - 52, 1, 46, '#e8dcc0'); r(cx - 5, y - 8, 11, 2, '#2a140a');
    r(x + 6 + o, y - 20, 40, 1, '#fff6df'); r(x + 6 + o, y - 19, 40, 1, '#b9a67a'); r(x + 4 + o, y - 21, 3, 3, '#3a1c0e');
  }
  function timpanos(x, y, t, toca) {
    for (const cx of [x - 21, x + 21]) {
      elipse(cx, y + 3, 17, 3, 'rgba(0,0,0,.35)');
      for (let j = 0; j < 15; j++) { const w = 16 - Math.round(j * j * 0.045); r(cx - w, y - 16 + j, w * 2, 1, ['#e0903e', '#cc7730', '#b86526', '#a0541e', '#864418'][Math.min(4, Math.floor(j / 3))]); }
      r(cx - 11, y - 14, 2, 9, '#f6b862'); r(cx + 9, y - 13, 2, 8, '#7a3c14');
      elipse(cx, y - 18, 16, 3, '#b9a67a'); elipse(cx, y - 19, 16, 3, '#f3ece0'); r(cx - 16, y - 17, 33, 1, '#d4a24c');
      r(cx - 12, y - 2, 1, 6, '#1a1a1e'); r(cx + 11, y - 2, 1, 6, '#1a1a1e'); r(cx, y - 1, 1, 5, '#1a1a1e');
    }
    const a = toca && passo(t, 6) ? 0 : -9, b = toca && !passo(t, 6) ? 0 : -9;
    linha(x - 12, y - 36, x - 21, y - 22 + a, '#e8dcc0'); elipse(x - 21, y - 22 + a, 2, 2, '#fff6df');
    linha(x + 12, y - 36, x + 21, y - 22 + b, '#e8dcc0'); elipse(x + 21, y - 22 + b, 2, 2, '#fff6df');
  }
  function flauta(x, y, t, toca) {
    const o = toca ? passo(t, 3) : 0, fy = y - 31 - o;
    r(x - 38, fy, 30, 2, '#f1ede2'); r(x - 38, fy + 2, 30, 1, '#9c978a'); r(x - 39, fy, 1, 3, '#6e6a60');
    for (const d of [-32, -27, -22, -17]) { r(x + d, fy - 1, 2, 1, '#d4a24c'); r(x + d, fy + 1, 1, 1, '#3a3a3a'); }
  }
  function musico(k, t) {
    const { x, y } = P[k];
    const toca = luzEl[k]?.classList.contains('tocando');
    const dy = toca ? (passo(t, 4) ? -2 : 0) : (passo(t, 0.6) ? -1 : 0);
    if (k === 'tester') { elipse(x, y - 8, 22, 3, 'rgba(0,0,0,.3)'); g.drawImage(ARCO, x - 23, y - 62 + dy); timpanos(x, y, t, toca); return; }
    if (k === 'revisor') { cadeira(x, y); g.drawImage(BLOCO, x - 20, y - 54 + dy); cello(x, y, t, toca); return; }
    elipse(x, y, 24, 4, 'rgba(0,0,0,.34)');
    if (k === 'doc') { g.drawImage(BLOCO, x - 20, y - 54 + dy); flauta(x, y + dy - 4, t, toca); return; }
    g.drawImage(ARCO, x - 23, y - AH + 1 + dy);
    violino(x, y + dy, t, toca, k === 'dev1' ? 1 : -1);
  }
  function regente(t) {
    const { x, y } = P.podio;
    const dx = reduz ? 0 : Math.round(Math.sin(t * 2.2) * 1.5), dy = !reduz && passo(t, 2.2) ? -2 : 0;
    const ox = x - 36 + dx, oy = y - 48 + dy;
    const pisca = !reduz && (t % 4.2) < 0.17;
    g.drawImage(pisca ? MASCOTE_P : MASCOTE, ox, oy);
    // Braço direito erguido, marcando o tempo.
    const by = oy + 12 + (reduz ? 0 : Math.round(Math.sin(t * 5.2) * 2));
    r(ox + 60, by, 12, 12, TERRA); r(ox + 60, by, 12, 2, TERRA_L); r(ox + 60, by + 9, 12, 3, TERRA_S);
    return { hx: ox + 71, hy: by + 4, a: angulo + (reduz ? 0 : Math.sin(t * 5.2) * 0.2) };
  }
  function batuta({ hx, hy, a }) {
    const fx = hx + Math.cos(a) * 34, fy = hy + Math.sin(a) * 34;
    linha(hx, hy + 1, fx, fy + 1, 'rgba(60,30,10,.5)'); linha(hx, hy, fx, fy, '#fffaf0', 7, '#d4a24c');
    r(Math.round(fx) - 1, Math.round(fy) - 1, 2, 2, '#ffffff');
  }
  function notas(k, t) {
    if (!luzEl[k]?.classList.contains('tocando')) return;
    const { x, y } = P[k];
    const ruim = k === 'dev2' && erro > 0.5;
    for (let i = 0; i < 3; i++) {
      const p = (t * 0.5 + i / 3 + x * 0.013) % 1;
      if (p > 0.9) continue;
      const nx = x + [-30, 26, -6][i] + Math.round(Math.sin(p * 6.3 + i) * 4), ny = Math.round(y - 62 - p * 34);
      const c = ruim ? '#ff6b57' : p > 0.62 ? '#a8946a' : '#fff0c8', s = ruim ? '#7a1e14' : '#5a3a12';
      if (i === 1) { // colcheias ligadas
        elipse(nx, ny, 2, 2, c); elipse(nx + 8, ny - 1, 2, 2, c); r(nx + 2, ny - 10, 1, 10, c); r(nx + 10, ny - 11, 1, 10, c); r(nx + 2, ny - 11, 9, 2, c);
      } else { elipse(nx, ny, 2, 2, c); r(nx + 2, ny - 10, 1, 10, c); r(nx + 3, ny - 10, 3, 1, c); r(nx + 5, ny - 9, 1, 3, c); }
      r(nx - 1, ny + 3, 3, 1, s);
    }
  }

  // ---------- luz ----------
  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);
  const QUEDA = Object.fromEntries(CHAVES.map((k) => {
    const a = new Float32Array(W * CHAO), { x, y } = P[k];
    for (let py = 0; py < CHAO; py++) for (let px = 0; px < W; px++) {
      const ex = (px - x) / 84, ey = (py - (y - 22)) / (py < y - 22 ? 74 : 46);
      a[py * W + px] = Math.pow(Math.max(0, 1 - Math.sqrt(ex * ex + ey * ey)), 1.25);
    }
    return [k, a];
  }));
  function luzes() {
    const img = tela.getImageData(0, 0, W, CHAO), d = img.data;
    const amb = 0.22 + 0.72 * geral, N = 9;
    const ativos = CHAVES.filter((k) => nivel[k] > 0.015).map((k) => [QUEDA[k], nivel[k]]);
    const qErro = QUEDA.dev2;
    for (let py = 0, i = 0; py < CHAO; py++) for (let px = 0; px < W; px++, i++) {
      let L = amb;
      for (let j = 0; j < ativos.length; j++) L += ativos[j][0][i] * ativos[j][1];
      L = Math.min(1.12, L);
      L = Math.min(1.12, Math.floor(L * N + BAYER[(py & 3) * 4 + (px & 3)]) / N);
      const o = i * 4, esc = 1 - Math.min(1, L);
      let R = d[o] * L * 1.02 + esc * 9, G = d[o + 1] * L * 0.98 + esc * 2, B = d[o + 2] * L * 0.92 + esc * 12;
      if (erro > 0.02) { const e = qErro[i] * erro; R += e * 120; G *= 1 - e * 0.55; B *= 1 - e * 0.55; }
      d[o] = R > 255 ? 255 : R; d[o + 1] = G > 255 ? 255 : G; d[o + 2] = B > 255 ? 255 : B;
    }
    tela.putImageData(img, 0, 0);
  }
  function feixes() {
    for (const k of CHAVES) {
      const n = nivel[k] * (1 - geral * 0.6); if (n < 0.08) continue;
      const { x, y } = P[k];
      for (let py = 16; py < y; py++) {
        const f = (py - 16) / (y - 16), mw = 5 + f * 40;
        for (let px = Math.round(x - mw); px <= x + mw; px++) if (((px + py * 2) & 3) === 0 || (f > 0.5 && ((px * 3 + py) & 7) === 1)) r(px, py, 1, 1, `rgba(255,236,190,${(0.16 * n * (0.35 + f * 0.65)).toFixed(3)})`);
      }
    }
  }
  function brilhos(t) {
    for (const [x, y] of ESTANTES) { r(x - 3, y - 33, 7, 1, '#fff1c4'); r(x - 1, y - 34, 3, 1, '#ffffff'); elipse(x, y - 30, 6, 3, 'rgba(255,228,160,.10)'); }
    VELAS.forEach((x, i) => { // chama que treme e clareia a parede em volta
      const q = reduz ? 0 : Math.floor(t * 9), f = acaso(q, i * 7 + 3, 4), v = reduz ? 0.8 : 0.72 + acaso(q + i, 13, 28) / 100;
      const inc = [0, -1, 0, 1][f], alt = [7, 8, 6, 7][f];
      for (let y = -40; y <= 46; y++) { const w = Math.round(44 * Math.sqrt(1 - (y * y) / (y < 0 ? 1600 : 2116))); for (let px = -w; px <= w; px++) { const dd = (px * px) / 1936 + (y * y) / (y < 0 ? 1600 : 2116); if (((px + y * 2 + q) & 3) < (dd < 0.2 ? 3 : dd < 0.5 ? 2 : 1)) r(x + px, 78 + y, 1, 1, `rgba(255,196,110,${(0.11 * v * (1 - dd)).toFixed(3)})`); } }
      elipse(x, 77, 7, 8, `rgba(255,220,150,${(0.2 * v).toFixed(3)})`);
      r(x, 80, 1, 2, '#3a2410');
      r(x - 1 + inc, 80 - alt, 3, alt, '#ff9a2e'); r(x - 2, 77, 5, 3, '#ff9a2e'); r(x - 1, 78 - alt + 3, 3, alt - 3, '#ffd24a'); r(x + inc, 79 - alt, 1, 2, '#ff9a2e');
      r(x - 1, 77, 3, 2, '#fff3b8'); r(x, 76, 1, 2, '#ffffff');
    });
    for (let x = 34; x < W; x += 48) { r(x - 3, 284, 7, 4, '#3a2410'); r(x - 2, 283, 5, 2, '#ffe9a8'); elipse(x, 281, 7, 3, 'rgba(255,228,160,.12)'); }
    if (!reduz) for (let i = 0; i < 26; i++) { // poeira na luz
      const px = (acaso(i, 11, W - 160) + 80 + Math.sin(t * 0.4 + i) * 6) | 0, py = (acaso(i, 5, 150) + 20 + t * (3 + (i % 4))) % 170 + 16;
      r(px, py, 1, 1, `rgba(255,240,200,${0.1 + (i % 3) * 0.07})`);
    }
  }

  // ---------- cortina ----------
  const VELUDO = ['#34080f', '#470c17', '#5b1120', '#70172a', '#871f35', '#9c2940'];
  function cortina() {
    // Em tela estreita só o miolo do palco aparece: a cortina abre primeiro até a borda visível
    // (para a abertura ser vista inteira) e depois termina de recolher para a lateral.
    const suave = (v) => (v < 0.5 ? 4 * v ** 3 : 1 - ((-2 * v + 2) ** 3) / 2);
    const e = suave(abre);
    const aberta = hero.offsetWidth < 700 ? 22 : 74;
    const vis = ((hero.offsetWidth / (cv.clientWidth || 1)) * W) / 2;
    const borda = Math.max(aberta, Math.round(W / 2 - vis + 14));
    const larg = Math.round(abre < 1 ? W / 2 + (borda - W / 2) * e : borda + (aberta - borda) * suave(sai)), dobras = 13;
    for (let x = 0; x < larg; x++) {
      const f = Math.sin(((x / larg) * dobras + 0.2) * Math.PI * 2), aba = x > larg - 4 ? -2 : 0;
      const c = VELUDO[Math.max(0, Math.min(5, Math.round((f * 0.5 + 0.5) * 4.4) + aba + 1))], cs = VELUDO[Math.max(0, Math.min(5, Math.round((f * 0.5 + 0.5) * 4.4) + aba - 1))];
      const base = 280 + Math.round(f * 2);
      for (const px of [x, W - 1 - x]) { r(px, 0, 1, base, c); r(px, 0, 1, 46, cs); r(px, base - 26, 1, 26, cs); r(px, base - 5, 1, 2, '#d4a24c'); r(px, base - 2, 1, 5, (x & 1) ? '#e0b060' : '#8a6626'); }
    }
    for (const px of [larg, W - 1 - larg]) r(px, 0, 1, 278, 'rgba(0,0,0,.45)');
    if (e < 0.98) { // foco na cortina fechada
      const a = 1 - e;
      for (let y = -66; y <= 66; y++) { const w = Math.round(70 * Math.sqrt(1 - (y * y) / (66 * 66))); for (let x = -w; x <= w; x++) if (((x + y) & 1) === 0 || x * x + y * y < 2300) r(322 + x, 150 + y, 1, 1, `rgba(255,226,170,${(0.13 * a).toFixed(3)})`); }
    }
    if (e > 0.9 && (borda === aberta || sai > 0.95)) for (const s of [1, -1]) { // abraçadeiras
      const bx = s > 0 ? 0 : W - larg;
      r(bx, 172, larg, 4, '#b8892e'); r(bx, 172, larg, 1, '#f0cc70'); r(bx, 175, larg, 1, '#7a5a1c');
      const tx = s > 0 ? larg - 12 : W - larg + 8; r(tx, 176, 4, 9, '#d4a24c'); r(tx - 1, 185, 6, 10, '#b8892e'); r(tx - 1, 185, 1, 10, '#f0cc70'); r(tx, 195, 4, 3, '#7a5a1c');
    }
    // Bambolina.
    r(0, 0, W, 16, '#3d0b16'); r(0, 0, W, 3, '#24060c');
    for (let x = -4; x < W; x += 43) {
      for (let y = 0; y <= 16; y++) { const w = Math.round(21 * Math.sqrt(1 - (y * y) / 256)); r(x + 21 - w, 16 + y, w * 2, 1, VELUDO[y < 5 ? 3 : y < 11 ? 2 : 1]); }
      for (let y = 0; y <= 16; y += 1) { const w = Math.round(21 * Math.sqrt(1 - (y * y) / 256)); r(x + 21 - w, 16 + y, 1, 2, '#d4a24c'); r(x + 20 + w, 16 + y, 1, 2, '#d4a24c'); }
      r(x - 2, 14, 4, 6, '#d4a24c'); r(x - 1, 20, 2, 6, '#b8892e');
    }
    r(0, 15, W, 1, '#f0cc70');
  }

  // ---------- quadro ----------
  const rumo = (v, alvo, dt, vel) => v + (alvo - v) * Math.min(1, dt * vel);
  function quadro(agora) {
    const dt = reduz ? 1 : Math.min(0.1, (agora - antes) / 1000); antes = agora;
    const t = reduz ? 0 : Math.floor((agora / 1000) * 12) / 12;
    const final = hero.classList.contains('final');
    for (const k of CHAVES) {
      const c = luzEl[k]?.classList;
      nivel[k] = rumo(nivel[k], c?.contains('tocando') ? 1 : c?.contains('feito') ? 0.42 : k === 'podio' ? 0.9 : 0.16, dt, 5);
    }
    geral = rumo(geral, hero.classList.contains('desfecho') ? 0.2 : final ? 0.9 : 0, dt, 2);
    erro = rumo(erro, erroEl?.classList.contains('on') ? 1 : 0, dt, 8);
    if (hero.classList.contains('aberto')) { if (!abertoEm) abertoEm = agora; abre = reduz ? 1 : Math.min(1, (agora - abertoEm) / 2100); sai = reduz ? 1 : Math.max(0, Math.min(1, (agora - abertoEm - 2100) / 900)); }
    const mira = hero.dataset.aim;
    const alvo = final || !mira || mira === 'podio' ? -1.1 : Math.atan2(P[mira].y - 40 - (P.podio.y - 34), P[mira].x - (P.podio.x + 35));
    let d = alvo - angulo; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
    angulo += d * Math.min(1, dt * 6);

    g.drawImage(CENARIO, 0, 0);
    if (abre > 0) {
      for (const k of ['revisor', 'tester', 'doc', 'dev1', 'dev2']) musico(k, t);
      const mao = regente(t);
      luzes(); feixes(); brilhos(t);
      batuta(mao);
      for (const k of ['revisor', 'tester', 'doc', 'dev1', 'dev2']) notas(k, t);
    }
    cortina();
  }

  // Retratos do elenco (seção "Quem está no palco"): os mesmos sprites. Parados até o ponteiro passar
  // pela linha; aí o personagem toca e soltam notas e símbolos de código.
  const GLIFOS = { '{': '011010110010011', '}': '110010011010110', '<': '001010100010001', '>': '100010001010100', '/': '001001010100100', ';': '000010000010100', '(': '010100100100010', ')': '010001001001010', '=': '000111000111000' };
  function codigo(txt, x, y, c) {
    [...txt].forEach((ch, n) => { const m = GLIFOS[ch]; if (m) for (let i = 0; i < 15; i++) if (m[i] === '1') r(x + n * 8 + (i % 3) * 2, y + Math.floor(i / 3) * 2, 2, 2, c); });
  }
  const TRECHOS = ['{}', '</>', '=>', '();', '{;}'];
  function retrato(c, t, vivo) {
    const k = c.dataset.retrato, x = 56, y = 84, palco = g;
    g = c.getContext('2d'); g.clearRect(0, 0, c.width, c.height);
    const dy = vivo && passo(t, 4) ? -2 : 0;
    elipse(x, y, 26, 3, 'rgba(0,0,0,.4)');
    if (k === 'regente') {
      const dx = vivo ? Math.round(Math.sin(t * 2.2) * 1.5) : 0, by = y - 40 + dy + (vivo ? Math.round(Math.sin(t * 5.2) * 2) : 0);
      g.drawImage(vivo && (t % 3.1) < 0.17 ? MASCOTE_P : MASCOTE, x - 36 + dx, y - 50 + dy);
      r(x + 24 + dx, by, 12, 12, TERRA); r(x + 24 + dx, by, 12, 2, TERRA_L); r(x + 24 + dx, by + 9, 12, 3, TERRA_S);
      const a = -0.9 + (vivo ? Math.sin(t * 5.2) * 0.4 : 0);
      linha(x + 35 + dx, by + 4, x + 35 + dx + Math.cos(a) * 30, by + 4 + Math.sin(a) * 30, '#fffaf0', 7, '#d4a24c');
    } else if (k === 'revisor') { g.drawImage(BLOCO, x - 20, y - 54 + dy); cello(x, y, t, vivo); }
    else if (k === 'tester') { g.drawImage(ARCO, x - 23, y - 62 + dy); timpanos(x, y, t, vivo); }
    else if (k === 'doc') { g.drawImage(BLOCO, x - 20, y - 54 + dy); flauta(x + 8, y - 4 + dy, t, vivo); }
    else { g.drawImage(ARCO, x - 23, y - AH + 1 + dy); violino(x, y + dy, t, vivo, 1); }
    if (vivo) for (let i = 0; i < 5; i++) { // notas e código subindo
      const p = (t * 0.45 + i / 5) % 1; if (p > 0.92) continue;
      const nx = Math.round([12, 86, 36, 6, 62][i] + Math.sin(p * 6.3 + i * 2) * 3), ny = Math.round(48 - p * 44 + (i % 2) * 10);
      const fraco = p > 0.66;
      if (i % 2) codigo(TRECHOS[(i + Math.floor(t * 0.45 + i / 5)) % TRECHOS.length], nx - 2, ny, fraco ? '#8a6a2a' : '#f0cc70');
      else { const cor = fraco ? '#a8946a' : '#fff0c8'; elipse(nx, ny + 6, 2, 2, cor); r(nx + 2, ny - 4, 1, 10, cor); r(nx + 3, ny - 4, 3, 1, cor); r(nx + 5, ny - 3, 1, 3, cor); }
    }
    g = palco;
  }
  const retratos = [...document.querySelectorAll('canvas[data-retrato]')];
  retratos.forEach((c) => retrato(c, 0, false));
  if (!reduz && retratos.length) {
    const vivos = new Set();
    let rodando = false, visto = 0;
    const gira = (agora) => {
      if (!vivos.size) { rodando = false; return; }
      if (agora - visto > 60) { visto = agora; const t = Math.floor((agora / 1000) * 12) / 12; vivos.forEach((c) => retrato(c, t, true)); }
      requestAnimationFrame(gira);
    };
    const liga = (c) => { vivos.add(c); if (!rodando) { rodando = true; requestAnimationFrame(gira); } };
    const desliga = (c) => { vivos.delete(c); retrato(c, 0, false); };
    if (matchMedia('(hover: hover)').matches) {
      for (const c of retratos) { const li = c.closest('li'); li.addEventListener('pointerenter', () => liga(c)); li.addEventListener('pointerleave', () => desliga(c)); }
    } else {
      // Sem ponteiro (celular): anima a linha que estiver no meio da tela.
      const olho = new IntersectionObserver((es) => es.forEach((e) => (e.isIntersecting ? liga(e.target) : desliga(e.target))), { rootMargin: '-38% 0px -38% 0px' });
      retratos.forEach((c) => olho.observe(c));
    }
  }

  if (reduz) {
    const pintar = () => { for (let i = 0; i < 3; i++) quadro(0); };
    new MutationObserver(pintar).observe(hero, { attributes: true, subtree: true, attributeFilter: ['class', 'data-aim'] });
    pintar();
    return;
  }
  let visivel = true, ultimo = 0;
  new IntersectionObserver(([e]) => { visivel = e.isIntersecting; }).observe(cv);
  const laco = (agora) => {
    if (visivel && !document.hidden && agora - ultimo > 30) { ultimo = agora; quadro(agora); }
    requestAnimationFrame(laco);
  };
  requestAnimationFrame(laco);
})();
