// Área de transferência do terminal do Estúdio.
// O Claude Code liga o mouse do terminal: arrastar seleciona dentro dele, e ele copia mandando OSC 52
// (ESC ] 52 ; c ; <base64> BEL). O xterm.js ignora o OSC 52 sozinho, então nada chegava à área de transferência.
(() => {
  /** Texto de um OSC 52 (`c;<base64>`), ou null se for consulta (`?`) ou inválido. */
  function textoOsc52(dados) {
    const i = String(dados).indexOf(';');
    if (i < 0) return null;
    const b64 = String(dados).slice(i + 1).trim();
    if (!b64 || b64 === '?') return null;
    try {
      const bin = atob(b64);
      return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
    } catch { return null; }
  }

  /** Copia texto: API do navegador e, se falhar, um textarea temporário com execCommand. */
  async function copiar(txt) {
    if (!txt) return false;
    try { await navigator.clipboard.writeText(txt); return true; } catch { /* sem permissão ou sem foco */ }
    const t = document.createElement('textarea');
    t.value = txt; t.setAttribute('readonly', ''); t.style.position = 'fixed'; t.style.opacity = '0';
    document.body.append(t); t.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch { /* navegador antigo */ }
    t.remove();
    return ok;
  }

  const api = { textoOsc52, copiar };
  if (typeof window !== 'undefined') window.AreaTransferencia = api;
  if (typeof globalThis !== 'undefined') globalThis.AreaTransferencia = api;
})();
