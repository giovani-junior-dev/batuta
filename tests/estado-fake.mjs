// Contadores do agy falso: um arquivo por chave em <arq>.d/, incrementado por append (atômico entre processos).
import { appendFileSync, existsSync, mkdirSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

export function lerEstadoFake(arq) {
  const d = `${arq}.d`;
  const e = {};
  if (!arq || !existsSync(d)) return e;
  for (const k of readdirSync(d)) e[decodeURIComponent(k)] = statSync(join(d, k)).size;
  return e;
}

export function contarFake(arq, chave) {
  if (!arq) return 1;
  const d = `${arq}.d`;
  mkdirSync(d, { recursive: true });
  const a = join(d, encodeURIComponent(chave));
  appendFileSync(a, 'x');
  return statSync(a).size;
}

// Estados de exemplo da fábrica 3D, no formato do SSE do Estúdio. Cada chamada devolve um objeto novo.
const no = (id, estado, extra = {}) => {
  const papel = id.replace(/-\d+$/, '');
  return { id, tipo: 'agente', papel, titulo: id, sub: '', motor: 'agy', persona: `sdlc-${papel}`, estado, status: estado, statusChave: estado, run: 'build-1', modelo: 'gemini-4-hydrogen-high', acao: null, bloqueadoPor: null, desde: '2026-12-02T12:00:00.000Z', ate: null, linhas: [], x: 20, y: 20, w: 460, h: 290, ...extra };
};
const orq = (estado, extra = {}) => ({ ...no('orq', estado), tipo: 'terminal', papel: undefined, titulo: 'Orquestrador', motor: 'Claude', persona: 'orquestrador', modelo: undefined, run: undefined, desde: undefined, ...extra });
const hub = (estado) => ({ ...no('hub', estado), tipo: 'hub', papel: undefined, titulo: 'Hub', motor: 'node', modelo: undefined, run: undefined, desde: undefined });
const passou = (estagio, resultado = 'pass') => ({ estagio, tentativa: 1, resultado, motivo: '', inicio: '2026-12-02T12:00:00.000Z', fim: '2026-12-02T12:05:00.000Z', run: `${estagio}-1` });
const estadoFabrica = (nos, grafo = {}, extra = {}) => {
  const g = { slug: 'todo', estado: 'rodando', estagio: 'build', estagios: ['build', 'review', 'e2e', 'document', 'aprovar'], tentativa: 1, motivo: null, branch: 'feat/todo', base: 'main', rodando: true, historico: [], atualizado: '2026-12-02T12:05:00.000Z', entrega: null, donosGaps: [], nos, fios: [], ...grafo };
  return { versao: '0.0.0', repo: '/proj/app', demandas: [{ slug: g.slug, estado: g.estado, estagio: g.estagio, tentativa: g.tentativa, atualizado: g.atualizado, entregue: false }], ausente: null, vez: { vez: 'agentes' }, alertas: [], orq: { vivo: true, ocupado: false, atividade: null }, nav: null, grafo: g, ...extra };
};

/** Build com 3 devs; dois com ação recente, um sem. */
export const buildCom3Devs = () => estadoFabrica([
  orq('monitorando'), no('dev-1', 'ativo', { acao: { tipo: 'editar', texto: 'Editar src/app.js' } }),
  no('dev-2', 'ativo', { motor: 'OpenCode', modelo: 'opencode-go/glm-5.3-flash · max', acao: { tipo: 'rodar', texto: 'Rodar npm test' } }), no('dev-3', 'ativo'), hub('fila'),
]);
/** A revisão reprovou e a correção é do dev-2, que já voltou a trabalhar. */
export const reprovacaoComGaps = () => estadoFabrica([
  orq('monitorando'), no('dev-1', 'ok', { ate: '2026-12-02T12:04:00.000Z' }), no('dev-2', 'ativo', { run: 'build-2', acao: { tipo: 'editar', texto: 'Editar src/lista.js' } }),
  no('dev-3', 'ok', { ate: '2026-12-02T12:03:00.000Z' }), hub('ok'), no('reviewer', 'reprovado', { run: 'review-1' }),
], { tentativa: 2, historico: [passou('build'), passou('review', 'fail')], donosGaps: ['dev-2'] });
/** Tudo entregue, o orquestrador revisando. */
export const aguardandoAprovacao = () => estadoFabrica([
  orq('aprovando'), no('dev-1', 'ok'), no('dev-2', 'ok'), no('dev-3', 'ok'), hub('ok'), no('reviewer', 'ok', { run: 'review-1' }), no('tester', 'ok', { run: 'e2e-1' }), no('document', 'ok', { run: 'document-1' }),
], { estado: 'aguardando_aprovacao', estagio: 'aprovar', rodando: false, historico: ['build', 'review', 'e2e', 'document'].map((e) => passou(e)) }, { vez: { vez: 'orquestrador' } });
