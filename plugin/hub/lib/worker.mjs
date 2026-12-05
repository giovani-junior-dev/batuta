// Executa UM agente agy por ACP até ele gravar o resultado: política, eventos, watchdog, retomada.
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { AcpClient, mcpServer } from './acp.mjs';
import { decidir } from './policy.mjs';
import { agora, anexarJsonl, gravarJson, gravarTexto, lerJson, lerJsonl } from './util.mjs';
import { alertar } from './alertas.mjs';
import { ARQ_SERVIDOR_OC, COTA, acpDe, avisoDeCota, resetDaCota, ajustarEsforco, niveisAgy, separarSufixoAgy, textoPersona } from './motores.mjs';
import { randomBytes } from 'node:crypto';
import { mascarar } from './mascarar.mjs';
import { encerrarProcessosEm } from './processos.mjs';
import { recusaNoTexto, resultadoDaResposta, validarResultado } from './resultado.mjs';

const PERSONA = { dev: 'sdlc-dev', reviewer: 'sdlc-reviewer', tester: 'sdlc-tester', document: 'sdlc-document', batedor: 'sdlc-batedor' };


/**
 * @param {object} o
 * @param {'dev'|'reviewer'|'tester'|'document'} o.papel
 * @param {string} o.nome  ex.: dev-1
 * @param {string} o.cwd   pasta de trabalho do agente
 * @param {string} o.prompt texto da tarefa
 * @param {string} o.runDir pasta do run (prompt.md, eventos.jsonl, sessao.json, resultado.json)
 * @param {object} o.permissoes { leitura[], escrita[], mcp[], rede[] }
 * @param {object} o.watchdog { sem_evento_min, cutucadas, relancamentos, max_min }
 * @returns {Promise<{ ok: boolean, resultado?: object, erro?: string, sessionId?: string }>}
 */
export async function rodarAgente(o) {
  const abertos = [];
  try { return await rodarSessao(o, abertos); } finally { for (const c of abertos) if (c.vivo) c.kill(); } // erro no meio (disco cheio, EPERM) não deixa o processo do agente vivo
}

