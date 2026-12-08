import { appendFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

const TEXTO_INFRA = /\binfra:|nao abriu sessao|não abriu sessão|caiu|nao retomou|não retomou|travado|sem resultado|terminou sem resultado|cota|api do modelo|motor fora|verify.{0,30}(timeout|estourou)|tempo_maximo/i;
const TEXTO_AMBIENTE = /app não respondeu em|app.{0,30}(?:falha|fora do ar)|health.{0,20}\b5\d\d\b|(?:HTTP|status|c[oó]digo|code)\s*:?\s*5\d\d\b|\b5\d\d\s+(?:Bad Gateway|Service Unavailable|Internal Server Error|Gateway Time-?out)|EADDRINUSE|EPERM|Cannot find module|command not found/i;

export function tipoDaFalha({ estagio = '', erro = '', motivo = '', resultado, health } = {}) {
  const r = resultado && typeof resultado === 'object' ? resultado : {};
  const texto = [erro, motivo].filter(Boolean).join(' ');
  if (r.bloqueio_tipo === 'ambiente') return 'ambiente';
  // Bloqueio de SPEC/acesso é do agente, mesmo que o texto cite "500", "timeout" ou "caiu".
  if (r.status === 'bloqueado') return 'agente';
  if (TEXTO_AMBIENTE.test(texto) || Number(health?.status ?? health) >= 500) return 'ambiente';
  if (TEXTO_INFRA.test(texto) || (estagio === 'build' && /verify.{0,30}(timeout|estourou)/i.test(texto))) return 'infra';
  if (r.status === 'bloqueado' && (r.bloqueio_tipo === 'spec' || r.bloqueio_tipo === 'acesso' || !r.bloqueio_tipo)) return 'agente';
  return 'codigo';
}

export const CASOS_FALHA = [
  { entrada: { motivo: 'agy caiu' }, tipo: 'infra' },
  { entrada: { motivo: 'não abriu sessão ACP' }, tipo: 'infra' },
  { entrada: { motivo: 'agente travado no watchdog' }, tipo: 'infra' },
  { entrada: { motivo: 'sem resultado.json' }, tipo: 'infra' },
  { entrada: { motivo: 'cota do modelo esgotada' }, tipo: 'infra' },
  { entrada: { motivo: 'motor fora do ar' }, tipo: 'infra' },
  { entrada: { estagio: 'build', motivo: 'verify estourou o tempo' }, tipo: 'infra' },
  { entrada: { motivo: 'app não respondeu em http://localhost' }, tipo: 'ambiente' },
  { entrada: { health: { status: 502 } }, tipo: 'ambiente' },
  { entrada: { motivo: 'EADDRINUSE: address already in use' }, tipo: 'ambiente' },
  { entrada: { motivo: 'EPERM: operation not permitted' }, tipo: 'ambiente' },
  { entrada: { motivo: 'Cannot find module express' }, tipo: 'ambiente' },
  { entrada: { resultado: { status: 'bloqueado', bloqueio_tipo: 'ambiente' } }, tipo: 'ambiente' },
  { entrada: { resultado: { status: 'bloqueado', bloqueio_tipo: 'spec' } }, tipo: 'agente' },
  { entrada: { motivo: 'critério de produto falhou' }, tipo: 'codigo' },
];

const HOSTS_LOCAIS = new Set(['localhost', '127.0.0.1', '[::1]', '::1']);
export function urlLocal(url) {
  try { const u = new URL(url); return ['http:', 'https:'].includes(u.protocol) && HOSTS_LOCAIS.has(u.hostname.toLowerCase()); } catch { return false; }
}

/**
 * GET no health do app, só em localhost (o team.json é texto de projeto: não vira SSRF) e sem seguir redirect:
 * 3xx para dentro do localhost conta como vivo; para fora, é falha. Devolve { ok, status } ou { ok:false, erro }.
 */
export async function sondarSaude(url, { buscar = fetch, timeoutMs = 3000 } = {}) {
  if (!urlLocal(url)) return { ok: false, status: null, erro: `health fora de localhost recusado: ${url}` };
  try {
    const r = await buscar(url, { signal: AbortSignal.timeout(timeoutMs), redirect: 'manual' });
    if (r.status >= 300 && r.status < 400) {
      const destino = r.headers?.get?.('location');
      let alvo = null;
      try { alvo = destino ? new URL(destino, url).href : null; } catch { /* inválido */ }
      if (!alvo || !urlLocal(alvo)) return { ok: false, status: r.status, erro: `redirect recusado: ${destino || '(sem location)'}` };
    }
    return { ok: r.status < 500, status: r.status };
  } catch (e) { return { ok: false, status: null, erro: e.message }; }
}

export function criterioDeAmbiente(criterio, quedas) {
  return (Number(quedas) > 0 || (Array.isArray(quedas) && quedas.length > 0)) && /\b5\d\d\b|timeout|ECONNREFUSED|conex[aã]o recusada|socket hang up/i.test(String(criterio?.observado || ''));
}

export function sentinelaDoApp({ url, intervaloS = 10, arquivo, relogio = {} }) {
  mkdirSync(dirname(arquivo), { recursive: true });
  const now = relogio.now || Date.now;
  const timer = relogio.setInterval || setInterval;
  const clear = relogio.clearInterval || clearInterval;
  const quedasRegistradas = [];
  const sondar = async () => {
    const t = now();
    const r = await sondarSaude(url);
    const dado = { t: new Date(t).toISOString(), ok: r.ok, ...(r.status != null ? { status: r.status } : {}), ...(r.erro ? { erro: r.erro } : {}) };
    appendFileSync(arquivo, `${JSON.stringify(dado)}\n`);
    if (!dado.ok) quedasRegistradas.push(dado);
  };
  const id = timer.call(relogio, sondar, intervaloS * 1000);
  return { parar: async () => { clear.call(relogio, id); }, quedas: () => quedasRegistradas.length, primeiraQueda: () => quedasRegistradas[0]?.t || null, sondar };
}
