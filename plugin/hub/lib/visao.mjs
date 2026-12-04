// Visão do projeto: VISION.md na raiz, escrito pelo dono. O orquestrador confere o intent contra ela antes da SPEC, a
// lente de arquitetura recebe a seção Arquitetura, os freios somam as Áreas protegidas e o batedor só roda com ela.
//   # Visão
//   Uma frase sobre o produto.
//   ## Objetivos | Usuários | Princípios | Arquitetura | Fora do escopo | Barra de qualidade | Áreas protegidas
// Seção com outro nome é ignorada (aceita os nomes em pt, en e es). Sem arquivo, a visão é null.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const SECOES = ['objetivos', 'usuarios', 'principios', 'arquitetura', 'fora', 'qualidade', 'protegidas'];
/** Título de cada seção no modelo (pt). */
export const TITULOS = { objetivos: 'Objetivos', usuarios: 'Usuários', principios: 'Princípios', arquitetura: 'Arquitetura', fora: 'Fora do escopo', qualidade: 'Barra de qualidade', protegidas: 'Áreas protegidas' };
export const MAX_BYTES = 64 * 1024;

const sem = (t) => String(t).normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/\s+/g, ' ').trim();
const NOMES = {
  objetivos: ['objetivos', 'objetivo', 'goals', 'objectives', 'objetivos del producto'],
  usuarios: ['usuarios', 'users', 'publico'],
  principios: ['principios', 'principles'],
  arquitetura: ['arquitetura', 'architecture', 'arquitectura'],
  fora: ['fora do escopo', 'out of scope', 'fuera del alcance', 'fuera de alcance', 'non-goals'],
  qualidade: ['barra de qualidade', 'quality bar', 'barra de calidad', 'qualidade'],
  protegidas: ['areas protegidas', 'protected areas'],
};
const chaveDe = (titulo) => SECOES.find((k) => NOMES[k].includes(sem(titulo).replace(/[:.]$/, ''))) || null;

/** O arquivo do modelo (templates/project/VISION.md). */
export const arqModelo = () => join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'templates', 'project', 'VISION.md');
export const modeloVisao = () => readFileSync(arqModelo(), 'utf8');
export const arqVisao = (repo) => join(repo, 'VISION.md');

// Comentário HTML e linha só de exemplo ("<...>", "- <...>") não contam como conteúdo.
const conteudo = (t) => String(t || '').replace(/<!--[\s\S]*?(-->|$)/g, '').split('\n').filter((l) => !/^\s*(?:[-*]\s*)?<[^>]*>\s*$/.test(l)).join('\n').trim();

/**
 * Texto do VISION.md → { titulo, frase, secoes: { <chave>: texto }, ignoradas: [títulos], preenchida }.
 * `preenchida`: Objetivos tem texto de verdade (o modelo recém-criado pelo adopt não conta).
 */
export function lerTextoVisao(texto) {
  const linhas = String(texto ?? '').replace(/^﻿/, '').replace(/\r/g, '').split('\n');
  const secoes = {};
  const ignoradas = [];
  let titulo = '';
  const frase = [];
  let atual = null; // null: antes da 1a seção; '' : seção ignorada
  let cerca = false;
  for (const l of linhas) {
    if (/^\s*(```|~~~)/.test(l)) cerca = !cerca;
    const h1 = !cerca && /^#\s+(.+)$/.exec(l);
    const h2 = !cerca && /^##\s+(.+?)\s*#*\s*$/.exec(l);
    if (h1 && !titulo && atual === null) { titulo = h1[1].trim(); continue; }
    if (h2) {
      const k = chaveDe(h2[1]);
      if (k && !(k in secoes)) { atual = k; secoes[k] = ''; } else { atual = ''; if (!k) ignoradas.push(h2[1].trim().slice(0, 80)); }
      continue;
    }
    if (atual === null) frase.push(l);
    else if (atual) secoes[atual] += `${l}\n`;
  }
  for (const k of Object.keys(secoes)) secoes[k] = conteudo(secoes[k]);
  return { titulo, frase: conteudo(frase.join('\n')), secoes, ignoradas, preenchida: !!secoes.objetivos };
}

/** VISION.md do projeto, lido e separado em seções; sem arquivo (ou ilegível), null. */
export function lerVisao(repo) {
  const arq = arqVisao(repo);
  if (!existsSync(arq)) return null;
  try { return { ...lerTextoVisao(readFileSync(arq, 'utf8').slice(0, MAX_BYTES)), arquivo: arq }; } catch { return null; }
}

/** Itens de lista de uma seção ("- x", "* x", "1. x"), sem crases; o resto da linha também vale se não for lista. */
export function itensDaSecao(texto) {
  return String(texto || '').split('\n').map((l) => l.replace(/^\s*(?:[-*+]|\d+[.)])\s+/, '').replace(/`/g, '').trim()).filter(Boolean);
}

/** O Estúdio grava a visão que o dono escreveu (texto, até 64 KB, sem NUL). */
export function salvarVisao(repo, texto) {
  if (typeof texto !== 'string' || Buffer.byteLength(texto) > MAX_BYTES || /\0/.test(texto)) throw Object.assign(new Error('visão inválida: texto de até 64 KB'), { codigo: 'texto' });
  writeFileSync(arqVisao(repo), texto.replace(/\r\n/g, '\n'));
  return lerTextoVisao(texto);
}

/** Bloco de dado para prompt: o texto da seção sem como fechar o bloco nem abrir outro. */
export const blocoVisao = (texto, max = 4000) => String(texto || '').slice(0, max).replace(/</g, '‹').replace(/>/g, '›');
