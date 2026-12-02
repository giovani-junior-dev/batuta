// Lint: toda chamada de processo filho precisa de `windowsHide: true`. O hub roda solto, sem console; no Windows cada
// git/taskkill/powershell sem essa opção abre uma janela de terminal (o Estúdio abria uma a cada 60 s).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';

const RAIZ = join(import.meta.dirname, '..');
const PASTAS = ['plugin', 'scripts', 'tests'];
const CHAMADA = /(?<![\w.$])(spawn|spawnSync|execFile|execFileSync|exec|execSync|fork)\s*\(/g;

function arquivos(pasta) {
  const saida = [];
  for (const e of readdirSync(pasta, { withFileTypes: true })) {
    if (e.name === 'node_modules' || e.name.startsWith('.')) continue;
    const c = join(pasta, e.name);
    if (e.isDirectory()) saida.push(...arquivos(c));
    else if (/\.(mjs|cjs|js)$/.test(e.name)) saida.push(c);
  }
  return saida;
}

// Argumentos da chamada até o parêntese que fecha (strings e template literals contam como texto opaco).
function argumentos(src, ini) {
  let nivel = 1, i = ini;
  while (i < src.length && nivel > 0) {
    const ch = src[i];
    if (ch === '"' || ch === "'" || ch === '`') {
      const q = ch; i++;
      while (i < src.length && src[i] !== q) i += src[i] === '\\' ? 2 : 1;
    } else if (ch === '(') nivel++;
    else if (ch === ')') nivel--;
    i++;
  }
  return src.slice(ini, i - 1);
}

export function semWindowsHide() {
  const achados = [];
  for (const arq of PASTAS.flatMap((p) => arquivos(join(RAIZ, p)))) {
    const src = readFileSync(arq, 'utf8');
    // Só os nomes que o arquivo importa de child_process (um `exec` local ou um regex com "spawn" não contam).
    const nomes = new Set();
    for (const i of src.matchAll(/\{([^}]*)\}\s*(?:from\s*|=\s*(?:await\s+import|require)\s*\(\s*)['"](?:node:)?child_process['"]/g)) {
      for (const n of i[1].split(',')) { const nome = n.trim().split(/\s+as\s+|\s*:\s*/).pop(); if (nome) nomes.add(nome); }
    }
    for (const m of src.matchAll(CHAMADA)) {
      if (!nomes.has(m[1])) continue;
      const antes = src.slice(src.lastIndexOf('\n', m.index) + 1, m.index);
      if (/^\s*(\/\/|\*)/.test(antes) || /\bfunction\s*$/.test(antes)) continue;
      const args = argumentos(src, m.index + m[0].length);
      if (!/windowsHide\s*:\s*true/.test(args)) achados.push(`${relative(RAIZ, arq).replaceAll('\\', '/')}:${src.slice(0, m.index).split('\n').length} ${m[1]}(`);
    }
  }
  return achados;
}

test('windowsHide: toda chamada de processo filho esconde a janela no Windows', () => {
  assert.deepEqual(semWindowsHide(), []);
});
