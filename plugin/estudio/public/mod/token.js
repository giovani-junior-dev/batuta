/* Estúdio: "Trocar token" (chave de acesso). O antigo deixa de valer na hora; celular e outras abas perdem o acesso. */
(() => {
  'use strict';
  window.I18N.somar({
    en: { 'token.botao': 'Change access token', 'token.titulo': 'Change access token', 'token.ajuda': 'Generates a new token and refuses the old one right away. Phones and other tabs lose access until they open the new link.', 'token.confirmar': 'Change the token? Phones and other tabs lose access until they open the new link.', 'token.trocar': 'Change token', 'token.novo': 'New link (copy it now; it is not shown again):', 'token.copiar': 'Copy link', 'token.copiado': 'Link copied.', 'token.fechar': 'Close' },
    pt: { 'token.botao': 'Trocar token de acesso', 'token.titulo': 'Trocar token de acesso', 'token.ajuda': 'Gera um token novo e recusa o antigo na hora. O celular e as outras abas perdem o acesso até abrirem o link novo.', 'token.confirmar': 'Trocar o token? O celular e as outras abas perdem o acesso até abrirem o link novo.', 'token.trocar': 'Trocar token', 'token.novo': 'Link novo (copie agora; ele não aparece de novo):', 'token.copiar': 'Copiar link', 'token.copiado': 'Link copiado.', 'token.fechar': 'Fechar' },
    es: { 'token.botao': 'Cambiar token de acceso', 'token.titulo': 'Cambiar token de acceso', 'token.ajuda': 'Genera un token nuevo y rechaza el anterior al instante. El móvil y las otras pestañas pierden el acceso hasta abrir el enlace nuevo.', 'token.confirmar': '¿Cambiar el token? El móvil y las otras pestañas pierden el acceso hasta abrir el enlace nuevo.', 'token.trocar': 'Cambiar token', 'token.novo': 'Enlace nuevo (cópialo ahora; no se muestra de nuevo):', 'token.copiar': 'Copiar enlace', 'token.copiado': 'Enlace copiado.', 'token.fechar': 'Cerrar' },
  });
  const { api, t, el, $ } = window.Estudio;

  const botao = el('button', 'icone'); botao.type = 'button'; botao.id = 'token-trocar';
  botao.dataset.dicaChave = 'token.botao'; botao.dataset.i18nAria = 'token.botao';
  botao.innerHTML = '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="8" cy="15" r="4"/><path d="M10.8 12.2 20 3M16 7l3 3M14 9l2 2"/></svg>';
  $('#time').after(botao);

  const dlg = el('dialog', 'time-dialogo'); dlg.id = 'token-dialogo'; dlg.setAttribute('aria-labelledby', 'token-titulo');
  const form = el('form'); form.method = 'dialog';
  const topo = el('header'); const titulo = el('h2'); titulo.id = 'token-titulo'; titulo.dataset.i18n = 'token.titulo'; topo.append(titulo);
  const ajuda = el('p', 'time-ajuda'); ajuda.dataset.i18n = 'token.ajuda';
  const trocar = el('button', 'botao pequeno'); trocar.type = 'button'; trocar.id = 'token-confirmar'; trocar.dataset.i18n = 'token.trocar';
  const novo = el('p', 'time-ajuda'); novo.hidden = true; novo.dataset.i18n = 'token.novo';
  const campo = el('input'); campo.readOnly = true; campo.id = 'token-link'; campo.hidden = true; campo.style.width = '100%';
  const copiar = el('button', 'botao pequeno'); copiar.type = 'button'; copiar.hidden = true; copiar.dataset.i18n = 'token.copiar';
  const status = el('p', 'time-status'); status.setAttribute('role', 'status');
  const rodape = el('footer'); const fechar = el('button', 'botao pequeno'); fechar.type = 'submit'; fechar.dataset.i18n = 'token.fechar'; rodape.append(fechar);
  form.append(topo, ajuda, trocar, novo, campo, copiar, status, rodape); dlg.append(form); document.body.append(dlg);
  window.I18N.aplicar(dlg); botao.setAttribute('aria-label', t('token.botao'));
  window.addEventListener('idioma', () => botao.setAttribute('aria-label', t('token.botao')));

  trocar.onclick = async () => {
    if (!confirm(t('token.confirmar'))) return;
    trocar.disabled = true; status.textContent = '';
    try {
      const r = await api('api/token/trocar', { method: 'POST', body: '{}' });
      window.Estudio.guardarToken(r.token);
      // O link novo usa o endereço em que esta página está (portal ou direto).
      campo.value = `${location.origin}${location.pathname}?t=${r.token}`;
      novo.hidden = campo.hidden = copiar.hidden = false;
    } catch (e) { status.textContent = e.message; }
    trocar.disabled = false;
  };
  copiar.onclick = async () => { try { await navigator.clipboard.writeText(campo.value); } catch (e) { campo.select(); } status.textContent = t('token.copiado'); };
  botao.addEventListener('click', () => { novo.hidden = campo.hidden = copiar.hidden = true; campo.value = ''; status.textContent = ''; dlg.showModal(); });
})();
