// Monitor da máquina no estilo htop (núcleos, memória, swap, disco, carga, processos). Usado pelo Estúdio (ícone no
// topo) e pelo portal (painel "Servidor"). window.Monitor.desenhar(caixa, dados, textos) — só monta o DOM.
(() => {
  const CSS = `
  .mon { font: 12px/1.45 'JetBrains Mono', ui-monospace, monospace; color: #d6dde6; }
  .mon-topo { display: flex; justify-content: space-between; gap: 12px; flex-wrap: wrap; margin-bottom: 10px; color: #8b96a5; }
  .mon-topo b { color: #e6eaf0; font-weight: 600; }
  .mon-grade { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 3px 14px; margin-bottom: 10px; }
  .mon-linha { display: grid; grid-template-columns: 34px 1fr 56px; align-items: center; gap: 6px; }
  .mon-linha .r { color: #7dd3fc; }
  .mon-barra { position: relative; height: 10px; border-radius: 2px; background: rgba(255,255,255,.06); overflow: hidden; display: flex; }
  .mon-barra i { display: block; height: 100%; }
  .mon-barra .verde { background: #3fb950; } .mon-barra .azul { background: #4c8dff; } .mon-barra .vermelho { background: #f85149; } .mon-barra .amarelo { background: #d29922; }
  .mon-barra .alto { background: #f85149; } .mon-barra .medio { background: #d29922; }
  .mon-v { text-align: right; color: #c9d1db; white-space: nowrap; }
  .mon-blocos { display: grid; gap: 4px; margin-bottom: 12px; }
  .mon-blocos .mon-linha { grid-template-columns: 44px 1fr 150px; }
  .mon-tabela { width: 100%; border-collapse: collapse; }
  .mon-tabela th { text-align: left; font-weight: 600; color: #0b0f15; background: #3fb950; padding: 2px 6px; white-space: nowrap; }
  .mon-tabela td { padding: 1px 6px; white-space: nowrap; color: #c9d1db; }
  .mon-tabela td.cmd { white-space: normal; word-break: break-all; color: #e6eaf0; }
  .mon-tabela td.n { text-align: right; }
  .mon-tabela tr:nth-child(even) td { background: rgba(255,255,255,.025); }
  .mon-sub { margin: 8px 0 4px; color: #8b96a5; }
  @media (max-width: 560px) { .mon-tabela .opc { display: none; } }`;
  if (!document.getElementById('monitor-css')) { const s = document.createElement('style'); s.id = 'monitor-css'; s.textContent = CSS; document.head.append(s); }

  const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt !== undefined) e.textContent = txt; return e; };
  const gb = (b) => (b >= 1073741824 ? `${(b / 1073741824).toFixed(1)}G` : `${Math.round(b / 1048576)}M`);
  const dur = (s) => { if (s == null) return ''; const d = Math.floor(s / 86400); const h = Math.floor((s % 86400) / 3600); const m = Math.floor((s % 3600) / 60); return d ? `${d}d ${h}h` : h ? `${h}h ${m}m` : `${m}m`; };
  const barra = (partes) => { const b = el('div', 'mon-barra'); for (const [pct, cor] of partes) { const i = el('i', cor); i.style.width = `${Math.max(0, Math.min(100, pct))}%`; b.append(i); } return b; };
  const corCpu = (p) => (p >= 85 ? 'alto' : p >= 60 ? 'medio' : 'verde');

  function desenhar(caixa, d, t = {}) {
    const raiz = el('div', 'mon');
    const topo = el('div', 'mon-topo');
    const info = (rot, val) => { const s = el('span'); s.append(document.createTextNode(`${rot} `), el('b', '', val)); return s; };
    topo.append(info(t.host || 'Host', d.host), info(t.carga || 'Load', d.carga.join(' ')), ...(d.tarefas ? [info(t.tarefas || 'Tasks', d.tarefas)] : []), info(t.ligado || 'Up', dur(d.ligadoHa)), info('CPU', `${d.nucleos}× ${d.cpu.media}%`));
    raiz.append(topo);
    const grade = el('div', 'mon-grade');
    d.cpu.nucleos.forEach((p, i) => { const l = el('div', 'mon-linha'); l.append(el('span', 'r', String(i)), barra([[p, corCpu(p)]]), el('span', 'mon-v', `${p.toFixed(1)}%`)); grade.append(l); });
    raiz.append(grade);
    const blocos = el('div', 'mon-blocos');
    const m = d.memoria;
    const linha = (rot, partes, val) => { const l = el('div', 'mon-linha'); l.append(el('span', 'r', rot), barra(partes), el('span', 'mon-v', val)); blocos.append(l); };
    linha(t.mem || 'Mem', [[(m.usada / m.total) * 100, 'verde'], [(Math.min(m.cache, m.total - m.usada) / m.total) * 100, 'azul']], `${gb(m.usada)}/${gb(m.total)}`);
    if (m.swap.total) linha(t.swap || 'Swap', [[(m.swap.usada / m.swap.total) * 100, 'vermelho']], `${gb(m.swap.usada)}/${gb(m.swap.total)}`);
    if (d.disco) linha(t.disco || 'Disk', [[(d.disco.usado / d.disco.total) * 100, 'amarelo']], `${gb(d.disco.usado)}/${gb(d.disco.total)}`);
    raiz.append(blocos);
    if (d.processos?.length) {
      raiz.append(el('div', 'mon-sub', t.proc || 'Processes'));
      const tab = el('table', 'mon-tabela');
      const cab = el('tr');
      for (const [h, opc] of [['PID', 1], ['USER', 1], ['CPU%', 0], ['MEM%', 0], ['RES', 0], ['TIME', 1], ['COMMAND', 0]]) cab.append(el('th', opc ? 'opc' : '', h));
      tab.append(cab);
      for (const p of d.processos) {
        const tr = el('tr');
        tr.append(el('td', 'n opc', String(p.pid)), el('td', 'opc', p.usuario || ''), el('td', 'n', p.cpu == null ? '' : p.cpu.toFixed(1)), el('td', 'n', p.mem == null ? '' : p.mem.toFixed(1)), el('td', 'n', gb(p.rss)), el('td', 'n opc', dur(p.tempo)), el('td', 'cmd', p.comando || p.nome));
        tab.append(tr);
      }
      raiz.append(tab);
    }
    caixa.replaceChildren(raiz);
  }
  window.Monitor = { desenhar, gb, dur };
})();
