// Mockup animado do Estúdio na home: uma demanda de exemplo (lista de tarefas) do plano até o "seu OK".
// Só ilustração: nada aqui fala com o hub. Pausa fora da tela; com movimento reduzido mostra o fim, parado.
(() => {
  const raiz = document.getElementById('estudio-demo');
  if (!raiz) return;
  const idioma = document.documentElement.dataset.lang === 'pt' ? 'pt' : 'en';
  const reduz = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const palco = raiz.querySelector('.ed-palco');
  const mundo = raiz.querySelector('.ed-mundo');
  const svg = raiz.querySelector('.ed-fios');
  const chip = raiz.querySelector('.ed-chip');
  const vez = raiz.querySelector('.ed-vez');
  const passoEl = raiz.querySelector('.ed-passo');
  const legenda = raiz.querySelector('.ed-texto');
  const cards = Object.fromEntries([...raiz.querySelectorAll('[data-card]')].map((c) => [c.dataset.card, c]));

  // Escala: o mundo tem 960x500; encolhe para caber, com piso para o texto não sumir no celular.
  const escala = () => {
    const k = Math.max(palco.clientWidth / 960, 0.56);
    mundo.style.transform = `scale(${k})`;
    palco.style.height = `${500 * k}px`;
  };
  new ResizeObserver(escala).observe(palco); escala();

  // Fios: centro das bordas dos cards (mesmas coordenadas do CSS).
  const FIOS = {
    'orq-dev1': 'M220 250 C250 250 240 119 270 119', 'orq-dev2': 'M220 250 C250 250 240 381 270 381',
    'dev1-rev': 'M470 119 C500 119 490 250 520 250', 'dev2-rev': 'M470 381 C500 381 490 250 520 250',
    'rev-tes': 'M720 250 C740 250 720 119 740 119', 'tes-doc': 'M840 178 C840 230 840 270 840 322',
    'doc-orq': 'M840 440 L840 474 Q840 484 830 484 L130 484 Q120 484 120 474 L120 309',
  };
  const NS = 'http://www.w3.org/2000/svg';
  const caminhos = {};
  for (const [id, d] of Object.entries(FIOS)) {
    const p = document.createElementNS(NS, 'path'); p.setAttribute('d', d); p.dataset.fio = id; svg.append(p); caminhos[id] = p;
  }
  const SIMBOLOS = ['♪', '♫', '♩', '♬'];
  function nota(fio, { volta = false, cor = '' } = {}) {
    if (reduz) return;
    const p = caminhos[fio], total = p.getTotalLength();
    const t = document.createElementNS(NS, 'text');
    t.textContent = SIMBOLOS[Math.floor(Math.random() * SIMBOLOS.length)];
    t.setAttribute('class', `ed-nota ${cor}`);
    svg.append(t); p.classList.add('ativo'); if (cor) p.classList.add(cor);
    const ini = performance.now(), dur = 1000;
    const anda = (agora) => {
      const f = Math.min(1, (agora - ini) / dur), e = 1 - (1 - f) ** 3;
      const pt = p.getPointAtLength(total * (volta ? 1 - e : e));
      t.setAttribute('x', pt.x - 7); t.setAttribute('y', pt.y + 6);
      t.style.opacity = f > 0.85 ? (1 - f) / 0.15 : 1;
      if (f < 1) requestAnimationFrame(anda); else { t.remove(); p.classList.remove('ativo', 'erro'); }
    };
    requestAnimationFrame(anda);
  }

  const STATUS = { en: { idle: 'idle', work: 'working', done: 'done', gap: 'gap', wait: 'waiting' }, pt: { idle: 'parado', work: 'trabalhando', done: 'concluído', gap: 'gap', wait: 'aguardando' } };
  function estado(id, s) {
    const c = cards[id];
    c.classList.toggle('ativo', s === 'work');
    c.classList.toggle('alerta', s === 'gap');
    c.querySelector('.ed-status').textContent = STATUS[idioma][s];
    c.querySelector('.ed-status').dataset.s = s;
  }
  function linhas(id, novas) {
    const tela = cards[id].querySelector('.ed-tela');
    for (const l of novas) {
      const d = document.createElement('div'); d.textContent = l;
      if (/✗/.test(l)) d.className = 'mal'; else if (/✓/.test(l)) d.className = 'bem';
      tela.append(d);
    }
    while (tela.children.length > 4) tela.firstChild.remove();
  }

  // Roteiro: cada passo dura `ms`; `faz` muda os cards, solta notas e escreve nos terminais.
  const PASSOS = [
    { ms: 2800, chip: ['plan', 'plano'], en: 'Claude writes the SPEC and splits it into one task per dev.', pt: 'O Claude escreve a SPEC e divide em uma tarefa por dev.',
      faz() { estado('orq', 'work'); linhas('orq', ['› /agy-sdlc:plan todo-list', 'SPEC.md: 6 criteria', 'dev-1: api · dev-2: ui']); } },
    { ms: 3200, chip: ['build', 'build'], en: 'Two devs build in parallel, each in its own git worktree, test first.', pt: 'Dois devs constroem em paralelo, cada um no seu worktree, teste primeiro.',
      faz() { estado('orq', 'idle'); nota('orq-dev1'); nota('orq-dev2'); estado('dev1', 'work'); estado('dev2', 'work');
        linhas('dev1', ['test: POST /tasks ✗', 'src/api/tasks.ts', 'test: POST /tasks ✓']); linhas('dev2', ['test: counter ✗', 'src/ui/TaskList.tsx', 'test: counter ✓']); } },
    { ms: 3000, chip: ['review', 'review'], en: 'The reviewer checks the diff against the SPEC and hears a wrong bar.', pt: 'O revisor confere o diff contra a SPEC e ouve um compasso errado.',
      faz() { estado('dev1', 'done'); estado('dev2', 'done'); nota('dev1-rev'); nota('dev2-rev'); estado('rev', 'work');
        linhas('rev', ['diff vs SPEC', 'criteria 1–3 ✓ file:line', 'criterion 4 ✗ "1 tasks"']); } },
    { ms: 3000, chip: ['build · retry 1', 'build · retry 1'], en: 'Only the owner of the gap goes back to work. dev-1 is left alone.', pt: 'Só o dono do erro volta ao trabalho. O dev-1 não é tocado.',
      faz() { estado('rev', 'idle'); nota('dev2-rev', { volta: true, cor: 'erro' }); estado('dev2', 'gap');
        setTimeout(() => { estado('dev2', 'work'); linhas('dev2', ['gap: criterion 4', 'fix: "1 task" / "2 tasks"', 'test: plural ✓']); }, 900); } },
    { ms: 3200, chip: ['e2e', 'e2e'], en: 'Approved. The tester runs every criterion in a real browser.', pt: 'Aprovado. O tester roda cada critério num navegador de verdade.',
      faz() { estado('dev2', 'done'); nota('dev2-rev'); estado('rev', 'done'); linhas('rev', ['re-review ✓ approved']);
        setTimeout(() => { nota('rev-tes'); estado('tes', 'work'); linhas('tes', ['npm run dev · health ok', 'playwright: 6/6 criteria ✓']); }, 700); } },
    { ms: 2800, chip: ['document', 'document'], en: 'Progress, decisions and the timeline are written from evidence.', pt: 'Progresso, decisões e cronograma são escritos a partir da evidência.',
      faz() { estado('tes', 'done'); nota('tes-doc'); estado('doc', 'work'); linhas('doc', ['docs/progress.md', 'docs/decisions.md (ADR)', 'docs/cronograma.md']); } },
    { ms: 4200, chip: ['awaiting approval', 'aguardando aprovação'], fim: true, en: 'Claude reads the diff and runs verify. Push and merge wait for your OK.', pt: 'O Claude lê o diff e roda o verify. Push e merge esperam o seu OK.',
      faz() { estado('doc', 'done'); nota('doc-orq'); estado('orq', 'wait'); linhas('orq', ['verify ✓ · diff read', 'extra case ✓', 'ready for your OK']); } },
  ];

  function zera() {
    for (const id of Object.keys(cards)) { estado(id, 'idle'); cards[id].querySelector('.ed-tela').textContent = ''; }
    vez.hidden = true; chip.classList.remove('espera');
  }
  function mostra(i) {
    const p = PASSOS[i];
    chip.textContent = p.chip[idioma === 'pt' ? 1 : 0];
    chip.classList.toggle('espera', !!p.fim); vez.hidden = !p.fim;
    passoEl.textContent = `${i + 1}/${PASSOS.length}`;
    legenda.textContent = p[idioma];
    p.faz();
  }

  if (reduz) { zera(); PASSOS.forEach((_, i) => mostra(i)); return; }

  let i = -1, timer = 0, visivel = false;
  const proximo = () => {
    i = (i + 1) % PASSOS.length;
    if (i === 0) zera();
    mostra(i);
    timer = setTimeout(() => { if (visivel) proximo(); else timer = 0; }, PASSOS[i].ms);
  };
  new IntersectionObserver(([e]) => {
    visivel = e.isIntersecting;
    if (visivel && !timer) proximo();
  }, { threshold: 0.35 }).observe(raiz);
})();
