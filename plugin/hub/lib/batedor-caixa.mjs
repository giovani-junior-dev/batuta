// Conferência humana e resumo do dia (F8), e as fontes da caixa de entrada (F3) que vêm daqui.
//   team.json → amostragem: 0.1   fração das entregas automáticas que o dono confere (escolha estável pelo slug);
//                                   entrega que tocou área protegida entra sempre. 0 desliga a amostra.
//   team.json → resumo_diario      true liga, false desliga; sem a chave, segue batedor.ativo
//   .agy-sdlc/batedor/conferidas.json  { itens: { <slug>: { quando, resultado: 'ok'|'problema', intent? } } }
//   .agy-sdlc/resumos/<AAAA-MM-DD>.md  resumo do dia: entregas, reprovações, lições novas, rascunhos do batedor, o que espera o dono
// As fontes seguem o contrato de caixa.mjs → registrarFonte(fn): fn(repo, agora, ctx) => [{ tipo, gravidade, slug?, marca,
// titulo, detalhe?, desde?, link? }]. O registro fica para a integração com a F3 (FONTES_CAIXA).
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { suaVez } from '../../estudio/painel-orq.mjs';
import { demandas } from './ausente.mjs';
import { rascunhosPendentes } from './batedor.mjs';
import { diaDe, fusoDe, inicioDoDia } from './freios.mjs';
import { criarIntentRascunho } from './gatilhos.mjs';
import { listar as listarLicoes } from './licoes.mjs';
import { evento, lerTeam } from './pipeline.mjs';
import { nomeDoProjeto } from './projetos.mjs';
import { limparTexto } from './revisao.mjs';
import { gravarJson, lerJson, lerJsonl, slugValido } from './util.mjs';

const DIA_MS = 24 * 3600000;
export const JANELA_CONFERIR = 7 * DIA_MS;

// ---------------------------------------------------------------- amostragem
/** Fração das entregas automáticas que vai para conferência (0 a 1; sem número, 0.1). */
export function taxaDe(team) {
  const n = Number(team?.amostragem);
  return team?.amostragem !== undefined && team?.amostragem !== null && Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : 0.1;
}
/** Escolha estável pelo slug: a mesma demanda sempre cai (ou não) na amostra. */
export const sorteada = (slug, taxa) => taxa > 0 && parseInt(createHash('sha256').update(String(slug)).digest('hex').slice(0, 8), 16) / 0x100000000 < taxa;

const arqConferidas = (repo) => join(repo, '.agy-sdlc', 'batedor', 'conferidas.json');
const lerConferidas = (repo) => { try { const j = lerJson(arqConferidas(repo), {}); return j?.itens && typeof j.itens === 'object' ? j.itens : {}; } catch { return {}; } };

/**
 * Entregas que esperam o dono conferir: as dos últimos 7 dias, ainda não conferidas, que tocaram área protegida
 * (sempre) ou que foram automáticas e caíram na amostra. [{ slug, quando, base, por, commit, protegidos, motivo }]
 */
export function entregasParaConferir(repo, team, agora = Date.now()) {
  const taxa = taxaDe(team);
  const feitas = lerConferidas(repo);
  const out = [];
  for (const d of demandas(repo)) {
    const e = d.entrega;
    const t = Date.parse(e?.quando || '');
    if (!e || !Number.isFinite(t) || agora - t > JANELA_CONFERIR || feitas[d.slug]) continue;
    const protegidos = Array.isArray(e.protegidos) ? e.protegidos.filter((x) => typeof x === 'string') : [];
    const motivo = protegidos.length ? 'protegida' : e.por !== 'dono' && sorteada(d.slug, taxa) ? 'amostra' : null;
    if (motivo) out.push({ slug: d.slug, quando: e.quando, base: e.base || d.base || null, por: e.por || null, commit: e.commit || null, protegidos, motivo });
  }
  return out.sort((a, b) => Date.parse(a.quando) - Date.parse(b.quando));
}

/**
 * O dono conferiu: "Tudo certo" (ok) tira o item; "Achei um problema" vira intent em rascunho com o texto do dono.
 * Devolve { ok, intent? }. Erro com `codigo` (a tela traduz).
 */
