// "Só o dono", segunda camada (D-36). O hook do orquestrador (hooks/dono.mjs) lê o texto do comando e não pega tudo:
// script, base64, binário copiado. Aqui o hub recusa a operação do dono quando o processo roda DENTRO da sessão do
// orquestrador (ou de um agente que ele abriu). A marca é AGY_SDLC_ORQ=1: o Estúdio a põe no ambiente do card
// Orquestrador, e quem nasce dele (o shell, o hub, os agentes) a herda. O terminal do dono e os botões do Estúdio não a têm
// (o servidor do Estúdio a tira do próprio ambiente ao subir).
// É checagem de marca, não sandbox: o processo da sessão não muda o ambiente que já tem, mas um filho pode (`env -u`,
// `unset`, `VAR=`); por isso o hook nega env, unset e atribuição junto ao hub. Um hub copiado e editado também escapa.
export const MARCA_ORQ = 'AGY_SDLC_ORQ';

/** O processo roda dentro da sessão do orquestrador (ou de um agente dele)? */
export const naSessaoDoOrquestrador = (env = process.env) => env[MARCA_ORQ] === '1';

/** Lança erro se a operação do dono vier de dentro da sessão do orquestrador. */
export function exigirDono(operacao, env = process.env) {
  if (!naSessaoDoOrquestrador(env)) return;
  throw new Error(`${operacao} é do dono: o orquestrador e os agentes não rodam. Peça ao dono (Estúdio ou o terminal dele) e deixe a pendência.`);
}
