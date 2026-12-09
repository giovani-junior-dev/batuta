// PreToolUse (Edit/Write): o orquestrador não escreve código do produto.
// - Sempre: ninguém edita à mão os worktrees dos agy (.agy-sdlc/wt/) nem specs/<slug>/pipeline.json.
// - Com demanda ativa (algum specs/*/pipeline.json rodando/aguardando/bloqueado): só specs/, intent/ e
//   .agy-sdlc/ (menos wt/) são editáveis.
import { readFileSync } from 'node:fs';
import { isAbsolute, relative, resolve } from 'node:path';
import { lerEntrada, raizAdotada } from './comum.mjs';
import { EXT_SCRIPT, demandaAtiva, scriptSuspeito, vale } from './script-dono.mjs';
import { chavesDoDonoMudadas, conteudoDepois } from './dono.mjs';
import { linhaDeOrigem, linhaDeStatus } from '../hub/lib/aprovacao.mjs';
import { lerDeFora } from '../hub/lib/gatilhos.mjs';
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

// Script que mexe no que é do dono (marca AGY_SDLC_ORQ, hub, libs do hub): o orquestrador não o escreve, nem fora do repo
// (um .mjs em /tmp que apaga a marca e importa as libs contornaria o hook de texto). Vale na sessão dele ou com demanda rodando.
if (EXT_SCRIPT.test(abs) && vale(raiz)) {
  let atual = '';
  try { atual = readFileSync(abs, 'utf8'); } catch { atual = ''; }
  const e = ent.tool_input || {};
  const pecas = [conteudoDepois(atual, ent.tool_name, e), e.content, e.new_string, ...(Array.isArray(e.edits) ? e.edits.map((x) => x?.new_string) : [])];
  const termo = scriptSuspeito(pecas.filter((x) => typeof x === 'string').join('\n'));
  if (termo) negar(`script que cita ${termo} não se escreve pelo orquestrador: ele não roda nem importa o que é do dono (marca, hub, libs do hub). Use o hub pela linha de comando (node …/agy-hub.mjs <cmd>).`);
}

// Worktrees do time (podem ficar fora do repo, em team.wt_dir): nunca se editam à mão.
if (dentroDe(abs, wtRaiz)) negar('código dos agy não se edita à mão: devolva ao dev com `reject --gaps` ou escreva specs/<slug>/orientacao.md.');
if (rel.startsWith('..') || isAbsolute(rel)) process.exit(0);

if (rel.startsWith('.agy-sdlc/wt/')) negar('código dos agy não se edita à mão: devolva ao dev com `reject --gaps` ou escreva specs/<slug>/orientacao.md.');
if (/^specs\/[^/]+\/(pipeline|revisao)\.json$|^specs\/[^/]+\/rubrica-revisao\.md$/.test(rel)) negar('pipeline.json, revisao.json e rubrica-revisao.md só mudam pelo hub (agy-hub.mjs): a checklist e o teto de rodadas de revisão não se editam à mão.');
// Freios: pausa e parada só mudam pelo hub e pelo dono; no team.json, as chaves do dono (dono.mjs) também.
if (rel === '.agy-sdlc/ausente.json') negar('ausente.json só muda pelo hub (`HUB ausente`, `HUB ausente --parar`) e pelo dono (/agy-sdlc:presente).');
// F8: a visão é do dono (Estúdio → Visão) e os arquivos do batedor são do hub (recusado não volta pela mão de ninguém).
if (rel === 'vision.md' || rel === 'VISION.md') negar('VISION.md é do dono: ele edita pelo Estúdio (botão Visão). Leia com `HUB visao`; conflito do intent com a visão volta ao dono.');
if (/^\.agy-sdlc\/batedor\//.test(rel)) negar('os arquivos do batedor (.agy-sdlc/batedor/) são do hub: use `HUB batedor --status`; recusar ou conferir é do dono, no Estúdio.');
if (/^\.agy-sdlc\/(pausa|parada)\.json$/.test(rel)) negar('pausa.json e parada.json são do hub e do dono: leia com `HUB freios`; só o dono retoma (Estúdio → Freios).');
if (rel === '.agy-sdlc/team-origem.json') negar('team-origem.json é o registro do painel do Estúdio e do hub (origem das mudanças de motor e modelo): só eles gravam. Mude motor, modelo e esforço no team.json; o hub avisa o dono.');
if (rel === '.agy-sdlc/intents-de-fora.json') negar('intents-de-fora.json é o registro do hub dos intents que não vieram do dono: só o hub grava.');
if (rel === '.agy-sdlc/intents-aprovados.json') negar('intents-aprovados.json é o registro das aprovações do dono: só o Estúdio grava (Batedor → Aprovar).');
// F8: intent que não nasceu do dono (Origem:/Sugestão:) só o dono aprova, pelo Estúdio. A linha Status e a de origem
// não mudam pela mão do orquestrador; o resto do intent (resultado, escopo) ele pode refinar.
if (/^intent\/[^/]+\.md$/.test(rel)) {
  let atual = '';
  try { atual = readFileSync(abs, 'utf8'); } catch { atual = ''; }
  const depois = conteudoDepois(atual, ent.tool_name, ent.tool_input || {});
  const origemAntes = linhaDeOrigem(atual);
  // No registro do hub, o intent é de fora mesmo sem a linha de origem (apagada por outro caminho).
  const slugIntent = rel.slice('intent/'.length, -3);
  const registrado = Object.keys(lerDeFora(raiz)).some((s) => s.toLowerCase() === slugIntent);
  if (registrado && depois !== null && linhaDeStatus(atual) !== linhaDeStatus(depois)) negar('este intent veio de fora do dono (registro do hub): só ele aprova, no Estúdio (Batedor → Aprovar). A linha Status não muda à mão.');
  if (origemAntes || (depois && linhaDeOrigem(depois))) {
    const novoRascunho = !atual && depois && /^Status:\s*draft\b/i.test(linhaDeStatus(depois) || '');
    if (depois === null || (!novoRascunho && (linhaDeStatus(atual) !== linhaDeStatus(depois) || origemAntes !== linhaDeOrigem(depois)))) {
      negar('este intent veio de fora do dono (Origem/Sugestão): só ele aprova, no Estúdio (Batedor → Aprovar). A linha Status e a de origem não mudam à mão; o resto do intent você pode refinar.');
    }
  }
}
if (rel === '.agy-sdlc/team.json') {
  let atual = '';
  try { atual = readFileSync(abs, 'utf8'); } catch { atual = ''; }
  const mudou = chavesDoDonoMudadas(atual, conteudoDepois(atual, ent.tool_name, ent.tool_input || {}));
  if (mudou.length) negar(`no team.json, ${mudou.join(', ')} é do dono (Estúdio → Freios, ou o terminal dele). O resto do arquivo pode mudar.`);
}

if (demandaAtiva(raiz)) {
  const permitido = rel.startsWith('specs/') || rel.startsWith('intent/') || (rel.startsWith('.agy-sdlc/') && !rel.startsWith('.agy-sdlc/wt/'));
  if (!permitido) negar(`há demanda rodando e o orquestrador não escreve código do produto (${rel}). Delegue ao time agy.`);
}
process.exit(0);