export function conferirEntrega(repo, slug, { resultado, texto = '' } = {}, agora = Date.now()) {
  const erro = (codigo, msg) => Object.assign(new Error(msg), { codigo });
  if (!slugValido(slug) || !demandas(repo).some((d) => d.slug === slug && d.entrega)) throw erro('demanda', 'entrega não encontrada');
  if (!['ok', 'problema'].includes(resultado)) throw erro('resultado', 'resultado: ok ou problema');
  const descricao = limparTexto(texto, 2000);
  if (resultado === 'problema' && !descricao) throw erro('texto', 'descreva o problema');
  let intent = null;
  if (resultado === 'problema') {
    const r = criarIntentRascunho(repo, {
      titulo: `Corrigir ${slug}: ${limparTexto(descricao, 60)}`, origem: 'conferencia', ref: `conferencia:${slug}:${new Date(agora).toISOString()}`, interna: true,
      aviso: 'Rascunho criado pelo dono ao conferir uma entrega. O texto abaixo é o que ele viu',
      texto: `Na conferência da entrega de ${slug}, o dono achou um problema:\n${descricao}`,
    });
    intent = r.slug;
  }
  const itens = lerConferidas(repo);
  itens[slug] = { quando: new Date(agora).toISOString(), resultado, ...(intent ? { intent } : {}) };
  gravarJson(arqConferidas(repo), { itens });
  evento(repo, { tipo: 'conferida', slug, resultado, ...(intent ? { intent } : {}) });
  return { ok: true, ...(intent ? { intent } : {}) };
}

// ---------------------------------------------------------------- resumo do dia
export const dirResumos = (repo) => join(repo, '.agy-sdlc', 'resumos');
/** O resumo diário vale? team.json → resumo_diario; sem a chave, só com o batedor ligado. */
export const resumoAtivo = (team) => team?.resumo_diario === true || (team?.resumo_diario !== false && team?.batedor?.ativo === true);

/** Resumo de `dia` (AAAA-MM-DD, no fuso do time): { texto, contagens }. O que espera o dono é o de agora. */
export function montarResumo(repo, team, dia, agora = Date.now()) {
  const fuso = fusoDe(team);
  const noDia = (t) => { const x = Date.parse(t || ''); return Number.isFinite(x) && diaDe(x, fuso) === dia; };
  const ev = lerJsonl(join(repo, '.agy-sdlc', 'eventos.jsonl')).filter((e) => noDia(e.t));
  const l = (s, n = 160) => limparTexto(s, n);
  const entregas = ev.filter((e) => e.tipo === 'entregue').map((e) => `- ${l(e.slug, 80)} em ${l(e.base, 60) || '?'} (${l(e.por, 40) || 'hub'})`);
  const reprovacoes = ev.filter((e) => e.tipo === 'estagio' && e.resultado === 'fail').map((e) => `- ${l(e.slug, 80)}: ${l(e.estagio, 20)} (${l(e.motivo)})`);
  let licoes = [];
  try { licoes = listarLicoes(repo).filter((x) => !x.esquecida && noDia(x.criada)).map((x) => `- ${l(x.texto, 300)}`); } catch { /* licoes.json ilegível */ }
  const rascunhos = ev.filter((e) => e.tipo === 'batedor_intent').map((e) => `- intent/${l(e.slug, 80)}.md (${l(e.area, 20)})`);
  let espera = [];
  try { espera = suaVez(repo).map((i) => `- ${i.tipo}: ${l(i.slug, 80)}${i.titulo ? ` — ${l(i.titulo, 120)}` : ''}`); } catch { /* sem como ler agora */ }
  espera.push(...entregasParaConferir(repo, team, agora).map((c) => `- conferir a entrega de ${c.slug}${c.motivo === 'protegida' ? ' (tocou área protegida)' : ''}`));
  const contagens = { entregas: entregas.length, reprovacoes: reprovacoes.length, licoes: licoes.length, rascunhos: rascunhos.length, espera: espera.length };
  const secao = (titulo, linhas) => [`## ${titulo}`, ...(linhas.length ? linhas : ['- nenhuma']), ''];
  const texto = [`# Resumo do dia ${dia}`, '', `Entregas: ${contagens.entregas} · Reprovações: ${contagens.reprovacoes} · Lições novas: ${contagens.licoes} · Rascunhos do batedor: ${contagens.rascunhos} · Esperando você: ${contagens.espera}`, '',
    ...secao('Entregas', entregas), ...secao('Reprovações', reprovacoes), ...secao('Lições novas', licoes), ...secao('Rascunhos do batedor', rascunhos), ...secao('Esperando você', espera)].join('\n');
  return { texto, contagens };
}

