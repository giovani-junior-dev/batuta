// Vigia da esteira: decide, sem modelo e sem cota, o que destravar sozinho e o que avisar ao dono.
//   V1 Estúdio pedido e fora do ar → religar          V4 algo espera o dono → avisar
//   V2 orquestrador morto com trabalho → iniciar      V5 modo ausente esgotou as acordadas → avisar
//   V3 trabalho autorizado e orquestrador parado → acordar     V6 o portal subiu → religar o que estava ligado
//   V7 o hub está pausado pelos freios (limite do dia, bloqueios seguidos, verify da base) → avisar
// Escada: age até 3 vezes com espera crescente; sem progresso, para de agir e avisa. Aqui só há função pura; a casca
// (sinais, ações, disco) está em estudio/vigia-portal.mjs. Tempos: ~/.agy-sdlc/vigia.json (o que faltar usa o padrão).
import { ACORDADAS_MAX, PROTEGIDAS } from './ausente.mjs';
import { txt } from './vigia-textos.mjs';
import { paradaBloqueiaReligar } from './freios.mjs';

export const TEMPOS = {
  orq_morto_min: 2, // V2
  orq_parado_min: 10, // V3
  espera_dono_min: 15, // V4
  repetir_h: 4, // aviso repetido enquanto durar
  esperas_min: [2, 5, 15], // depois da 1ª, da 2ª e da 3ª ação
  estavel_min: 30, // Estúdio no ar por tanto tempo zera as tentativas do V1
  travado_min: 10, // Estúdio vivo que não responde
  teto_acordadas: 6,
  teto_janela_min: 10,
};
const MIN = 60000;

/** Tempos do arquivo por cima dos padrões; valor inválido é ignorado. */
export function tempos(cfg) {
  const t = { ...TEMPOS };
  for (const [k, v] of Object.entries(cfg && typeof cfg === 'object' ? cfg : {})) {
    if (k === 'esperas_min') { if (Array.isArray(v) && v.length === 3 && v.every((x) => Number.isFinite(x) && x >= 0)) t[k] = v; }
    else if (Object.hasOwn(TEMPOS, k) && Number.isFinite(v) && v >= 0) t[k] = v;
  }
  return t;
}

// O mesmo achado visto sem falhar uma volta (elas são de 2 em 2 min): o relógio dele continua.
const continuo = (m, agora) => !!m && agora - (m.visto || 0) <= 5 * MIN;
// V2 e V3 lembram as tentativas até haver progresso (a assinatura do projeto mudar).
const ehAcordar = (chave) => /^V[23]:[^:]+$/.test(chave);

/** Projeto vigiado: no ar, ou marcado como ligado. O que o dono parou de propósito fica em paz. */
export const vigiado = (s) => !!(s.estudioVivo || s.ligadoPedido || s.ocioso);

/**
 * Achados do projeto. `s` = sinais; `memoria` = { itens: { chave: { tentativas, ultimaAcao, ultimoAviso, desde, visto,
 * assinatura } }, acordadas: [ms] }. Cada achado: { codigo, projeto, gravidade, acao, motivo, chave, assinatura }, com
 * motivo = { chave, p } (traduzido em vigia-textos.mjs na hora de mostrar) e
 * acao = religar | iniciar | acordar | avisar | esperar (existe, mas ainda não é hora ou já foi avisado).
 */
