// Planta da fábrica e movimento da equipe. Puro (sem three e sem DOM): roda no navegador e no node.
// O chão é uma grade de células; cada agente parado ocupa um "lugar" fora da grade (assento, ponto de carga, espera) com
// uma célula de acesso. Quem anda reserva célula e instante antes de sair, então dois corpos nunca ficam no mesmo ponto.
// Rumo em radianos: 0 olha para +z, e a frente é (sen, cos).

export const CELULA = 0.8;
export const PASSO_MS = 300;
const SAIDA_MAX = 20000; // ninguém fica parado mais que isto esperando passagem para ir embora
export const MUNDO = { x0: -18, x1: 18, z0: -8.5, z1: 7.5 };
export const ESTACOES = ['entrada', 'build', 'integracao', 'revisao', 'e2e', 'docs', 'aprovacao', 'entrega', 'conserto', 'jogos'];
export const ZONAS = {
  entrada: { x0: -17.4, x1: -13.9, z0: -7.9, z1: -0.6 }, build: { x0: -13.1, x1: -3.5, z0: -7.9, z1: -0.6 },
  integracao: { x0: -2.9, x1: 2.7, z0: -7.9, z1: -0.6 }, revisao: { x0: 3.3, x1: 7.3, z0: -7.9, z1: -0.6 },
  e2e: { x0: 7.9, x1: 11.6, z0: -7.9, z1: -0.6 }, aprovacao: { x0: 12.3, x1: 17.6, z0: -8.1, z1: -1.4 },
  conserto: { x0: -17.4, x1: -9.6, z0: 1.7, z1: 7.1 }, docs: { x0: 3.3, x1: 8.7, z0: 1.7, z1: 7.1 },
  entrega: { x0: 12.3, x1: 17.6, z0: 1.7, z1: 7.1 },
  jogos: { x0: -9.2, x1: 2.9, z0: 1.9, z1: 7.3 }, // sala de jogos: quem terminou o papel espera o fim da demanda aqui
};
// Sala do orquestrador: mezanino com escada; o lugar dele é um tapete redondo um pouco mais alto.
export const CABINE = { altura: 0.5, escada: { x0: 13.4, x1: 15.2, z0: -1.4, z1: -0.4 }, tapete: { x: 14.9, z: -5, altura: 0.06, raio: 0.95 } };
export const ESTEIRA = { x0: -2.5, x1: 2.75, z: -5.2, y: 0.82, portico: 1 };
export const DOCA = { x0: 14.6, x1: 18.2, z: 4.3, y: 0.62, fim: 20.2 };
export const MESA_REVISAO = { x: 5.2, z: -4.8, y: 0.96 };
export const PALETE = { x: -16.2, z: -6.5 };
export const PLACA_FREIO = { x: -16.7, z: -1.1 }; // placa dos freios, em pé na recepção
/**
 * Mesas da sala de jogos, numa fileira: centro, tamanho (eixo longo em x) e as duas vagas de quem joga. Na sinuca e no
 * ping-pong cada um fica numa ponta; no totó, um de cada lado comprido.
 */
export const JOGOS = {
  sinuca: { x: -6.6, z: 4.3, larg: 2, prof: 1.1, vagas: [[-8.15, 4.3, Math.PI / 2], [-5.05, 4.3, -Math.PI / 2]] },
  pingpong: { x: -2.3, z: 4.3, larg: 1.8, prof: 1, vagas: [[-3.75, 4.3, Math.PI / 2], [-0.85, 4.3, -Math.PI / 2]] },
  toto: { x: 0.6, z: 4.3, larg: 1.2, prof: 0.7, vagas: [[0.6, 3.45, 0], [0.6, 5.15, Math.PI]] },
};
/** Lugares de pé na sala de jogos (as 6 vagas das mesas e a torcida), todos com acesso ao corredor. Quem passar disso vai ao banco. */
export const VAGAS_SALA = 14;
/** Banco da espera, encostado no fundo da sala de jogos: quem troca de lugar em ciclo abre espaço aqui. */
const ESPERA = Array.from({ length: 8 }, (_, i) => ({ x: -8 + i * 1.2, z: 7.2, rumo: Math.PI }));