/**
 * Grava o resumo de `dia` (padrão: o dia anterior ao de `agora`). `soUmaVez`: se o arquivo já existe, não refaz.
 * Com `avisar` e algo no dia, manda o aviso (F2). Devolve { dia, arquivo, contagens, aviso? } ou null.
 */
export async function gerarResumo(repo, team, agora = Date.now(), { dia = null, soUmaVez = true, avisar = null } = {}) {
  const fuso = fusoDe(team);
  const d = dia || diaDe(inicioDoDia(agora, fuso) - 1, fuso);
  const arquivo = join(dirResumos(repo), `${d}.md`);
  if (soUmaVez && existsSync(arquivo)) return null;
  const { texto, contagens } = montarResumo(repo, team, d, agora);
  mkdirSync(dirResumos(repo), { recursive: true });
  writeFileSync(arquivo, `${texto}\n`);
  evento(repo, { tipo: 'resumo_dia', dia: d, ...contagens });
  let aviso;
  if (avisar && Object.values(contagens).some(Boolean)) {
    const r = await avisar({ projeto: nomeDoProjeto(repo), titulo: `Resumo de ${d}`, texto: `Entregas ${contagens.entregas}, reprovações ${contagens.reprovacoes}, lições ${contagens.licoes}, rascunhos ${contagens.rascunhos}, esperando você ${contagens.espera}`, gravidade: 'info' }).catch(() => null);
    aviso = { ok: !!r?.ok, configurado: !!r?.configurado };
  }
  return { dia: d, arquivo, contagens, ...(aviso ? { aviso } : {}) };
}

/** Resumo mais novo (dos últimos 2 dias), ou null: { dia, arquivo, texto, mtime }. */
export function ultimoResumo(repo, agora = Date.now()) {
  const dir = dirResumos(repo);
  if (!existsSync(dir)) return null;
  const nome = readdirSync(dir).filter((n) => /^\d{4}-\d{2}-\d{2}\.md$/.test(n)).sort().pop();
  if (!nome) return null;
  const arquivo = join(dir, nome);
  const mtime = statSync(arquivo).mtimeMs;
  const [ano, mes, dia] = nome.slice(0, 10).split('-').map(Number);
  const fimDoDia = new Date(ano, mes - 1, dia + 1).getTime();
  if (agora - fimDoDia > 2 * DIA_MS) return null;
  return { dia: nome.slice(0, 10), arquivo, texto: readFileSync(arquivo, 'utf8').slice(0, 20000), mtime };
}

// ---------------------------------------------------------------- fontes da caixa (F3)
const teamDe = (repo, ctx) => { try { return ctx?.team ? ctx.team() : lerTeam(repo); } catch { return lerTeam(repo); } };

