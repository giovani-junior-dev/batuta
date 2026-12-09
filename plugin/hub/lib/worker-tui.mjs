// Executor "tui": roda o agente como a TUI real do agy dentro do Estúdio (node-pty), visível e interativa.
// Mesma interface do rodarAgente (ACP). O hub cola a tarefa no terminal (sem teclado/foco), acompanha pelo
// transcript do agy e cobra o resultado.json. Permissões: listas allow/deny do próprio agy via --settings.
import { closeSync, copyFileSync, existsSync, openSync, readFileSync, statSync, unlinkSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { agora, anexarJsonl, gravarJson, gravarTexto, lerJson, lerJsonl } from './util.mjs';
import { alertar } from './alertas.mjs';
import { encerrarProcessosEm } from './processos.mjs';
import { execFileSync } from 'node:child_process';
import { agyBin } from './acp.mjs';
import { mascarar } from './mascarar.mjs';
import { idsPlanoDoRun, recusaNoTexto, validarObjeto } from './resultado.mjs';
import { COTA, ajustarEsforco, avisoDeCota, niveisAgy, resetDaCota, separarSufixoAgy } from './motores.mjs';
import { randomBytes } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { gravarArquivoDeSegredos, notaDeSegredos, semSegredos } from './segredos.mjs';
import { registrarSessaoCanal, removerSessaoCanal, garantirCanalAgy } from './canal-sessao.mjs';
import { cobrancaEntrega, LEMBRETE_ENTREGA } from './canal.mjs';
import { entregaDoRun } from './resultado.mjs';

/** Ids de modelo do `agy models` (o esforço vem no fim do id). Vazio se não deu para listar. */
export function idsModelosAgy() {
  try {
    const [bin, ...pre] = agyBin();
    const out = execFileSync(bin, [...pre, 'models'], { encoding: 'utf8', windowsHide: true, timeout: 45000, stdio: ['ignore', 'pipe', 'ignore'] });
    return out.split(/\r?\n/).map((l) => l.trim().split(/\s+/)[0]).filter((m) => /^[A-Za-z0-9][\w.-]+$/.test(m));
  } catch { return []; }
}

/**
 * Argumentos de modelo e esforço para a TUI do agy. Com esforço, vai o modelo base + --effort com o nível que o modelo
 * aceita (o agy recusa "--model x-medium --effort high"). Sem esforço, o id como está.
 */
export function argsModeloAgy(modelo, esforco, ids) {
  if (!modelo) return { args: esforco ? ['--effort', esforco] : [], esforco: esforco || null };
  if (!esforco) return { args: ['--model', modelo], esforco: separarSufixoAgy(modelo).esforco };
  const { base } = separarSufixoAgy(modelo);
  const niveis = niveisAgy(base, ids);
  if (!ids.length) return { args: ['--model', base, '--effort', esforco], esforco }; // sem lista: tenta como pedido
  if (!niveis.length) return { args: ['--model', modelo], esforco: null }; // modelo sem níveis (fixo)
  const nivel = ajustarEsforco(esforco, niveis);
  return { args: ['--model', base, '--effort', nivel], esforco: nivel, niveis };
}

// Erro de sistema num comando do agente (sandbox/permissão): é ambiente, não código do agente.
const NEGADO_SISTEMA = /EPERM|operation not permitted|UnauthorizedAccess|Access is denied|acesso (?:ao caminho .* )?negado|EACCES/i;

const PERSONA = { dev: 'sdlc-dev', reviewer: 'sdlc-reviewer', tester: 'sdlc-tester', document: 'sdlc-document', gerente: 'sdlc-gerente' };
const ERRO_API = /⚠\s*([A-Z_]+)\s*\(code (\d{3})\)/;
// Ocioso = rodapé "? for shortcuts" (trabalhando mostra "esc to cancel"). Na abertura também vale "Auto mode:".
const PRONTO = /for shortcuts|Auto mode: edits/i;
const PERGUNTA = /Allow (calling this tool|access to this file)\?|Do you want to (proceed|allow)/i;
const NEGAR_CMD = ['git push', 'git pull', 'git fetch', 'git commit', 'git merge', 'git rebase', 'git reset', 'git checkout', 'git switch', 'git stash', 'git clean', 'git tag', 'git remote', 'git worktree', 'gh', 'rm', 'rmdir', 'del', 'Remove-Item', 'curl', 'wget', 'Invoke-WebRequest', 'Invoke-RestMethod', 'ssh', 'scp', 'npm publish', 'format', 'shutdown'];
/** Passo do transcript do agy → evento do run, com o texto mascarado antes de cortar (null = não vira evento). */
export function eventoDoTranscript(s) {
  if (s.type === 'USER_INPUT') return null;
  if (s.type === 'PLANNER_RESPONSE' && s.content) return { tipo: 'texto', mascarado: true, trecho: mascarar(s.content).slice(-1500) };
  return { tipo: 'passo', ferramenta: s.type, titulo: mascarar(String(s.content || s.error || s.type).slice(0, 20000)).split('\n').find((l) => l.trim() && !/^(Created|Completed) At/.test(l))?.slice(0, 140) || s.type, status: s.status === 'ERROR' ? 'failed' : 'completed' };
}
const dormir = (ms) => new Promise((r) => setTimeout(r, ms));
const BRAIN = () => join(homedir(), '.gemini', 'antigravity-cli', 'brain');

/** Estúdio no ar para o projeto? Devolve { base, token } ou null. */
export async function estudioDoProjeto(repo) {
  let r;
  try { r = lerJson(join(repo, '.agy-sdlc', 'estudio-servidor.json'), null); } catch { return null; }
  if (!r?.url || !r?.pid) return null;
  try { process.kill(r.pid, 0); } catch { return null; }
  const u = new URL(r.url);
  const base = `${u.protocol}//${u.host}`;
  // O Estúdio pode estar ocupado abrindo outros terminais (devs em paralelo): ocupado não é fora do ar.
  for (let i = 0; i < 3; i++) {
    try { const x = await fetch(`${base}/`, { signal: AbortSignal.timeout(5000) }); if (x.status === 200) return { base, token: u.searchParams.get('t') }; } catch { /* tenta de novo */ }
    await new Promise((ok) => setTimeout(ok, 800));
  }
  return null;
}

/** Marca a pasta como confiável (trustedWorkspaces) para a TUI não parar na pergunta yes/no. */
// Vários devs abrem juntos e o próprio agy também grava esse arquivo: uma trava curta (arquivo criado com 'wx')
// serializa os hubs, e depois de gravar relê para conferir; se outro escritor apagou, grava de novo.
export function confiarPasta(pasta) {
  const arq = join(homedir(), '.gemini', 'antigravity-cli', 'settings.json');
  const trava = `${arq}.agy-sdlc.lock`;
  const norm = (p) => String(p).replace(/[\\/]+$/, '').toLowerCase();
  const tem = () => { try { const l = lerJson(arq, {}).trustedWorkspaces; return Array.isArray(l) && l.some((p) => norm(p) === norm(pasta)); } catch { return false; } };
  const limite = Date.now() + 30000; // máquina carregada com vários devs abrindo juntos
  while (Date.now() < limite && !tem()) {
    let fd = null;
    try { fd = openSync(trava, 'wx'); } catch {
      // Trava de outro hub: espera um pouco; trava velha (> 10 s) é de um processo que caiu.
      try { if (Date.now() - statSync(trava).mtimeMs > 10000) unlinkSync(trava); } catch { /* ok */ }
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 150 + Math.floor(Math.random() * 200));
      continue;
    }
    try {
      let s = {};
      // Leitura falhou (arquivo pela metade, gravado pelo próprio agy): solta a trava e tenta de novo.
      try { s = lerJson(arq, {}); } catch { continue; }
      const lista = Array.isArray(s.trustedWorkspaces) ? s.trustedWorkspaces : [];
      if (!lista.some((p) => norm(p) === norm(pasta))) {
        try { if (existsSync(arq)) copyFileSync(arq, `${arq}.bak-agy-sdlc`); } catch { /* sem backup */ }
        s.trustedWorkspaces = [...lista, pasta];
        // No Windows a troca do arquivo falha (EPERM/EBUSY) se outro processo o lê nesse instante: tenta de novo.
        try { gravarJson(arq, s); } catch { continue; }
      }
    } finally { try { closeSync(fd); unlinkSync(trava); } catch { /* ok */ } }
  }
}

