// Explicação curta da negação de permissão, para o agente: qual regra negou, por quê e o que o papel pode fazer.
// Tudo vem do que a política já sabe (papel e áreas do ctx); nenhuma regra nova.

import { textoDeTestePesado } from './teste-pesado.mjs';

const MOTIVOS = [
  [/^teste-pesado-trava-ocupada/, 'um verify do hub tem a trava de CPU desta máquina'],
  [/^plano-protegido/, 'o plano.html e os arquivos de controle do hub só mudam pelo hub'],
  [/^(comando-proibido|comando-indireto|criar-link|docker-desligado)/, 'este comando está na lista de proibidos para os agentes'],
  [/^(tester-|comando-ilegivel)/, 'o shell do tester só aceita leitura simples e gravação na pasta tmp do run'],
  [/^reviewer-/, 'este papel só lê: não instala nem grava por shell'],
  [/^gerente-/, 'o gerente só roda os comandos do hub da própria fase e git de leitura'],
  [/^mcp-/, 'este MCP ou endereço não está liberado para o papel'],
  [/^(escrita-fora|pasta-externa)/, 'o caminho está fora da área de escrita do papel'],
  [/^leitura-fora/, 'o caminho está fora da área de leitura do papel'],
  [/^apagar-proibido/, 'nenhum agente apaga arquivo por ferramenta (use remover_arquivos)'],
  [/^arquivo-com-segredo/, 'o arquivo guarda segredo do hub'],
  [/^rede-fora/, 'o host não está na lista de rede permitida'],
];

const lista = (a) => [...new Set((a || []).filter(Boolean))].join(', ');

/** O que o papel pode fazer, derivado do ctx da política. */
export function permitidoDoPapel(ctx) {
  const papel = ctx?.papel;
  const partes = [];
  if (papel === 'tester') partes.push('comandos de shell não são permitidos além de leitura simples e gravação na pasta tmp do run');
  else if (['reviewer', 'batedor', 'gerente'].includes(papel)) partes.push('este papel só lê: use as ferramentas de leitura e não grave por shell');
  if (ctx?.mcp?.length) partes.push(`use as ferramentas do MCP ${lista(ctx.mcp)}${ctx.rede?.length ? ` (hosts permitidos: ${lista(ctx.rede)})` : ''} para o que o shell faria`);
  if (ctx?.escrita?.length) partes.push(`grave só em ${lista(ctx.escrita)}`);
  if (ctx?.leitura?.length) partes.push(`leia só em ${lista(ctx.leitura)}`);
  return partes;
}

/** Texto para o agente. extra.resultado: caminho do resultado do run. */
export function explicarNegacao(d, ctx, extra = {}) {
  if (d.regra === 'teste-pesado-trava-ocupada') return `Negado pela política do hub: regra "${d.regra}"; pedido: ${String(d.alvo || '').replace(/\s+/g, ' ').slice(0, 160)}. ${textoDeTestePesado()}`;
  const motivo = (MOTIVOS.find(([re]) => re.test(d.regra)) || [])[1] || 'a política do hub não libera esta ação para o papel';
  const alvo = String(d.alvo || d.ferramenta || '').replace(/\s+/g, ' ').slice(0, 160);
  const permitido = permitidoDoPapel(ctx);
  const resultado = extra.resultado ? `Grave o resultado em ${extra.resultado} (ferramenta entregar_resultado ou o arquivo).` : 'Entregue o resultado pela ferramenta entregar_resultado.';
  return `Negado pela política do hub: regra "${d.regra}" (${motivo})${alvo ? `; pedido: ${alvo}` : ''}. ${permitido.length ? `Permitido para ${ctx?.papel || 'o papel'}: ${permitido.join('; ')}.` : ''} Não tente contornar: siga por um caminho permitido e, se não houver nenhum, reporte o bloqueio com esta regra. ${resultado}`.replace(/\s+/g, ' ').trim();
}

/** Uma explicação por regra por execução: devolve o texto na primeira vez, null nas seguintes. */
export function criarAvisosDeNegacao() {
  const vistas = new Set();
  return (d, ctx, extra) => (vistas.has(d.regra) ? null : (vistas.add(d.regra), explicarNegacao(d, ctx, extra)));
}