export function avaliar(s, memoria = {}, agora = Date.now(), t = TEMPOS) {
  const achados = [];
  if (!vigiado(s)) return achados;
  const itens = memoria.itens || {};
  const assinatura = s.assinatura ?? null;
  const por = (codigo, chave, gravidade, motivo, acao) => achados.push({ codigo, projeto: s.projeto, gravidade, acao, motivo, chave, assinatura });
  const avisoDevido = (m) => !m?.ultimoAviso || agora - m.ultimoAviso >= t.repetir_h * 60 * MIN;
  const acordadas = (memoria.acordadas || []).filter((x) => agora - x < t.teto_janela_min * MIN).length;
  // Age com espera crescente; esgotadas as 3, espera a última e avisa.
  const escada = (codigo, chave, acao, motivo) => {
    let m = itens[chave];
    if (m && ehAcordar(chave) && m.assinatura !== assinatura) m = null; // houve progresso: conta do zero
    const n = m?.tentativas || 0;
    const livre = !n || agora - (m.ultimaAcao || 0) >= t.esperas_min[Math.min(n, 3) - 1] * MIN;
    let a = 'esperar';
    if (n >= 3) { if (livre && avisoDevido(m)) a = 'avisar'; }
    else if (livre && (acao === 'religar' || acordadas < t.teto_acordadas)) a = acao;
    por(codigo, chave, n >= 3 ? 'erro' : 'atencao', n >= 3 ? txt('escada.esgotou', { motivo, n }) : motivo, a);
  };
  // Só avisa, depois de `min` minutos (desde o instante conhecido ou desde que o vigia vê sem interrupção).
  const aviso = (codigo, chave, motivo, { desde = null, min = t.espera_dono_min, gravidade = 'atencao', segurar = false } = {}) => {
    const inicio = Number.isFinite(desde) ? desde : continuo(itens[chave], agora) ? itens[chave].desde : agora;
    por(codigo, chave, gravidade, motivo, !segurar && agora - inicio >= min * MIN && avisoDevido(itens[chave]) ? 'avisar' : 'esperar');
  };

  const { projeto: p, orq } = s;
  const rodando = !!s.estagioRodando;
  // Parada geral (freios): no dreno o Estúdio precisa estar no ar para terminar o que está em andamento e parar na
  // hora certa, então o vigia religa e age como sempre. Imediata, parado ou formato desconhecido: fica parado.
  const parado = paradaBloqueiaReligar(s.parada);

  // Subida do portal é um fato novo: religa na hora, sem herdar as esperas do V1. Portal reiniciando em laço para em 3.
  if (!s.estudioVivo && !parado && s.subida && (s.ligadoPedido || s.ocioso)) por('V6', `V6:${p}`, 'atencao', txt('v6.subiu'), (itens[`V6:${p}`]?.tentativas || 0) < 3 ? 'religar' : 'esperar');
  else if (!s.estudioVivo && !parado && s.ligadoPedido) escada('V1', `V1:${p}`, 'religar', txt('v1.caiu'));
  if (s.estudioVivo && s.estudioTravado) aviso('V1', `V1:${p}:travado`, txt('v1.travado'), { min: t.travado_min, gravidade: 'erro' });

  // V2 e V3: só com autorização (modo ausente não parado, ou plano aprovado) e sem nada rodando.
  // No dreno, V2 e V3 só contam a demanda em andamento que precisa do orquestrador para terminar: rodando sem estágio
  // vivo (ele roda o próximo estágio) ou esperando a aprovação dele. O resto (demanda nova, bloqueada, esgotada) seria
  // começar trabalho, que o dreno recusa: abrir uma sessão só para ouvir "parada geral" gasta sessão à toa.
  const emDreno = s.parada?.modo === 'dreno';
  const trabalho = (s.trabalho || []).filter((i) => !emDreno || ['rodando', 'aguardando_aprovacao', 'aguardando_infra'].includes(i.estado));
  const trabalhoDoOrq = trabalho.filter((i) => i.estado !== 'aguardando_infra');
  const podeAgir = !!orq && s.autorizado && !rodando && !parado && s.estudioVivo;
  if (podeAgir && !orq.vivo && !orq.paradoPeloDono && trabalhoDoOrq.length && orq.paradoHaMin >= t.orq_morto_min) {
    escada('V2', `V2:${p}`, 'iniciar', txt('v2.morto', { slugs: trabalhoDoOrq.map((i) => i.slug) }));
  } else if (podeAgir && orq.vivo && !orq.ocupado && !orq.pergunta && orq.paradoHaMin >= t.orq_parado_min) {
    const meio = trabalhoDoOrq.filter((i) => !['bloqueado', 'esgotado'].includes(i.estado));
    if (meio.length && s.motorForaDoAr) aviso('V3', `V3:${p}:motor`, txt(s.motorForaDoAr.ate ? 'v3.motorAte' : 'v3.motor', { motor: s.motorForaDoAr.motor, ate: s.motorForaDoAr.ate }), { min: 0 });
    else if (meio.length) escada('V3', `V3:${p}`, 'acordar', txt('v3.parado', { min: Math.floor(orq.paradoHaMin), slugs: meio.map((i) => i.slug) }));
  }

  // V4: o que espera o dono.
  if (s.pedidoNavegador) aviso('V4', `V4:${p}:navegador:${s.pedidoNavegador.id || ''}`, txt(s.pedidoNavegador.motivo ? 'v4.navegadorMotivo' : 'v4.navegador', { motivo: s.pedidoNavegador.motivo }), { desde: Date.parse(s.pedidoNavegador.desde) });
  for (const d of s.demandas || []) {
    // Concluída e não entregue, fora do que o orquestrador pode entregar sozinho (a base protegida já vem em suaVez).
    if (d.estado === 'concluido' && !d.entregue && !PROTEGIDAS.includes(d.base) && !(trabalho.some((i) => i.slug === d.slug) && (s.autorizado || s.ausente?.parado))) {
      aviso('V4', `V4:${p}:entrega:${d.slug}:${d.atualizado || ''}`, txt('v4.entrega', { slug: d.slug, base: d.base }), { desde: Date.parse(d.atualizado), segurar: !!orq?.ocupado || !!d.rodando });
    }
    if (!['bloqueado', 'esgotado'].includes(d.estado)) continue;
    const motivo = txt(`v4.${d.estado}${d.motivo ? 'Motivo' : ''}`, { slug: d.slug, motivo: d.motivo });
    aviso('V4', `V4:${p}:${d.estado}:${d.slug}:${d.atualizado || ''}`, motivo, { desde: Date.parse(d.atualizado), segurar: !!orq?.ocupado || !!d.rodando });
  }
  for (const i of s.suaVez || []) {
    const motivo = txt(i.tipo === 'intent' ? 'v4.intent' : i.tipo === 'spec' ? 'v4.spec' : 'v4.protegida', { slug: i.slug, base: i.base });
    aviso('V4', `V4:${p}:${i.tipo}:${i.slug}`, motivo);
  }
  // Orquestrador parado sem poder seguir: presente sem autonomia, autonomia escalada ao dono, ou pergunta na tela.
  if (orq && s.estudioVivo && !rodando && !orq.ocupado && !orq.paradoPeloDono) {
    const viva = (s.demandas || []).filter((d) => ['rodando', 'aguardando_aprovacao', 'aguardando_infra'].includes(d.estado)).find((d) => d.estado !== 'aguardando_infra');
    const desde = agora - (orq.paradoHaMin || 0) * MIN;
    if (orq.vivo && orq.pergunta && (viva || s.autorizado)) aviso('V4', `V4:${p}:orq`, txt('v4.pergunta'), { desde });
    else if (viva && !s.autorizado && !s.ausente?.parado) aviso('V4', `V4:${p}:orq`, txt(s.autonomia?.parado?.motivo ? 'v4.esperaMotivo' : 'v4.espera', { slug: viva.slug, motivo: s.autonomia?.parado?.motivo }), { desde });
  }

  // Estúdio antigo não diz o estado do orquestrador: com a vez do dono e demanda em andamento, só avisa.
  if (!orq && s.estudioVivo && !s.estudioTravado && !rodando && s.vez?.vez === 'voce' && !s.ausente?.parado) {
    const viva = (s.demandas || []).filter((d) => ['rodando', 'aguardando_aprovacao', 'aguardando_infra'].includes(d.estado)).find((d) => d.estado !== 'aguardando_infra');
    if (viva) aviso('V4', `V4:${p}:orq`, txt('v4.espera', { slug: viva.slug }));
  }

  // V7: pausa dos freios (estadoFreios/lerPausa). Só o dono retoma: avisa na hora; um aviso por conjunto de pausas.
  if (s.pausa) {
    const tipos = (s.pausa.itens || []).map((i) => `${i.tipo}${i.limite ? `.${i.limite}` : ''}`).sort().join(',');
    aviso('V7', `V7:${p}:${tipos}`, txt(s.pausa.tudo ? 'v7.pausa' : 'v7.entregas', { motivo: s.pausa.motivo }), { min: 0, gravidade: s.pausa.tudo ? 'erro' : 'atencao' });
  }

  const par = s.ausente?.parado;
  if (par && trabalho.length && (s.ausente.acordadas || 0) >= ACORDADAS_MAX && !(Date.parse(par.retomar_em) > agora)) {
    aviso('V5', `V5:${p}`, txt(par.motivo ? 'v5.paradoMotivo' : 'v5.parado', { n: ACORDADAS_MAX, motivo: par.motivo }), { min: 0, gravidade: 'erro' });
  }
  return achados;
}

