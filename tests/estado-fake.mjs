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
