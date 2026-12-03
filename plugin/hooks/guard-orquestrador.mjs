// PreToolUse (Edit/Write): o orquestrador não escreve código do produto.
// - Sempre: ninguém edita à mão os worktrees dos agy (.agy-sdlc/wt/) nem specs/<slug>/pipeline.json.
// - Com demanda ativa (algum specs/*/pipeline.json rodando/aguardando/bloqueado): só specs/, intent/ e
//   .agy-sdlc/ (menos wt/) são editáveis.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { isAbsolute, join, relative, resolve } from 'node:path';
import { lerEntrada, raizAdotada } from './comum.mjs';
import { chavesDoDonoMudadas, conteudoDepois } from './dono.mjs';
import { raizWorktrees } from '../hub/lib/worktrees.mjs';

const ent = lerEntrada();
const alvo = ent.tool_input?.file_path || ent.tool_input?.notebook_path;
const raiz = raizAdotada(ent.cwd);
if (!alvo || !raiz) process.exit(0);

const abs = resolve(ent.cwd || raiz, alvo);
const wtRaiz = raizWorktrees(raiz);
const dentroDe = (f, d) => { const r = relative(d, f); return !r.startsWith('..') && !isAbsolute(r); };
let rel = relative(raiz, abs).replace(/\\/g, '/');
if (process.platform === 'win32') rel = rel.toLowerCase();
const negar = (motivo) => {
  process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'deny', permissionDecisionReason: `[agy-sdlc] ${motivo}` } }));
  process.exit(0);
};

// Worktrees do time (podem ficar fora do repo, em team.wt_dir): nunca se editam à mão.
if (dentroDe(abs, wtRaiz)) negar('código dos agy não se edita à mão: devolva ao dev com `reject --gaps` ou escreva specs/<slug>/orientacao.md.');
if (rel.startsWith('..') || isAbsolute(rel)) process.exit(0);

if (rel.startsWith('.agy-sdlc/wt/')) negar('código dos agy não se edita à mão: devolva ao dev com `reject --gaps` ou escreva specs/<slug>/orientacao.md.');
if (/^specs\/[^/]+\/pipeline\.json$/.test(rel)) negar('pipeline.json só muda pelo hub (agy-hub.mjs).');
// Freios: pausa e parada só mudam pelo hub e pelo dono; no team.json, as chaves do dono (dono.mjs) também.
if (rel === '.agy-sdlc/ausente.json') negar('ausente.json só muda pelo hub (`HUB ausente`, `HUB ausente --parar`) e pelo dono (/agy-sdlc:presente).');
if (/^\.agy-sdlc\/(pausa|parada)\.json$/.test(rel)) negar('pausa.json e parada.json são do hub e do dono: leia com `HUB freios`; só o dono retoma (Estúdio → Freios).');
if (rel === '.agy-sdlc/team.json') {
  let atual = '';
  try { atual = readFileSync(abs, 'utf8'); } catch { atual = ''; }
  const mudou = chavesDoDonoMudadas(atual, conteudoDepois(atual, ent.tool_name, ent.tool_input || {}));
  if (mudou.length) negar(`no team.json, ${mudou.join(', ')} é do dono (Estúdio → Freios, ou o terminal dele). O resto do arquivo pode mudar.`);
}

function demandaAtiva() {
  const dir = join(raiz, 'specs');
  if (!existsSync(dir)) return false;
  for (const s of readdirSync(dir)) {
    const arq = join(dir, s, 'pipeline.json');
    if (!existsSync(arq)) continue;
    try {
      const e = JSON.parse(readFileSync(arq, 'utf8')).estado;
      if (['rodando', 'aguardando_aprovacao', 'bloqueado'].includes(e)) return true;
    } catch { /* ignora */ }
  }
  return false;
}

if (demandaAtiva()) {
  const permitido = rel.startsWith('specs/') || rel.startsWith('intent/') || (rel.startsWith('.agy-sdlc/') && !rel.startsWith('.agy-sdlc/wt/'));
  if (!permitido) negar(`há demanda rodando e o orquestrador não escreve código do produto (${rel}). Delegue ao time agy.`);
}
process.exit(0);
