import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

export function lerEntrada() {
  try { return JSON.parse(readFileSync(0, 'utf8') || '{}'); } catch { return {}; }
}

/** Sobe a partir de `dir` até achar `.agy-sdlc/team.json`. Devolve a raiz do projeto adotado ou null. */
export function raizAdotada(dir) {
  let d = resolve(dir || process.cwd());
  for (let i = 0; i < 40; i++) {
    if (existsSync(join(d, '.agy-sdlc', 'team.json'))) return d;
    const pai = dirname(d);
    if (pai === d) return null;
    d = pai;
  }
  return null;
}
