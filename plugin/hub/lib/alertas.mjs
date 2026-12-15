// Alertas do time para o orquestrador. Todo evento que pede uma decisão dele vira um alerta:
//   1. grava em .agy-sdlc/alertas.jsonl (o orquestrador lê com `agy-hub alertas`);
//   2. entrega na hora no terminal do card Orquestrador pelo Estúdio (se ele estiver parado, acorda).
// O mapa completo (código → o que fazer) está no CONTRATO.md, seção "Alertas do time".
import { existsSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { anexarJsonl, lerJson, lerJsonl } from './util.mjs';
import { MOTORES } from './motores.mjs';

/** Códigos e o que o orquestrador deve fazer. A ação vai junto no texto do alerta. */
export const ALERTAS = {
  bloqueado: { nivel: 'atencao', acao: 'leia o motivo no resultado.json; se for ambiente (permissão, dependência, porta), corrija e relance o agente; se for a tarefa, escreva orientacao.md ou mande uma mensagem a ele' },
  pergunta: { nivel: 'atencao', acao: 'o agente está parado numa pergunta do agy; veja a tela (agy-hub controle <slug> <agente> tela) e responda ou relance' },
  sandbox: { nivel: 'atencao', acao: 'um comando do agente foi negado pelo sistema (EPERM/acesso negado): é ambiente, não código; corrija a permissão ou o preparo do worktree e relance o agente' },
  sem_resultado: { nivel: 'info', acao: 'o agente terminou sem resultado.json válido (nem bloco json na resposta) mesmo depois de cobrado: o hub repete uma vez numa sessão nova, sem gastar tentativa de build' },
  infra_repeticao: { nivel: 'info', acao: 'o hub está repetindo o agente numa sessão nova (falha de infra: sem resultado, caiu, travou); só acompanhe' },
  infra_esgotado: { nivel: 'erro', acao: 'o agente falhou por infra em todas as repetições (team.json → max_repeticoes_infra); veja o log e a tela no run, corrija o ambiente (navegador, dependência, porta) e retome; a tentativa de build não foi gasta' },
  auth: { nivel: 'erro', acao: 'o motor do papel está sem login válido (token vencido ou ausente); refaça o login do motor citado na mensagem (opencode auth login, claude /login, codex login, login do agy) e retome; o hub não relança por isso' },
  travado: { nivel: 'atencao', acao: 'sem progresso depois das cutucadas; veja a tela e relance, ou pare o estágio' },
  caiu: { nivel: 'info', acao: 'a sessão caiu e o hub relançou; só acompanhe' },
  caiu_teto: { nivel: 'erro', acao: 'a sessão caiu mais vezes que o teto; veja o log do agy no run e decida entre relançar e parar o estágio' },
  reserva: { nivel: 'atencao', acao: 'a API do motor do papel falhou (cota ou instabilidade) e o hub passou a tarefa ao motor reserva (team.json → motores.reserva), com o modelo e o esforço do papel nele; acompanhe. A marca é do motor e da família do modelo: o principal volta sozinho no reset da cota (ou em 30 min, se o motor não disse), quando uma sessão nele dá certo ou quando o modelo daquela família muda no team.json' },
  motor_volta: { nivel: 'info', acao: 'o motor principal voltou a ser usado depois da troca para o reserva; só acompanhe' },
  config_fora: { nivel: 'info', acao: 'motores, modelos, esforço ou execução do team.json mudaram fora do painel do Estúdio; o dono vê o antes e o depois na caixa de entrada' },
  cota: { nivel: 'erro', acao: 'a cota do motor acabou e o time não tem motor reserva; troque o motor do agente (agy-hub controle <slug> <agente> trocar --motor opencode [--modelo X]) ou espere o reset; para não repetir, configure Time → Motor reserva' },
  api: { nivel: 'erro', acao: 'a API do modelo falhou mesmo com as tentativas; pode ser cota ou instabilidade; espere e retome, ou troque o modelo do papel no team.json' },
  nao_abriu: { nivel: 'erro', acao: 'a sessão do agy nem abriu; rode agy-hub doctor e veja o log do agy no run' },
  modo_acp: { nivel: 'info', acao: 'o Estúdio não respondeu e o agente rodou sem tela (ACP); funciona, mas não aparece no card' },
  preparo: { nivel: 'erro', acao: 'o preparo do worktree falhou (team.json → preparar); corrija o comando e retome' },
  tempo: { nivel: 'erro', acao: 'o agente passou do tempo máximo; veja o que ele fez e decida entre relançar e dividir a tarefa' },
  entrega_volta: { nivel: 'erro', acao: 'a entrega achou código não revisado vezes demais; veja o que entra na branch depois da revisão (hook do projeto, commit à mão, outro processo), corrija a causa e rode retomar <slug>' },
  permissao: { nivel: 'atencao', acao: 'o agente insiste em ações proibidas pela política; mande uma mensagem dizendo o que ele pode usar' },
  pausa: { nivel: 'erro', acao: 'o hub pausou (freios): nada novo começa e o que roda termina; não tente contornar. Pausa por limite some na virada do dia; as outras só o dono retoma (agy-hub retomar). Avise o dono com o motivo e pare' },
  parada: { nivel: 'erro', acao: 'a parada geral venceu com demanda no meio; nada novo começa até o dono retomar (agy-hub retomar). Avise o dono do que ficou no meio' },
  verify_base_infra: { nivel: 'atencao', acao: 'depois do merge, o verify da base falhou duas vezes com sinais de carga (timeout de teste ou do worker) só em testes que a demanda não tocou: é a máquina, não regressão. As entregas seguem; quando a máquina folgar, rode o verify da base de novo (sem outra suíte rodando) e só trate como regressão se falhar sozinho' },
  verify_base: { nivel: 'erro', acao: 'depois do merge, o verify falhou na base: as entregas automáticas estão pausadas e há um intent de correção em rascunho. Reverter o merge é decisão do dono; avise-o e não entregue mais nada' },
  bloqueios: { nivel: 'atencao', acao: 'várias demandas seguidas bloqueadas ou esgotadas; a fábrica não parou (freios.bloqueios: aviso). Veja o que trava em comum (verify, motor, ambiente) e corrija a causa; a retomada automática cuida do que couber nela' },
  pedido_conta: { nivel: 'atencao', acao: 'o tester não passou do login: falta a conta de teste do projeto. O dono configura no terminal dele com agy-hub conta-e2e --usuario-env E2E_<NOME> --senha-env E2E_<NOME> (só nomes de variável com prefixo E2E_ ou TEST_, nunca o valor) ou pelo painel, e a demanda retoma sozinha' },
  pergunta_dono: { nivel: 'atencao', acao: 'o orquestrador tentou abrir uma pergunta ao dono por AskUserQuestion. O hook nega a ferramenta e manda perguntar no texto da resposta; responda no card Orquestrador. No modo ausente o orquestrador decide sozinho; fora da lista fechada de escala, ele não deveria perguntar' },
  protegido: { nivel: 'atencao', acao: 'a demanda toca área protegida: só o dono entrega (Estúdio → Freios → Entregar como dono, ou o terminal dele); deixe a pendência e siga' },
};

/** Descobre projeto, demanda, execução e agente a partir da pasta do run (specs/<slug>/runs/<run>/<agente>). */
export function doRun(runDir) {
  const agente = basename(runDir);
  const run = basename(dirname(runDir));
  const slug = basename(dirname(dirname(dirname(runDir))));
  const repo = dirname(dirname(dirname(dirname(dirname(runDir)))));
  return { repo, slug, run, agente };
}

const ultimos = new Map(); // evita repetir o mesmo alerta da mesma sessão

/**
 * Registra e entrega um alerta. `detalhe` é o texto específico (o motivo do bloqueio, o fim da tela...).
 * Nunca lança: alerta é melhor esforço e não pode derrubar o worker.
 */
export async function alertar(runDir, codigo, detalhe = '', { semRun = false, dados = null } = {}) {
  try {
    const { repo, slug, run, agente } = doRun(runDir);
    const chave = `${runDir}|${codigo}${dados ? `|${JSON.stringify(dados)}` : ''}`;
    if (ultimos.has(chave) && Date.now() - ultimos.get(chave) < 10 * 60000) return;
    ultimos.set(chave, Date.now());
    const def = ALERTAS[codigo] || { nivel: 'atencao', acao: '' };
    const a = { slug, run, agente, codigo, nivel: def.nivel, detalhe: String(detalhe).slice(0, 1200), acao: def.acao, ...(dados ? { dados } : {}) };
    anexarJsonl(join(repo, '.agy-sdlc', 'alertas.jsonl'), a);
    if (!semRun) anexarJsonl(join(runDir, 'eventos.jsonl'), { tipo: 'alerta', codigo, nivel: def.nivel, detalhe: a.detalhe });
    if (def.nivel === 'info') return; // informativo: fica no registro, não interrompe o orquestrador
    const est = lerJson(join(repo, '.agy-sdlc', 'estudio-servidor.json'), null);
    if (!est?.url) return;
    const u = new URL(est.url);
    await fetch(`${u.protocol}//${u.host}/api/orq/alerta`, {
      method: 'POST', headers: { 'x-estudio-token': u.searchParams.get('t'), 'content-type': 'application/json' },
      body: JSON.stringify(a), signal: AbortSignal.timeout(8000),
    }).catch(() => {});
  } catch { /* melhor esforço */ }
}

/** Alerta do projeto sem sessão de agente (freios do hub): mesmo registro e mesma entrega ao orquestrador. */
export function alertarRepo(repo, codigo, detalhe = '', slug = '-', { dados = null } = {}) {
  return alertar(join(repo, 'specs', slug, 'runs', 'hub', 'hub'), codigo, detalhe, { semRun: true, dados });
}

/** Alertas do projeto (os mais novos por último). */
export function listarAlertas(repo, { slug, desde } = {}) {
  const arq = join(repo, '.agy-sdlc', 'alertas.jsonl');
  if (!existsSync(arq)) return [];
  return lerJsonl(arq).filter((a) => (!slug || a.slug === slug) && (!desde || (a.t || '') >= desde));
}

/** Texto curto que vai para o terminal do orquestrador. */
export function textoAlerta(a, hub) {
  const h = hub ? `node "${hub}"` : 'agy-hub';
  return `[agy-sdlc · alerta ${a.nivel}] ${a.agente} (${a.slug}, ${a.run}) — ${a.codigo}: ${a.detalhe || 'sem detalhe'}\nO que fazer: ${a.acao}.\nComandos: ${h} controle ${a.slug} ${a.agente} tela | mensagem --texto "..." | cutucar | relancar | trocar --motor ${MOTORES.join('|')} [--modelo X] · ${h} parar ${a.slug} --motivo "..." (encerra o estágio para corrigir e depois retomar) · ${h} alertas ${a.slug}`;
}
