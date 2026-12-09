/* Portal: "Trocar token". O token antigo deixa de valer na hora; celular e outras abas precisam do link novo. */
(() => {
  'use strict';
  const { api, el, $, icone, botao } = window.Portal;
  const TEXTOS = {
    en: { botao: 'Change token', titulo: 'Change access token', ajuda: 'Generates a new portal token and refuses the old one right away. Phones and other tabs lose access until they open the new link.', confirmar: 'Change the token? Phones and other tabs lose access until they open the new link.', trocar: 'Change token', novo: 'New link (copy it now; it is not shown again):', copiar: 'Copy link', copiado: 'Link copied.', fechar: 'Close' },
    pt: { botao: 'Trocar token', titulo: 'Trocar token de acesso', ajuda: 'Gera um token novo do portal e recusa o antigo na hora. O celular e as outras abas perdem o acesso até abrirem o link novo.', confirmar: 'Trocar o token? O celular e as outras abas perdem o acesso até abrirem o link novo.', trocar: 'Trocar token', novo: 'Link novo (copie agora; ele não aparece de novo):', copiar: 'Copiar link', copiado: 'Link copiado.', fechar: 'Fechar' },
    es: { botao: 'Cambiar token', titulo: 'Cambiar token de acceso', ajuda: 'Genera un token nuevo del portal y rechaza el anterior al instante. El móvil y las otras pestañas pierden el acceso hasta abrir el enlace nuevo.', confirmar: '¿Cambiar el token? El móvil y las otras pestañas pierden el acceso hasta abrir el enlace nuevo.', trocar: 'Cambiar token', novo: 'Enlace nuevo (cópialo ahora; no se muestra de nuevo):', copiar: 'Copiar enlace', copiado: 'Enlace copiado.', fechar: 'Cerrar' },
  };
  let idioma = String(navigator.language || '').slice(0, 2);
  try { const s = localStorage.getItem('portal-idioma'); if (TEXTOS[s]) idioma = s; } catch { /* sem storage */ }
  if (!TEXTOS[idioma]) idioma = 'en';
  const t = (k) => TEXTOS[idioma][k];

  const abrir = botao('fantasma', null, t('botao')); abrir.id = 'btn-trocar-token';
  ($('#btn-ajuda') || $('#btn-novo')).before(abrir);
  const dlg = el('dialog'); dlg.id = 'dlg-trocar-token'; dlg.setAttribute('aria-labelledby', 'trocar-token-titulo');
  const form = el('form'); form.method = 'dialog';
  const topo = el('div', 'dlg-topo'); const h = el('h3', '', t('titulo')); h.id = 'trocar-token-titulo';
  const x = el('button', 'btn icone fantasma'); x.type = 'button'; x.setAttribute('aria-label', t('fechar')); x.append(icone('i-x')); x.onclick = () => dlg.close();
  topo.append(h, x);
  const corpo = el('div', 'dlg-corpo');
  const ajuda = el('p', 'mut', t('ajuda')); ajuda.style.margin = '0';
  const trocar = botao('perigo', null, t('trocar')); trocar.id = 'trocar-token-ok';
  const novo = el('p', 'mut', t('novo')); novo.hidden = true;
  const campo = el('input', 'texto'); campo.readOnly = true; campo.hidden = true; campo.id = 'trocar-token-link';
  const copiar = botao('fantasma', null, t('copiar')); copiar.hidden = true;
  const aviso = el('div', 'aviso'); aviso.setAttribute('role', 'status');
  corpo.append(ajuda, trocar, novo, campo, copiar, aviso);
  const rodape = el('div', 'dlg-rodape'); const fechar = botao('fantasma', null, t('fechar')); fechar.onclick = () => dlg.close(); rodape.append(fechar);
  form.append(topo, corpo, rodape); dlg.append(form); document.body.append(dlg);

  trocar.onclick = async () => {
    if (!confirm(t('confirmar'))) return;
    trocar.disabled = true; aviso.textContent = '';
    try {
      const r = await api('api/token/trocar', { method: 'POST', body: '{}' });
      window.Portal.guardarToken(r.token);
      campo.value = `${location.origin}/?t=${r.token}`;
      novo.hidden = campo.hidden = copiar.hidden = false;
    } catch (e) { aviso.textContent = e.message; }
    trocar.disabled = false;
  };
  copiar.onclick = async () => { try { await navigator.clipboard.writeText(campo.value); } catch { campo.select(); } aviso.textContent = t('copiado'); };
  abrir.onclick = () => { novo.hidden = campo.hidden = copiar.hidden = true; campo.value = ''; aviso.textContent = ''; dlg.showModal(); };
})();
