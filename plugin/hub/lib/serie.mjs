// Rodadas de ajustes em série: demanda nova que corrige uma concluída há pouco (team.json → revisao.janela_serie_h).
// Só dois sinais contam, para não confundir com plano em etapas:
//   - marcador explícito no intent: "Corrige: <slug>" (o orquestrador usa ao abrir correção de uma demanda concluída);
//   - slug "<base>-N" com N de 1 a 9 e o mesmo intent de origem (título do intent igual; sem intent próprio, vale o da base).
// "Depende de" e citação solta do slug não contam. Vale a concluída mais recente. serie = 1 + a série dela.
// Da 2ª em diante, o init avisa o dono (evento rodadas_em_serie e item na caixa); não barra.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { lerJson } from './util.mjs';

export const SERIE_ALERTA = 2;
const ler = (arq) => { try { return existsSync(arq) ? readFileSync(arq, 'utf8').slice(0, 200000) : null; } catch { return null; } };
const quando = (p) => Math.max(Date.parse(p.atualizado) || 0, ...(Array.isArray(p.historico) ? p.historico : []).map((h) => Date.parse(h?.fim) || 0));
const normal = (t) => String(t).normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/\s+/g, ' ').trim();
const SLUG = /^[\w.-]{1,80}$/;

/** Slug do marcador "Corrige: <slug>" do intent, ou null. */
export function marcadorCorrige(texto) {
  // "Corrige: x", "**Corrige:** x", "**Corrige**: x", "- Corrige: `x`", "Corrige: x (texto)"; só no começo da linha.
  // Caminho ("specs/x", "specs\x\") vale o último segmento.
  const m = String(texto ?? '').match(/^[ \t>*_-]*Corrige\**_*[ \t]*:[ \t]*\**_*[ \t]*[`"']?([\w./\\-]{1,200})/mi);
  const slug = m ? m[1].split(/[\\/]+/).filter(Boolean).pop() : null;
  return slug && /^[\w.-]{1,80}$/.test(slug) ? slug : null;
}

/** Título do intent (a linha "# Intent: ..."), normalizado, ou null sem intent. */
function tituloIntent(repo, slug) {
  const t = ler(join(repo, 'intent', `${slug}.md`));
  if (t === null) return null;
  const m = t.match(/^#\s*(?:Intent:\s*)?(.+)$/m);
  return m ? normal(m[1]) : '';
}

/** { de, serie } da demanda que esta corrige, ou null. */
export function seguimentoDe(repo, slug, team, agora = Date.now()) {
  const janela = (Number(team?.revisao?.janela_serie_h) > 0 ? Number(team.revisao.janela_serie_h) : 24) * 3600000;
  const concluida = (outro) => {
    if (!SLUG.test(outro) || outro === slug) return null;
    let p;
    try { p = lerJson(join(repo, 'specs', outro, 'pipeline.json'), null); } catch { p = null; }
    if (!p || p.estado !== 'concluido') return null;
    const t = quando(p);
    return t && agora - t <= janela ? { de: outro, serie: (Number.isInteger(p.serie) ? p.serie : 0) + 1, t } : null;
  };
  const marcada = marcadorCorrige(ler(join(repo, 'intent', `${slug}.md`)));
  if (marcada) { const c = concluida(marcada); if (c) return { de: c.de, serie: c.serie }; }
  const m = slug.match(/^(.+)-([1-9])$/);
  if (!m) return null;
  const base = m[1];
  const origem = (s) => tituloIntent(repo, s) ?? tituloIntent(repo, base) ?? '';
  const minha = origem(slug);
  let melhor = null;
  for (const outro of [base, ...Array.from({ length: 9 }, (_, i) => `${base}-${i + 1}`)]) {
    const c = concluida(outro);
    if (!c || origem(outro) !== minha) continue;
    if (!melhor || c.t > melhor.t) melhor = c;
  }
  return melhor ? { de: melhor.de, serie: melhor.serie } : null;
}

export const textoSerie = (serie) => `rodadas de ajustes em série: ${serie}`;
