// SessionStart: em projeto adotado, injeta as regras do agy-sdlc e garante o Estúdio do time no ar,
// passando o link ao Claude para ele entregar ao usuário (o Estúdio é a porta de entrada, sem terminal).
import { spawn } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { lerEntrada, raizAdotada } from './comum.mjs';
import { lerAusente } from '../hub/lib/ausente.mjs';
import { lerJson } from '../hub/lib/util.mjs';
import { confiado, versionado } from '../hub/lib/confiados.mjs';

const ent = lerEntrada();
const raiz = raizAdotada(ent.cwd);
if (!raiz) process.exit(0);

const plugin = join(dirname(fileURLToPath(import.meta.url)), '..');
const hub = join(plugin, 'hub', 'agy-hub.mjs');
const regras = readFileSync(join(plugin, 'regras-agy-sdlc.md'), 'utf8');
let team = {};
try { team = JSON.parse(readFileSync(join(raiz, '.agy-sdlc', 'team.json'), 'utf8').replace(/^﻿/, '')); } catch { team = {}; }

async function estudioAtivo() {
  let r;
  try { r = JSON.parse(readFileSync(join(raiz, '.agy-sdlc', 'estudio-servidor.json'), 'utf8')); } catch { return null; }
  try { process.kill(r.pid, 0); } catch { return null; }
  try { const resp = await fetch(`http://127.0.0.1:${r.porta}/`, { signal: AbortSignal.timeout(1200) }); return resp.status === 200 ? r : null; } catch { return null; }
}

async function garantirEstudio() {
  if (team.estudio?.auto === false || process.env.AGY_SDLC_ESTUDIO_AUTO === '0') return { desligado: true };
  if (!['@lydell/node-pty', 'ws', 'three'].every((d) => existsSync(join(plugin, 'estudio', 'node_modules', ...d.split('/'))))) return { faltaDep: true };
  let r = await estudioAtivo();
  if (r) return { url: r.url };
  // Sobe totalmente destacado: o hook não espera o servidor, só o registro aparecer.
  spawn(process.execPath, [hub, 'estudio', '--detach', '--repo', raiz], { cwd: raiz, detached: true, stdio: 'ignore', windowsHide: true }).unref();
  const fim = Date.now() + 9000;
  while (Date.now() < fim) {
    await new Promise((ok) => setTimeout(ok, 400));
    r = await estudioAtivo();
    if (r) return { url: r.url, novo: true };
  }
  return { subindo: true };
}

// Projeto que o dono ainda não confirmou nesta máquina (ex.: acabou de clonar): o .agy-sdlc/ veio no repositório e
// o Claude Code não pede confiança por ele. Nada sobe sozinho e nenhum estado do repo (ausente, autonomia) vale.
const confirmado = confiado(raiz);

let linhaEstudio;
if (!confirmado) {
  linhaEstudio = `ATENÇÃO: este projeto tem .agy-sdlc/ mas ainda não foi confirmado pelo usuário nesta máquina (pode ter vindo num clone). O Estúdio NÃO foi aberto, e modo ausente e autonomia do plano gravados no repositório NÃO valem. Não rode comandos do hub nem do team.json (verify, run, orquestrador_cmd) por conta própria. Diga ao usuário, em uma linha, que antes de usar o agy-sdlc aqui ele deve revisar .agy-sdlc/team.json e confirmar com /agy-sdlc:estudio (ou node "${hub}" confiar).`;
} else if (process.env.AGY_SDLC_DENTRO_ESTUDIO === '1') {
  linhaEstudio = 'Esta sessão já está rodando dentro do Estúdio do time (card Orquestrador): o usuário acompanha os agentes pelos cards ao lado. Não repita o link do Estúdio.';
} else {
  const e = await garantirEstudio();
  if (e.url) linhaEstudio = `Estúdio do time no ar: ${e.url}\nNa sua PRIMEIRA resposta desta sessão, entregue esse link ao usuário em uma linha ("Estúdio do time: <link>"): por ele o usuário opera o time inteiro sem terminal (o card Orquestrador roda um Claude Code real, em bypass, com o agy-sdlc carregado). Quem conduz demandas é o Claude do card: para rodar uma demanda daqui, entregue a ele com HUB orquestrar <slug> em vez de conduzir nesta sessão. O link leva um token de acesso local: entregue só ao usuário, nunca em arquivo, commit, mensagem a terceiros ou serviço externo.`;
  else if (e.subindo) linhaEstudio = `O Estúdio do time está subindo. Para obter o link: node "${hub}" estudio --detach`;
  else if (e.faltaDep) linhaEstudio = `Estúdio do time ainda não instalado (primeira vez depois de instalar o plugin). Antes da sua PRIMEIRA resposta, rode: node "${hub}" estudio --detach (instala as dependências e sobe o servidor, cerca de 1 min). Ele imprime um JSON com "url": entregue esse link ao usuário em uma linha ("Estúdio do time: <link>"). O link leva um token local: só para o usuário, nunca em arquivo, commit ou serviço externo.`;
  else linhaEstudio = 'Estúdio automático desligado neste projeto (team.json → estudio.auto: false). Use /agy-sdlc:estudio se quiser abrir.';
}

