// Telas 2D do escritório (pintadas em canvas e usadas como textura): monitor de cada mesa com o log real do agente,
// quadro da trilha de etapas, quadro da fila na recepção e placa dos freios. Puro: recebe o contexto 2D e os dados já
// traduzidos pela cena (cena.js). Texto de agente nunca chega aqui cru: a tela vem da ação segura do servidor.

export const FONTE = '"IBM Plex Sans", system-ui, "Segoe UI", sans-serif';
const MONO = '"IBM Plex Mono", ui-monospace, Consolas, monospace';
export const MONITOR = { larg: 384, alt: 240, y0: 60, passo: 38, linhas: 5 }; // onde fica cada linha do log e quantas cabem

/** Corta o texto para caber em `max` px, com reticências. */
function caber(ctx, texto, max) {
  const s = String(texto ?? ''); const larg = (x) => ctx.measureText?.(x)?.width ?? 0;
  if (larg(s) <= max) return s;
  let a = 0; let b = s.length;
  while (a < b) { const m = (a + b + 1) >> 1; if (larg(`${s.slice(0, m)}…`) <= max) a = m; else b = m - 1; }
  return `${s.slice(0, a)}…`;
}
function redondo(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }

const COR_STATUS = { trabalhando: '#3fb950', pensando: '#7fb0ff', esperando_voce: '#e0b252', bloqueado: '#f85149', falhou: '#f85149', entregou: '#3fb950', aguardando_revisao: '#5fb4b0', ocioso: '#8b96a5' };
// Marca e cor de cada linha do log.
const LINHA = {
  editar: ['✎', '#cfd7e3'], rodar: ['$', '#a5d6ff'], ler: ['▸', '#cfd7e3'], buscar: ['⌕', '#cfd7e3'], web: ['⇱', '#cfd7e3'], ferramenta: ['•', '#cfd7e3'],
  negado: ['⊘', '#e0b252'], cutucada: ['⟳', '#e0b252'], relancado: ['⟳', '#e0b252'], erro: ['✗', '#f85149'], fim: ['✓', '#3fb950'],
};

/** Assinatura do que o monitor mostra: só repinta quando ela muda. */
export const assinaturaMonitor = (m) => JSON.stringify([m?.nome, m?.status, m?.ativo, m?.tela, m?.vazio]);

/**
 * Monitor da mesa: barra com o nome do agente e o status, e as últimas linhas do log (hora, marca, ação).
 * @param {{ nome: string, status: string, ativo: boolean, tela: {h: string, tipo: string, texto: string, falhou?: boolean}[], vazio: string }} m
 */
export function pintarMonitor(ctx, m, { larg: w, alt: h } = MONITOR) {
  ctx.fillStyle = '#0d1117'; ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#161b22'; ctx.fillRect(0, 0, w, 34);
  ctx.fillStyle = COR_STATUS[m.status] || COR_STATUS.ocioso; ctx.beginPath(); ctx.arc(18, 17, 7, 0, Math.PI * 2); ctx.fill();
  ctx.font = `600 18px ${FONTE}`; ctx.textBaseline = 'middle'; ctx.textAlign = 'left'; ctx.fillStyle = '#e6eaf0';
  ctx.fillText(caber(ctx, m.nome, w - 44), 34, 18);
  const linhas = (m.tela || []).slice(-MONITOR.linhas); // a hora fica no cartão; aqui, letra grande para ler de perto
  const { y0, passo } = MONITOR;
  ctx.font = `19px ${MONO}`;
  if (!linhas.length) { ctx.fillStyle = '#5c6673'; ctx.fillText(caber(ctx, m.vazio || '', w - 24), 12, y0); }
  linhas.forEach((l, i) => {
    const y = y0 + i * passo; const [marca, cor] = LINHA[l.tipo] || LINHA.ferramenta;
    const ultima = i === linhas.length - 1;
    ctx.fillStyle = l.falhou ? '#f85149' : cor; ctx.fillText(l.falhou ? '✗' : marca, 12, y);
    ctx.fillStyle = l.falhou ? '#ffb3ad' : ultima && m.ativo ? '#ffffff' : cor;
    ctx.fillText(caber(ctx, l.texto, w - 50), 38, y);
  });
  // Cursor do terminal na linha seguinte, só com o agente ativo.
  // Parado: a tela escurece, mas o último log continua legível. (O cursor de quem trabalha é uma peça 3D que pisca.)
  if (!m.ativo) { ctx.fillStyle = 'rgba(13,17,23,.45)'; ctx.fillRect(0, 34, w, h - 34); }
}

const COR_ETAPA = { feito: '#3fb950', atual: '#7fb0ff', falhou: '#f85149', proximo: '#5c6673' };
/**
 * Quadro da trilha: uma coluna por etapa da demanda (feito, atual, próxima), com as tentativas e as que falharam.
 * @param {{ titulo: string, etapas: {nome: string, estado: string, tentativas: number, falhas: number}[], rotulos: object }} q
 */
