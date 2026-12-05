// Casca da caixa de entrada no portal (regras em hub/lib/caixa.mjs): junta os itens de todos os projetos registrados,
// ligados ou não, e avisa o dono (avisar da F2) uma vez por item alto que o vigia não cobre. Avisados em
// ~/.agy-sdlc/caixa-avisados.json.
import { join } from 'node:path';
import { anotarNoRepo, chaveRepo as chaveDe, comVistosDeTodos, contar, existeMapa, horaDeAvisar, itensDoProjeto, mapaDoRepo, marcarVistoNoRepo, ordenar, paraAvisar, podarRepos, TTL_AVISADO } from '../hub/lib/caixa.mjs';
import { avisar as avisarDono } from '../hub/lib/avisos.mjs';
import { homeAgy, listarProjetos, NOME_PROJETO } from '../hub/lib/projetos.mjs';
import { gravarJson, lerJson } from '../hub/lib/util.mjs';
import { tempos } from '../hub/lib/vigia.mjs';
import { TEXTOS, txt } from '../hub/lib/vigia-textos.mjs';

// Textos do aviso, somados aos do vigia (o aviso sai no idioma de cada aparelho). Tipo e projeto são rótulos; o
// texto do item (motivo, fala de agente) é dado e vai como veio, já mascarado.
const AVISO = {
  pt: { 'res.caixa': 'já avisado pela caixa de entrada (cota sem reserva)', 'caixa.aviso': '{projeto}: {tipo}', 'caixa.pedido_navegador': 'o orquestrador pediu você no navegador', 'caixa.bloqueada': 'demanda bloqueada', 'caixa.revisao_teto': 'teto de rodadas de revisão', 'caixa.rodadas_serie': 'rodadas de ajustes em série', 'caixa.esgotada': 'tentativas esgotadas', 'caixa.pergunta_agente': 'um agente está parado numa pergunta', 'caixa.cota_sem_reserva': 'cota esgotada sem motor reserva', 'caixa.vigia': 'o vigia não conseguiu destravar', 'caixa.outro': 'algo espera você' },
  en: { 'res.caixa': 'already sent by the inbox (quota with no backup)', 'caixa.aviso': '{projeto}: {tipo}', 'caixa.pedido_navegador': 'the orchestrator needs you in the browser', 'caixa.bloqueada': 'demand blocked', 'caixa.revisao_teto': 'review round limit reached', 'caixa.rodadas_serie': 'fix-up rounds in a row', 'caixa.esgotada': 'attempts exhausted', 'caixa.pergunta_agente': 'an agent is stuck on a question', 'caixa.cota_sem_reserva': 'quota exhausted with no backup engine', 'caixa.vigia': 'the watch could not unblock it', 'caixa.outro': 'something is waiting for you' },
  es: { 'res.caixa': 'ya avisado por la bandeja de entrada (cuota sin reserva)', 'caixa.aviso': '{projeto}: {tipo}', 'caixa.pedido_navegador': 'el orquestador te necesita en el navegador', 'caixa.bloqueada': 'demanda bloqueada', 'caixa.revisao_teto': 'tope de rondas de revisión', 'caixa.rodadas_serie': 'rondas de ajustes en serie', 'caixa.esgotada': 'intentos agotados', 'caixa.pergunta_agente': 'un agente está detenido en una pregunta', 'caixa.cota_sem_reserva': 'cuota agotada sin motor de reserva', 'caixa.vigia': 'el vigía no pudo destrabarlo', 'caixa.outro': 'algo te espera' },
};
for (const [i, d] of Object.entries(AVISO)) if (TEXTOS[i]) for (const [k, v] of Object.entries(d)) TEXTOS[i][k] ??= v;

/** Itens de cada projeto com o nome dele. Projeto ilegível fica de fora, sem derrubar os outros. */
function porProjeto(agora, idioma) {
  const out = [];
  for (const [projeto, repo] of Object.entries(listarProjetos())) {
    const falhas = [];
    try { out.push({ projeto, repo, itens: itensDoProjeto(repo, agora, { projeto, idioma, falhas }), falhou: falhas.length > 0 }); } catch { /* segue */ }
  }
  return out;
}

/** GET /api/caixa: { itens: [{ projeto, ...item, visto }], contador }, por gravidade e depois idade. */
export function caixaDeTodos(agora = Date.now(), idioma = 'pt') {
  const lista = porProjeto(agora, idioma);
  const comVisto = comVistosDeTodos(lista, agora);
  const itens = ordenar(lista.flatMap(({ projeto }, n) => comVisto[n].map((i) => ({ projeto, ...i }))));
  return { itens, contador: contar(itens) };
}