/**
 * Memória do projeto depois de ver os achados (antes de agir). Esquece o que sumiu há `estavel_min`; V2 e V3 só com
 * progresso (ou 7 dias), senão acordar e parar de novo contaria sempre do zero.
 */
export function anotar(memoria = {}, achados, agora = Date.now(), t = TEMPOS) {
  const itens = {};
  for (const [k, m] of Object.entries(memoria.itens || {})) if (agora - (m.visto || 0) < (ehAcordar(k) ? 7 * 1440 : t.estavel_min) * MIN) itens[k] = m;
  for (const a of achados) {
    let m = itens[a.chave];
    if (m && ehAcordar(a.chave) && m.assinatura !== a.assinatura) m = null;
    itens[a.chave] = { tentativas: 0, ...m, desde: continuo(m, agora) ? m.desde : agora, visto: agora, assinatura: a.assinatura };
  }
  return { itens, acordadas: (memoria.acordadas || []).filter((x) => agora - x < t.teto_janela_min * MIN) };
}

/** Memória depois de agir. Ação recusada (dono digitando, orquestrador ocupado) não chega aqui: não gasta tentativa. */
export function registrarAcao(memoria, achado, agora = Date.now()) {
  const m = memoria.itens[achado.chave];
  return {
    itens: { ...memoria.itens, [achado.chave]: { ...m, tentativas: (m?.tentativas || 0) + 1, ultimaAcao: agora } },
    acordadas: ['iniciar', 'acordar'].includes(achado.acao) ? [...memoria.acordadas, agora] : memoria.acordadas,
  };
}