const PASSO_X = 2.4; const PASSO_Z = 3.6;
/** Bancadas do build: uma por dev, até 4 por fila; acima de 8 elas encolhem para caber todas. */
export function bancadas(n) {
  if (!n) return [];
  const z = ZONAS.build; const larg = z.x1 - z.x0; const prof = z.z1 - z.z0;
  // De 9 a 16: sempre 4 colunas alinhadas, com um corredor de uma célula entre elas (fila mais cheia deixaria alguém sem saída).
  const cols = n <= 4 ? n : n <= 16 ? 4 : Math.ceil(Math.sqrt(n * 1.6)); const filas = Math.ceil(n / cols);
  // Até 3 devs, baias mais afastadas: cada um aparece inteiro, com a placa, mesmo na vista do escritório todo.
  const px = Math.min(n <= 3 ? 3.1 : PASSO_X, larg / cols); const pz = Math.min(PASSO_Z, prof / filas);
  const escala = Math.min(1, px / PASSO_X, pz / PASSO_Z * 1.1);
  const cx = (z.x0 + z.x1) / 2 + (n > 8 && n <= 16 ? 0.25 : 0); const cz = (z.z0 + z.z1) / 2 - 0.35;
  return Array.from({ length: n }, (_, i) => {
    const f = Math.floor(i / cols); const naFila = n > 8 ? cols : Math.min(cols, n - f * cols);
    return { x: cx + (i % cols - (naFila - 1) / 2) * px, z: cz + (f - (filas - 1) / 2) * pz, escala };
  });
}

const OBSTACULOS = [
  { x0: -17.1, x1: -15.3, z0: -7.4, z1: -5.6 }, { x0: -15.25, x1: -13.35, z0: -7.9, z1: -7.3 }, // carrinho de entrada e balcão da recepção
  { x0: PLACA_FREIO.x - 0.4, x1: PLACA_FREIO.x + 0.4, z0: PLACA_FREIO.z - 0.4, z1: PLACA_FREIO.z + 0.4 }, // placa dos freios
  { x0: ESTEIRA.x0, x1: ESTEIRA.x1, z0: -5.65, z1: -4.75 }, { x0: 0.6, x1: 1.4, z0: -6, z1: -4.4 }, // esteira de CI e portal do verify
  { x0: 0.3, x1: 1.1, z0: -2.95, z1: -2.45 }, // rack do hub
  { x0: 9.2, x1: 11.2, z0: 2.2, z1: 5.7 }, // sofá e mesa de centro do saguão
  { x0: 3.7, x1: 6.7, z0: -5.45, z1: -4.15 }, // mesa de revisão
  { x0: 8, x1: 11.5, z0: -8.2, z1: -6.9 }, { x0: 10.4, x1: 11.2, z0: -6, z1: -5.2 }, // tela do app e bancada de testes
  { x0: 12, x1: 12.3, z0: -8.5, z1: -1.3 }, { x0: 12, x1: 13.3, z0: -1.6, z1: -1.2 }, { x0: 15.3, x1: 18, z0: -1.6, z1: -1.2 }, // parapeito de vidro do mezanino
  { x0: 13.95, x1: 15.85, z0: -5.95, z1: -4.05 }, { x0: 13.8, x1: 14.4, z0: -4.2, z1: -3.5 }, // tapete do orquestrador e vaso
  { x0: 16.4, x1: 17.6, z0: -6.2, z1: -3.4 }, // mesa da aprovação
  { x0: 4.4, x1: 7, z0: 4, z1: 5 }, { x0: 3.3, x1: 4, z0: 2.2, z1: 6.6 }, // mesa e estante do document
  { x0: -17.5, x1: -11.9, z0: 1.55, z1: 1.8 }, { x0: -10.1, x1: -9.5, z0: 1.55, z1: 1.8 }, { x0: -9.7, x1: -9.45, z0: 1.6, z1: 7.2 }, // divisória do suporte
  { x0: -17.2, x1: -13.9, z0: 3.6, z1: 5.4 }, // caixas paradas no conserto
  { x0: 16.2, x1: 17.8, z0: -7.6, z1: -6.8 }, // mesa do orquestrador
  { x0: 2.2, x1: 3.2, z0: 6.5, z1: 7.5 }, { x0: 9.1, x1: 10.1, z0: 6.3, z1: 7.3 }, // vasos
  ...Object.values(JOGOS).map((j) => ({ x0: j.x - j.larg / 2, x1: j.x + j.larg / 2, z0: j.z - j.prof / 2, z1: j.z + j.prof / 2 })), // mesas da sala de jogos
  { x0: DOCA.x0, x1: 18, z0: 3.7, z1: 4.9 }, { x0: 16.4, x1: 17.7, z0: 5.8, z1: 6.9 }, // roletes da doca e carrinho de carga
];
const ASSENTOS = {
  entrada: [[-14.8, -3, 0.7], [-15.9, -1.9, 0.6], [-14.6, -5, 0.9]],
  integracao: [[2, -3.2, 0.5], [-0.8, -1.7, 0.6], [-2.2, -1.7, 0.6]],
  revisao: [[5.2, -6.3, 0.15], [6.4, -6.3, 0], [4, -6.3, 0.3]],
  e2e: [[8.9, -5.4, 2.75], [10.1, -3.8, 2.9], [8.6, -3.2, 2.8]],
  aprovacao: [[CABINE.tapete.x, CABINE.tapete.z, -0.35], [15.7, -2.6, -0.3], [13.2, -6.6, 0.2], [15.6, -7.3, 0]],
  docs: [[5.7, 3.2, 0.15], [7.9, 3.4, -0.4], [7.9, 5.4, -0.9]],
  entrega: [[13.3, 3.1, 1], [15.6, 2.7, 0.6], [15.6, 5.9, 2.4]],
  conserto: [[-12, 4, 0.6], [-13.2, 2.8, 0.6], [-11.1, 5.6, 0.4], [-13, 5.6, 0.6]],
  // As duas vagas de cada jogo (sinuca, ping-pong, totó) e, depois, a torcida de pé entre as mesas e o corredor (VAGAS_SALA no total).
  jogos: [...Object.values(JOGOS).flatMap((j) => j.vagas), [-6.6, 2.75, 0], [-4.4, 2.75, 0], [-2.3, 2.75, 0], [-0.3, 2.75, 0], [-8.6, 2.75, 0.3], [-7.6, 1.95, 0.3], [-5.4, 1.95, 0], [-3.3, 1.95, 0]],
};
const dentro = (r, x, z, f = 0) => x > r.x0 - f && x < r.x1 + f && z > r.z0 - f && z < r.z1 + f;

