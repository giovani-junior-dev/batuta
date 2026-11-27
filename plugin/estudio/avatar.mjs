// Avatares das sessões: estilo "gaze" do DiceBear (CC0 1.0), gerados aqui no servidor, sem rede.
// Cada pedido sai com movimento próprio (ritmo, atraso e trajeto do olhar sorteados) para os
// avatares não se mexerem em sincronia. O ritmo acompanha o estado da sessão.
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';

const exigir = createRequire(import.meta.url);
let gerador = null;
let falhou = false;

async function carregar() {
  if (gerador || falhou) return gerador;
  try {
    const { Style, Avatar } = await import(pathToFileURL(exigir.resolve('@dicebear/core')).href);
    const estilo = new Style(exigir('@dicebear/styles/gaze.json'));
    gerador = (seed) => new Avatar(estilo, { seed, animationVariant: ['medium'] }).toString();
  } catch {
    falhou = true; // sem a dependência, o painel volta às bolinhas de status
  }
  return gerador;
}

// Multiplicador de duração (menor = mais rápido) por ritmo.
const RITMOS = { rapido: [0.55, 0.8], normal: [1, 1.35], calmo: [1.5, 2.2] };
const sortear = (a, b) => a + Math.random() * (b - a);
const f = (n) => n.toFixed(2);

/** SVG do avatar, ou null se o DiceBear não estiver instalado. */
export async function avatarSvg(seed, ritmo = 'normal') {
  const gerar = await carregar();
  if (!gerar) return null;
  const [min, max] = RITMOS[ritmo] || RITMOS.normal;
  const t = sortear(min, max);
  // Trajeto do olhar sorteado: quatro pontos dentro do alcance que o estilo usa (±4px).
  const p = () => `${f(sortear(-4, 4))}px,${f(sortear(-1.8, 1.8))}px`;
  const extra = `<style>svg:has(.dbga-hop){--dbga-t:${f(t)} !important}`
    + `@keyframes dbgaOlhar{0%,14%{transform:translate(0,0)}22%,36%{transform:translate(${p()})}44%,58%{transform:translate(${p()})}66%,80%{transform:translate(${p()})}88%,100%{transform:translate(0,0)}}`
    + `.dbga-look{animation-name:dbgaOlhar !important;animation-delay:-${f(sortear(0, 6))}s !important}`
    + `.dbga-eye{animation-delay:-${f(sortear(0, 4))}s !important}`
    + `.dbga-hop{animation-delay:-${f(sortear(0, 5))}s !important}</style>`;
  // Margem no quadro: o pulo, o giro e a escala do estilo passam de 0–100 e eram cortados.
  return gerar(seed).replace('viewBox="0 0 100 100"', 'viewBox="-8 -12 116 116" overflow="visible"').replace(/<\/svg>\s*$/, `${extra}</svg>`);
}
