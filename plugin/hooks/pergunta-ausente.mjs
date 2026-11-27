// PreToolUse (AskUserQuestion): com o dono ausente, o orquestrador do Estúdio não espera resposta.
// A pergunta é negada com a instrução de decidir sozinho pelo caminho seguro e registrar.
import { lerEntrada, raizAdotada } from './comum.mjs';
import { versionado } from '../hub/lib/confiados.mjs';
import { lerAusente } from '../hub/lib/ausente.mjs';

if (process.env.AGY_SDLC_DENTRO_ESTUDIO !== '1') process.exit(0);
const ent = lerEntrada();
const raiz = raizAdotada(ent.cwd);
if (!raiz) process.exit(0);
// ausente.json versionado veio pelo repositório: não vale nesta máquina.
const a = versionado(raiz, '.agy-sdlc/ausente.json') ? null : lerAusente(raiz);
if (!a || a.parado) process.exit(0);

const motivo = `[agy-sdlc] O dono está ausente desde ${a.desde} e não vai responder. Decida você pelo caminho mais seguro e reversível, registre a decisão (o que, por quê, alternativas) em docs/decisions.md e siga. Se a decisão for perigosa ou irreversível, não decida: rode "ausente --parar --motivo ..." no hub, mande uma PushNotification e pare.`;
process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'deny', permissionDecisionReason: motivo } }));
