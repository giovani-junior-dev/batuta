// Órbita da câmera da Fábrica: só contas, sem three e sem tela (o palco aplica; os testes rodam no node).
// A câmera olha um alvo no piso, de um azimute livre (em torno do escritório) e de uma elevação presa entre quase rente
// ao piso e quase a pino. Daqui saem os vetores da tela, o enquadre em qualquer ângulo e o que no cenário depende do
// lado de onde se olha: paredes, rótulos do piso e monitores.

export const AZ_PADRAO = 0.8; // vista de sempre, em telas largas
export const AZ_EM_PE = 1.2; // em pé (celular), o escritório é olhado mais de ponta
export const EL_PADRAO = 0.64;
export const EL_MIN = 0.26; // ~15°: abaixo disso o piso vira uma linha e o arrastar dispara
export const EL_MAX = 1.4; // ~80°: quase planta baixa, sem chegar ao pino
const CHAVE = 'fab-angulo';
const VOLTA = Math.PI * 2;

/** Ângulo em [-π, π). Quem já está na faixa sai igual, sem erro de arredondamento. */
export const normalizar = (a) => a - VOLTA * Math.floor((a + Math.PI) / VOLTA);
export const limitarAngulo = ({ az, el }) => ({ az: normalizar(az), el: Math.max(EL_MIN, Math.min(EL_MAX, el)) });
export const anguloPadrao = (emPe) => ({ az: emPe ? AZ_EM_PE : AZ_PADRAO, el: EL_PADRAO });

/**
 * Vetores da vista, como [x, y, z]: `olhar` vai do alvo para a câmera; `direita` e `cima` são os eixos da tela;
 * `frente` é o sentido do piso que sobe na tela.
 */
export function vetores(az, el) {
  const sa = Math.sin(az); const ca = Math.cos(az); const se = Math.sin(el); const ce = Math.cos(el);
  return { olhar: [sa * ce, se, ca * ce], direita: [ca, 0, -sa], frente: [-sa, 0, -ca], cima: [-sa * se, ce, -ca * se] };
}

/** Ponto do giro entre dois ângulos (`s` de 0 a 1): o azimute vai pelo caminho curto. */
export const intermediario = (de, para, s) => ({ az: normalizar(de.az + normalizar(para.az - de.az) * s), el: de.el + (para.el - de.el) * s });

const dot = (p, v) => p[0] * v[0] + p[1] * v[1] + p[2] * v[2];

/** Ponto do mundo → pixel da tela, na vista `{ x, z, alt, az, el }` (câmera ortográfica: `alt` é a altura visível). */
export function projetar(p, vista, larg, alt) {
  const { direita, cima } = vetores(vista.az, vista.el); const c = [vista.x, 0, vista.z]; const k = alt / vista.alt;
  return { x: larg / 2 + (dot(p, direita) - dot(c, direita)) * k, y: alt / 2 - (dot(p, cima) - dot(c, cima)) * k };
}

/** Alvo no piso que põe o ponto (x, z) no meio da área livre da tela, com a altura visível `a`. */
export function centrar(x, z, a, { az, el, alt, bordas }) {
  const { direita, frente } = vetores(az, el); const u = a / alt;
  const du = (bordas.dir - bordas.esq) / 2 * u; const dv = (bordas.topo - bordas.base) / 2 * u / Math.sin(el);
  return { x: x + direita[0] * du + frente[0] * dv, z: z + direita[2] * du + frente[2] * dv, alt: a };
}

