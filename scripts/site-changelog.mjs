// Gera site/changelog.json (CHANGELOG.md, português) e site/changelog-en.json (CHANGELOG.en.md, inglês).
// A página mostra as versões no idioma dela, sem duplicar o texto.
// Uso: node scripts/site-changelog.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');

/** CHANGELOG (Keep a Changelog) → [{ versao, data, intro, secoes: [{ titulo, itens: [md] }] }] */
export function lerChangelog(md) {
  const versoes = [];
  let v = null, s = null, item = null;
  for (const linha of md.split('\n')) {
    const cab = linha.match(/^## \[(\d+\.\d+\.\d+)\] - (\d{4}-\d{2}-\d{2})/);
    if (cab) { v = { versao: cab[1], data: cab[2], intro: '', secoes: [] }; versoes.push(v); s = null; item = null; continue; }
    if (!v || /^\[\d/.test(linha)) continue;
    const sec = linha.match(/^### (.+)/);
    if (sec) { s = { titulo: sec[1].trim(), itens: [] }; v.secoes.push(s); item = null; continue; }
    if (!s) { if (linha.trim()) v.intro += (v.intro ? ' ' : '') + linha.trim(); continue; }
    if (/^- /.test(linha)) { item = linha.slice(2).trim(); s.itens.push(item); continue; }
    if (/^\s+\S/.test(linha) && s.itens.length) s.itens[s.itens.length - 1] += '\n' + linha.replace(/^\s{2}/, '');
  }
  return versoes;
}

if (process.argv[1]?.endsWith('site-changelog.mjs')) {
  for (const [fonte, saida] of [['CHANGELOG.md', 'changelog.json'], ['CHANGELOG.en.md', 'changelog-en.json']]) {
    const versoes = lerChangelog(readFileSync(join(raiz, fonte), 'utf8'));
    writeFileSync(join(raiz, 'site', saida), JSON.stringify(versoes));
    console.log(`site/${saida}: ${versoes.length} versões`);
  }
}