/**
 * Mesma interface do rodarAgente. `o.retomar = { sessionId }`: abre a TUI com `--conversation <sessionId>` e manda
 * `o.prompt` (a correção); não abriu: evento `sessao_nao_retomada` e conversa nova com `o.promptNovo`. Devolve `retomada`.
 */
export async function rodarAgenteTui(o, estudio) {
  const ptyId = o.ptyId || `${o.nome}.${Date.now()}`;
  const info = { retomada: false };
  try { return { ...(await rodarSessaoTui({ ...o, ptyId }, estudio, info)), retomada: info.retomada }; } catch (e) {
    // Erro no meio (disco cheio, EPERM) não deixa a TUI do agente aberta.
    await fetch(`${estudio.base}/api/pty/encerrar`, { method: 'POST', headers: { 'x-estudio-token': estudio.token, 'content-type': 'application/json' }, body: JSON.stringify({ id: ptyId }), signal: AbortSignal.timeout(15000) }).catch(() => {});
    throw e;
  } finally { if (o.canal !== false) removerSessaoCanal({ cwd: o.cwd, runDir: o.runDir }); }
}

async function rodarSessaoTui(o, estudio, info) {
  const { papel, nome, cwd, runDir } = o;
  const wd = { sem_evento_min: 8, cutucadas: 2, relancamentos: 2, max_min: 90, ...(o.watchdog || {}) };
  const persona = o.persona || PERSONA[papel];
  const eventos = join(runDir, 'eventos.jsonl');
  const resultadoArq = join(runDir, 'resultado.json');
  const logArq = join(runDir, 'agy-tui.log');
  const settingsArq = join(runDir, 'agy-settings.json');
  const canalAtivo = o.canal !== false;
  const token = canalAtivo ? randomBytes(16).toString('hex') : null;
  const canalScript = fileURLToPath(new URL('../mcp-batuta.mjs', import.meta.url));
  let canalRegistrado = false;
  try { unlinkSync(join(runDir, 'entrega-canal.json')); } catch { /* sem entrega anterior */ }
  if (canalAtivo) {
    try {
      garantirCanalAgy({ script: canalScript });
      registrarSessaoCanal({ cwd, runDir, papel, token });
      canalRegistrado = true;
    } catch (e) { anexarJsonl(eventos, { tipo: 'erro', fase: 'canal', erro: e.message }); }
  }
  if (!canalRegistrado) { try { unlinkSync(join(runDir, 'entrega-canal.json')); } catch { /* sem entrega anterior */ } }
  const { ptyId } = o;
  const sessao = { papel, nome, persona, cwd, commitInicio: o.commitInicio || null, modo: 'tui', pty: ptyId, modelo: o.modelo || null, esforco: null, inicio: agora(), fim: null, sessionId: null, cutucadas: 0, relancamentos: 0 };
  const salvarSessao = () => gravarJson(join(runDir, 'sessao.json'), sessao);
  // Pedidos do controle.jsonl já atendidos: os que a sessão anterior deste run leu (troca, mensagem). Run novo começa
  // do zero: o que o dono gravou enquanto a sessão abria vale para ela.
  const controleArq = join(runDir, 'controle.jsonl');
  let anterior = null;
  try { anterior = lerJson(join(runDir, 'sessao.json'), null); } catch { anterior = {}; }
  sessao.controleLidos = !anterior ? 0 : Number.isInteger(anterior.controleLidos) ? anterior.controleLidos : lerJsonl(controleArq).length;
  // G7: o agente da TUI lê o prompt.md; o segredo (token do Estúdio) vai por um arquivo fora do runDir e o prompt só diz onde.
  const comSegredos = o.segredos?.length && o.arquivoSegredos;
  if (comSegredos) gravarArquivoDeSegredos(o.arquivoSegredos, o.segredos);
  const paraArquivo = (t) => (comSegredos ? semSegredos(t, o.segredos) + notaDeSegredos(o.arquivoSegredos) : t);
  gravarTexto(join(runDir, 'prompt.md'), paraArquivo(o.prompt));
  anexarJsonl(eventos, { tipo: 'inicio', papel, nome, persona, cwd, modo: 'tui' });

  const api = async (caminho, corpo) => {
    const r = await fetch(`${estudio.base}${caminho}`, { method: corpo ? 'POST' : 'GET', headers: { 'x-estudio-token': estudio.token, 'content-type': 'application/json' }, body: corpo ? JSON.stringify(corpo) : undefined, signal: AbortSignal.timeout(15000) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.erro || `estúdio HTTP ${r.status}`);
    return j;
  };
  // Tela sem links (OSC 8) nem cores: com a status line e os links do agy, o texto cru enche o trecho lido e esconde o rodapé.
  const limparTela = (t) => String(t || '').replace(/\x1b\][\s\S]*?(?:\x07|\x1b\\)/g, '').replace(/\x1b\[[0-9;?]*[ -\/]*[@-~]/g, '');
  const tela = async () => { try { const r = await api(`/api/pty/tela?id=${encodeURIComponent(ptyId)}&n=12000`); return { ...r, tela: limparTela(r.tela) }; } catch { return { vivo: false, tela: '' }; } };
  const colar = async (texto) => {
    await api('/api/pty/escrever', { id: ptyId, dados: `\x1b[200~${texto}\x1b[201~` });
    await dormir(700);
    await api('/api/pty/escrever', { id: ptyId, dados: '\r' });
  };

  // Permissões da sessão: o que o papel precisa, e o resto negado (o agy aplica).
  // Leitura: o projeto inteiro (a SPEC fica no checkout principal, fora do worktree do agente).
  const allow = [...(o.permissoes?.leitura || []).map((p) => `read_file(${p})`), `write_file(${cwd})`, `write_file(${runDir})`, ...(o.permissoes?.escrita || []).map((p) => `write_file(${p})`), ...(o.permissoes?.mcp || []).map((m) => `mcp(${m}/*)`), ...(canalRegistrado ? ['mcp(batuta/*)'] : [])];
  const deny = NEGAR_CMD.map((c) => `command(${c})`);
  gravarJson(settingsArq, { permissions: { allow: [...new Set(allow)], deny } });
  confiarPasta(cwd);

  const transcript = () => (sessao.sessionId ? lerJsonl(join(BRAIN(), sessao.sessionId, '.system_generated', 'logs', 'transcript.jsonl')) : []);
  let modeloArgs = null;
  const abrirTui = async (retomar, esperado = null) => {
    // Modelo e esforço por papel (team.json → modelos.<papel>, esforco.<papel>); sem isso o agy usaria o padrão global.
    if (!modeloArgs) {
      modeloArgs = argsModeloAgy(o.modelo, o.esforco, o.esforco ? idsModelosAgy() : []);
      sessao.esforco = modeloArgs.esforco;
      if (o.modelo && modeloArgs.esforco) sessao.modelo = `${separarSufixoAgy(o.modelo).base}-${modeloArgs.esforco}`;
      if (o.esforco) {
        anexarJsonl(eventos, { tipo: 'esforco', pedido: o.esforco, aplicado: modeloArgs.esforco, niveis: modeloArgs.niveis || [] });
        if (modeloArgs.esforco && modeloArgs.esforco !== o.esforco) anexarJsonl(eventos, { tipo: 'esforco-ajustado', pedido: o.esforco, aplicado: modeloArgs.esforco, niveis: modeloArgs.niveis || [] });
      }
    }
    const args = ['--agent', persona, '--settings', settingsArq, '--log-file', logArq, ...modeloArgs.args, ...(retomar && sessao.sessionId ? ['--conversation', sessao.sessionId] : [])];
    await api('/api/pty', { id: ptyId, cwd, args, rotulo: `${nome} · ${persona}`, cols: 120, rows: 34, env: { CI: 'true', npm_config_yes: 'true' } });
    const fim = Date.now() + 90000;
    while (Date.now() < fim) {
      if ((!sessao.sessionId || esperado) && existsSync(logArq)) {
        const m = readFileSync(logArq, 'utf8').match(/Created conversation ([0-9a-f-]{36})/);
        if (m && esperado && m[1] !== esperado) throw new Error(`o agy abriu outra conversa (${m[1]}) em vez de ${esperado}`);
        if (m && !sessao.sessionId) { sessao.sessionId = m[1]; salvarSessao(); }
      }
      const t = await tela();
      if (!t.vivo && t.fim) throw new Error(`a TUI do agy saiu ao abrir (código ${t.codigo})`);
      if (sessao.sessionId && (PRONTO.test(t.tela || '') || /Context: \d+% \| Model:/.test(t.tela || ''))) return;
      await dormir(800);
    }
    throw new Error('a TUI do agy não ficou pronta em 90 s');
  };

  const fechar = async (extra) => {
    sessao.fim = agora(); Object.assign(sessao, extra); salvarSessao();
    try { await api('/api/pty/encerrar', { id: ptyId }); } catch { /* já saiu */ }
    if (canalRegistrado) removerSessaoCanal({ cwd, token });
    // Servidores/smokes que o agente subiu em segundo plano e não encerrou seguram arquivos do worktree (EPERM depois).
    const sobra = o.pastaDividida ? [] : encerrarProcessosEm(cwd); // dividida: o estágio limpa no fim
    if (sobra.length) anexarJsonl(eventos, { tipo: 'limpeza', encerrados: sobra.length, exemplos: sobra.slice(0, 3).map((p) => p.cmd) });
  };

  try {
    const retomar = o.retomar?.sessionId ? o.retomar : null;
    if (retomar) {
      sessao.sessionId = retomar.sessionId;
      try {
        await abrirTui(true, retomar.sessionId);
        info.retomada = true; sessao.retomada = true; salvarSessao();
        anexarJsonl(eventos, { tipo: 'sessao_retomada', sessionId: retomar.sessionId });
      } catch (e) {
        anexarJsonl(eventos, { tipo: 'sessao_nao_retomada', motivo: e.message });
        await api('/api/pty/encerrar', { id: ptyId }).catch(() => {}); // a TUI que não reabriu sai antes da nova
        sessao.sessionId = null; sessao.retomada = false;
        gravarTexto(logArq, '');
        gravarTexto(join(runDir, 'prompt.md'), paraArquivo(o.promptNovo || o.prompt));
        await abrirTui(false);
      }
    } else await abrirTui(false);
  } catch (e) {
    anexarJsonl(eventos, { tipo: 'erro', fase: 'abrir', erro: e.message });
    await alertar(runDir, 'nao_abriu', e.message);
    await fechar({ erro: e.message });
    return { ok: false, erro: `nao abriu sessao: ${e.message}` };
  }

  const enviar = async (texto, rotulo) => {
    const antes = transcript().filter((s) => s.type === 'USER_INPUT').length;
    await colar(texto);
    for (let i = 0; i < 20; i++) {
      await dormir(1000);
      if (transcript().filter((s) => s.type === 'USER_INPUT').length > antes) { anexarJsonl(eventos, { tipo: 'passo', ferramenta: 'prompt', titulo: rotulo, status: 'completed' }); return true; }
    }
    await api('/api/pty/escrever', { id: ptyId, dados: '\r' }).catch(() => {}); // Enter de novo, caso o colar tenha ficado na caixa
    return false;
  };

  // A tarefa vai por arquivo (prompt.md): colar texto longo no terminal perde caracteres (ex.: "©") e polui a tela.
  await enviar(`Sua tarefa completa está no arquivo ${join(runDir, 'prompt.md')} . Leia esse arquivo inteiro agora e execute exatamente o que ele pede, incluindo a entrega do resultado.`, 'tarefa enviada');
  let passosVistos = 0;
  let ultimaMudanca = Date.now();
  let ociosoDesde = null;
  let cobrou = false;
  let tentativasApi = 0;
  let cotaDesde = null;
  let inicio = Date.now();
  let assumido = false; // o dono controla o agente pelo terminal do card: sem cutucada, cobrança nem tempo máximo
  let assumidoDesde = 0;

  while (true) {
    await dormir(3000);
    if (!assumido && Date.now() - inicio > wd.max_min * 60000) { anexarJsonl(eventos, { tipo: 'erro', fase: 'tempo', erro: `passou de ${wd.max_min} min` }); await alertar(runDir, 'tempo', `passou de ${wd.max_min} min`); await fechar({ erro: 'tempo_maximo' }); return { ok: false, erro: 'tempo_maximo', sessionId: sessao.sessionId }; }

    // Passos novos do transcript viram eventos (painel, cronograma e inspetor).
    const passos = transcript();
    if (passos.length > passosVistos) {
      for (const s of passos.slice(passosVistos)) {
        const ev = eventoDoTranscript(s);
        if (ev) anexarJsonl(eventos, ev);
        // Só comando que falhou (não texto do agente que cita "sandbox"/"EPERM", nem leitura de arquivo que contém a palavra).
        const conteudo = String(s.content || s.error || '');
        const comandoFalhou = s.status === 'ERROR' || /exited with code [1-9]|saiu com (?:o )?c[oó]digo [1-9]/i.test(conteudo);
        if (s.type !== 'USER_INPUT' && s.type !== 'PLANNER_RESPONSE' && s.type !== 'SYSTEM_MESSAGE' && comandoFalhou && NEGADO_SISTEMA.test(conteudo)) await alertar(runDir, 'sandbox', mascarar(String(s.content || s.error)).split('\n').filter((l) => NEGADO_SISTEMA.test(l)).slice(0, 3).join(' | ').slice(0, 600));
      }
      passosVistos = passos.length;
      ultimaMudanca = Date.now();
    }

    // Controle do Estúdio (mensagem/cutucada). Relançar = o Estúdio encerra o pty; tratado abaixo.
    const ctl = lerJsonl(controleArq);
    // Conta cada pedido como lido antes de atender: o "trocar" sai daqui com return, e a sessão seguinte do mesmo
    // run começa depois dele (salvo no sessao.json pelo fechar), sem trocar de novo nem repetir o resto do lote.
    for (const c of ctl.slice(sessao.controleLidos)) {
      sessao.controleLidos++;
      anexarJsonl(eventos, { tipo: 'controle', acao: c.acao, texto: c.texto || '' });
      if (c.acao === 'mensagem' && c.texto) await enviar(`Orientação do orquestrador: ${String(c.texto).slice(0, 4000)}\nContinue a MESMA tarefa considerando isso. ${LEMBRETE_ENTREGA}`, 'orientação do orquestrador');
      if ((c.acao === 'assumir' && !assumido) || (c.acao === 'devolver' && assumido)) {
        assumido = c.acao === 'assumir';
        if (assumido) assumidoDesde = Date.now(); else { inicio += Date.now() - assumidoDesde; ultimaMudanca = Date.now(); ociosoDesde = null; cotaDesde = null; cobrou = false; }
        sessao.assumido = assumido; salvarSessao();
        anexarJsonl(eventos, { tipo: assumido ? 'assumido' : 'devolvido' });
      }
      if (c.acao === 'trocar' && c.motor) {
        anexarJsonl(eventos, { tipo: 'trocado', para: { motor: c.motor, modelo: c.modelo || null } });
        await fechar({ erro: 'trocado' });
        return { ok: false, erro: `trocado para ${c.motor}${c.modelo ? ` (${c.modelo})` : ''}`, trocar: { motor: c.motor, modelo: c.modelo || null }, sessionId: sessao.sessionId };
      }
      if (c.acao === 'cutucar') await enviar(`Continue a tarefa agora, sem refazer o que já fez. ${LEMBRETE_ENTREGA}`, 'cutucada');
    }

    const t = await tela();
    if (!t.vivo) {
      if (sessao.relancamentos >= wd.relancamentos) { anexarJsonl(eventos, { tipo: 'erro', fase: 'processo', erro: 'TUI do agy encerrou' }); await alertar(runDir, 'caiu_teto', `a TUI encerrou (código ${t.codigo}) e já foi relançada ${sessao.relancamentos} vez(es)`); await fechar({ erro: 'processo_morreu' }); return { ok: false, erro: 'agy caiu e passou do teto de relancamentos', sessionId: sessao.sessionId }; }
      sessao.relancamentos++; salvarSessao();
      anexarJsonl(eventos, { tipo: 'relancado', motivo: `TUI encerrou (código ${t.codigo})`, n: sessao.relancamentos });
      await alertar(runDir, 'caiu', `TUI encerrou (código ${t.codigo}); relançada (${sessao.relancamentos})`);
      try { await abrirTui(true); } catch (e) { anexarJsonl(eventos, { tipo: 'erro', fase: 'retomar', erro: e.message }); await fechar({ erro: 'nao_retomou' }); return { ok: false, erro: `nao retomou sessao: ${e.message}`, sessionId: sessao.sessionId }; }
      await enviar(`Você foi interrompido por uma queda técnica. Continue a MESMA tarefa de onde parou, sem refazer o que já está pronto. ${LEMBRETE_ENTREGA}`, 'retomada');
      ultimaMudanca = Date.now();
      continue;
    }

    const texto = t.tela || '';
    const ultimo = passos[passos.length - 1];
    // Ocioso = a conversa diz que o agente terminou o turno e a tela não mostra trabalho em andamento.
    // Não depende só do "? for shortcuts": com a status line do agy, o rodapé muda.
    const rodape = texto.slice(-1500);
    const ocioso = ultimo?.type === 'PLANNER_RESPONSE' && ultimo?.status === 'DONE' && (PRONTO.test(rodape) || !/esc to (cancel|interrupt)|Generating|Running command|Working/i.test(rodape.slice(-500)));
    ociosoDesde = ocioso ? (ociosoDesde || Date.now()) : null;

    // Assumido: o hub só observa. Termina quando o resultado válido aparece com o agente parado.
    if (assumido) {
      let r = null;
      try { r = lerJson(resultadoArq, null); } catch { r = null; }
      const ok = validarObjeto(r, papel, { idsPlano: idsPlanoDoRun(runDir) }).ok;
      if (ok && ocioso) {
        const aceita = entregaDoRun({ runDir, papel, token: canalRegistrado ? token : null, texto: [...passos].reverse().find((s) => s.type === 'PLANNER_RESPONSE')?.content || '' });
        const via = aceita.ok ? aceita.via : 'arquivo';
        anexarJsonl(eventos, { tipo: 'entrega', via, motor: o.motor || 'agy', modo: 'tui' });
        anexarJsonl(eventos, { tipo: 'fim', status: r.status, assumido: true });
        await fechar({});
        return { ok: true, resultado: r, sessionId: sessao.sessionId, via };
      }
      ultimaMudanca = Date.now(); ociosoDesde = null; cotaDesde = null;
      continue;
    }

    if (PERGUNTA.test(texto.slice(-1500))) {
      // O agy perguntou algo fora das listas: aparece no card para o dono responder; só cutuca se travar.
      if (Date.now() - ultimaMudanca > 60000 && !sessao.perguntaAvisada) { sessao.perguntaAvisada = true; anexarJsonl(eventos, { tipo: 'cutucada', motivo: 'o agy está esperando uma resposta no terminal (permissão)' }); await alertar(runDir, 'pergunta', texto.slice(-1500).replace(/\x1b\[[0-9;?]*[a-zA-Z]/g, '').split('\n').map((l) => l.trim()).filter(Boolean).slice(-6).join(' | ')); }
      continue;
    }

    const ultimoPlanner = [...passos].reverse().find((s) => s.type === 'PLANNER_RESPONSE');
    const entrega = entregaDoRun({ runDir, papel, token: canalRegistrado ? token : null, texto: ultimoPlanner?.content || '' });
    let resultado = entrega.ok ? entrega.resultado : null;
    let valido = entrega.ok;
    // Sem arquivo (regra do projeto, sandbox), mas com o JSON no bloco da última resposta: o hub grava e segue.
    // Recusa: só as respostas do turno da cobrança e do turno antes dele (desde o penúltimo pedido).
    const respostas = () => { const ped = passos.map((s, i) => (s.type === 'USER_INPUT' ? i : -1)).filter((i) => i >= 0); return passos.slice(ped.length >= 2 ? ped[ped.length - 2] : 0).filter((s) => s.type === 'PLANNER_RESPONSE').map((s) => String(s.content || '')).join('\n'); };
    if (!valido && ocioso) {
      if (entrega.via === 'resposta') { gravarJson(resultadoArq, resultado); anexarJsonl(eventos, { tipo: 'resultado_pela_resposta', motivo: 'resultado.json ausente ou inválido' }); sessao.pelaResposta = true; }
    }
    if (valido && ocioso) {
      if (entrega.via === 'resposta') { gravarJson(resultadoArq, resultado); anexarJsonl(eventos, { tipo: 'resultado_pela_resposta', motivo: 'resultado.json ausente ou inválido' }); sessao.pelaResposta = true; }
      anexarJsonl(eventos, { tipo: 'entrega', via: entrega.via, motor: o.motor || 'agy', modo: 'tui' });
      anexarJsonl(eventos, { tipo: 'fim', status: resultado.status });
      if (resultado.status === 'bloqueado') await alertar(runDir, 'bloqueado', resultado.bloqueio || resultado.resumo || 'sem motivo');
      await fechar({});
      return { ok: true, resultado, sessionId: sessao.sessionId, via: entrega.via, ...(sessao.pelaResposta ? { pelaResposta: true } : {}) };
    }

    // Cota esgotada: cutucar só repete o erro. Encerra já, como falha de API, para o hub ir ao motor reserva
    // (ou o orquestrador saber quando volta). Só olha o fim da tela com o agente parado: texto antigo não conta.
    // O aviso pode vir no meio do turno (o último passo não é a resposta final): basta a tela parada com ele 5 s.
    const parado = !/esc to (cancel|interrupt)|Generating|Running command|Working/i.test(rodape.slice(-500));
    cotaDesde = parado && COTA.test(rodape.slice(-900)) ? (cotaDesde || Date.now()) : null;
    if (cotaDesde && Date.now() - cotaDesde > 5000) {
      const aviso = avisoDeCota(rodape) || 'cota esgotada';
      const reset = resetDaCota(rodape);
      anexarJsonl(eventos, { tipo: 'erro', fase: 'cota', erro: aviso, reset_ms: reset });
      await fechar({ erro: 'cota' });
      return { ok: false, erro: `api do modelo falhou: cota esgotada (${aviso})`, cota: { reset_ms: reset }, sessionId: sessao.sessionId };
    }

    if (ocioso && Date.now() - ociosoDesde > 8000) {
      const api404 = texto.slice(-1500).match(ERRO_API);
      if (api404) {
        if (tentativasApi >= 3) { anexarJsonl(eventos, { tipo: 'erro', fase: 'api', erro: api404[0] }); await alertar(runDir, 'api', api404[0]); await fechar({ erro: 'api' }); return { ok: false, erro: `api do modelo falhou ${tentativasApi + 1}x: ${api404[0]}`, sessionId: sessao.sessionId }; }
        const s = [10, 30, 60][tentativasApi++];
        anexarJsonl(eventos, { tipo: 'cutucada', motivo: `erro da api (${api404[1]} ${api404[2]}); nova tentativa em ${s}s` });
        await dormir(s * 1000);
        await enviar(`Houve um erro técnico do modelo. Continue a MESMA tarefa de onde parou. ${LEMBRETE_ENTREGA}`, 'retentativa após erro da api');
        ociosoDesde = null;
        continue;
      }
      const recusa = cobrou && recusaNoTexto(respostas());
      if (recusa) { anexarJsonl(eventos, { tipo: 'erro', fase: 'recusa', erro: recusa }); await alertar(runDir, 'bloqueado', `recusou gravar o resultado: ${recusa}`); await fechar({ erro: 'recusa' }); return { ok: false, erro: `bloqueado: recusou gravar o resultado e não entregou o bloco json (${recusa})`, fase: 'recusa', sessionId: sessao.sessionId }; }
      if (cobrou) { anexarJsonl(eventos, { tipo: 'erro', fase: 'resultado', erro: 'resultado.json ausente ou inválido' }); await alertar(runDir, 'sem_resultado', 'terminou sem resultado.json válido depois da cobrança'); await fechar({ erro: 'sem_resultado' }); return { ok: false, erro: 'agente terminou sem resultado valido', fase: 'sem_resultado', sessionId: sessao.sessionId }; }
      cobrou = true;
      anexarJsonl(eventos, { tipo: 'cutucada', motivo: 'resultado.json ausente ou inválido' });
      await enviar(cobrancaEntrega(entrega.motivo, resultadoArq), 'cobrança do resultado');
      ociosoDesde = null;
      continue;
    }

    if (Date.now() - ultimaMudanca > wd.sem_evento_min * 60000) {
      if (sessao.cutucadas >= wd.cutucadas) { await alertar(runDir, 'travado', `sem progresso há ${wd.sem_evento_min} min depois de ${sessao.cutucadas} cutucada(s)`); await fechar({ erro: 'travado' }); return { ok: false, erro: 'agente travado (passou do teto de cutucadas)', sessionId: sessao.sessionId }; }
      sessao.cutucadas++; salvarSessao();
      anexarJsonl(eventos, { tipo: 'cutucada', motivo: `sem progresso há ${wd.sem_evento_min} min` });
       await enviar(`Continue a tarefa agora, sem refazer o que já fez. ${LEMBRETE_ENTREGA}`, 'cutucada do watchdog');
      ultimaMudanca = Date.now();
    }
  }
}
