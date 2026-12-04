// Troca de motor (motor reserva) e volta ao principal: um aviso por troca, não por tentativa.
// Cada troca é um episódio por motor e família de modelo em .agy-sdlc/motor-trocas.json. O primeiro agente que cai no
// reserva abre o episódio e gera o alerta (alertas.mjs: orquestrador, caixa) e o registro no eventos.jsonl do projeto;
// os outros só registram no run. A primeira sessão bem-sucedida de volta no motor principal fecha o episódio e avisa.
import { basename, dirname, join } from 'node:path';
import { alertar } from './alertas.mjs';
import { mascarar } from './mascarar.mjs';
import { alcanca, familiaModelo, marcaEmVigor } from './motores.mjs';
import { evento } from './pipeline.mjs';
import { comTrava, gravarJson, lerJson, lerJsonl } from './util.mjs';

const arqTrocas = (repo) => join(repo, '.agy-sdlc', 'motor-trocas.json');
const lerTrocas = (repo) => { try { const j = lerJson(arqTrocas(repo), {}); return j && typeof j === 'object' && !Array.isArray(j) ? j : {}; } catch { return {}; } };
/** Ler-mudar-gravar dos episódios, um processo por vez. */
const mudarTrocas = (repo, fn) => comTrava(arqTrocas(repo), () => fn(lerTrocas(repo)), { esperar: true });

/** Estágio pelo nome do run ("build-2" → "build", "review-1b" → "review"). */
export const estagioDoRun = (runDir) => basename(dirname(runDir)).replace(/-\d+[a-z]?(?:-\d+)?$/, '');

const TEXTOS = {
  pt: { troca: '{agente} ({estagio}): {de} → {para}. Motivo: {motivo}.', esforco: ' Esforço {pedido} → {aplicado}: o {modelo} não tem {pedido}.', volta: '{agente} ({estagio}) voltou ao motor principal: {para} (estava no {de}).' },
  en: { troca: '{agente} ({estagio}): {de} → {para}. Reason: {motivo}.', esforco: ' Effort {pedido} → {aplicado}: {modelo} has no {pedido}.', volta: '{agente} ({estagio}) is back on the main engine: {para} (was on {de}).' },
  es: { troca: '{agente} ({estagio}): {de} → {para}. Motivo: {motivo}.', esforco: ' Esfuerzo {pedido} → {aplicado}: {modelo} no tiene {pedido}.', volta: '{agente} ({estagio}) volvió al motor principal: {para} (estaba en {de}).' },
};
const preencher = (t, v) => t.replace(/\{(\w+)\}/g, (m, k) => (v[k] ?? m));
const nome = (x) => (x?.motor ? `${x.motor}${x.modelo ? ` (${x.modelo})` : ''}` : '?');

/** Texto da troca no idioma (pt, en, es; outro cai no pt). */
export function textoTroca(d, idioma = 'pt') {
  const t = TEXTOS[idioma] || TEXTOS.pt;
  const base = preencher(t.troca, { agente: d.agente, estagio: d.estagio, de: nome(d.de), para: nome(d.para), motivo: d.motivo || '?' });
  return d.esforco ? base + preencher(t.esforco, { ...d.esforco, modelo: d.para?.modelo || d.para?.motor }) : base;
}
/** Texto da volta ao motor principal no idioma. */
export const textoVolta = (d, idioma = 'pt') => preencher((TEXTOS[idioma] || TEXTOS.pt).volta, { agente: d.agente, estagio: d.estagio, de: nome(d.de), para: nome(d.para) });

/**
 * Esforço que o worker aplicou na sessão do reserva (os eventos depois do último `{ tipo: 'reserva' }` do run):
 * { pedido, aplicado } se foi ajustado, null se não foi (ou o modelo não tem níveis), undefined se a sessão ainda não
 * chegou lá. A sessão do principal que falhou antes fica de fora, por mais rápida que tenha sido.
 */