/** Assentos de uma estação: os desenhados à mão e, se faltarem, mais alguns achados no espaço livre da zona. */
export function assentosDe(id, n) {
  if (id === 'build') return bancadas(n).map((b) => ({ x: b.x - 0.3 * b.escala, z: b.z + 0.95 * b.escala, rumo: Math.PI }));
  const base = (ASSENTOS[id] || []).map(([x, z, rumo]) => ({ x, z, rumo }));
  const zona = ZONAS[id];
  for (let passo = 1.2; base.length < n && zona && passo > 0.5; passo -= 0.3) {
    for (let z = zona.z0 + 0.8; z < zona.z1 - 0.5 && base.length < n; z += passo) {
      for (let x = zona.x0 + 0.8; x < zona.x1 - 0.5 && base.length < n; x += passo) {
        if (OBSTACULOS.some((r) => dentro(r, x, z, 0.45)) || [...base, ...ESPERA].some((a) => Math.hypot(a.x - x, a.z - z) < Math.max(0.95, passo * 0.95))) continue;
        base.push({ x, z, rumo: 0.7 });
      }
    }
  }
  return base.slice(0, n);
}

/** Altura do piso: o mezanino do orquestrador tem escada, e o tapete dele fica um pouco acima. */
export function alturaEm(x, z) {
  const e = CABINE.escada; const p = CABINE.tapete; const d = Math.hypot(x - p.x, z - p.z);
  if (d < p.raio) return CABINE.altura + p.altura * Math.min(1, (p.raio - d) / 0.3);
  if (x > 12.1 && z < e.z0) return CABINE.altura;
  if (dentro(e, x, z)) return CABINE.altura * Math.min(1, (e.z1 - z) / (e.z1 - e.z0));
  return 0;
}

