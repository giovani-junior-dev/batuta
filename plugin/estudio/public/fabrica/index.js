// Fábrica 3D: liga o estado do Estúdio à cena, ao palco e à camada de tela. Só é baixado quando o dono escolhe Fábrica.
import { cenaDe } from './cena.js';
import { criarPalco } from './palco.js';
import { criarCamada } from './camada.js';
import { anguloLembrado, guardarAngulo } from './orbita.js';
import { TEXTOS } from './textos.js';
import { criarVizinhos } from './vizinhos.js';

const { Estudio, I18N } = window;
I18N.somar(TEXTOS); // a camada escreve os próprios textos com t(), ao montar e a cada 'idioma'

let ultimo = null; // último estado do SSE (o Estúdio só avisa quando muda)
let viva = null;
Estudio.aoEstado((s) => { ultimo = s; viva?.(); });

/** Abre a fábrica no contêiner. Lança o erro do palco (`codigo: 'SEM_WEBGL'`) se ele não puder desenhar. */
export function abrir(raiz, { aoPerder, aoEscolher, inspetorAberto }) {
  const { el, t, lembrar, lembrado } = Estudio;
  const menosMovimento = matchMedia('(prefers-reduced-motion: reduce)');
  const temaClaro = matchMedia('(prefers-color-scheme: light)');
  let palco = null; let camada = null; let vizinhos = null; let cena = null;

  const atualizar = () => {
    if (!ultimo) return;
    cena = cenaDe(ultimo, cena, t);
    palco.atualizar(cena);
    camada.atualizar(cena, ultimo);
    vizinhos.atualizar(cena);
  };
  function desmontar() {
    viva = null;
    camada?.destruir(); vizinhos?.destruir(); palco?.destruir();
    camada = null; vizinhos = null; palco = null;
    raiz.replaceChildren();
  }
  function montar() {
    const chao = el('div', 'fab-chao');
    raiz.replaceChildren(chao);
    try {
      // O ângulo da câmera é lembrado por projeto (a chave do Estúdio já é a do projeto).
      palco = criarPalco(chao, { reduzido: menosMovimento.matches, aoQuadro: () => camada?.reposicionar(), aoPerder, angulo: anguloLembrado(lembrado), aoAngulo: (a) => guardarAngulo(lembrar, a) });
      camada = criarCamada({ raiz, chao, palco, el, t, lembrar, lembrado, aoEscolher, inspetorAberto });
      vizinhos = criarVizinhos({ el, t });
      viva = atualizar;
      atualizar();
    } catch (e) { desmontar(); throw e; }
  }
  const remontar = () => { desmontar(); try { montar(); } catch (e) { aoPerder(); } };
  const trocouTema = () => palco?.tema();
  menosMovimento.addEventListener('change', remontar);
  temaClaro.addEventListener('change', trocouTema);
  window.addEventListener('idioma', atualizar);
  const soltar = () => {
    menosMovimento.removeEventListener('change', remontar);
    temaClaro.removeEventListener('change', trocouTema);
    window.removeEventListener('idioma', atualizar);
  };
  try { montar(); } catch (e) { soltar(); throw e; }
  return { fechar() { soltar(); desmontar(); } };
}
