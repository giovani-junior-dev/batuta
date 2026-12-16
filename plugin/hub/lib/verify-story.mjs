// W1 (etapa 6): o verify por dev em qualquer projeto. O mapa de afetados (afetados.mjs) só conhece `tests/*.test.mjs` com import JS;
// fora desse caso (Python, Go, testes em src/**) a prova do dev é a suíte da story: o aceite da própria story mais os aceites das
// stories anteriores da demanda. Sem aceite conhecido, roda o verify.cmd completo do team.json. Nunca "nada a rodar".
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { qualidadeDoTeam, comandoDeAceite } from './aceite.mjs';

const rel = (f) => String(f).replace(/\\/g, '/').replace(/^\.\//, '');

/** Testes de aceite da story em curso e das anteriores (p.aceites_fases, gravado pelo estágio aceite), sem repetição. */
export function aceitesDaDemanda(p) {
  const lista = [];
  for (const f of Object.values(p?.aceites_fases || {})) for (const a of f?.arquivos || []) lista.push(rel(a));
  for (const a of p?.aceite?.testes?.length ? p.aceite.testes : p?.aceite?.arquivos || []) lista.push(rel(a));
  return [...new Set(lista)];
}

/** { cmd, arquivos } da suíte da story que existe na pasta `wt`; null sem aceite conhecido, sem comando ou sem nenhum arquivo. */
export function suiteDaStory(wt, p, team) {
  const q = qualidadeDoTeam(team) || (p?.aceite?.comando ? { cmd: String(p.aceite.comando) } : null);
  if (!q?.cmd) return null;
  const arquivos = aceitesDaDemanda(p).filter((a) => existsSync(join(wt, a)));
  if (!arquivos.length) return null;
  return { cmd: comandoDeAceite(q, arquivos), arquivos };
}

/** Junta os verifys de um dev: o primeiro que não passou vence (timeout antes de fail); passando todos, soma a duração. */
export function combinarVerifys(partes) {
  const ruim = partes.find((v) => v.status === 'timeout') || partes.find((v) => v.status !== 'pass');
  if (ruim) return partes.length > 1 ? { ...ruim, saida: partes.map((v) => v.saida).filter(Boolean).join('\n---\n') } : ruim;
  return { ...partes[0], duracao_s: Math.round(partes.reduce((s, v) => s + (v.duracao_s || 0), 0) * 10) / 10, saida: partes.map((v) => v.saida).filter(Boolean).join('\n---\n') };
}