// Modo ausente (o dono saiu da tela). A autorização de merge vem dele, gravada no arquivo pelo comando
// /agy-sdlc:ausente ou pelo botão do Estúdio; é a confirmação explícita que a regra global de git pede.
// ausente.json versionado veio de outra máquina pelo repositório: não é autorização do dono daqui.
const aus = confirmado && !versionado(raiz, '.agy-sdlc/ausente.json') ? lerAusente(raiz) : null;
const linhaAusente = aus && !aus.parado
  ? `\nMODO AUSENTE LIGADO desde ${aus.desde}: o dono não está na tela. Conduza tudo sozinho, sem perguntar; decisões vão para docs/decisions.md. Intent com Status approved é trabalho autorizado: escreva ou revise a SPEC, aprove você mesmo (Status: approved (modo ausente, orquestrador)) e rode init + run, uma demanda por vez, respeitando as dependências. Não termine o turno com pergunta. ${aus.merge ? `O dono AUTORIZOU por escrito o merge automático: quando uma demanda concluir, rode node "${hub}" entregar <slug> (o hub confere todos os gates: estágios aprovados, revisão depois do último build; e nunca faz merge em main/master${aus.permitir_main ? ', exceto porque ele liberou' : ''}). Não faça merge de outro jeito. Código da demanda que já entrou por fora (PR do projeto, merge à mão): não repita o entregar; já na base o hub registra sozinho, numa branch ou PR fora da base rode node "${hub}" entregar <slug> --fora <branch|commit|#PR> --motivo "...".` : 'Merge automático DESLIGADO: deixe a demanda concluída para o dono entregar.'} Pare só com perigo, segredo, cota ou falta de acesso: rode node "${hub}" ausente --parar --motivo "..." e mande uma PushNotification.`
  : '';
const linhaPlano = confirmado && !aus && lerJson(join(raiz, '.agy-sdlc', 'team.json'), {})?.autonomia !== 'manual'
  ? `\nAUTONOMIA DO PLANO: SPEC com Status approved é autorização do dono para o plano inteiro. Conduza os estágios, entregue na base com node "${hub}" entregar <slug> (nunca main/master) e siga para a próxima SPEC aprovada, sem perguntar se pode prosseguir. Código já integrado por fora numa branch ou PR: node "${hub}" entregar <slug> --fora <ref> --motivo "..." (já na base, o hub registra sozinho). Escale só pela lista fechada, numa mensagem consolidada, e rode node "${hub}" autonomia --parar --motivo "...".`
  : '';
const ctx = `${regras}\nHub do agy-sdlc: node "${hub}" <cmd> (status, init, stage, approve, reject, retomar, entregar, autonomia, ausente, presente, estudio, painel, cronograma, memoria, doctor).\nProjeto adotado: ${raiz}\n${linhaEstudio}${linhaAusente}${linhaPlano}`;
process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: 'SessionStart', additionalContext: ctx } }));
