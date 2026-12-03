// Casca do vigia (regras em hub/lib/vigia.mjs): lê os sinais de cada projeto, age (religa o Estúdio, acorda o
// orquestrador), avisa o dono e guarda a memória. Arquivos em ~/.agy-sdlc: ligados.json, vigia.json (tempos),
// vigia-memoria.json e vigia.jsonl (todo achado, ação e aviso). Desliga com AGY_SDLC_VIGIA=0.
import { realpathSync, renameSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { assinatura, demandas, estagioRodando } from '../hub/lib/ausente.mjs';
import { avisar as avisarDono } from '../hub/lib/avisos.mjs';
import { mascarar } from '../hub/lib/mascarar.mjs';
import { arqPedido } from '../hub/lib/navegador.mjs';
import { homeAgy, listarProjetos } from '../hub/lib/projetos.mjs';
import { autorizacao, fechadoPeloDono, motorParado } from '../hub/lib/resumo-estado.mjs';
import { lerParada, lerPausa } from '../hub/lib/freios.mjs';
import { traduzir, txt } from '../hub/lib/vigia-textos.mjs';
import { anexarJsonl, gravarJson, lerJson, lerJsonl } from '../hub/lib/util.mjs';
import { anotar, avaliar, demandasAbertas, desmarcar, marcar, registrarAcao, registrarAviso, selo, tempos, vigiado } from '../hub/lib/vigia.mjs';
import { caixaJaAvisou } from './caixa-portal.mjs';
import { suaVez } from './painel-orq.mjs';

const arq = (nome) => join(homeAgy(), nome);
const ler = (nome, padrao) => { try { return lerJson(arq(nome), padrao) ?? padrao; } catch { return padrao; } };
const tentar = (fn, padrao = null) => { try { return fn(); } catch { return padrao; } };
const MAX_REGISTRO = 1024 * 1024;

// ---------- Projetos que o dono quer no ar ----------
export const lerLigados = () => ler('ligados.json', {});
function mudar(fn) {
  const atual = lerLigados(); const novo = fn(atual);
  if (novo !== atual) gravarJson(arq('ligados.json'), novo);
}
export const marcarLigado = (nome, estado = 'ligado') => mudar((m) => marcar(m, nome, estado));
export const desmarcarLigado = (nome) => mudar((m) => (m[nome] ? desmarcar(m, nome) : m));
/** Promove a marca a ligado só se ela ainda for a que foi vista: o dono pode ter parado no meio. */
const promover = (nome, vista) => mudar((m) => (m[nome] && m[nome].estado === vista?.estado && m[nome].desde === vista.desde ? marcar(m, nome, 'ligado') : m));
// O git devolve C:/proj e o registro guarda C:\proj; no Linux o caminho pode passar por link.
const canonico = (p) => { let c = resolve(p); try { c = realpathSync.native(c); } catch { /* pasta sumiu */ } return process.platform === 'win32' ? c.toLowerCase() : c; };
const nomeDo = (repo) => Object.entries(listarProjetos()).find(([, r]) => canonico(r) === canonico(repo))?.[0];
/** `agy-hub estudio --parar`: o dono parou pela linha de comando. A marca fica pausada e volta quando o Estúdio voltar. */
export function pausarLigado(repo) { const n = nomeDo(repo); if (n) mudar((m) => (m[n] ? marcar(m, n, 'pausado') : m)); }

/** Parada por ociosidade: a marca fica (sem religar sozinho) só enquanto houver demanda aberta. */
export function marcarOcioso(nome, repo) {
  if (!lerLigados()[nome]) return;
  if (abertas(repo).length) marcarLigado(nome, 'ocioso'); else desmarcarLigado(nome);
}
const abertas = (repo) => demandasAbertas(demandas(repo).map((d) => ({ slug: d.slug, estado: d.estado, entregue: !!d.entrega })));

// ---------- Registro ----------
function registrar(r) {
  try {
    const a = arq('vigia.jsonl');
    if ((tentar(() => statSync(a).size, 0)) > MAX_REGISTRO) renameSync(a, `${a}.1`);
    const t = (x) => (x ? mascarar(traduzir(x)).slice(0, 400) : undefined); // texto em português para quem lê o arquivo
    // Chave e parâmetros para a tela traduzir, com cada parâmetro mascarado e cortado: o arquivo também não guarda segredo.
    const limpar = (v) => (Array.isArray(v) ? v.map(limpar) : v && typeof v === 'object' ? { chave: String(v.chave), p: Object.fromEntries(Object.entries(v.p || {}).map(([c, x]) => [c, limpar(x)])) } : typeof v === 'string' ? mascarar(v).slice(0, 300) : v);
    const k = (x) => (x && typeof x === 'object' ? limpar(x) : undefined);
    anexarJsonl(a, { ...r, motivo: t(r.motivo), resultado: t(r.resultado), motivoT: k(r.motivo), resultadoT: k(r.resultado) });
  } catch { /* disco cheio não derruba o vigia */ }
}
/** Últimos registros, com motivo e resultado no idioma pedido (registro antigo, sem chave, sai como foi gravado). */
export const ultimosRegistros = (n = 20, idioma = 'pt') => tentar(() => lerJsonl(arq('vigia.jsonl')), []).slice(-n).reverse().map(({ motivoT, resultadoT, ...r }) => ({
  ...r, motivo: motivoT ? mascarar(traduzir(motivoT, idioma)) : r.motivo, resultado: resultadoT ? mascarar(traduzir(resultadoT, idioma)) : r.resultado,
}));

// ---------- Sinais ----------
const tokenDe = (url) => { try { return new URL(url).searchParams.get('t'); } catch { return null; } };

/** Pedido à API do Estúdio do projeto, com o token dele. */
async function chamarEstudio(ativo, caminho, { corpo, buscar, ms = 5000 }) {
  const r = await buscar(`http://127.0.0.1:${ativo.porta}${caminho}`, {
    method: corpo ? 'POST' : 'GET', headers: { 'x-estudio-token': tokenDe(ativo.url) || '', 'content-type': 'application/json' },
    body: corpo ? JSON.stringify(corpo) : undefined, signal: AbortSignal.timeout(ms),
  });
  return { status: r.status, j: await r.json().catch(() => ({})) };
}

/** Sinais de um projeto. Cada parte falha sozinha: um arquivo ilegível não cega o vigia para o resto. */
export async function lerSinais(nome, repo, { marca, subida = false, estudioAtivo, buscar = globalThis.fetch }) {
  const ativo = await estudioAtivo(repo).catch(() => null);
  let est = null;
  if (ativo && !ativo.ocupado) {
    try {
      // Estúdio antigo (registro sem versão): a rota nova não existe lá e o 404 contaria como uso, impedindo a ociosidade.
      est = ativo.versao ? (await chamarEstudio(ativo, '/api/vigia', { buscar })).j : { vez: (await chamarEstudio(ativo, '/api/vez', { buscar })).j };
    } catch { est = null; }
  }
  const aut = tentar(() => autorizacao(repo), { ausente: null, autonomia: null, autorizado: false, trabalho: [] });
  const lista = tentar(() => demandas(repo), []).map((d) => ({ slug: d.slug, estado: d.estado, base: d.base, motivo: d.motivo || null, atualizado: d.atualizado || null, entregue: !!d.entrega, rodando: estagioRodando(repo, d.slug) }));
  const orq = est?.orq ? { ...est.orq, paradoPeloDono: fechadoPeloDono(est.orq.paradoPeloDono, aut.ausente) } : null;
  return {
    projeto: nome, subida, estudioVivo: !!ativo, estudioInicio: ativo?.inicio || null, estudioTravado: !!ativo?.ocupado,
    ligadoPedido: marca?.estado === 'ligado', ocioso: marca?.estado === 'ocioso',
    orq, vez: est?.vez || null, demandas: lista, estagioRodando: lista.some((d) => d.rodando),
    pedidoNavegador: tentar(() => lerJson(arqPedido(repo), null)), suaVez: tentar(() => suaVez(repo), []),
    ausente: aut.ausente, autonomia: aut.autonomia, autorizado: aut.autorizado, trabalho: aut.trabalho,
    motorForaDoAr: tentar(() => motorParado(repo)), parada: tentar(() => lerParada(repo), null), pausa: tentar(() => lerPausa(repo), null),
    assinatura: tentar(() => assinatura(repo)),
  };
}

// ---------- Vigia ----------
/**
 * Vigia de todos os projetos do portal. `ligar(repo)`, `parar(repo)` e `ocupados` (ações em andamento) são os do portal.
 * passar(): uma volta (nunca duas ao mesmo tempo, nunca lança). estado(): selo por projeto e últimos registros.
 */
export function criarVigia({ ocupados, ligar, parar, estudioAtivo, buscar = globalThis.fetch, avisar = avisarDono, relogio = Date.now }) {
  let memoria = ler('vigia-memoria.json', {});
  const vistos = new Map(); // nome → { achados, vigiado } da última volta
  let passando = null;
  let encerrado = false; // portal fechado: nenhuma volta nova, nada sai da fila
  let fila = Promise.resolve(); // um Estúdio sobe de cada vez: dois juntos disputariam a mesma porta livre
  const guardar = () => { try { gravarJson(arq('vigia-memoria.json'), memoria); } catch { /* tenta na próxima */ } };

  async function avisarAchado(a, t) {
    // F3: a caixa já mandou o push da cota sem reserva (mesma causa do motor fora do ar); o primeiro não se repete.
    if (!memoria[a.projeto]?.itens?.[a.chave]?.avisado && caixaJaAvisou(a.projeto, a.chave)) {
      memoria[a.projeto] = registrarAviso(memoria[a.projeto], a, true, relogio(), t);
      registrar({ tipo: 'aviso', projeto: a.projeto, codigo: a.codigo, motivo: a.motivo, resultado: txt('res.caixa'), envios: [] });
      return;
    }
    const r = await avisar({ projeto: a.projeto, titulo: txt(`titulo.${['V4', 'V5', 'V7'].includes(a.codigo) ? a.codigo : 'outro'}`, { projeto: a.projeto }), texto: a.motivo, gravidade: a.gravidade });
    memoria[a.projeto] = registrarAviso(memoria[a.projeto], a, r.ok || !r.configurado, relogio(), t);
    memoria[a.projeto].itens[a.chave].semCanal = !r.configurado;
    const envios = r.envios.map(({ canal, aparelho, ok, status, erro }) => ({ canal, aparelho, ok, status, erro }));
    registrar({ tipo: 'aviso', projeto: a.projeto, codigo: a.codigo, motivo: a.motivo, resultado: txt(r.ok ? 'res.entregue' : r.configurado ? 'res.naoEntregue' : 'res.semCanal'), envios });
  }

  const religar = (a, repo) => (fila = fila.then(() => religarAgora(a, repo)));
  async function religarAgora(a, repo) {
    if (encerrado) return null;
    // Entre ler os sinais e agir, o dono pode ter parado o projeto.
    const estado = lerLigados()[a.projeto]?.estado;
    if (ocupados.has(a.projeto) || !(estado === 'ligado' || (a.codigo === 'V6' && estado === 'ocioso'))) return null;
    ocupados.add(a.projeto);
    try {
      if (estado === 'ocioso') marcarLigado(a.projeto); // se falhar agora, o V1 tenta de novo
      const r = await ligar(repo);
      // O dono parou (agy-hub estudio --parar) enquanto subia: o que acabou de subir não fica no ar.
      if (r.ok && lerLigados()[a.projeto]?.estado !== 'ligado') { parar(repo); return txt('res.desfeito'); }
      return r.ok ? txt('res.ok') : txt('res.falhou', { erro: r.erro });
    } catch (e) { return txt('res.falhou', { erro: e?.message || String(e) }); } finally { ocupados.delete(a.projeto); }
  }

  async function acordar(a, repo) {
    const ativo = await estudioAtivo(repo);
    if (!ativo?.versao || ocupados.has(a.projeto)) return null;
    const r = await chamarEstudio(ativo, '/api/vigia/acordar', { corpo: { codigo: a.codigo, motivo: a.motivo }, buscar, ms: 15000 });
    if (r.status === 409) { registrar({ tipo: 'acao', projeto: a.projeto, codigo: a.codigo, acao: a.acao, motivo: a.motivo, resultado: txt('res.recusado', { motivo: r.j.codigo ? txt(`rec.${r.j.codigo}`) : r.j.motivo || '' }) }); return null; }
    return r.status === 200 ? txt('res.ok') : txt('res.falhou', { erro: `HTTP ${r.status}` });
  }

  async function projeto(nome, repo, subida, t) {
    if (ocupados.has(nome)) return;
    const marca = lerLigados()[nome];
    const s = await lerSinais(nome, repo, { marca, subida, estudioAtivo, buscar });
    // Voltou ao ar por outro caminho (CLI, hook de sessão) depois da parada: deixa de estar pausado ou ocioso.
    if (s.estudioVivo && marca && marca.estado !== 'ligado' && Date.parse(s.estudioInicio) > Date.parse(marca.desde)) promover(nome, marca);
    const antes = memoria[nome] || {};
    const volta = relogio(); // marca da volta: a caixa sabe que achado visto antes dela já não está de pé
    const achados = avaliar(s, antes, relogio(), t);
    memoria[nome] = anotar(antes, achados, relogio(), t);
    vistos.set(nome, { achados, vigiado: vigiado(s), ocupado: !!s.orq?.ocupado });
    for (const a of achados) {
      if (!antes.itens?.[a.chave]) registrar({ tipo: 'achado', projeto: nome, codigo: a.codigo, motivo: a.motivo });
      if (a.acao === 'avisar') { await avisarAchado(a, t); continue; }
      if (a.acao === 'esperar') continue;
      let resultado;
      try { resultado = a.acao === 'religar' ? await religar(a, repo) : await acordar(a, repo); } catch (e) { resultado = txt('res.falhou', { erro: String(e?.message || e) }); }
      if (resultado === null) continue; // recusada: não gasta tentativa
      memoria[nome] = registrarAcao(memoria[nome], a, relogio());
      registrar({ tipo: 'acao', projeto: nome, codigo: a.codigo, acao: a.acao, motivo: a.motivo, resultado });
    }
    memoria[nome] = { ...memoria[nome], volta };
  }

  async function volta(subida) {
    const t = tempos(ler('vigia.json', {}));
    const projetos = listarProjetos();
    for (const n of Object.keys(memoria)) if (!projetos[n]) { delete memoria[n]; vistos.delete(n); }
    for (const n of Object.keys(lerLigados())) if (!projetos[n]) desmarcarLigado(n);
    // Em paralelo: um projeto lento (religando) não atrasa o aviso dos outros.
    await Promise.all(Object.entries(projetos).map(([n, r]) => projeto(n, r, subida, t).catch((e) => registrar({ tipo: 'erro', projeto: n, motivo: String(e?.message || e) }))));
    guardar();
  }

  /** Primeira vez com o vigia: quem já está no ar em unidade própria (subido com --detach) conta como ligado. */
  async function semear() {
    if (ler('ligados.json', null)) return;
    for (const [n, repo] of Object.entries(listarProjetos())) { const a = await estudioAtivo(repo).catch(() => null); if (a?.unit) marcarLigado(n); }
    if (!ler('ligados.json', null)) gravarJson(arq('ligados.json'), {});
  }

  return {
    /** Portal fechando: não começa nada novo e devolve a espera do que estava em curso (volta e fila de religar). */
    encerrar() { encerrado = true; return Promise.all([passando, fila]).then(() => {}, () => {}); },
    passar({ subida = false } = {}) {
      if (encerrado) return Promise.resolve();
      passando ||= (async () => { if (subida) await semear(); await volta(subida); })().catch((e) => registrar({ tipo: 'erro', motivo: String(e?.message || e) })).finally(() => { passando = null; });
      return passando;
    },
    /** Antes de parar por ociosidade: com demanda aberta, o dono precisa ter recebido um V4. true = avisou agora (a parada fica para a próxima volta). */
    async antesDeOciar(nome, repo) {
      await passando;
      const lista = abertas(repo);
      if (!lista.length) return false;
      const volta = memoria[nome]?.volta; // anotar devolve só itens e acordadas: a marca da volta (caixa) fica
      memoria[nome] = { ...anotar(memoria[nome] || {}, [], relogio()), ...(volta === undefined ? {} : { volta }) };
      if (Object.entries(memoria[nome].itens).some(([k, m]) => k.startsWith('V4:') && m.avisado)) return false;
      const a = { codigo: 'V4', projeto: nome, gravidade: 'atencao', acao: 'avisar', chave: `V4:${nome}:ociosidade`, assinatura: null, motivo: txt('v4.ocio', { lista: lista.map((d) => `${d.slug} (${d.estado})`) }) };
      const t = tempos(ler('vigia.json', {}));
      memoria[nome] = { ...anotar(memoria[nome], [a], relogio(), t), ...(volta === undefined ? {} : { volta }) };
      registrar({ tipo: 'achado', projeto: nome, codigo: 'V4', motivo: a.motivo });
      await avisarAchado(a, t);
      guardar();
      return true;
    },
    /** Aparelho novo: o que foi avisado sem canal nenhum volta na próxima passada, e não só em 4 h. */
    reavisar() {
      for (const m of Object.values(memoria)) for (const i of Object.values(m.itens || {})) if (i.semCanal) { delete i.ultimoAviso; delete i.semCanal; }
      guardar();
    },
    /** O orquestrador do projeto estava ocupado na última volta? (a caixa segura o push, como o V4) */
    ocupado: (nome) => !!vistos.get(nome)?.ocupado,
    estado(idioma = 'pt') {
      const projetos = {};
      for (const [n, v] of vistos) if (v.vigiado) projetos[n] = selo(memoria[n], v.achados);
      for (const x of Object.values(projetos)) if (x.motivo) x.motivo = mascarar(traduzir(x.motivo, idioma));
      return { projetos, registros: ultimosRegistros(20, idioma) };
    },
  };
}