export function pintarTrilha(ctx, q, w = 1024, h = 256) {
  ctx.fillStyle = '#10151c'; ctx.fillRect(0, 0, w, h);
  ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
  ctx.fillStyle = '#e6eaf0'; ctx.font = `600 30px ${FONTE}`; ctx.fillText(caber(ctx, q.titulo || '', w - 60), 30, 34);
  const etapas = q.etapas || [];
  if (!etapas.length) return;
  const passo = (w - 60) / etapas.length; const y = 150;
  ctx.strokeStyle = '#2b3440'; ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(30 + passo / 2, y); ctx.lineTo(30 + passo * (etapas.length - 0.5), y); ctx.stroke();
  etapas.forEach((e, i) => {
    const x = 30 + passo * (i + 0.5); const cor = COR_ETAPA[e.estado] || COR_ETAPA.proximo;
    if (i && e.estado !== 'proximo') { ctx.strokeStyle = COR_ETAPA[etapas[i - 1].estado === 'falhou' ? 'falhou' : 'feito']; ctx.beginPath(); ctx.moveTo(x - passo, y); ctx.lineTo(x, y); ctx.stroke(); }
    ctx.fillStyle = e.estado === 'proximo' ? '#10151c' : cor; ctx.strokeStyle = cor; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.arc(x, y, e.estado === 'atual' ? 22 : 17, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#10151c'; ctx.font = `700 22px ${FONTE}`; ctx.textAlign = 'center';
    if (e.estado === 'feito') ctx.fillText('✓', x, y + 1); else if (e.estado === 'falhou') ctx.fillText('✗', x, y + 1);
    ctx.fillStyle = e.estado === 'proximo' ? '#8b96a5' : '#e6eaf0'; ctx.font = `600 22px ${FONTE}`;
    ctx.fillText(caber(ctx, e.nome, passo - 8), x, y - 48);
    if (e.tentativas > 1 || e.falhas) { ctx.font = `20px ${FONTE}`; ctx.fillStyle = e.falhas ? '#ffb3ad' : '#8b96a5'; ctx.fillText(caber(ctx, e.detalhe || '', passo - 8), x, y + 50); }
    ctx.textAlign = 'left';
  });
}

/** Quadro da recepção: demandas na fila (slug e etapa), com o total quando não cabem todas. */
export function pintarFila(ctx, q, w = 512, h = 320) {
  ctx.fillStyle = '#f4f6f8'; ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#2f5f73'; ctx.fillRect(0, 0, w, 54);
  ctx.textBaseline = 'middle'; ctx.textAlign = 'left'; ctx.font = `600 28px ${FONTE}`; ctx.fillStyle = '#ffffff';
  ctx.fillText(caber(ctx, q.titulo, w - 110), 22, 28);
  ctx.textAlign = 'right'; ctx.fillText(String(q.total || 0), w - 22, 28); ctx.textAlign = 'left';
  const itens = q.itens || [];
  ctx.font = `24px ${FONTE}`;
  if (!itens.length) { ctx.fillStyle = '#8b96a5'; ctx.fillText(caber(ctx, q.vazia, w - 44), 22, 96); }
  itens.slice(0, 5).forEach((d, i) => {
    const y = 92 + i * 44;
    ctx.fillStyle = i % 2 ? '#e9edf1' : '#f4f6f8'; ctx.fillRect(10, y - 20, w - 20, 40);
    ctx.fillStyle = '#1b1f24'; ctx.fillText(caber(ctx, d.slug, w * 0.6), 22, y);
    ctx.fillStyle = '#56606b'; ctx.textAlign = 'right'; ctx.fillText(caber(ctx, d.etapa || '', w * 0.34), w - 22, y); ctx.textAlign = 'left';
  });
}

/** Placa dos freios: parada, dreno ou pausa em vermelho/âmbar; área protegida em âmbar. */
export function pintarFreios(ctx, q, w = 512, h = 192) {
  ctx.clearRect(0, 0, w, h);
  const cor = q.grave ? '#c9372c' : '#c98a1b';
  redondo(ctx, 6, 6, w - 12, h - 12, 18); ctx.fillStyle = cor; ctx.fill();
  ctx.lineWidth = 6; ctx.strokeStyle = '#ffffff'; redondo(ctx, 18, 18, w - 36, h - 36, 12); ctx.stroke();
  ctx.fillStyle = '#ffffff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = `700 46px ${FONTE}`; ctx.fillText(caber(ctx, q.titulo, w - 60), w / 2, h / 2 - (q.sub ? 20 : 0));
  if (q.sub) { ctx.font = `600 24px ${FONTE}`; ctx.fillText(caber(ctx, q.sub, w - 60), w / 2, h / 2 + 34); }
}

/** Painel da parede: etapa atual, quantos trabalham e quantos precisam de atenção, e a rodada do build. */
export function pintarPlacar(ctx, placar, w = 640, h = 240) {
  ctx.fillStyle = '#10151c'; ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#7fb0ff'; ctx.font = `600 34px ${FONTE}`; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillText(caber(ctx, placar.titulo || '', w - 160), 28, 38); ctx.fillStyle = '#2b3440'; ctx.fillRect(28, 64, w - 56, 2);
  const num = (x, cor, valor, sinal) => { ctx.fillStyle = cor; sinal(x, 152); ctx.font = `700 104px ${FONTE}`; ctx.fillText(String(valor ?? 0), x + 46, 156); };
  num(34, '#3fb950', placar.trabalhando, (x, y) => { ctx.beginPath(); ctx.arc(x + 14, y, 14, 0, 7); ctx.fill(); });
  num(250, (placar.atencao || 0) > (placar.esperandoVoce || 0) ? '#f85149' : '#e0b252', placar.atencao, (x, y) => { ctx.beginPath(); ctx.moveTo(x, y + 14); ctx.lineTo(x + 15, y - 15); ctx.lineTo(x + 30, y + 14); ctx.fill(); });
  if (placar.rodada) { ctx.fillStyle = '#e6eaf0'; ctx.font = `600 30px ${FONTE}`; ctx.textAlign = 'right'; ctx.fillText(caber(ctx, placar.rodada, 200), w - 28, 38); ctx.textAlign = 'left'; }
}