// Textos dos itens na caixa, no idioma de quem consulta (ctx.idioma; o portal e o Estúdio mandam pt, en ou es).
const TEXTOS = {
  pt: { foraDoEstudio: 'aprovado fora do Estúdio: confirme', rascunho: 'batedor · {area}', conferir: 'Conferir a entrega de {slug}', protegida: 'tocou área protegida: {lista}', amostra: 'amostra das entregas automáticas ({p}%)', resumo: 'Resumo do dia {dia}', linha: 'Entregas: {0} · Reprovações: {1} · Lições novas: {2} · Rascunhos do batedor: {3} · Esperando você: {4}' },
  en: { foraDoEstudio: 'approved outside the Studio: confirm', rascunho: 'scout · {area}', conferir: 'Check the delivery of {slug}', protegida: 'touched a protected area: {lista}', amostra: 'sample of automatic deliveries ({p}%)', resumo: 'Daily summary {dia}', linha: 'Deliveries: {0} · Rejections: {1} · New lessons: {2} · Scout drafts: {3} · Waiting for you: {4}' },
  es: { foraDoEstudio: 'aprobado fuera del Estudio: confirma', rascunho: 'explorador · {area}', conferir: 'Revisar la entrega de {slug}', protegida: 'tocó un área protegida: {lista}', amostra: 'muestra de las entregas automáticas ({p}%)', resumo: 'Resumen del día {dia}', linha: 'Entregas: {0} · Rechazos: {1} · Lecciones nuevas: {2} · Borradores del explorador: {3} · Esperándote: {4}' },
};
const AREAS_TXT = {
  pt: { seguranca: 'segurança', testes: 'testes', arquitetura: 'arquitetura', desempenho: 'desempenho', bugs: 'bugs', experiencia: 'experiência', documentacao: 'documentação', dependencias: 'dependências' },
  en: { seguranca: 'security', testes: 'tests', arquitetura: 'architecture', desempenho: 'performance', bugs: 'bugs', experiencia: 'experience', documentacao: 'documentation', dependencias: 'dependencies' },
  es: { seguranca: 'seguridad', testes: 'pruebas', arquitetura: 'arquitectura', desempenho: 'rendimiento', bugs: 'errores', experiencia: 'experiencia', documentacao: 'documentación', dependencias: 'dependencias' },
};
/** Texto do item no idioma do pedido (sem idioma conhecido, pt). */
export function textoCaixa(chave, vars = {}, idioma = 'pt') {
  const t = (TEXTOS[idioma] || TEXTOS.pt)[chave] || TEXTOS.pt[chave] || chave;
  return t.replace(/\{(\w+)\}/g, (m, k) => (vars[k] ?? m));
}

/** Rascunhos do batedor que esperam o dono decidir (aprovar, editar ou apagar = recusar). */
export function fonteRascunhos(repo, agora = Date.now(), ctx = null) {
  const areas = AREAS_TXT[ctx?.idioma] || AREAS_TXT.pt;
  return rascunhosPendentes(repo).map((r) => ({ tipo: 'rascunho_batedor', gravidade: 'baixa', slug: r.slug, marca: r.chave, titulo: r.titulo, detalhe: textoCaixa('rascunho', { area: areas[r.area] || r.area || '?' }, ctx?.idioma), desde: r.criado, link: `?slug=${r.slug}&aprovar=1` }));
}

/** Entregas para conferir: área protegida é média; amostra é baixa. O link abre a demanda com a conferência. */
export function fonteConferir(repo, agora = Date.now(), ctx = null) {
  const team = teamDe(repo, ctx);
  return entregasParaConferir(repo, team, agora).map((c) => ({
    tipo: 'conferir_entrega', gravidade: c.motivo === 'protegida' ? 'media' : 'baixa', slug: c.slug, marca: c.commit || c.quando,
    titulo: textoCaixa('conferir', { slug: c.slug }, ctx?.idioma), detalhe: c.motivo === 'protegida' ? textoCaixa('protegida', { lista: c.protegidos.slice(0, 5).join(', ') }, ctx?.idioma) : textoCaixa('amostra', { p: Math.round(taxaDe(team) * 100) }, ctx?.idioma),
    desde: c.quando, link: `?slug=${c.slug}&conferir=1`,
  }));
}

/** O resumo do dia mais novo, enquanto tiver menos de 2 dias. */
export function fonteResumo(repo, agora = Date.now(), ctx = null) {
  const r = ultimoResumo(repo, agora);
  if (!r) return [];
  const linha = r.texto.split('\n').find((x) => /^Entregas:/.test(x)) || '';
  const n = linha.match(/\d+/g) || [];
  return [{ tipo: 'resumo_dia', gravidade: 'baixa', marca: r.dia, titulo: textoCaixa('resumo', { dia: r.dia }, ctx?.idioma), detalhe: n.length === 5 ? textoCaixa('linha', n, ctx?.idioma) : linha, desde: new Date(r.mtime).toISOString(), link: `?resumo=${r.dia}` }];
}

/** Para a integração com a F3: `for (const f of FONTES_CAIXA) registrarFonte(f)` em caixa.mjs. */
export const FONTES_CAIXA = [fonteRascunhos, fonteConferir, fonteResumo];