const LARG = Math.round((MUNDO.x1 - MUNDO.x0) / CELULA); const PROF = Math.round((MUNDO.z1 - MUNDO.z0) / CELULA);
const TOTAL = LARG * PROF;
const centro = (c) => ({ x: MUNDO.x0 + (c % LARG + 0.5) * CELULA, z: MUNDO.z0 + (Math.floor(c / LARG) + 0.5) * CELULA });
const vizinhas = (c) => {
  const x = c % LARG; const r = [];
  if (x > 0) r.push(c - 1);
  if (x < LARG - 1) r.push(c + 1);
  if (c >= LARG) r.push(c - LARG);
  if (c < TOTAL - LARG) r.push(c + LARG);
  return r;
};
const distSegmento = (px, pz, a, b) => {
  const dx = b.x - a.x; const dz = b.z - a.z;
  const t = Math.max(0, Math.min(1, ((px - a.x) * dx + (pz - a.z) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(px - a.x - dx * t, pz - a.z - dz * t);
};

/** Planta para uma contagem de assentos: lugares (com célula de acesso) e células por onde se anda. */
export function criarPlanta(contagens = {}) {
  const lugares = new Map();
  for (const e of ESTACOES) assentosDe(e, contagens[e] || 0).forEach((a, i) => lugares.set(`${e}:${i}`, a));
  [-2.1, -1, 0.1].forEach((x, i) => lugares.set(`carga:${i}`, { x, z: -4.1, rumo: Math.PI }));
  ESPERA.forEach((e, i) => lugares.set(`espera:${i}`, { ...e }));
  lugares.set('porta', { x: -17.4, z: -3.8, rumo: Math.PI / 2 });
  lugares.set('doca', { x: DOCA.x0 - 0.7, z: DOCA.z, rumo: Math.PI / 2 });
  const obstaculos = [...OBSTACULOS, ...bancadas(contagens.build || 0).map((b) => ({ x0: b.x - b.escala, x1: b.x + b.escala, z0: b.z - 0.5 * b.escala, z1: b.z + 0.45 * b.escala }))];
  const lista = [...lugares.values()];
  const bloqueada = new Uint8Array(TOTAL);
  for (let c = 0; c < TOTAL; c++) {
    const { x, z } = centro(c);
    if (obstaculos.some((r) => dentro(r, x, z, 0.3)) || lista.some((l) => Math.hypot(l.x - x, l.z - z) < 0.88)) bloqueada[c] = 1;
  }
  // Só vale célula ligada ao corredor central.
  const ligada = new Uint8Array(TOTAL);
  for (const pilha = [Math.floor((0.6 - MUNDO.z0) / CELULA) * LARG + Math.floor(LARG / 2)]; pilha.length;) {
    const c = pilha.pop();
    if (ligada[c] || bloqueada[c]) continue;
    ligada[c] = 1; pilha.push(...vizinhas(c));
  }
  const todas = [...Array(TOTAL).keys()].filter((c) => ligada[c]);
  for (const l of lista) {
    // Acesso: a célula livre mais perto, com peso para quem teria de cruzar um móvel.
    const custo = (c) => {
      const p = centro(c); let cruza = 0;
      for (let i = 1; i < 8; i++) if (obstaculos.some((r) => dentro(r, l.x + (p.x - l.x) * i / 8, l.z + (p.z - l.z) * i / 8))) cruza++;
      // Sair raspando em quem está parado ao lado é pior que andar um pouco mais.
      const raspa = lista.some((o) => o !== l && distSegmento(o.x, o.z, l, p) < 0.78) ? 20 : 0;
      return Math.hypot(p.x - l.x, p.z - l.z) + cruza + raspa;
    };
    l.acesso = todas.filter((c) => Math.hypot(centro(c).x - l.x, centro(c).z - l.z) < 3.5).reduce((m, c) => (m < 0 || custo(c) < custo(m) ? c : m), -1);
    l.faixa = l.acesso < 0 ? [] : todas.filter((c) => distSegmento(centro(c).x, centro(c).z, l, centro(l.acesso)) < 0.78);
  }
  return { lugares, ligada, obstaculos };
}

/** Lugar do agente da cena na planta: a vaga na sala de jogos, nenhum (foi embora) ou o assento na estação dele. */
export const lugarDoAgente = (a) => (a.foi ? null : a.sala ? (a.sala.banco !== undefined ? `espera:${a.sala.banco}` : `jogos:${a.sala.n}`) : `${a.estacao}:${a.assento}`);

/** Distância em passos de toda célula até o destino (guia da busca). */
function distancias(planta, destino) {
  const d = new Int16Array(TOTAL).fill(-1); d[destino] = 0;
  for (let fila = [destino], i = 0; i < fila.length; i++) for (const v of vizinhas(fila[i])) if (planta.ligada[v] && d[v] < 0) { d[v] = d[fila[i]] + 1; fila.push(v); }
  return d;
}

/** Busca no espaço e no tempo: células, uma por passo, a partir de `inicio` no passo t0. Parar um passo também é movimento. */
function buscar(planta, inicio, t0, destino, livre, cabeNoFim) {
  const d = distancias(planta, destino);
  if (d[inicio] < 0) return null;
  const baldes = []; const visto = new Set(); const limite = d[inicio] + 60;
  const por = (n) => { (baldes[n.g + d[n.c]] ||= []).push(n); };
  por({ c: inicio, g: 0, pai: null });
  for (let f = 0; f < Math.min(baldes.length, limite); f++) {
    while (baldes[f]?.length) {
      const n = baldes[f].pop(); const k = n.g * TOTAL + n.c;
      if (visto.has(k)) continue;
      visto.add(k);
      if (n.c === destino && cabeNoFim(t0 + n.g)) { const r = []; for (let p = n; p; p = p.pai) r.unshift(p.c); return r; }
      for (const v of [n.c, ...vizinhas(n.c)]) if (d[v] >= 0 && livre(v, t0 + n.g + 1)) por({ c: v, g: n.g + 1, pai: n });
    }
  }
  return null;
}

/** Pontos {t, x, z} de uma rota → posição no instante `agora`, com média curta que arredonda as quinas. */
export function interpolar(pontos, agora) {
  const em = (t) => {
    if (t <= pontos[0].t) return pontos[0];
    for (let i = 1; i < pontos.length; i++) {
      if (t > pontos[i].t) continue;
      const a = pontos[i - 1]; const b = pontos[i]; const k = (t - a.t) / (b.t - a.t || 1);
      return { x: a.x + (b.x - a.x) * k, z: a.z + (b.z - a.z) * k };
    }
    return pontos[pontos.length - 1];
  };
  const p = [em(agora - 70), em(agora), em(agora + 70)];
  return { x: (p[0].x + p[1].x + p[2].x) / 3, z: (p[0].z + p[1].z + p[2].z) / 3 };
}

/**
 * Simulação do movimento. Corpos: agentes (param em lugares) e carrinhos (vão de célula a célula e somem).
 * `passo(agora)` avança e devolve o que aconteceu: [{ tipo: 'chegou' | 'sumiu', chave, lugar }].
 */
export function criarMovimento({ reduzido = false } = {}) {
  let planta = criarPlanta();
  let contagens = {};
  let ultimoTique = null;
  const corpos = new Map();
  const dono = new Map(); // lugar → chave
  const reservas = new Map(); // passo * TOTAL + célula → chave
  const tique = (agora) => Math.floor(agora / PASSO_MS);
  const livrePara = (chave) => (c, t) => [t, t + 1].every((k) => { const r = reservas.get(k * TOTAL + c); return !r || r === chave; });
  const livreLugar = (id, chave) => planta.lugares.has(id) && (!dono.get(id) || dono.get(id) === chave);
  const vagaEspera = (chave) => [...planta.lugares.keys()].find((l) => l.startsWith('espera:') && livreLugar(l, chave));
  const reservar = (corpo, c, t) => { for (const k of [t * TOTAL + c, (t + 1) * TOTAL + c]) { const r = reservas.get(k); if (!r || r === corpo.chave) { reservas.set(k, corpo.chave); corpo.res.add(k); } } };
  /** Solta reservas do corpo com passo dentro de [de, ate). */
  const soltar = (corpo, de, ate = Infinity) => { for (const k of corpo.res) { const t = Math.floor(k / TOTAL); if (t >= de && t < ate) { reservas.delete(k); corpo.res.delete(k); } } };
  const largarLugares = (chave, menos) => { for (const [l, d] of dono) if (d === chave && !menos.includes(l)) dono.delete(l); };

  /** Traça e reserva a rota do corpo até o lugar. Só parte se o lugar estiver livre (ou já for dele). */
  function tracar(corpo, idLugar, agora) {
    const alvo = planta.lugares.get(idLugar);
    if (!alvo || alvo.acesso < 0 || !livreLugar(idLugar, corpo.chave)) return false;
    // Quem vai embora não toma a porta para si: some ao chegar, e o próximo já pode estar a caminho.
    if (corpo.lugar === idLugar) { corpo.destino = null; return true; }
    const livre = livrePara(corpo.chave);
    const faixaLivre = (faixa, t) => faixa.every((c) => livre(c, t) && livre(c, t + 1));
    const t0 = tique(agora) + 1;
    const origem = corpo.lugar ? planta.lugares.get(corpo.lugar) : null;
    let inicio; const pontos = [];
    if (origem) {
      if (origem.acesso < 0 || !faixaLivre(origem.faixa, t0) || !livre(origem.acesso, t0 + 1)) return false;
      inicio = { c: origem.acesso, t: t0 + 1 };
      pontos.push({ t: t0 * PASSO_MS, x: origem.x, z: origem.z });
    } else {
      // No meio do caminho: segue até a próxima célula da rota atual e recalcula dali. Já entrando no lugar, espera chegar.
      const i = corpo.rota.findIndex((p) => p.t >= t0 * PASSO_MS);
      if (i < 0 || corpo.rota[i].c === undefined) return false;
      inicio = { c: corpo.rota[i].c, t: corpo.rota[i].t / PASSO_MS };
      pontos.push(...corpo.rota.slice(0, i));
    }
    const celulas = buscar(planta, inicio.c, inicio.t, alvo.acesso, livre, (t) => faixaLivre(alvo.faixa, t));
    if (!celulas) return false;
    const fim = inicio.t + celulas.length - 1;
    if (!origem) soltar(corpo, inicio.t + 2);
    if (origem) for (const c of origem.faixa) reservar(corpo, c, t0);
    celulas.forEach((c, i) => { reservar(corpo, c, inicio.t + i); pontos.push({ t: (inicio.t + i) * PASSO_MS, ...centro(c), c }); });
    for (const c of alvo.faixa) reservar(corpo, c, fim);
    pontos.push({ t: (fim + 1) * PASSO_MS, x: alvo.x, z: alvo.z });
    if (origem && corpo.lugar !== corpo.casa) corpo.solta = { lugar: corpo.lugar, t: inicio.t * PASSO_MS };
    largarLugares(corpo.chave, [corpo.lugar, corpo.casa]);
    if (!corpo.embora) dono.set(idLugar, corpo.chave);
    Object.assign(corpo, { rota: pontos, lugar: null, vai: idLugar, destino: null, espera: 0 });
    return true;
  }

  function assentar(corpo, idLugar) {
    largarLugares(corpo.chave, [corpo.casa]); soltar(corpo, 0);
    const l = planta.lugares.get(idLugar);
    dono.set(idLugar, corpo.chave);
    Object.assign(corpo, { lugar: idLugar, rota: null, vai: null, destino: null, solta: null, espera: 0, x: l.x, z: l.z, rumo: l.rumo });
  }

  function andar(c, agora, ev) {
    if (c.rota) {
      const p = interpolar(c.rota, agora); const dx = p.x - c.x; const dz = p.z - c.z;
      if (Math.hypot(dx, dz) > 0.004) { const d = Math.atan2(dx, dz) - c.rumo; c.rumo += Math.atan2(Math.sin(d), Math.cos(d)) * 0.35; }
      c.x = p.x; c.z = p.z;
      if (c.solta && agora >= c.solta.t) { if (dono.get(c.solta.lugar) === c.chave) dono.delete(c.solta.lugar); c.solta = null; }
      if (agora >= c.rota[c.rota.length - 1].t + 70) {
        if (c.carrinho) { api.remover(c.chave); ev.push({ tipo: 'sumiu', chave: c.chave, lugar: c.lugarFim }); return; }
        if (c.embora && c.vai === c.embora) { sumir(c, agora, ev); return; }
        const chegou = c.vai; const depois = c.destino;
        assentar(c, chegou); c.destino = depois;
        ev.push({ tipo: 'chegou', chave: c.chave, lugar: chegou });
        if (c.missao?.fase === 'indo') { c.missao.fase = 'la'; c.missao.ate = agora + c.missao.ms; } else if (c.missao?.fase === 'voltando') c.missao = null;
        if (!c.missao && !depois) c.casa = chegou;
      }
    }
  }

  /** Quem foi embora passou pela porta: sai da planta e avisa onde (o palco encolhe a figura ali). */
  function sumir(c, agora, ev) {
    const l = planta.lugares.get(c.embora);
    const pulou = !!c.some; api.remover(c.chave); ev.push({ tipo: 'saiu', chave: c.chave, lugar: c.embora, x: l.x, z: l.z, t: agora, ...(pulou ? { pulou } : {}) });
  }

  function decidir(c, t, agora) {
    if (c.carrinho) {
      const livre = livrePara(c.chave);
      if (!c.rota && livre(c.de, t + 1) && livre(c.de, t + 2)) {
        const celulas = buscar(planta, c.de, t + 1, c.para, livre, () => true);
        if (celulas) c.rota = celulas.map((k, i) => { reservar(c, k, t + 1 + i); return { t: (t + 1 + i) * PASSO_MS, ...centro(k), c: k }; });
      }
      // Sem passagem por muito tempo: entrega direto, em vez de deixar a caixa presa.
      if (!c.rota && ++c.espera > 60) c.some = true;
      return;
    }
    if (c.embora) {
      // Sem passagem por 20 s (porta tomada, gente no caminho): vai direto à porta, em vez de ficar plantado na sala.
      if (!c.rota && !tracar(c, c.embora, agora) && ++c.espera > SAIDA_MAX / PASSO_MS) c.some = true;
      return;
    }
    const m = c.missao;
    if (m && c.lugar) {
      if (m.fase === 'indo') m.pontos.some((p) => tracar(c, p, agora));
      else if (m.fase === 'la' && agora >= m.ate && tracar(c, c.casa, agora)) m.fase = 'voltando';
    } else if (c.destino && !tracar(c, c.destino, agora) && c.lugar && ++c.espera > 4) {
      // Troca de lugar em ciclo: quem espera demais abre espaço na área de espera e tenta de novo dali.
      if (dono.get(c.destino) && corpos.get(dono.get(c.destino))?.destino && !c.lugar.startsWith('espera:')) {
        const alvo = c.destino; const vaga = vagaEspera(c.chave);
        if (vaga && tracar(c, vaga, agora)) c.destino = alvo;
      }
    }
  }

  const api = {
    /** Contagem de assentos por estação. Só cresce enquanto houver gente nela, para ninguém trocar de bancada à toa. */
    definirEstacoes(novas) {
      const n = {};
      for (const e of ESTACOES) n[e] = novas[e] ? Math.max(novas[e], contagens[e] || 0) : 0;
      // Lugar ainda ocupado não some da planta.
      for (const [l, d] of dono) { const [e, i] = l.split(':'); if (ESTACOES.includes(e) && corpos.has(d)) n[e] = Math.max(n[e], Number(i) + 1); }
      if (ESTACOES.every((e) => n[e] === (contagens[e] || 0))) return false;
      contagens = n; planta = criarPlanta(n);
      // Planta nova: quem estava parado vai para as coordenadas novas; quem andava termina no destino.
      reservas.clear();
      for (const c of corpos.values()) {
        c.res.clear();
        if (c.carrinho) c.some = true;
        else if (c.lugar) { const l = planta.lugares.get(c.lugar); Object.assign(c, { x: l.x, z: l.z, rumo: l.rumo }); }
        // Quem vai embora segue a mesma rota até a porta (as células não mudam de lugar): só refaz as reservas dela.
        else if (c.embora && c.vai === c.embora) { for (const q of c.rota) if (q.c !== undefined) reservar(c, q.c, q.t / PASSO_MS); }
        else { const depois = c.destino; const fim = c.missao ? c.casa : c.vai; c.missao = null; assentar(c, fim); c.destino = depois; if (!depois) c.casa = fim; }
      }
      return true;
    },
    /** Outra demanda na tela: ninguém e nenhuma bancada da anterior. */
    limpar() { for (const k of [...corpos.keys()]) api.remover(k); contagens = {}; planta = criarPlanta(); },
    get planta() { return planta; },
    get contagens() { return { ...contagens }; },
    tem: (chave) => corpos.has(chave),
    chaves: () => [...corpos.keys()],
    /** Põe o agente direto no lugar (primeira cena e movimento reduzido). Lugar ocupado → uma vaga da espera. */
    colocar(chave, idLugar) {
      const id = livreLugar(idLugar, chave) ? idLugar : vagaEspera(chave);
      if (!id) return false;
      const c = corpos.get(chave) || { chave, res: new Set(), rumo: 0 };
      corpos.set(chave, c);
      largarLugares(chave, []); c.casa = null; c.missao = null; c.embora = null; c.some = false;
      assentar(c, id); c.casa = id;
      if (id !== idLugar) c.destino = idLugar;
      else if (reduzido) for (const o of corpos.values()) if (o.destino && livreLugar(o.destino, o.chave)) api.colocar(o.chave, o.destino);
      return true;
    },
    /** Manda o agente a um lugar. Ocupado → espera a vez. */
    ir(chave, idLugar, agora) {
      const c = corpos.get(chave);
      if (!c) return false;
      if (reduzido) return c.lugar === idLugar || api.colocar(chave, idLugar);
      c.missao = null; c.embora = null; c.some = false; // desistiu de ir embora (a demanda voltou)
      if (c.lugar === idLugar || c.vai === idLugar) { c.destino = null; c.casa = c.lugar; return true; }
      Object.assign(c, { casa: null, destino: idLugar, espera: 0 });
      tracar(c, idLugar, agora);
      return true;
    },
    /** Vai até um dos pontos, fica `ms` e volta para casa (o lugar continua dele). */
    missao(chave, pontos, agora, ms = 600) {
      const c = corpos.get(chave);
      if (!c?.lugar || reduzido || c.destino || c.missao) return false; // uma viagem por vez: a segunda o prenderia na esteira
      c.casa = c.lugar; c.missao = { pontos, ms, fase: 'indo' };
      return true;
    },
    /**
     * Vai embora pela porta (`idLugar`): anda até ela sem tomá-la para si e some ao chegar (evento 'saiu'). Com menos
     * movimento, some na hora.
     */
    sair(chave, idLugar, agora) {
      const c = corpos.get(chave);
      if (!c || !planta.lugares.has(idLugar)) return false;
      if (reduzido) { api.remover(chave); return true; }
      Object.assign(c, { embora: idLugar, missao: null, casa: null, destino: null, espera: 0 });
      if (c.lugar === idLugar) c.some = true; else tracar(c, idLugar, agora);
      return true;
    },
    /** Agente novo: entra por um lugar livre e anda até o dele. */
    surgir(chave, idOrigem, idLugar, agora) {
      return api.colocar(chave, reduzido || !livreLugar(idOrigem, chave) ? idLugar : idOrigem) && api.ir(chave, idLugar, agora);
    },
    /** Carrinho de um lugar a outro: surge na célula de acesso, anda e some. false se não há caminho. */
    carrinho(chave, idDe, idPara) {
      const a = planta.lugares.get(idDe); const b = planta.lugares.get(idPara);
      if (reduzido || !a || !b || a.acesso < 0 || b.acesso < 0) return false;
      corpos.set(chave, { chave, carrinho: true, res: new Set(), de: a.acesso, para: b.acesso, lugarFim: idPara, rota: null, espera: 0, ...centro(a.acesso), rumo: 0 });
      return true;
    },
    remover(chave) {
      const c = corpos.get(chave);
      if (!c) return;
      soltar(c, 0); corpos.delete(chave); largarLugares(chave, []);
    },
    posicao(chave) {
      const c = corpos.get(chave);
      return c && { x: c.x, z: c.z, y: alturaEm(c.x, c.z), rumo: c.rumo, andando: !!c.rota, lugar: c.lugar, visivel: !c.carrinho || !!c.rota };
    },
    /** Há alguém andando ou querendo andar? Sem isso o palco não precisa de quadro. */
    ativo: () => !reduzido && [...corpos.values()].some((c) => c.rota || c.destino || c.missao || c.carrinho || c.embora),
    passo(agora) {
      const ev = []; const t = tique(agora); const novo = t !== ultimoTique; ultimoTique = t;
      for (const c of [...corpos.values()]) {
        if (c.some && c.embora) { sumir(c, agora, ev); continue; }
        if (c.some) { api.remover(c.chave); ev.push({ tipo: 'sumiu', chave: c.chave, lugar: c.lugarFim }); continue; }
        if (novo) soltar(c, 0, t - 1);
        andar(c, agora, ev);
        if (novo && !reduzido && corpos.has(c.chave)) decidir(c, t, agora);
      }
      return ev;
    },
  };
  return api;
}

/**
 * Roteiro de uma caixa: passos que o palco executa em ordem.
 *   levar (dev com a caixa na mão até a esteira) · esteira (até o pórtico do verify, ou dele em diante) · carrinho (de → para) ·
 *   salto (para um ponto) · doca (roda até o caminhão) · some
 * `lugarDe(ref, ponta)` resolve chave de agente ou id de estação em id de lugar (ou null).
 */
export function roteiro(caixa, lugarDe) {
  const de = lugarDe(caixa.de, 'de'); const para = lugarDe(caixa.para, 'para');
  // Cada caixa vai só de `de` até `para`: a peça do dev entra no pórtico, e a integrada sai dele em outra caixa da cena.
  if (caixa.tipo === 'entrega' && caixa.para === 'integracao' && String(de || '').startsWith('build:')) return [{ tipo: 'levar', chave: caixa.de }, { tipo: 'esteira', ate: 'portico' }, { tipo: 'some' }];
  if (caixa.tipo === 'entrega' && caixa.de === 'integracao' && String(para || '').startsWith('revisao:')) return [{ tipo: 'esteira', desde: 'portico' }, { tipo: 'salto', para: 'mesa' }, { tipo: 'some' }];
  if (caixa.tipo === 'aprovada') return [...(de ? [{ tipo: 'carrinho', de, para: 'doca' }] : []), { tipo: 'doca' }, { tipo: 'some' }];
  if (!de && !para) return [{ tipo: 'some' }];
  return [{ tipo: 'carrinho', de: de || 'porta', para: para || de }, { tipo: 'salto', para: para || de }, { tipo: 'some' }];
}
