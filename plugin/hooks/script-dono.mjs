// "Só o dono", script em arquivo (D-36, camada 2 do hook). O texto do comando não mostra o que um arquivo faz: o
// orquestrador poderia escrever um .mjs que apaga AGY_SDLC_ORQ do ambiente ou importa as libs do hub, e rodá-lo. Duas
// recusas, só na sessão do orquestrador (a marca AGY_SDLC_ORQ no ambiente do hook) ou com demanda rodando:
// - Write/Edit de script (.mjs .js .cjs .ts .ps1 .sh .cmd .bat .py) cujo conteúdo cita a marca, o hub, as libs do hub ou
//   tira variável do ambiente do processo filho;
// - Bash/PowerShell `node|python|pwsh|bash <arquivo>` em que o arquivo existe e tem esses termos.
// Defesa em profundidade, não sandbox: o orquestrador é um processo confiável e restrito. Fica de fora quem escreve o
// script por outro caminho (editor, `cat >` montado por partes, base64), código que monta os nomes em tempo de execução
// (`'AGY_'+'SDLC_ORQ'`) e binário. As libs do hub conferem a marca elas mesmas (exigirDono), o que cobre o import direto
// de quem não tirou a marca do ambiente; o resto fica no registro de eventos do hub.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, resolve, sep } from 'node:path';
import { comandosEmPosicao } from './dono.mjs';
import { naSessaoDoOrquestrador } from '../hub/lib/dono-sessao.mjs';

export const EXT_SCRIPT = /\.(mjs|js|cjs|ts|mts|cts|ps1|sh|cmd|bat|py)$/i;
const TERMOS = [
  [/AGY_SDLC/i, 'a marca AGY_SDLC_*'], [/agy-hub/i, 'o hub (agy-hub)'], [/hub[\\/]+lib\b/i, 'as libs do hub (hub/lib)'], [/dono-sessao/i, 'dono-sessao'],
  [/delete\s+process\.env\b/, 'delete process.env'], [/\bprocess\.env\s*=[^=]/, 'troca de process.env'], [/Remove-Item\s+['"]?Env:/i, 'Remove-Item Env:'],
  [/\bos\.environ\b[^\n]*\b(pop|clear|del)\b|\bdel\s+os\.environ\b/, 'os.environ'], [/\bunset\s+AGY/i, 'unset'], [/\benv\s*:\s*\{\s*\.\.\.process\.env\s*,\s*AGY/i, 'env: AGY...'],
];

/** O primeiro termo do dono que o texto de um script cita, ou null. */
export function scriptSuspeito(texto) {
  const t = String(texto || '');
  for (const [re, nome] of TERMOS) if (re.test(t)) return nome;
  return null;
}

/** Algum specs/<slug>/pipeline.json está rodando, aguardando ou bloqueado? */
export function demandaAtiva(raiz) {
  const dir = join(raiz, 'specs');
  if (!existsSync(dir)) return false;
  for (const s of readdirSync(dir)) {
    const arq = join(dir, s, 'pipeline.json');
    if (!existsSync(arq)) continue;
    try {
      const e = JSON.parse(readFileSync(arq, 'utf8')).estado;
      if (['rodando', 'aguardando_aprovacao', 'aguardando_infra', 'bloqueado'].includes(e)) return true;
    } catch { /* ignora */ }
  }
  return false;
}

/** A regra de script vale aqui? Na sessão do orquestrador (marca no ambiente) ou com demanda rodando. */
export const vale = (raiz, env = process.env) => naSessaoDoOrquestrador(env) || demandaAtiva(raiz);

/**
 * O arquivo é do plugin agy-sdlc instalado ou da árvore dele (hub/**, hooks/*), ou o tests/ do repo do próprio agy-sdlc?
 * O hub cita a marca e as libs porque é ele quem confere: rodá-lo (`node …/agy-hub.mjs status`) é o uso normal e não pode
 * ser negado. A raiz do plugin é a pasta que tem `.claude-plugin` e `hub/lib` (o repo, em `plugin/`, ou o cache do Claude).
 * Decisão: a cópia editada do hub, fora dessa árvore, segue negada pelo texto; a que for editada dentro dela, pela camada 2
 * (exigirDono nas libs). O orquestrador não escreve em plugin/** (código do produto) e o tests/ é do time que desenvolve.
 */
export function daArvoreDoPlugin(arq) {
  let d = dirname(resolve(arq));
  for (let i = 0; i < 12; i++) {
    const rel = resolve(arq).slice(d.length + 1).split(sep);
    if (existsSync(join(d, '.claude-plugin')) && existsSync(join(d, 'hub', 'lib')) && ['hub', 'hooks'].includes(rel[0])) return true;
    if (existsSync(join(d, 'plugin', '.claude-plugin')) && existsSync(join(d, 'plugin', 'hub', 'lib')) && (rel[0] === 'tests' || rel[0] === 'plugin' && ['hub', 'hooks'].includes(rel[1]))) return true;
    const pai = dirname(d);
    if (pai === d) break;
    d = pai;
  }
  return false;
}

const SCRIPTEIA = new Set(['node', 'nodejs', 'python', 'py', 'pwsh', 'powershell', 'bash', 'sh', 'zsh', 'deno', 'bun', 'cmd', 'perl', 'ruby', 'php', 'tsx', 'ts-node']);
const GRAVA_SCRIPT = /(>>?|\btee\b|\b(Set-Content|Out-File|Add-Content|sc|ac)\b)[^\n;|&]*?\.(mjs|js|cjs|ts|ps1|sh|cmd|bat|py)\b/i;

/**
 * Motivo para negar o comando que roda um script que mexe no que é do dono, ou que grava um script assim; senão null.
 * `cwd`: pasta do hook (o caminho relativo do script sai dela).
 */
export function comandoDeScript(comando, cwd = process.cwd()) {
  const cmd = String(comando || '');
  let base = cwd;
  for (const c of comandosEmPosicao(cmd)) {
    // `cd pasta && node x.mjs`: o script sai da pasta nova (o que não dá para seguir, variável, fica na anterior).
    if (['cd', 'pushd', 'set-location', 'sl', 'chdir'].includes(c.nome)) {
      const alvo = c.t.slice(1).find((x) => !x.startsWith('-'));
      if (alvo && !/[$`%~]/.test(alvo)) base = resolve(base, alvo.replace(/^["']|["']$/g, ''));
      continue;
    }
    if (!SCRIPTEIA.has(c.nome.replace(/[\d.]+$/, ''))) continue;
    for (const a of c.t.slice(1)) {
      if (a.startsWith('-') && !/^-(File|f)$/i.test(a)) continue;
      const arq = resolve(base, a.replace(/^["']|["']$/g, ''));
      if (!EXT_SCRIPT.test(arq) || !existsSync(arq) || daArvoreDoPlugin(arq)) continue;
      let txt = '';
      try { if (statSync(arq).size > 2_000_000) continue; txt = readFileSync(arq, 'utf8'); } catch { continue; }
      const termo = scriptSuspeito(txt);
      if (termo) return `o script ${a} cita ${termo}: o orquestrador não roda script que mexe no que é do dono (marca, hub, libs do hub). Use o hub pela linha de comando (node …/agy-hub.mjs <cmd>); o que é do dono ele faz no Estúdio.`;
    }
  }
  if (GRAVA_SCRIPT.test(cmd) && scriptSuspeito(cmd)) return 'gravar um script que cita a marca, o hub ou as libs do hub pelo shell não passa: o orquestrador não escreve script que mexe no que é do dono.';
  return null;
}