/** Vista `{ x, z, alt }` em que todos os pontos cabem no que as bordas deixam livre, no ângulo dado. */
export function encaixar(pontos, { az, el, larg, alt, bordas, minimo = 11 }) {
  const { direita, frente, cima } = vetores(az, el);
  let u0 = Infinity; let u1 = -Infinity; let v0 = Infinity; let v1 = -Infinity;
  for (const p of pontos) { const u = dot(p, direita); const v = dot(p, cima); u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
  const porPx = Math.max((u1 - u0) / Math.max(80, larg - bordas.esq - bordas.dir), (v1 - v0) / Math.max(80, alt - bordas.topo - bordas.base));
  const u = (u0 + u1) / 2; const w = (v0 + v1) / 2 / Math.sin(el);
  return centrar(direita[0] * u + frente[0] * w, direita[2] * u + frente[2] * w, Math.max(minimo, porPx * alt), { az, el, alt, bordas });
}

// A parede some quando a câmera passa para o lado de fora dela, e só volta um pouco depois de a câmera voltar.
const SOME = 0.12; const VOLTA_A_APARECER = 0.02;
/** Paredes entre a câmera e a cena: `fundo` (z mínimo) e `lateral` (x mínimo). `antes` é o estado anterior. */
export function paredesOcultas(az, antes = {}) {
  const fora = { fundo: -Math.cos(az), lateral: -Math.sin(az) };
  const oculta = (n) => fora[n] > (antes[n] ? VOLTA_A_APARECER : SOME);
  return { fundo: oculta('fundo'), lateral: oculta('lateral') };
}

/** Os nomes pintados no piso são texto deitado, lido de frente: de lado ou por trás, não valem. */
export const rotulosNoPiso = (az) => Math.abs(normalizar(az)) <= 1.3;

const GIRO = 0.35 / Math.sin(AZ_PADRAO);
/** Giro do monitor da mesa em torno da base: acompanha o lado da câmera, até ±0,49 rad, e volta ao centro por trás. */
export const giroMonitor = (az) => GIRO * Math.sin(az);
/** A tela do monitor está virada para a câmera? Por trás aparece só a carcaça. */
export const telaDeFrente = (az) => Math.cos(az - giroMonitor(az)) > 0.15;

/** Ângulo guardado para este projeto, ou null (nada guardado, valor estranho ou armazenamento indisponível). */
export function anguloLembrado(lembrado) {
  try {
    const v = lembrado(CHAVE, null);
    return v && typeof v === 'object' && Number.isFinite(v.az) && Number.isFinite(v.el) ? limitarAngulo(v) : null;
  } catch { return null; }
}
/** Guarda o ângulo do dono (ou apaga, com null: de volta à vista padrão). Nunca lança. */
export function guardarAngulo(lembrar, angulo) {
  try { lembrar(CHAVE, angulo ? limitarAngulo(angulo) : null); } catch { /* sem armazenamento, a vista só não é lembrada */ }
}

/**
 * Barra o menu de contexto em `alvo` (a janela) enquanto dura o giro com o botão direito e por `espera` ms depois de
 * soltar: o menu sai no soltar, onde o ponteiro estiver, mesmo fora do canvas. `ligar()` no começo do giro, `soltar()`
 * no fim, `destruir()` ao fechar.
 */
export function criarBarreiraDoMenu(alvo, { espera = 300, em = (f, ms) => setTimeout(f, ms), cancelar = clearTimeout } = {}) {
  const barrar = (e) => e.preventDefault(); let prazo = null; let ligada = false;
  const desligar = () => { prazo = null; if (ligada) { ligada = false; alvo.removeEventListener('contextmenu', barrar, true); } };
  const semPrazo = () => { if (prazo !== null) { cancelar(prazo); prazo = null; } };
  return {
    ligar() { semPrazo(); if (!ligada) { ligada = true; alvo.addEventListener('contextmenu', barrar, true); } },
    soltar() { semPrazo(); prazo = em(desligar, espera); },
    destruir() { semPrazo(); desligar(); },
  };
}

/**
 * Gira a vista `d` rad em torno do ponto do piso que está sob o pixel `em` (o meio dos dois dedos): devolve a vista com
 * o azimute novo e o alvo deslocado para esse ponto continuar sob os dedos.
 */
export function pivotar(vista, d, em, larg, alt) {
  const k = vista.alt / alt; const u = (em.x - larg / 2) * k; const w = (alt / 2 - em.y) * k / Math.sin(vista.el);
  const antes = vetores(vista.az, vista.el); const depois = vetores(vista.az + d, vista.el);
  return {
    ...vista, az: vista.az + d,
    x: vista.x + (antes.direita[0] - depois.direita[0]) * u + (antes.frente[0] - depois.frente[0]) * w,
    z: vista.z + (antes.direita[2] - depois.direita[2]) * u + (antes.frente[2] - depois.frente[2]) * w,
  };
}

/**
 * Escala da placa dos freios (largura `larg` no mundo) com `px` pixels por unidade na tela: de longe ela tem o tamanho
 * do mundo; de perto para de crescer, ficando com no máximo `teto` px de largura, como as placas dos agentes.
 */
export const escalaDaPlaca = (px, larg, teto = 180) => (px > 0 && Number.isFinite(px) ? Math.min(1, teto / (larg * px)) : 1);
