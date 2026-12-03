// Laço de desenho sob demanda, separado do three para ser testado com relógio e desenho de mentira.
// ritmo() decide depois de cada quadro: 'camera' → todo quadro; 'anima' → no máximo `fps`; null → para até alguém acordar.

export function criarLaco({ relogio, passo, desenhar, ritmo, fps = 30 }) {
  const minimo = 1000 / fps;
  const travas = new Set(); // motivos de pausa: 'aba', 'fora', 'manual', 'contexto'
  let pedido = null; let sujo = false; let ultimo = -Infinity; let vivo = true; let quadros = 0;
  const pedir = () => { if (vivo && pedido === null && !travas.size) pedido = relogio.pedir(quadro); };
  function quadro() {
    pedido = null;
    if (!vivo || travas.size) return;
    const agora = relogio.agora(); const r = ritmo();
    if (!sujo && !r) return;
    // Folga de 1 ms: o quadro de 33,3 ms varia um pouco e não deve escorregar para o seguinte.
    if (!sujo && r === 'anima' && agora - ultimo < minimo - 1) { pedir(); return; }
    sujo = false;
    const dt = Number.isFinite(ultimo) ? Math.min(100, agora - ultimo) : 16;
    ultimo = agora;
    passo(dt, agora);
    desenhar();
    quadros++;
    if (sujo || ritmo()) pedir();
  }
  return {
    /** Algo mudou: desenha um quadro (e segue se houver animação). */
    acordar() { sujo = true; pedir(); },
    travar(motivo, sim) {
      if (!sim) { if (travas.delete(motivo)) { sujo = true; pedir(); } return; }
      travas.add(motivo);
      if (pedido !== null) { relogio.cancelar(pedido); pedido = null; }
    },
    get quadros() { return quadros; },
    destruir() { vivo = false; if (pedido !== null) relogio.cancelar(pedido); pedido = null; },
  };
}