export function esforcoAjustado(runDir) {
  let evs;
  try { evs = lerJsonl(join(runDir, 'eventos.jsonl')); } catch { return undefined; }
  let i = evs.length - 1;
  while (i >= 0 && evs[i].tipo !== 'reserva') i--;
  const ev = evs.slice(i + 1).filter((e) => e.tipo === 'esforco').pop();
  if (!ev) return undefined;
  return ev.pedido && ev.aplicado && ev.pedido !== ev.aplicado ? { pedido: ev.pedido, aplicado: ev.aplicado } : null;
}

/**
 * Abre o episódio da troca (motor:família). Só quem abre recebe os dados para avisar; os outros, null.
 * Síncrono: agentes em paralelo no mesmo processo não abrem duas vezes.
 */
export function abrirTroca(repo, o, para, motivo, familia) {
  const chave = `${o.motor || 'agy'}:${familia || familiaModelo(o.modelo)}`;
  const { slug } = slugDoRun(o.runDir);
  const dados = {
    slug, agente: o.nome || basename(o.runDir), estagio: estagioDoRun(o.runDir), familia: chave.split(':')[1],
    de: { motor: o.motor || 'agy', modelo: o.modelo || null }, para: { motor: para.motor, modelo: para.modelo || null },
    motivo: mascarar(String(motivo || '')).replace(/\s+/g, ' ').slice(0, 240),
  };
  return mudarTrocas(repo, (trocas) => {
    if (trocas[chave]) return null;
    trocas[chave] = { desde: new Date().toISOString(), ...dados };
    gravarJson(arqTrocas(repo), trocas);
    return dados;
  });
}

/** Avisa a troca aberta por abrirTroca: alerta (orquestrador e caixa) e registro no eventos.jsonl do projeto. */
export async function avisarTroca(repo, runDir, dados, esforco = null) {
  const d = esforco ? { ...dados, esforco } : dados;
  evento(repo, { slug: d.slug, tipo: 'motor_reserva', ...d });
  await alertar(runDir, 'reserva', textoTroca(d, 'pt'), { dados: d });
}

/**
 * Sessão bem-sucedida no motor principal com um modelo de família conhecida: fecha e avisa (uma vez por episódio) os
 * episódios do motor que alcançam essa família. Os que não alcançam e cuja marca já não vale (venceu, foi limpa, o
 * modelo mudou) fecham calados: o principal não voltou para aquela família, só o prazo passou.
 */
export async function avisarVolta(repo, o, team = null) {
  const motor = o.motor || 'agy';
  const fam = familiaModelo(o.modelo);
  if (fam === '*') return; // sem modelo, não se sabe que família voltou
  const doMotor = (k) => k.split(':')[0] === motor;
  if (!Object.keys(lerTrocas(repo)).some(doMotor)) return; // nada aberto neste motor: sem trava
  const fechar = mudarTrocas(repo, (trocas) => {
    const avisa = [];
    let mudou = false;
    for (const [k, t] of Object.entries(trocas)) {
      if (!doMotor(k)) continue;
      const f = k.split(':')[1];
      if (alcanca(f, fam)) { avisa.push(t); delete trocas[k]; mudou = true; } else if (!marcaEmVigor(repo, motor, f, team)) { delete trocas[k]; mudou = true; }
    }
    if (mudou) gravarJson(arqTrocas(repo), trocas);
    return avisa;
  });
  const { slug } = slugDoRun(o.runDir);
  for (const t of fechar) {
    const d = { slug, agente: o.nome || basename(o.runDir), estagio: estagioDoRun(o.runDir), familia: t.familia, de: t.para, para: { motor, modelo: o.modelo || null }, desde: t.desde };
    evento(repo, { slug, tipo: 'motor_volta', ...d });
    await alertar(o.runDir, 'motor_volta', textoVolta(d, 'pt'), { dados: d });
  }
}

const slugDoRun = (runDir) => ({ slug: basename(dirname(dirname(dirname(runDir)))) });
