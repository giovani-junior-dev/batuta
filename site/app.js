// Idioma, barra do topo, menu, copiar comandos e changelog. Sem dependências.
(() => {
  const raiz = document.documentElement;

  // Idioma: cada língua tem a sua URL (/ em inglês, /pt/ em português). O botão leva para a mesma página na outra.
  const base = new URL('.', document.currentScript.src);
  const idioma = raiz.dataset.lang === 'pt' ? 'pt' : 'en';
  document.querySelectorAll('[data-set-lang]').forEach((b) => {
    b.setAttribute('aria-pressed', String(b.dataset.setLang === idioma));
    b.addEventListener('click', () => {
      const l = b.dataset.setLang;
      if (l === idioma) return;
      const pagina = location.pathname.split('/').pop();
      location.href = new URL((l === 'pt' ? 'pt/' : '') + pagina + location.hash, base).href;
    });
  });
  document.dispatchEvent(new CustomEvent('batuta:idioma', { detail: idioma }));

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
    const en = b.querySelector('[lang="en"]'), pt = b.querySelector('[lang="pt"]');
    const trocar = (a, c) => { b.classList.add('trocando'); setTimeout(() => { if (en) en.textContent = a; if (pt) pt.textContent = c; b.classList.remove('trocando'); }, 120); };
    clearTimeout(b._t); b.classList.add('copiado'); trocar('Copied', 'Copiado');
    b._t = setTimeout(() => { b.classList.remove('copiado'); trocar('Copy', 'Copiar'); }, 1600);
  }));

  // Rolagem: notas musicais e símbolos de código saem do lado da barra, na altura dela. Só enfeite (aria-hidden).
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const SIMBOLOS = ['♪', '♫', '♩', '♬', '{ }', '</>', '=>', '( )', ';', '[ ]'];
    let ultimoY = scrollY, ultimoT = 0, vivas = 0;
    addEventListener('scroll', () => {
      const agora = performance.now(), dy = scrollY - ultimoY;
      if (agora - ultimoT < 90 || Math.abs(dy) < 28 || vivas > 14) return;
      ultimoT = agora; ultimoY = scrollY;
      const max = document.documentElement.scrollHeight - innerHeight;
      if (max <= 0) return;
      const n = document.createElement('span');
      n.className = 'nota-rolagem'; n.setAttribute('aria-hidden', 'true');
      const s = SIMBOLOS[Math.floor(Math.random() * SIMBOLOS.length)];
      n.textContent = s; if (s.length > 1) n.classList.add('codigo');
      n.style.top = `${Math.min(innerHeight - 40, Math.max(20, (scrollY / max) * innerHeight))}px`;
      n.style.setProperty('--dx', `${-40 - Math.random() * 70}px`);
      n.style.setProperty('--dy', `${(dy > 0 ? -1 : 1) * (20 + Math.random() * 50)}px`);
      n.style.setProperty('--giro', `${-25 + Math.random() * 50}deg`);
      vivas++; document.body.append(n);
      n.addEventListener('animationend', () => { n.remove(); vivas--; }, { once: true });
    }, { passive: true });
  }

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
  fetch(new URL(idioma === 'pt' ? 'changelog.json' : 'changelog-en.json', base)).then((r) => r.json()).then((versoes) => {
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
  }).catch(() => { caixa.textContent = ''; const p = document.createElement('p'); p.className = 'carregando'; const a = document.createElement('a'); a.href = 'https://github.com/giovani-junior-dev/batuta/blob/main/' + (idioma === 'pt' ? 'CHANGELOG.md' : 'CHANGELOG.en.md'); a.textContent = idioma === 'pt' ? 'CHANGELOG.md' : 'CHANGELOG.en.md'; p.append(a); caixa.append(p); });
})();
