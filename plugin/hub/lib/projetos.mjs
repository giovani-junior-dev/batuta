// Registro dos projetos que o portal conhece: nome → pasta do repo. Porta, pid e token NÃO ficam aqui:
// a fonte é o .agy-sdlc/estudio-servidor.json de cada projeto (o Estúdio grava ao subir).
// Onde: $AGY_SDLC_HOME/projetos.json (padrão ~/.agy-sdlc). Também entram as pastas de $AGY_SDLC_PROJETOS
// (pastas-mãe separadas por vírgula, ex.: /home/agy/projetos): todo subdiretório com .agy-sdlc/team.json.
import { existsSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, join, resolve } from 'node:path';
import { gravarJson, lerJson } from './util.mjs';

export const NOME_PROJETO = /^[a-z0-9][a-z0-9-]{0,40}$/;
// Caminhos do próprio portal: nenhum projeto pode se chamar assim.
const RESERVADOS = new Set(['api', 'portal', 'favicon.ico', 'marcas', 'vendor', 'mod-portal']);

export const homeAgy = () => process.env.AGY_SDLC_HOME || join(homedir(), '.agy-sdlc');
const arqRegistro = () => join(homeAgy(), 'projetos.json');

/** Nome do projeto no portal: team.json → estudio.nome, senão a pasta em minúsculas sem acento. */
export function nomeDoProjeto(repo) {
  const team = lerJson(join(repo, '.agy-sdlc', 'team.json'), {}) || {};
  const pedido = String(team.estudio?.nome || '').trim();
  if (pedido && NOME_PROJETO.test(pedido) && !RESERVADOS.has(pedido)) return pedido;
  const base = basename(resolve(repo)).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 41) || 'projeto';
  return RESERVADOS.has(base) ? `${base}-projeto` : base;
}

const mesmo = (a, b) => resolve(a).toLowerCase() === resolve(b).toLowerCase();

/** Todos os projetos: { nome: repo }. Registro + pastas varridas; nome repetido ganha sufixo -2, -3... */
export function listarProjetos() {
  const reg = lerJson(arqRegistro(), {}) || {};
  const out = {};
  const por = (repo) => Object.entries(out).find(([, r]) => mesmo(r, repo))?.[0];
  const incluir = (repo) => {
    if (!existsSync(join(repo, '.agy-sdlc')) || por(repo)) return;
    let nome = nomeDoProjeto(repo);
    for (let i = 2; out[nome]; i++) nome = `${nomeDoProjeto(repo)}-${i}`;
    out[nome] = repo;
  };
  for (const [nome, repo] of Object.entries(reg)) {
    if (!NOME_PROJETO.test(nome) || typeof repo !== 'string' || !existsSync(join(repo, '.agy-sdlc')) || por(repo) || out[nome]) continue;
    out[nome] = repo;
  }
  for (const raiz of String(process.env.AGY_SDLC_PROJETOS || '').split(',').map((s) => s.trim()).filter(Boolean)) {
    if (!existsSync(raiz)) continue;
    for (const d of readdirSync(raiz, { withFileTypes: true })) if (d.isDirectory() && existsSync(join(raiz, d.name, '.agy-sdlc', 'team.json'))) incluir(join(raiz, d.name));
  }
  return out;
}

/** Tira o projeto do registro (a pasta é apagada por quem chama). */
export function removerProjeto(nome) {
  const reg = lerJson(arqRegistro(), {}) || {};
  if (reg[nome]) { delete reg[nome]; gravarJson(arqRegistro(), reg); }
}

/** Registra o projeto (idempotente). Devolve o nome usado no portal. */
export function registrarProjeto(repo) {
  const reg = lerJson(arqRegistro(), {}) || {};
  const ja = Object.entries(reg).find(([, r]) => typeof r === 'string' && mesmo(r, repo));
  if (ja) return ja[0];
  const base = nomeDoProjeto(repo);
  let nome = base;
  for (let i = 2; reg[nome] && !mesmo(reg[nome], repo); i++) nome = `${base}-${i}`;
  reg[nome] = resolve(repo);
  gravarJson(arqRegistro(), reg);
  return nome;
}
