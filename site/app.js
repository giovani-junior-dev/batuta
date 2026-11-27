// Idioma, barra do topo, menu, copiar comandos e changelog. Sem dependências.
(() => {
  const raiz = document.documentElement;
  const guardar = (k, v) => { try { localStorage.setItem(k, v); } catch {} };
  const ler = (k) => { try { return localStorage.getItem(k); } catch { return null; } };

  // Idioma: inglês por padrão; a escolha feita no botão fica salva.
  const definirIdioma = (l, salvar) => {
    raiz.dataset.lang = l; raiz.lang = l === 'pt' ? 'pt-BR' : 'en';
    document.title = raiz.dataset[l === 'pt' ? 'titlePt' : 'titleEn'] || document.title;
    document.querySelectorAll('[data-set-lang]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.setLang === l)));
    if (salvar) guardar('batuta-idioma', l);
    document.dispatchEvent(new CustomEvent('batuta:idioma', { detail: l }));
  };
  document.querySelectorAll('[data-set-lang]').forEach((b) => b.addEventListener('click', () => definirIdioma(b.dataset.setLang, true)));
  definirIdioma(ler('batuta-idioma') === 'pt' ? 'pt' : 'en', false);

  // Barra do topo: transparente sobre a cortina, sólida depois de rolar.
  const nav = document.getElementById('nav');
  const hero = document.getElementById('hero');
  const rolar = () => nav.classList.toggle('solida', scrollY > (hero ? hero.offsetHeight - 70 : 24));
  addEventListener('scroll', rolar, { passive: true }); rolar();

  // Menu das telas pequenas.
  const abre = document.getElementById('abre-menu');
  const menu = (aberto) => { nav.classList.toggle('menu-aberto', aberto); abre.setAttribute('aria-expanded', String(aberto)); };
  abre.addEventListener('click', () => menu(!nav.classList.contains('menu-aberto')));
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') menu(false); });
  document.addEventListener('click', (e) => { if (!nav.contains(e.target)) menu(false); });

  // Copiar comandos.
  document.querySelectorAll('[data-copiar]').forEach((b) => b.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(b.parentElement.querySelector('code').textContent); } catch { return; }
    const [en, pt] = b.querySelectorAll('span');
    const trocar = (a, c) => { b.classList.add('trocando'); setTimeout(() => { en.textContent = a; pt.textContent = c; b.classList.remove('trocando'); }, 120); };
    clearTimeout(b._t); b.classList.add('copiado'); trocar('Copied', 'Copiado');
    b._t = setTimeout(() => { b.classList.remove('copiado'); trocar('Copy', 'Copiar'); }, 1600);
  }));

  // Changelog: markdown mínimo (negrito, código, links, sublistas), sempre por nós de texto, nunca innerHTML do texto cru.
  const caixa = document.getElementById('versoes');
  if (!caixa) return;
  function inline(txt, pai) {
    const re = /(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\([^)]+\))/g;
    let fim = 0;
    for (const m of txt.matchAll(re)) {
      pai.append(txt.slice(fim, m.index));
      const t = m[0];
      if (t.startsWith('**')) { const b = document.createElement('strong'); b.textContent = t.slice(2, -2); pai.append(b); }
      else if (t.startsWith('`')) { const c = document.createElement('code'); c.textContent = t.slice(1, -1); pai.append(c); }
      else { const [, rot, url] = t.match(/\[([^\]]+)\]\(([^)]+)\)/); const a = document.createElement('a'); a.textContent = rot; if (/^https:\/\//.test(url)) a.href = url; pai.append(a); }
      fim = m.index + t.length;
    }
    pai.append(txt.slice(fim));
  }
  function item(md) {
    const li = document.createElement('li');
    const [primeira, ...resto] = md.split('\n');
    inline(primeira, li);
    const subs = resto.filter((l) => /^\s*- /.test(l));
    if (subs.length) { const ul = document.createElement('ul'); subs.forEach((s) => { const l2 = document.createElement('li'); inline(s.replace(/^\s*- /, ''), l2); ul.append(l2); }); li.append(ul); }
    return li;
  }
  const mais = document.getElementById('mais-versoes');
  fetch('changelog.json').then((r) => r.json()).then((versoes) => {
    caixa.textContent = '';
    versoes.forEach((v, n) => {
      const art = document.createElement('article'); art.className = 'versao'; art.id = `v${v.versao}`;
      if (n >= 6) art.hidden = true;
      const cab = document.createElement('div'); cab.className = 'versao-num'; cab.textContent = v.versao;
      const t = document.createElement('time'); t.dateTime = v.data; t.textContent = v.data; cab.append(t);
      const corpo = document.createElement('div');
      if (v.intro) { const p = document.createElement('p'); p.className = 'versao-intro'; inline(v.intro, p); corpo.append(p); }
      v.secoes.forEach((s) => { const h = document.createElement('h4'); h.textContent = s.titulo; const ul = document.createElement('ul'); s.itens.forEach((i) => ul.append(item(i))); corpo.append(h, ul); });
      art.append(cab, corpo); caixa.append(art);
    });
    if (versoes.length > 6) { mais.hidden = false; mais.addEventListener('click', () => { caixa.querySelectorAll('.versao[hidden]').forEach((a) => { a.hidden = false; }); mais.hidden = true; }); }
  }).catch(() => { caixa.textContent = ''; const p = document.createElement('p'); p.className = 'carregando'; const a = document.createElement('a'); a.href = 'https://github.com/giovani-junior-dev/batuta/blob/main/CHANGELOG.md'; a.textContent = 'CHANGELOG.md'; p.append(a); caixa.append(p); });
})();
