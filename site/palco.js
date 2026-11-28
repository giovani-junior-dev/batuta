// O palco da home: cortina, som e o ensaio de uma demanda. Sem dependências.
(() => {
  const hero = document.getElementById('hero');
  const raiz = document.documentElement;
  const reduz = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let timers = [], audio = null, saida = null, somLigado = true, atual = null, foco = null;
  const later = (fn, ms) => timers.push(setTimeout(fn, ms));

  // ---------- som: sintetizado, só começa depois do clique de entrada ----------
  function ligarAudio() {
    if (audio) return;
    audio = new (window.AudioContext || window.webkitAudioContext)();
    saida = audio.createGain(); saida.gain.value = 0.9;
    // Sala: um eco curto realimentado dá o ar de teatro sem carregar arquivo.
    const eco = audio.createDelay(); eco.delayTime.value = 0.19;
    const volta = audio.createGain(); volta.gain.value = 0.32;
    const filtro = audio.createBiquadFilter(); filtro.type = 'lowpass'; filtro.frequency.value = 2200;
    saida.connect(audio.destination); saida.connect(eco); eco.connect(filtro); filtro.connect(volta); volta.connect(eco); volta.connect(audio.destination);
  }
  function nota(freq, quando = 0, dur = 1.2, vol = 0.06, tipo = 'triangle') {
    if (!somLigado || !audio) return;
    const t = audio.currentTime + quando;
    [0, 4].forEach((cents, i) => {
      const o = audio.createOscillator(), g = audio.createGain();
      o.type = i ? 'sine' : tipo; o.frequency.value = freq; o.detune.value = cents;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.03); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g).connect(saida); o.start(t); o.stop(t + dur + 0.05);
    });
  }
  // Afinação: o lá sustentado enquanto a cortina abre.
  function afinar() {
    [220, 440, 440.9, 659.3].forEach((f, i) => {
      const t = audio.currentTime + i * 0.12;
      const o = audio.createOscillator(), g = audio.createGain(), lp = audio.createBiquadFilter();
      o.type = 'sawtooth'; o.frequency.value = f; lp.type = 'lowpass'; lp.frequency.value = 1100;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.022, t + 0.5); g.gain.linearRampToValueAtTime(0.0001, t + 2.1);
      o.connect(lp).connect(g).connect(saida); o.start(t); o.stop(t + 2.2);
    });
  }
  const ESCALA = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25];

  // ---------- ensaio ----------
  const ALVO = { podio: [1000, 600], dev1: [372, 670], dev2: [1628, 670], revisor: [530, 497], tester: [1000, 497], doc: [1470, 497] };
  const porChave = (sel) => Object.fromEntries([...document.querySelectorAll(sel)].map((e) => [e.dataset.k, e]));
  const luz = porChave('.luz'), placa = porChave('.placa');
  const erro = document.querySelector('.erro');
  const batuta = document.querySelector('.batuta');
  const legenda = document.querySelector('.legenda'), quem = legenda.querySelector('.quem'), oque = legenda.querySelector('.oque');
  const REGE = ['conductor', 'regente'];
  const PASSOS = [
    { aim: 'podio', lit: ['podio'], who: REGE, msg: ['SPEC approved: 2 devs, 4 acceptance criteria', 'SPEC aprovada: 2 devs, 4 critérios de aceite'], n: [0] },
    { aim: 'dev1', lit: ['dev1'], who: 'dev-1', msg: ['comes in on its own worktree, test first', 'entra no próprio worktree, teste primeiro'], n: [2] },
    { aim: 'dev2', lit: ['dev1', 'dev2'], who: 'dev-2', msg: ['plays in parallel, without seeing dev-1', 'toca em paralelo, sem ver o dev-1'], n: [4] },
    { aim: 'revisor', lit: ['revisor'], done: ['dev1', 'dev2'], who: 'reviewer', msg: ['checks the diff against the SPEC, with file and line', 'confere o diff contra a SPEC, com arquivo e linha'], n: [1] },
    { aim: 'dev2', erro: true, lit: ['revisor', 'dev2'], who: 'reviewer', msg: ['wrong bar from dev-2: the plural counter (app.js:10)', 'compasso errado no dev-2: contador no plural (app.js:10)'], ruim: true, t: 2400 },
    { aim: 'dev2', limpa: true, lit: ['dev2'], who: 'dev-2', msg: ['plays only its own part again', 'toca de novo só a própria parte'], n: [4] },
    { aim: 'revisor', lit: ['revisor'], done: ['dev2'], who: 'reviewer', msg: ['approved: 4 of 4 items with evidence', 'aprovado: 4 de 4 itens com evidência'], n: [1, 3] },
    { aim: 'tester', lit: ['tester'], done: ['revisor'], who: 'tester', msg: ['starts the app and runs every criterion in the browser', 'sobe o app e executa cada critério no navegador'], n: [3] },
    { aim: 'doc', lit: ['doc'], done: ['tester'], who: 'document', msg: ['progress, decisions and timeline written', 'progresso, decisões e cronograma escritos'], n: [5] },
    { aim: 'podio', final: true, who: REGE, msg: ['Fine. Waiting for your OK to push.', 'Fine. Esperando o seu OK para o push.'], acorde: true },
  ];
  const escrever = (p) => {
    const i = raiz.dataset.lang === 'pt' ? 1 : 0;
    quem.textContent = Array.isArray(p.who) ? p.who[i] : p.who; oque.textContent = p.msg[i]; legenda.classList.toggle('ruim', !!p.ruim);
  };
  const cena = document.querySelector('.cena');
  // Em tela estreita a foto é mais larga que a tela: a câmera acompanha a seção que está tocando.
  function enquadrar(k) {
    const sobra = (cena.offsetWidth - hero.offsetWidth) / 2;
    const pan = sobra > 1 && k ? Math.max(-sobra, Math.min(sobra, (0.5 - ALVO[k][0] / 2000) * cena.offsetWidth)) : 0;
    cena.style.setProperty('--pan', `${pan}px`);
  }
  function apontar(k) { const [x, y] = ALVO[k]; batuta.style.transform = `rotate(${Math.atan2(y - 742, x - 1005) * 180 / Math.PI}deg)`; }
  function dizer(p) {
    atual = p;
    if (reduz) return escrever(p);
    legenda.classList.add('troca'); later(() => { escrever(p); legenda.classList.remove('troca'); }, 180);
  }
  function aplicar(p) {
    apontar(p.aim); hero.dataset.aim = p.aim; enquadrar(p.final ? null : p.aim); foco = p.final ? null : p.aim;
    Object.keys(luz).forEach((k) => { luz[k].classList.remove('tocando'); if (placa[k]) placa[k].classList.remove('tocando'); });
    (p.lit || []).forEach((k) => { luz[k].classList.add('tocando'); if (placa[k]) placa[k].classList.add('tocando'); });
    (p.done || []).forEach((k) => luz[k].classList.add('feito'));
    if (p.erro) { erro.classList.add('on'); placa.dev2.classList.add('errado'); nota(311.13, 0, .8, .05, 'sawtooth'); nota(329.63, 0, .8, .045, 'sawtooth'); }
    if (p.limpa) { erro.classList.remove('on'); placa.dev2.classList.remove('errado'); }
    // Desfecho: depois do acorde final a luz baixa e o título entra no centro do palco.
    if (p.final) { hero.classList.add('final'); if (reduz) hero.classList.add('desfecho'); else later(() => hero.classList.add('desfecho'), 2000); }
    (p.n || []).forEach((i, j) => nota(ESCALA[i], j * 0.07));
    if (p.acorde) [0, 2, 3, 5].forEach((i, j) => nota(ESCALA[i], j * 0.06, 2.6, .05));
    dizer(p);
  }
  function ensaiar() {
    timers.forEach(clearTimeout); timers = [];
    hero.classList.remove('final', 'desfecho'); erro.classList.remove('on'); placa.dev2.classList.remove('errado'); legenda.classList.remove('troca');
    Object.values(luz).forEach((e) => e.classList.remove('tocando', 'feito'));
    if (reduz) { PASSOS.forEach(aplicar); return; }
    let i = 0;
    const passo = () => { const p = PASSOS[i]; aplicar(p); i++; if (i < PASSOS.length) later(passo, p.t || 1600); };
    passo();
  }
  addEventListener('resize', () => enquadrar(foco));
  document.addEventListener('batuta:idioma', () => { if (atual) escrever(atual); });

  // ---------- entrada ----------
  const botaoSom = document.querySelector('.som');
  const marcarSom = () => botaoSom.setAttribute('aria-pressed', String(somLigado));
  function entrar(comSom) {
    if (hero.classList.contains('aberto')) return;
    // O som é o padrão: só fica mudo se a pessoa entrou sem som ou desligou no botão do topo.
    if (!comSom) somLigado = false;
    if (somLigado) { try { ligarAudio(); audio.resume(); afinar(); } catch { somLigado = false; } }
    if (saida) saida.gain.value = somLigado ? 0.9 : 0;
    marcarSom();
    hero.classList.add('aberto');
    document.getElementById('porta').inert = true;
    document.getElementById('texto').inert = false;
    later(ensaiar, reduz ? 300 : 2300);
  }
  marcarSom();
  document.getElementById('entrar').addEventListener('click', () => entrar(true));
  document.getElementById('entrar-mudo').addEventListener('click', () => entrar(false));
  botaoSom.addEventListener('click', () => {
    try { ligarAudio(); } catch { return; }
    somLigado = !somLigado; saida.gain.value = somLigado ? 0.9 : 0; marcarSom();
    if (somLigado) nota(ESCALA[0], 0, .8);
  });
  document.addEventListener('keydown', (e) => { if ((e.key === 'r' || e.key === 'R') && !e.ctrlKey && !e.metaKey && hero.classList.contains('aberto')) ensaiar(); });
  // O áudio para quando a aba some, para não tocar em segundo plano.
  document.addEventListener('visibilitychange', () => { if (audio) (document.hidden ? audio.suspend() : audio.resume()); });
})();
