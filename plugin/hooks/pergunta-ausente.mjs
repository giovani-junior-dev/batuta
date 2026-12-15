// PreToolUse (AskUserQuestion), só no orquestrador do Estúdio (AGY_SDLC_DENTRO_ESTUDIO=1, projeto adotado): a ferramenta é
// sempre negada. Dono ausente: decidir sozinho pelo caminho seguro e registrar. Dono presente: perguntar no texto da resposta.
// O evento pergunta_orquestrador e o alerta pergunta_dono continuam.
import { lerEntrada, raizAdotada } from './comum.mjs';
import { versionado } from '../hub/lib/confiados.mjs';
import { lerAusente } from '../hub/lib/ausente.mjs';
import { alertar } from '../hub/lib/alertas.mjs';
import { anexarJsonl, lerJsonl } from '../hub/lib/util.mjs';
import { join } from 'node:path';

if (process.env.AGY_SDLC_DENTRO_ESTUDIO !== '1') process.exit(0);
const ent = lerEntrada();
const raiz = raizAdotada(ent.cwd);
if (!raiz) process.exit(0);

// Toda pergunta do orquestrador vira evento e alerta (uma vez por tool_use_id): a pergunta aberta para o laço em silêncio.
const cortar = (v, n) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
const id = cortar(ent.tool_use_id, 80);
const arqEv = join(raiz, '.agy-sdlc', 'eventos.jsonl');
if (!id || !lerJsonl(arqEv).some((e) => e.tipo === 'pergunta_orquestrador' && e.id === id)) {
  const perguntas = (Array.isArray(ent.tool_input?.questions) ? ent.tool_input.questions : []).slice(0, 4)
    .map((q) => ({ pergunta: cortar(q?.question, 400), opcoes: (Array.isArray(q?.options) ? q.options : []).slice(0, 6).map((o) => cortar(o?.label ?? o, 100)) }));
  anexarJsonl(arqEv, { tipo: 'pergunta_orquestrador', id, perguntas });
  const detalhe = perguntas.map((q) => `${q.pergunta}${q.opcoes.length ? ` [${q.opcoes.join(' | ')}]` : ''}`).join(' · ') || 'pergunta sem texto';
  await Promise.race([alertar(join(raiz, 'specs', '-', 'runs', 'hub', 'orquestrador'), 'pergunta_dono', detalhe, { semRun: true }), new Promise((r) => setTimeout(r, 3000))]);
}
// ausente.json versionado veio pelo repositório: não vale nesta máquina.
const a = versionado(raiz, '.agy-sdlc/ausente.json') ? null : lerAusente(raiz);
// Dono ausente: não há quem responda, o orquestrador decide. Dono presente: o AskUserQuestion prende a TUI do card (o texto que
// o dono digita se perde no diálogo e a sessão para), então a pergunta vai no texto da resposta.
const ausente = a && !a.parado;
const motivo = ausente
  ? `[agy-sdlc] O dono está ausente desde ${a.desde} e não vai responder. Decida você pelo caminho mais seguro e reversível, registre a decisão (o que, por quê, alternativas) em docs/decisions.md e siga. Se a decisão for perigosa ou irreversível, não decida: rode "ausente --parar --motivo ..." no hub, mande uma PushNotification e pare.`
  : '[agy-sdlc] Não use AskUserQuestion: o diálogo prende o terminal do Estúdio e a resposta do dono se perde. Escreva a pergunta no texto da resposta, com as opções numeradas e a sua recomendação, e pare o turno. O dono responde no card. (A pergunta já foi registrada e o dono foi avisado.)';
process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'deny', permissionDecisionReason: motivo } }));