async function rodarSessao(o, abertos) {
  const { papel, nome, cwd, runDir } = o;
  const wd = { sem_evento_min: 8, cutucadas: 2, relancamentos: 2, max_min: 90, ...(o.watchdog || {}) };
  const eventos = join(runDir, 'eventos.jsonl');
  const resultadoArq = join(runDir, 'resultado.json');
  const persona = o.persona || PERSONA[papel];
  const motor = o.motor || 'agy';
  // O OpenCode não carrega personas por nome no ACP: a persona do time vai no começo da tarefa.
  if (motor === 'opencode') o = { ...o, prompt: `${textoPersona(persona)}\n\n---\n\n${o.prompt}` };
  const mcp = (o.permissoes?.mcp || []).map((n) => mcpServer(n, { saida: join(runDir, n), origens: o.permissoes?.origens }));
  const ctx = { papel, ...o.permissoes };
  const sessao = { papel, nome, persona, motor, cwd, commitInicio: o.commitInicio || null, inicio: agora(), fim: null, sessionId: null, pids: [], cutucadas: 0, relancamentos: 0, permissoes: { permitir: 0, negar: 0 } };
  // Pedidos do controle.jsonl já atendidos: os que a sessão anterior deste run leu (troca, mensagem). Run novo começa
  // do zero: o que o dono gravou enquanto a sessão abria vale para ela.
  const controleArq = join(runDir, 'controle.jsonl');
  let anterior = null;
  try { anterior = lerJson(join(runDir, 'sessao.json'), null); } catch { anterior = {}; }
  sessao.controleLidos = !anterior ? 0 : Number.isInteger(anterior.controleLidos) ? anterior.controleLidos : lerJsonl(controleArq).length;
  gravarTexto(join(runDir, 'prompt.md'), o.prompt);
  anexarJsonl(eventos, { tipo: 'inicio', papel, nome, persona, motor, cwd });

  let ultimoEvento = Date.now();
  let opcoesConfig = []; // configOptions do ACP (o OpenCode mostra "effort" depois que o modelo é escolhido)
  let idsModelos = []; // ids de modelo que a sessão aceita (no agy, o esforço vem no fim do id)
  let textoAtual = '';
  let textoTurno = '';
  let textoAnterior = ''; // o turno antes deste: a recusa conta só nele e no turno da cobrança
  let textoFinal = ''; // o texto depois da última ferramenta do turno: só ele vale como resposta final
  // Mascara antes de cortar (um segredo partido escapa da máscara). Cota e erro de API leem o textoTurno, cru.
  const flushTexto = () => { if (textoAtual.trim()) anexarJsonl(eventos, { tipo: 'texto', mascarado: true, trecho: mascarar(textoAtual).slice(-2000) }); textoAtual = ''; };
  // Erro do backend do modelo (ex.: "⚠ NOT_FOUND (code 404)", cota, 5xx): infra, não culpa do agente.
  const ERRO_API = /⚠\s*([A-Z_]+)\s*\(code (\d{3})\)[^\n]*/;
  const ESPERA_API = (process.env.AGY_SDLC_ESPERA_API || '10,30,60').split(',').map(Number);
  let tentativasApi = 0;

  const abrir = () => {
    let servidor = null;
    if (motor === 'opencode' && process.env.AGY_SDLC_OC_SERVIDOR !== '0') {
      servidor = { porta: 47100 + Math.floor(Math.random() * 1800), senha: randomBytes(18).toString('hex') };
      gravarJson(join(runDir, ARQ_SERVIDOR_OC), { url: `http://127.0.0.1:${servidor.porta}`, senha: servidor.senha, cwd, criado: agora() });
    }
    const acp = acpDe(motor, persona, servidor);
    const c = new AcpClient({
      comando: acp.cmd, args: acp.args, env: acp.env,
      cwd,
      onPermission: (req) => {
        const d = decidir(req, ctx);
        sessao.permissoes[d.decisao]++;
        anexarJsonl(eventos, { tipo: 'permissao', ferramenta: d.ferramenta, alvo: d.alvo, decisao: d.decisao, regra: d.regra });
        if (d.decisao === 'negar' && sessao.permissoes.negar === 3) alertar(runDir, 'permissao', `3 pedidos negados; o último: ${d.ferramenta} ${String(d.alvo).slice(0, 200)} (${d.regra})`);
        ultimoEvento = Date.now();
        return d.optionId ? { optionId: d.optionId } : null;
      },
    });
    c.on('update', (u) => {
      ultimoEvento = Date.now();
      const tipo = u.sessionUpdate;
      if (tipo === 'config_option_update') { if (Array.isArray(u.configOptions)) opcoesConfig = u.configOptions; return; }
      if (tipo === 'agent_message_chunk') { const t = u.content?.text || ''; textoAtual += t; textoTurno += t; textoFinal += t; return; }
      if (tipo === 'tool_call' || tipo === 'tool_call_update') {
        textoFinal = '';
        flushTexto();
        if (tipo === 'tool_call' || u.status === 'completed' || u.status === 'failed') {
          anexarJsonl(eventos, { tipo: 'passo', ferramenta: u.name || u.kind || '', titulo: mascarar(u.title), status: u.status || 'pending', toolCallId: u.toolCallId });
          if (u.status === 'failed') { const saida = JSON.stringify(u.content || u.rawOutput || ''); if (/EPERM|operation not permitted|UnauthorizedAccess|Access is denied|EACCES/i.test(saida)) alertar(runDir, 'sandbox', mascarar(`${u.title || ''}: ${saida}`).slice(0, 600)); }
        }
      }
    });
    sessao.pids.push(c.proc.pid);
    abertos.push(c);
    return c;
  };

  let inicioTotal = Date.now(); // anda para frente o tempo em que o dono assumiu (não conta no max_min)
  let cliente = abrir();
  const fechar = (extra) => {
    flushTexto();
    sessao.fim = agora();
    Object.assign(sessao, extra);
    gravarJson(join(runDir, 'sessao.json'), sessao);
    cliente.kill();
    const sobra = o.pastaDividida ? [] : encerrarProcessosEm(cwd); // processos que o agente deixou rodando no worktree (dividida: o estágio limpa no fim)
    if (sobra.length) anexarJsonl(eventos, { tipo: 'limpeza', encerrados: sobra.length, exemplos: sobra.slice(0, 3).map((p) => p.cmd) });
  };

  // Modelo fixo por papel + reservas: o padrão do ACP muda sozinho e às vezes responde 404.
  const modelos = [o.modelo, ...(o.reservas || [])].filter(Boolean);
  let iModelo = 0;
  // Esforço pedido (team.json → esforco), ajustado ao que o modelo aceita (nível mais próximo; empate, o menor).
  const registrarEsforco = (aplicado, suportados) => {
    sessao.esforco = aplicado;
    anexarJsonl(eventos, { tipo: 'esforco', pedido: o.esforco, aplicado, niveis: suportados });
    if (aplicado && aplicado !== o.esforco) anexarJsonl(eventos, { tipo: 'esforco-ajustado', pedido: o.esforco, aplicado, niveis: suportados });
  };
  // agy: o esforço faz parte do id ("gemini-4-hydrogen" + "high" → "gemini-4-hydrogen-high").
  const idDoAgy = (id) => {
    if (motor !== 'agy' || !o.esforco) return { id };
    const { base } = separarSufixoAgy(id);
    const niveis = niveisAgy(base, idsModelos);
    if (!niveis.length) return { id };
    const nivel = ajustarEsforco(o.esforco, niveis);
    return { id: `${base}-${nivel}`, nivel, niveis };
  };
  const aplicarEsforcoOpencode = async () => {
    if (motor !== 'opencode' || !o.esforco) return;
    await new Promise((r) => setTimeout(r, 300)); // o config_option_update do modelo chega logo depois do set_model
    const opcao = opcoesConfig.find((x) => x.id === 'effort');
    const niveis = (opcao?.options || []).map((x) => x.value).filter((v) => v !== 'default');
    if (!opcao) { registrarEsforco(null, []); return; } // modelo sem níveis
    const nivel = ajustarEsforco(o.esforco, niveis);
    if (!nivel) { registrarEsforco(null, niveis); return; }
    try { await cliente.call('session/set_config_option', { sessionId: sessao.sessionId, configId: 'effort', value: nivel }, 30000); registrarEsforco(nivel, niveis); }
    catch (e) { anexarJsonl(eventos, { tipo: 'erro', fase: 'esforco', erro: `effort ${nivel}: ${e.message}` }); }
  };
  const aplicarModelo = async () => {
    if (!modelos[iModelo]) return;
    const alvo = idDoAgy(modelos[iModelo]);
    try {
      await cliente.call('session/set_model', { sessionId: sessao.sessionId, modelId: alvo.id }, 30000);
      sessao.modelo = alvo.id;
      anexarJsonl(eventos, { tipo: 'modelo', modelo: alvo.id });
      if (alvo.nivel) registrarEsforco(alvo.nivel, alvo.niveis);
      else if (motor === 'agy' && o.esforco) registrarEsforco(null, []);
      await aplicarEsforcoOpencode();
    } catch (e) { anexarJsonl(eventos, { tipo: 'erro', fase: 'modelo', erro: `set_model ${alvo.id}: ${e.message}` }); }
  };

  try {
    await cliente.initialize();
    const s = await cliente.newSession(cwd, mcp);
    sessao.sessionId = s.sessionId;
    sessao.modelo_padrao_acp = s.models?.currentModelId || null;
    idsModelos = (s.models?.availableModels || []).map((m) => m.modelId).filter(Boolean);
    if (Array.isArray(s.configOptions)) opcoesConfig = s.configOptions;
    await aplicarModelo();
    gravarJson(join(runDir, 'sessao.json'), sessao);
  } catch (e) {
    anexarJsonl(eventos, { tipo: 'erro', fase: 'abrir', erro: e.message, stderr: cliente.stderr.slice(-800) });
    await alertar(runDir, 'nao_abriu', e.message);
    fechar({ erro: e.message });
    return { ok: false, erro: `nao abriu sessao: ${e.message}` };
  }

  // Canal de controle do Estúdio: runDir/controle.jsonl com { acao: 'mensagem'|'cutucar', texto }.
  const fila = [];
  let interrompidoPorControle = false;
  let trocar = null; // o dono pediu outro motor/modelo para esta tarefa (cota, modelo ruim)
  // Assumir: o dono controla o agente pelo terminal do card (Esc, outro modelo, conversa). O hub não cutuca, não
  // cobra e não conta tempo; segue sozinho quando o resultado.json aparecer, ou volta a vigiar no "Devolver".
  let assumido = false;
  let assumidoDesde = 0;
  const marcarAssumido = (v) => {
    if (v === assumido) return;
    assumido = v;
    if (v) assumidoDesde = Date.now(); else { inicioTotal += Date.now() - assumidoDesde; ultimoEvento = Date.now(); interrompidoPorControle = true; }
    sessao.assumido = v;
    gravarJson(join(runDir, 'sessao.json'), sessao);
    anexarJsonl(eventos, { tipo: v ? 'assumido' : 'devolvido' });
  };
  const lerControle = () => {
    const l = lerJsonl(controleArq);
    const novos = l.slice(sessao.controleLidos);
    sessao.controleLidos = l.length;
    for (const c of novos) {
      anexarJsonl(eventos, { tipo: 'controle', acao: c.acao, texto: c.texto || '' });
      if (c.acao === 'mensagem' && c.texto) fila.push(String(c.texto).slice(0, 4000));
      if (c.acao === 'mensagem' || c.acao === 'cutucar') { interrompidoPorControle = true; cliente.cancel(sessao.sessionId); }
      if (c.acao === 'assumir') marcarAssumido(true);
      if (c.acao === 'devolver') marcarAssumido(false);
      if (c.acao === 'trocar' && c.motor) { trocar = { motor: c.motor, modelo: c.modelo || null }; interrompidoPorControle = true; cliente.cancel(sessao.sessionId); }
    }
  };

  let proximoPrompt = o.prompt;
  let cobrouResultado = false;
  while (true) {
    if (!assumido && Date.now() - inicioTotal > wd.max_min * 60000) {
      anexarJsonl(eventos, { tipo: 'erro', fase: 'tempo', erro: `passou de ${wd.max_min} min` });
      await alertar(runDir, 'tempo', `passou de ${wd.max_min} min`);
      fechar({ erro: 'tempo_maximo' });
      return { ok: false, erro: 'tempo_maximo', sessionId: sessao.sessionId };
    }

    ultimoEvento = Date.now();
    textoAnterior = textoTurno.slice(-20000);
    textoTurno = '';
    textoFinal = '';
    let travou = false;
    interrompidoPorControle = false;
    const vigia = setInterval(() => {
      lerControle();
      if (!assumido && Date.now() - ultimoEvento > wd.sem_evento_min * 60000 && !travou) {
        travou = true;
        anexarJsonl(eventos, { tipo: 'cutucada', motivo: `sem evento ha ${wd.sem_evento_min} min` });
        cliente.cancel(sessao.sessionId);
      }
    }, 5000);

    let stop = null;
    let morreu = null;
    try {
      const r = await cliente.prompt(sessao.sessionId, proximoPrompt);
      stop = r?.stopReason;
    } catch (e) {
      morreu = e.message;
    } finally {
      clearInterval(vigia);
      flushTexto();
    }

    if (morreu || !cliente.vivo) {
      if (sessao.relancamentos >= wd.relancamentos) {
        anexarJsonl(eventos, { tipo: 'erro', fase: 'processo', erro: morreu || 'processo morreu', stderr: cliente.stderr.slice(-800) });
        await alertar(runDir, 'caiu_teto', `${morreu || 'processo morreu'}; já relançado ${sessao.relancamentos} vez(es)`);
        fechar({ erro: 'processo_morreu' });
        return { ok: false, erro: `agy caiu e passou do teto de relancamentos: ${morreu}`, sessionId: sessao.sessionId };
      }
      sessao.relancamentos++;
      anexarJsonl(eventos, { tipo: 'relancado', motivo: morreu || 'processo morreu', n: sessao.relancamentos });
      await alertar(runDir, 'caiu', `${morreu || 'processo morreu'}; relançado (${sessao.relancamentos})`);
      cliente.kill();
      cliente = abrir();
      try {
        await cliente.initialize();
        await cliente.loadSession(sessao.sessionId, cwd, mcp);
        await aplicarModelo();
      } catch (e) {
        anexarJsonl(eventos, { tipo: 'erro', fase: 'retomar', erro: e.message });
        fechar({ erro: 'nao_retomou' });
        return { ok: false, erro: `nao retomou sessao: ${e.message}`, sessionId: sessao.sessionId };
      }
      proximoPrompt = `Você foi interrompido por uma queda técnica. Continue a MESMA tarefa de onde parou, sem refazer o que já está pronto. No fim, grave o resultado em ${resultadoArq} no formato pedido.`;
      continue;
    }

    lerControle();
    // Assumido: espera o dono (resultado gravado, Devolver, troca de motor ou queda), sem mandar nada ao agente.
    while (assumido && !trocar && cliente.vivo && !validarResultado(resultadoArq, papel).ok) {
      await new Promise((r) => setTimeout(r, 3000));
      lerControle();
    }
    if (trocar) {
      anexarJsonl(eventos, { tipo: 'trocado', para: trocar });
      fechar({ erro: 'trocado' });
      return { ok: false, erro: `trocado para ${trocar.motor}${trocar.modelo ? ` (${trocar.modelo})` : ''}`, trocar, sessionId: sessao.sessionId };
    }
    if (fila.length || interrompidoPorControle) {
      const msgs = fila.splice(0);
      proximoPrompt = msgs.length
        ? `Orientação do orquestrador (prioridade sobre o que você estava fazendo):\n${msgs.map((m) => `- ${m}`).join('\n')}\n\nContinue a MESMA tarefa considerando isso, sem refazer o que já está pronto. No fim, grave o resultado em ${resultadoArq}.`
        : `Continue a tarefa agora, sem refazer o que já fez. No fim, grave o resultado em ${resultadoArq}.`;
      continue;
    }

    if (travou || stop === 'cancelled') {
      if (sessao.cutucadas >= wd.cutucadas) {
        fechar({ erro: 'travado' });
        return { ok: false, erro: 'agente travado (passou do teto de cutucadas)', sessionId: sessao.sessionId };
      }
      sessao.cutucadas++;
      proximoPrompt = `Você ficou parado. Continue a tarefa agora, sem refazer o que já fez. No fim, grave o resultado em ${resultadoArq}.`;
      continue;
    }

    let v = validarResultado(resultadoArq, papel);
    // Cota esgotada: repetir ou trocar de modelo no mesmo motor não adianta; o hub vai ao motor reserva.
    if (!v.ok && COTA.test(textoTurno.slice(-3000))) {
      const aviso = avisoDeCota(textoTurno) || 'cota esgotada';
      anexarJsonl(eventos, { tipo: 'erro', fase: 'cota', erro: aviso, reset_ms: resetDaCota(textoTurno) });
      fechar({ erro: 'cota' });
      return { ok: false, erro: `api do modelo falhou: cota esgotada (${aviso})`, cota: { reset_ms: resetDaCota(textoTurno) }, sessionId: sessao.sessionId };
    }
    const api = !v.ok && textoTurno.match(ERRO_API);
    if (api) {
      if (iModelo + 1 < modelos.length) {
        iModelo++;
        anexarJsonl(eventos, { tipo: 'cutucada', motivo: `erro da api (${api[1]} ${api[2]}) em ${modelos[iModelo - 1]}; trocando para ${modelos[iModelo]}` });
        await aplicarModelo();
        continue;
      }
      if (tentativasApi >= ESPERA_API.length) {
        anexarJsonl(eventos, { tipo: 'erro', fase: 'api', erro: api[0] });
        await alertar(runDir, 'api', api[0]);
        fechar({ erro: 'api' });
        return { ok: false, erro: `api do modelo falhou ${tentativasApi + 1}x: ${api[0]}`, sessionId: sessao.sessionId };
      }
      const s = ESPERA_API[tentativasApi++];
      anexarJsonl(eventos, { tipo: 'cutucada', motivo: `erro da api (${api[1]} ${api[2]}); nova tentativa em ${s}s` });
      await new Promise((r) => setTimeout(r, s * 1000));
      continue; // mesmo prompt
    }
    // O agente não gravou (regra do projeto, sandbox), mas entregou o JSON na resposta: o hub grava e segue.
    const daResposta = !v.ok && resultadoDaResposta(textoFinal, papel, { exigirPapel: true });
    if (daResposta) {
      gravarJson(resultadoArq, daResposta);
      anexarJsonl(eventos, { tipo: 'resultado_pela_resposta', motivo: v.motivo });
      v = { ok: true, resultado: daResposta, pelaResposta: true };
    }
    if (v.ok) {
      anexarJsonl(eventos, { tipo: 'fim', status: v.resultado.status, stop });
      if (v.resultado.status === 'bloqueado') await alertar(runDir, 'bloqueado', v.resultado.bloqueio || v.resultado.resumo || 'sem motivo');
      fechar({});
      return { ok: true, resultado: v.resultado, sessionId: sessao.sessionId, ...(v.pelaResposta ? { pelaResposta: true } : {}) };
    }
    // Recusa explícita de gravar (regra do projeto) não é infra: repetir dá o mesmo. Vira agente bloqueado.
    const recusa = cobrouResultado && recusaNoTexto(`${textoAnterior}\n${textoTurno}`);
    if (recusa) {
      anexarJsonl(eventos, { tipo: 'erro', fase: 'recusa', erro: recusa });
      await alertar(runDir, 'bloqueado', `recusou gravar o resultado: ${recusa}`);
      fechar({ erro: 'recusa' });
      return { ok: false, erro: `bloqueado: recusou gravar o resultado e não entregou o bloco json (${recusa})`, fase: 'recusa', sessionId: sessao.sessionId };
    }
    if (cobrouResultado) {
      anexarJsonl(eventos, { tipo: 'erro', fase: 'resultado', erro: v.motivo });
      await alertar(runDir, 'sem_resultado', v.motivo);
      fechar({ erro: 'sem_resultado' });
      return { ok: false, erro: `agente terminou sem resultado valido: ${v.motivo}`, fase: 'sem_resultado', sessionId: sessao.sessionId };
    }
    cobrouResultado = true;
    anexarJsonl(eventos, { tipo: 'cutucada', motivo: `resultado: ${v.motivo}` });
    proximoPrompt = `Falta o resultado (${v.motivo}). Grave AGORA o arquivo ${resultadoArq} exatamente no formato JSON pedido na tarefa, com os campos obrigatórios. Não refaça o trabalho. O arquivo é da pasta de execução do hub, não do projeto: as regras de escrita do projeto não valem para ele. Se mesmo assim não puder gravar, responda só com o mesmo JSON num bloco ${'```'}json${'```'}.`;
  }
}