/** POST /api/caixa/visto { projeto, id }. false = projeto ou item não existe. */
export function marcarVisto(projeto, id) {
  const lista = listarProjetos();
  // Só chave própria: "__proto__" e "constructor" não são projeto.
  return NOME_PROJETO.test(String(projeto)) && Object.hasOwn(lista, projeto) && marcarVistoNoRepo(lista[projeto], id);
}

const AVISADOS = 'caixa-avisados.json';
const PRIMEIRO = 'caixa-primeiro.json'; // L3: quando a caixa viu pela primeira vez o item alto sem `desde`
const ler = (nome, padrao) => { try { return lerJson(join(homeAgy(), nome), padrao) || padrao; } catch { return padrao; } };

/**
 * O vigia pergunta antes do primeiro push do V3 de motor fora do ar: a caixa já avisou a cota sem reserva deste
 * projeto? (mesma causa, um push só) Só conta a cota ainda viva na caixa: o avisado fica 24 h depois de o item
 * sumir, e uma cota antiga não pode calar um motor fora do ar novo.
 */
export function caixaJaAvisou(projeto, chave) {
  const lista = listarProjetos();
  if (!Object.hasOwn(lista, projeto) || chave !== `V3:${projeto}:motor`) return false;
  const repo = lista[projeto];
  const avisados = ler(AVISADOS, {})[chaveDe(repo)] || {};
  return itensDoProjeto(repo, Date.now(), { projeto }).some((i) => i.tipo === 'cota_sem_reserva' && avisados[i.id]);
}

/**
 * Uma volta: avisa cada item alto novo que o vigia não cobre, depois da espera do V4 e com o orquestrador livre
 * (`ocupado(projeto)`, do vigia). Entregue, ou sem canal nenhum, conta como avisado; canal que falhou tenta de novo.
 * D2: na primeira volta com a F3 (sem o arquivo), o que já existe é semeado como avisado, sem push.
 * Cota sem reserva com o V3 de motor já avisado pelo vigia: conta como avisada, sem push.
 */
export async function avisarCaixa({ avisar = avisarDono, agora = Date.now(), ocupado = () => false } = {}) {
  const primeira = !existeMapa(AVISADOS);
  for (const nome of [AVISADOS, 'caixa-vistos.json', PRIMEIRO]) podarRepos(nome, Object.values(listarProjetos())); // G8
  const vigia = ler('vigia-memoria.json', {});
  const espera = tempos(ler('vigia.json', {})).espera_dono_min;
  for (const { projeto, repo, itens, falhou } of porProjeto(agora)) {
    const novos = paraAvisar(itens, mapaDoRepo(AVISADOS, repo, itens, { podar: !falhou, ttlMs: TTL_AVISADO, agora }));
    const semData = novos.filter((i) => !Number.isFinite(Date.parse(i.desde)));
    const primeiros = { ...mapaDoRepo(PRIMEIRO, repo, semData, { podar: !falhou, agora }) };
    const faltam = semData.filter((i) => !primeiros[i.id]).map((i) => i.id);
    anotarNoRepo(PRIMEIRO, repo, faltam, agora);
    for (const id of faltam) primeiros[id] = new Date(agora).toISOString();
    const feitos = [];
    for (const i of novos) {
      if (primeira || (i.tipo === 'cota_sem_reserva' && vigia[projeto]?.itens?.[`V3:${projeto}:motor`]?.avisado)) { feitos.push(i.id); continue; }
      if (!horaDeAvisar(i, agora, espera, ocupado(projeto), Date.parse(primeiros[i.id]) || null)) continue;
      const tipo = AVISO.pt[`caixa.${i.tipo}`] ? `caixa.${i.tipo}` : 'caixa.outro';
      const r = await avisar({ projeto, titulo: txt('caixa.aviso', { projeto, tipo: txt(tipo) }), texto: [i.slug, i.titulo, i.detalhe].filter(Boolean).join(' · '), gravidade: 'erro' }).catch(() => ({ ok: false, configurado: true }));
      if (r?.ok || !r?.configurado) feitos.push(i.id);
    }
    anotarNoRepo(AVISADOS, repo, feitos, agora);
  }
  if (primeira && !existeMapa(AVISADOS)) { try { gravarJson(join(homeAgy(), AVISADOS), {}); } catch { /* tenta na próxima */ } }
}
