/* Vigia no portal: selo em cada card, painel com os últimos registros e os avisos neste aparelho (Web Push).
   Motivo e nome de aparelho são dado: só textContent. */
(() => {
  'use strict';
  const P = window.Portal;
  const { api, el, $, toast } = P;
  const TEXTOS = {
    pt: {
      botao: 'Vigia', 'selo.em-dia': 'vigia: em dia', 'selo.agindo': 'vigia: agindo', 'selo.avisou': 'vigia: avisou', deixar: 'Deixar parado', fechar: 'Fechar',
      registros: 'Últimos registros', vazio: 'Nada registrado ainda.', achado: 'achado', acao: 'ação', aviso: 'aviso', erro: 'erro',
      avisos: 'Avisos fora do Estúdio', explica: 'O vigia manda uma notificação quando algo espera você ou quando não conseguiu destravar sozinho, mesmo com tudo fechado.',
      semCanal: 'Nenhum aparelho recebe avisos. Ative pelo menos um.', ativar: 'Ativar avisos neste aparelho', ativos: 'Avisos ativos neste aparelho', testar: 'Testar aviso', remover: 'Remover',
      webhookSim: 'Webhook: configurado', webhookNao: 'Webhook: não configurado', semSuporte: 'Este navegador não recebe avisos. No iPhone, adicione o portal à Tela de Início e abra por lá.',
      negado: 'A permissão de notificações está bloqueada neste navegador.', ok: 'Avisos ativados neste aparelho.', testeOk: 'Aviso de teste enviado.', testeFalhou: 'O aviso de teste não foi entregue.', removido: 'Aparelho removido.', aparelhos: 'Aparelhos',
      tokenExplica: 'Cole o link do portal ou só o token. Ele fica guardado neste aparelho.', token: 'Token do portal', entrar: 'Entrar', tokenRuim: 'Token inválido: são 48 caracteres, ou o link inteiro com ?t=.',
    },
    en: {
      botao: 'Watch', 'selo.em-dia': 'watch: all good', 'selo.agindo': 'watch: acting', 'selo.avisou': 'watch: alerted', deixar: 'Leave it stopped', fechar: 'Close',
      registros: 'Latest records', vazio: 'Nothing recorded yet.', achado: 'finding', acao: 'action', aviso: 'alert', erro: 'error',
      avisos: 'Alerts outside the Studio', explica: 'The watch sends a notification when something waits for you or when it could not unblock on its own, even with everything closed.',
      semCanal: 'No device receives alerts. Turn on at least one.', ativar: 'Turn on alerts on this device', ativos: 'Alerts are on for this device', testar: 'Test alert', remover: 'Remove',
      webhookSim: 'Webhook: configured', webhookNao: 'Webhook: not configured', semSuporte: 'This browser cannot receive alerts. On iPhone, add the portal to the Home Screen and open it from there.',
      negado: 'Notifications are blocked in this browser.', ok: 'Alerts are on for this device.', testeOk: 'Test alert sent.', testeFalhou: 'The test alert was not delivered.', removido: 'Device removed.', aparelhos: 'Devices',
      tokenExplica: 'Paste the portal link or just the token. It is kept on this device.', token: 'Portal token', entrar: 'Sign in', tokenRuim: 'Invalid token: it has 48 characters, or paste the whole link with ?t=.',
    },
    es: {
      botao: 'Vigía', 'selo.em-dia': 'vigía: al día', 'selo.agindo': 'vigía: actuando', 'selo.avisou': 'vigía: avisó', deixar: 'Dejarlo detenido', fechar: 'Cerrar',
      registros: 'Últimos registros', vazio: 'Aún no hay registros.', achado: 'hallazgo', acao: 'acción', aviso: 'aviso', erro: 'error',
      avisos: 'Avisos fuera del Estudio', explica: 'El vigía manda una notificación cuando algo te espera o cuando no pudo destrabarlo solo, incluso con todo cerrado.',
      semCanal: 'Ningún dispositivo recibe avisos. Activa al menos uno.', ativar: 'Activar avisos en este dispositivo', ativos: 'Avisos activos en este dispositivo', testar: 'Probar aviso', remover: 'Quitar',
      webhookSim: 'Webhook: configurado', webhookNao: 'Webhook: no configurado', semSuporte: 'Este navegador no recibe avisos. En iPhone, añade el portal a la pantalla de inicio y ábrelo desde ahí.',
      negado: 'Las notificaciones están bloqueadas en este navegador.', ok: 'Avisos activados en este dispositivo.', testeOk: 'Aviso de prueba enviado.', testeFalhou: 'El aviso de prueba no se entregó.', removido: 'Dispositivo quitado.', aparelhos: 'Dispositivos',
      tokenExplica: 'Pega el enlace del portal o solo el token. Queda guardado en este dispositivo.', token: 'Token del portal', entrar: 'Entrar', tokenRuim: 'Token inválido: son 48 caracteres, o el enlace entero con ?t=.',
    },
  };
  // Idioma: o escolhido no Estúdio (mesma origem); sem escolha, o do navegador (pt, en ou es); senão inglês.
  let idioma = 'en'; let salvo = null;
  try { salvo = JSON.parse(localStorage.getItem('estudio-idioma')); } catch (e) { /* sem escolha */ } { const n = String(navigator.language || '').slice(0, 2).toLowerCase(); idioma = TEXTOS[salvo] ? salvo : TEXTOS[n] ? n : 'en'; }
  const t = (k) => TEXTOS[idioma][k] || TEXTOS.pt[k] || k;

  let estado = { projetos: {}, registros: [] };
  let dlg = null; // janela do painel, montada na primeira vez

  // ---------- selo do card ----------
  P.cards.push(({ topo, acoes, projeto, executar }) => {
    const s = estado.projetos[projeto.nome];
    if (!s) return;
    const b = el('button', `pilula vigia-selo ${s.selo}`, t(`selo.${s.selo}`));
    b.type = 'button'; if (s.motivo) b.title = s.motivo;
    b.onclick = abrir;
    topo.insertBefore(b, topo.querySelector('.menu-ancora'));
    if (projeto.vivo) return;
    const d = P.botao('', null, t('deixar'));
    d.onclick = () => executar(projeto.nome, 'parar');
    acoes.append(d);
  });

  // ---------- entrada sem token ----------
  // O app da Tela de Início (iPhone) não divide o armazenamento com o navegador e não tem barra de endereço: cola aqui.
  let form = null;
  P.semToken = (lista, erro) => {
    if (form && lista.filhoToken === form) return; // já na tela: não apaga o que está sendo colado
    form = el('form', 'vazio vigia-token');
    const rotulo = el('label', 'campo', t('token'));
    const campo = el('input', 'texto'); campo.type = 'password'; campo.autocomplete = 'off'; campo.placeholder = '…';
    rotulo.append(campo);
    const aviso = el('div', 'aviso', erro || ''); aviso.setAttribute('role', 'status');
    const b = P.botao('primario', null, t('entrar')); b.type = 'submit';
    form.append(el('p', '', t('tokenExplica')), rotulo, aviso, b);
    form.onsubmit = (e) => {
      e.preventDefault();
      const m = /^(?:\S*[?&]t=)?([0-9a-f]{48})$/.exec(campo.value.trim());
      if (!m) { aviso.textContent = t('tokenRuim'); return; }
      try { localStorage.setItem('portal-token', m[1]); } catch (x) { aviso.textContent = x.message; return; }
      location.reload();
    };
    lista.replaceChildren(form); lista.filhoToken = form;
  };

  // ---------- painel ----------
  function montar() {
    dlg = el('dialog', 'vigia-dlg');
    const topo = el('div', 'dlg-topo');
    const x = P.botao('icone fantasma', 'i-x'); x.setAttribute('aria-label', t('fechar')); x.onclick = () => dlg.close();
    topo.append(el('h3', '', t('botao')), x);
    const corpo = el('div', 'dlg-corpo');
    corpo.append(el('section', 'vigia-avisos'), el('section', 'vigia-registros'));
    dlg.append(topo, corpo);
    document.body.append(dlg);
  }

  function desenharRegistros() {
    const caixa = dlg.querySelector('.vigia-registros');
    const lista = el('ul', 'vigia-lista');
    for (const r of estado.registros) {
      const li = el('li');
      li.append(el('span', 'mono mut', new Date(r.t).toLocaleString(idioma === 'en' ? 'en-US' : idioma === 'es' ? 'es-ES' : 'pt-BR')), el('b', '', [r.projeto, r.codigo, t(r.tipo)].filter(Boolean).join(' · ')), el('span', '', [r.motivo, r.resultado].filter(Boolean).join(' → ')));
      lista.append(li);
    }
    caixa.replaceChildren(el('h4', '', t('registros')), estado.registros.length ? lista : el('p', 'mut', t('vazio')));
  }

  const suporta = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  const inscricaoAtual = async () => { const r = await navigator.serviceWorker.getRegistration('/'); return r ? r.pushManager.getSubscription() : null; };
  const lembrado = () => { try { return localStorage.getItem('portal-aparelho') || ''; } catch (e) { return ''; } };
  const lembrar = (id) => { try { if (id) localStorage.setItem('portal-aparelho', id); else localStorage.removeItem('portal-aparelho'); } catch (e) { /* ok */ } };
  const bytes = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
  const mesmaChave = (sub, chave) => { const k = sub.options && sub.options.applicationServerKey; return !k || btoa(String.fromCharCode(...new Uint8Array(k))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '') === chave; };
  const nomeAparelho = () => {
    const u = navigator.userAgent;
    const nav = /Edg\//.test(u) ? 'Edge' : /Firefox\//.test(u) ? 'Firefox' : /Chrome\//.test(u) ? 'Chrome' : /Safari\//.test(u) ? 'Safari' : '?';
    return `${nav} · ${/Android/.test(u) ? 'Android' : /iPhone|iPad/.test(u) ? 'iOS' : /Windows/.test(u) ? 'Windows' : /Mac/.test(u) ? 'macOS' : 'Linux'}`;
  };

  async function ativar(chave) {
    if (await Notification.requestPermission() !== 'granted') throw new Error(t('negado'));
    await navigator.serviceWorker.register('/sw.js', { scope: '/' });
    const reg = await navigator.serviceWorker.ready;
    let sub = await reg.pushManager.getSubscription();
    if (sub && !mesmaChave(sub, chave)) { await sub.unsubscribe(); sub = null; } // chave do servidor trocada
    sub = sub || await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(chave) });
    const r = await api('api/avisos/inscrever', { method: 'POST', body: JSON.stringify({ nome: nomeAparelho(), idioma, inscricao: sub.toJSON() }) });
    lembrar(r.aparelho.id);
  }

  async function desenharAvisos() {
    const caixa = dlg.querySelector('.vigia-avisos');
    let a;
    try { a = await api('api/avisos'); } catch (e) { caixa.replaceChildren(el('p', 'alerta perigo', e.message)); return; }
    const webhook = a.canais.some((c) => c.tipo === 'webhook' && c.configurado);
    const aqui = a.aparelhos.some((x) => x.id === lembrado());
    const agir = (b, fn) => { b.onclick = async () => { b.disabled = true; try { await fn(); } catch (e) { toast(e.message); } b.disabled = false; desenharAvisos(); }; };
    const filhos = [el('h4', '', t('avisos')), el('p', 'mut', t('explica'))];
    if (!a.aparelhos.length && !webhook) filhos.push(el('p', 'alerta', t('semCanal')));
    const acoes = el('div', 'acoes');
    if (!suporta()) filhos.push(el('p', 'mut', t('semSuporte')));
    else {
      const b = P.botao(aqui ? '' : 'primario', null, t(aqui ? 'ativos' : 'ativar'));
      agir(b, async () => { await ativar(a.chave); toast(t('ok')); });
      acoes.append(b);
    }
    const testar = P.botao('', null, t('testar'));
    testar.disabled = !a.aparelhos.length && !webhook;
    agir(testar, async () => { const r = await api('api/avisos/testar', { method: 'POST', body: '{}' }); toast(t(r.ok ? 'testeOk' : 'testeFalhou')); });
    acoes.append(testar, el('span', 'mut', t(webhook ? 'webhookSim' : 'webhookNao')));
    filhos.push(acoes);
    if (a.aparelhos.length) {
      const lista = el('ul', 'vigia-lista');
      for (const x of a.aparelhos) {
        const li = el('li', 'vigia-aparelho');
        const b = P.botao('pequeno', null, t('remover'));
        agir(b, async () => {
          await api('api/avisos/remover', { method: 'POST', body: JSON.stringify({ id: x.id }) });
          if (x.id === lembrado()) { lembrar(''); const s = suporta() ? await inscricaoAtual() : null; if (s) await s.unsubscribe(); }
          toast(t('removido'));
        });
        li.append(el('span', '', x.nome), el('span', 'mut mono', new Date(x.criado).toLocaleDateString()), b);
        lista.append(li);
      }
      filhos.push(el('h4', '', t('aparelhos')), lista);
    }
    caixa.replaceChildren(...filhos);
  }

  function abrir() {
    if (!dlg) montar();
    desenharRegistros(); desenharAvisos();
    if (!dlg.open) dlg.showModal();
  }
  const botao = P.botao('fantasma', 'i-pulso'); botao.append(el('span', 'rot', t('botao')));
  botao.id = 'btn-vigia'; botao.onclick = abrir;
  $('#btn-ajuda').before(botao);

  async function atualizar() {
    let novo;
    try { novo = await api(`api/vigia?idioma=${idioma}`); } catch (e) { return; } // portal reiniciando: tenta na próxima
    if (JSON.stringify(novo) === JSON.stringify(estado)) return;
    estado = novo;
    if (P.projetos().length) P.render();
    if (dlg && dlg.open) desenharRegistros();
  }
  P.carregar(); // sem token, troca a mensagem pelo campo já na abertura
  atualizar();
  setInterval(atualizar, 10000);

  // Toque no aviso: /?abrir=<projeto>. O link do Estúdio (com o token dele) vem da lista, que já exige o token do portal.
  const pedido = new URLSearchParams(location.search).get('abrir');
  if (pedido) {
    history.replaceState(null, '', location.pathname);
    api('api/projetos').then((r) => { const p = r.projetos.find((x) => x.nome === pedido); if (p && p.abrir) location.href = p.abrir; }).catch(() => {});
  }
})();
