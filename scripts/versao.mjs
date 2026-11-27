#!/usr/bin/env node
// Sobe a versão do projeto em todos os lugares de uma vez: node scripts/versao.mjs 0.3.0
// Depois: commit na branch, PR, merge na main e tag vX.Y.Z no commit de merge (ver README, "Versões").
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
export const ARQUIVOS = ['package.json', 'plugin/.claude-plugin/plugin.json', 'plugin/agy-plugin/plugin.json', 'plugin/estudio/package.json'];

export function versoes() {
  return Object.fromEntries(ARQUIVOS.map((a) => [a, JSON.parse(readFileSync(join(RAIZ, a), 'utf8')).version]));
}

function trocarVersao(arq, nova) {
  const caminho = join(RAIZ, arq);
  const texto = readFileSync(caminho, 'utf8');
  // Troca só o primeiro "version" (o do pacote), preservando a formatação do arquivo.
  writeFileSync(caminho, texto.replace(/("version"\s*:\s*")[^"]+(")/, `$1${nova}$2`));
}

/** Seção da versão no CHANGELOG.md (sem o título), para as notas da release no GitHub. */
export function notas(versao) {
  const linhas = readFileSync(join(RAIZ, 'CHANGELOG.md'), 'utf8').split(/\r?\n/);
  const ini = linhas.findIndex((l) => l.startsWith(`## [${versao}]`));
  if (ini < 0) throw new Error(`versão ${versao} não está no CHANGELOG.md`);
  const fim = linhas.findIndex((l, i) => i > ini && (/^## \[/.test(l) || /^\[\d/.test(l)));
  return `${linhas.slice(ini + 1, fim < 0 ? undefined : fim).join('\n').trim()}\n\nChangelog completo: CHANGELOG.md\n`;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1] && process.argv[2] === 'notas') {
  // node scripts/versao.mjs notas X.Y.Z > notas.md
  process.stdout.write(notas(process.argv[3]));
} else if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const nova = process.argv[2];
  if (!/^\d+\.\d+\.\d+$/.test(nova || '')) {
    console.error('uso: node scripts/versao.mjs X.Y.Z');
    process.exit(1);
  }
  for (const a of ARQUIVOS) trocarVersao(a, nova);
  // O lock do Estúdio repete a versão do pacote na raiz e em packages[""].
  const lock = join(RAIZ, 'plugin/estudio/package-lock.json');
  const l = JSON.parse(readFileSync(lock, 'utf8'));
  l.version = nova;
  if (l.packages?.['']) l.packages[''].version = nova;
  writeFileSync(lock, `${JSON.stringify(l, null, 2)}\n`);
  console.log(JSON.stringify({ ok: true, versao: nova, arquivos: [...ARQUIVOS, 'plugin/estudio/package-lock.json'] }));
}