/** Memória depois de avisar. Aviso que nenhum canal entregou volta em 15 min, e não em 4 h. */
export function registrarAviso(memoria, achado, entregue, agora = Date.now(), t = TEMPOS) {
  const ultimoAviso = entregue ? agora : agora - Math.max(0, t.repetir_h * 60 - 15) * MIN;
  return { ...memoria, itens: { ...memoria.itens, [achado.chave]: { ...memoria.itens[achado.chave], ultimoAviso, avisado: true } } };
}

/** Selo do card: em-dia, agindo ou avisou, com o motivo. `achados` = os da última passada. */
export function selo(memoria, achados) {
  const avisou = achados.find((a) => memoria?.itens?.[a.chave]?.avisado);
  if (avisou) return { selo: 'avisou', motivo: avisou.motivo };
  const agindo = achados.find((a) => ['V1', 'V2', 'V3', 'V6'].includes(a.codigo));
  return agindo ? { selo: 'agindo', motivo: agindo.motivo } : { selo: 'em-dia', motivo: null };
}

/** Marcas de ligado: { [nome]: { estado: 'ligado' | 'ocioso' | 'pausado', desde } }. Sem mudança, devolve o mesmo mapa. */
export const marcar = (mapa, nome, estado, agora = new Date().toISOString()) => (estado === 'ligado' && mapa[nome]?.estado === estado ? mapa : { ...mapa, [nome]: { estado, desde: agora } });
export function desmarcar(mapa, nome) { const { [nome]: _, ...resto } = mapa; return resto; }

/** Demandas que ainda não chegaram ao fim (a parada por ociosidade mantém a marca de ligado enquanto houver uma). */
export const demandasAbertas = (lista) => lista.filter((d) => d.estado !== 'concluido' || !d.entregue);
