// Cota do orquestrador no Estúdio: detecção na tela de cada harness, leitura do reset e a máquina de estados da troca
// para o harness reserva e da volta ao principal. As funções puras (tela, reset, rollout do Codex) ficam no topo;
// a máquina recebe as dependências do Estúdio por injeção.
import { readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { ehLimite } from './perfis.mjs';
import { decidirCotaOrquestrador } from '../hub/lib/cota-orquestrador.mjs';
import { fimDoArquivo, ultimoTurnoCodex } from './orq-api-erro.mjs';
import { NOME_HARNESS, configOrq, emReservaVale, equipeComOrquestradorEfetivo } from './orq-config.mjs';

const semAnsi = (texto) => String(texto || '')
  .replace(/\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)/g, '')
  .replace(/\x1b\[[0-9;?<>=]*[ -/]*[@-~]/g, '');
const compacto = (texto) => semAnsi(texto).replace(/[’‘`]/g, "'").replace(/\s+/g, '').toLowerCase();

const CODEX_LIMITE = /you'?vehityourusagelimit|you'?vereachedyourusagelimit|you'?reoutofcredits|yourworkspaceisoutofcredits|youhityourspendcap/;
const MENU_LIMITE_CLAUDE = /whatdoyouwanttodo\?|stopandwaitforlimittoreset|switchtoadifferentmodel/;

/** O Codex desenha o erro com ■ logo antes da mensagem ("■ You've hit your usage limit..."). */
export function codexLimiteMarcado(tela) {
  return /■(?:you'?vehityourusagelimit|you'?vereachedyourusagelimit|you'?reoutofcredits|yourworkspaceisoutofcredits|youhityourspendcap)/.test(compacto(tela));
}

/** As mensagens de cota de cada harness, sem espaços (a TUI desenha espaço como movimento do cursor). */
export function cotaNaTela(tela, harness) {
  if (harness === 'claude') return ehLimite(semAnsi(tela));
  const c = compacto(tela);
  if (harness === 'agy') {
    return c.includes('quotareached')
      && (c.includes('resetsin') || c.includes('errorid') || c.includes('upgradeyoursubscription'));
  }
  if (harness === 'codex') {
    return CODEX_LIMITE.test(c);
  }
  return false;
}

/** A mensagem do Codex conta com o marcador ■ ou se o rollout não contradiz: sem rate_limits, com reached ou janela >= 90%; janela vencida não confirma. */
export function codexLimiteConfirma(rateLimits, agora = Date.now(), opcoes = {}) {
  const marcador = typeof opcoes === 'boolean' ? opcoes : !!opcoes?.marcador;
  if (marcador) return true;
  if (!rateLimits || typeof rateLimits !== 'object') return true;
  const a = typeof agora === 'number' ? agora : agora instanceof Date ? agora.getTime() : Date.parse(agora);
  const expirada = (w) => {
    if (w.resets_at == null) return false;
    const t = Number(w.resets_at) * 1000;
    return Number.isFinite(t) && Number.isFinite(a) && t <= a;
  };
  const janelas = [rateLimits.primary, rateLimits.secondary].filter((w) => w && typeof w === 'object');
  if (rateLimits.rate_limit_reached_type != null) return janelas.length === 0 || janelas.some((w) => !expirada(w));
  return janelas.some((w) => Number(w.used_percent) >= 90 && !expirada(w));
}

const MESES = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11 };
const fusoDaMaquina = () => {
  try { return Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch { return ''; }
};
const mesmoFuso = (a, b) => {
  if (!a || !b) return false;
  const norm = (z) => { try { return new Intl.DateTimeFormat('en', { timeZone: z }).resolvedOptions().timeZone.toLowerCase(); } catch { return null; } };
  const x = norm(a); const y = norm(b);
  return x && y ? x === y : a.toLowerCase() === b.toLowerCase();
};
function resetClaude(tela, agora) {
  const c = compacto(tela);
  const m = /resets(?:([a-z]{3})(\d{1,2}),?)?(\d{1,2})(?::(\d{2}))?(am|pm)(?:\(([^)]+)\))?/.exec(c);
  if (!m) return null;
  const mes = m[1] ? MESES[m[1]] : null;
  if (m[1] && mes === undefined) return null;
  if (m[6] && !mesmoFuso(m[6], fusoDaMaquina())) return null;
  const hora = Number(m[3]); const minuto = Number(m[4] || 0);
  if (!(hora >= 1 && hora <= 12) || !(minuto >= 0 && minuto <= 59)) return null;
  const h = (hora % 12) + (m[5] === 'pm' ? 12 : 0);
  const base = new Date(agora);
  let alvo;
  if (mes !== null) {
    const dia = Number(m[2]);
    const ano = base.getFullYear();
    alvo = new Date(ano, mes, dia, h, minuto, 0, 0);
    if (alvo.getMonth() !== mes || alvo.getDate() !== dia) return null;
    if (alvo.getTime() <= agora) alvo = new Date(ano + 1, mes, dia, h, minuto, 0, 0);
  } else {
    alvo = new Date(base.getFullYear(), base.getMonth(), base.getDate(), h, minuto, 0, 0);
    if (alvo.getTime() <= agora) alvo.setDate(alvo.getDate() + 1);
  }
  const ms = alvo.getTime() - agora;
  return Number.isFinite(ms) && ms > 0 ? ms : null;
}

/** Milissegundos até a cota voltar (reset do harness), ou null se o harness não disse. */
export function resetDoHarness({ harness, tela = '', rateLimits = null, agora = Date.now() } = {}) {
  const a = typeof agora === 'number' ? agora : agora instanceof Date ? agora.getTime() : Date.parse(agora);
  if (!Number.isFinite(a)) return null;
  if (harness === 'codex') {
    const rl = rateLimits && typeof rateLimits === 'object' ? rateLimits : null;
    if (!rl) return null;
    const todas = rl.rate_limit_reached_type != null;
    const janelas = [rl.primary, rl.secondary].filter((w) => w && typeof w === 'object');
    const futuros = janelas
      .filter((w) => todas || Number(w.used_percent) >= 90)
      .map((w) => Number(w.resets_at) * 1000)
      .filter((t) => Number.isFinite(t) && t > a);
    if (!futuros.length) return null;
    return Math.max(...futuros) - a;
  }
  if (harness === 'agy') {
    const c = compacto(tela);
    const m = /resets?in(?:(\d+)h)?(?:(\d+)m(?!s))?(?:(\d+)s)?/.exec(c);
    if (!m || !(m[1] || m[2] || m[3])) return null;
    return ((Number(m[1]) || 0) * 3600 + (Number(m[2]) || 0) * 60 + (Number(m[3]) || 0)) * 1000;
  }
  if (harness === 'claude') return resetClaude(tela, a);
  return null;
}

/** Último `rate_limits` não nulo das linhas do rollout do Codex, ou null. */
export function limitesDoCodex(textoJsonl) {
  const linhas = String(textoJsonl || '').split('\n');
  for (let i = linhas.length - 1; i >= 0; i--) {
    const l = linhas[i].trim();
    if (!l) continue;
    let e;
    try { e = JSON.parse(l); } catch { continue; }
    const rl = e?.payload?.rate_limits;
    if (rl != null) return rl;
  }
  return null;
}

const msDoInicio = (v) => {
  if (v == null || v === '') return NaN;
  if (typeof v === 'number') return v;
  const t = Date.parse(v);
  return Number.isFinite(t) ? t : NaN;
};

const dentroDaSessaoCodex = (t, inicio) => {
  const ini = msDoInicio(typeof inicio === 'function' ? inicio() : inicio);
  if (!Number.isFinite(ini) || ini <= 0) return true;
  // completed_at do Codex vem em segundos inteiros: tolera 1 s antes do início do terminal.
  return Number.isFinite(t) && t >= ini - 1000;
};

const janelaVencidaCodex = (rateLimits, agora) => {
  if (!rateLimits || typeof rateLimits !== 'object') return false;
  const a = typeof agora === 'number' ? agora : agora instanceof Date ? agora.getTime() : Date.parse(agora);
  if (!Number.isFinite(a)) return false;
  const janelas = [rateLimits.primary, rateLimits.secondary].filter((w) => w && typeof w === 'object' && w.resets_at != null);
  return janelas.length > 0 && janelas.every((w) => {
    const t = Number(w.resets_at) * 1000;
    return Number.isFinite(t) && t <= a;
  });
};

/** Último evento de turno do rollout, guardando se o payload tem a chave `error` (distingue o Codex antigo). */
function turnoCodexDetalhado(textoJsonl) {
  if (!textoJsonl) return null;
  let linha = null;
  for (const l of String(textoJsonl).split('\n')) {
    const s = l.trim();
    if (!s) continue;
    let e; try { e = JSON.parse(s); } catch { continue; }
    if (e?.type !== 'event_msg') continue;
    const tipo = e.payload?.type;
    if (tipo !== 'task_started' && tipo !== 'task_complete' && tipo !== 'turn_aborted') continue;
    linha = e;
  }
  if (!linha) return null;
  const te = ultimoTurnoCodex(JSON.stringify(linha));
  return te ? { ...te, temChaveErro: Object.hasOwn(linha.payload || {}, 'error') } : null;
}

/**
 * Pelo rollout do Codex: 'cota' quando o último turno é task_complete com error usage_limit_exceeded
 * desta sessão e com janela aberta; 'sem_cota' quando o rollout decide (outro erro, sem erro, turno
 * antigo ou abortado); null sem rollout ou Codex antigo sem o campo error (vale a regra da tela).
 */
export function cotaDoRolloutCodex(textoJsonl, { inicio = null, agora = Date.now(), rateLimits = null } = {}) {
  const te = turnoCodexDetalhado(textoJsonl);
  if (!te) return null;
  if (te.tipo === 'task_started' || te.tipo === 'turn_aborted') return null;
  if (!te.temChaveErro) {
    if (te.lastAgentMessage) return 'sem_cota';
    return null;
  }
  if (te.erro?.info !== 'usage_limit_exceeded') return 'sem_cota';
  if (!dentroDaSessaoCodex(te.t, inicio)) return 'sem_cota';
  if (janelaVencidaCodex(rateLimits, agora)) return 'sem_cota';
  return 'cota';
}

/** Rollout do Codex mais recente (ou o da sessão pedida) em `<CODEX_HOME>/sessions/AAAA/MM/DD/rollout-...jsonl`. */
export function rolloutDoCodex(codexHome, sessionId = null) {
  if (!codexHome) return null;
  const achados = [];
  const andar = (dir, nivel) => {
    let nomes = [];
    try { nomes = readdirSync(dir); } catch { return; }
    for (const nome of nomes) {
      const arq = join(dir, nome);
      let st;
      try { st = statSync(arq); } catch { continue; }
      if (st.isDirectory()) { if (nivel < 6) andar(arq, nivel + 1); continue; }
      if (!nome.startsWith('rollout-') || !nome.endsWith('.jsonl')) continue;
      achados.push({ arq, nome, mtime: st.mtimeMs });
    }
  };
  andar(join(codexHome, 'sessions'), 0);
  if (!achados.length) return null;
  if (sessionId) {
    const daSessao = achados.filter((x) => x.nome.includes(sessionId));
    if (daSessao.length) return daSessao.sort((a, b) => b.mtime - a.mtime)[0].arq;
  }
  return achados.sort((a, b) => b.mtime - a.mtime)[0].arq;
}

/** Rate limits do fim do rollout do Codex (só o fim do arquivo), ou null. */
export function rateLimitsDoRollout({ codexHome, sessionId = null } = {}) {
  const arq = rolloutDoCodex(codexHome, sessionId);
  if (!arq) return null;
  try { return limitesDoCodex(fimDoArquivo(arq)); } catch { return null; }
}

const JANELA_PERFIL_MS = 30 * 60000;
const PRAZO_PADRAO_MS = 60 * 60000; // mesmo padrão do decidir quando o harness não diz a hora de volta
const prazoPendente = (p) => (p.voltaEm != null ? p.voltaEm : p.detectadoEm + PRAZO_PADRAO_MS);
const motivoErro = (e) => String(e?.message || e || '').replace(/\s+/g, ' ').trim().slice(0, 200);

/**
 * Máquina de estados da troca do orquestrador por cota, com tudo do Estúdio injetado:
 * detecção (REQ-3), ordem perfil → harness → esperar (REQ-4/6), troca para a reserva (REQ-5), travas (REQ-7),
 * volta ao principal (REQ-10), reserva sem cota (REQ-11), registro inválido/legado (REQ-9) e eventos (REQ-13).
 */
export function criarTrocaCota({
  relogio = Date.now,
  tela = () => '',
  textoDesde = (marca, n) => tela(n),
  marcaTurno = () => null,
  bufferLength = () => 0,
  lerVisto = () => 0,
  marcarVisto = () => {},
  lerReg = () => ({}),
  gravarReg = () => {},
  anotarSessao = () => {},
  lerTeam = () => ({}),
  harnessAtual = () => null,
  vivo = () => false,
  ocupado = () => false,
  digitando = () => false,
  pergunta = () => false,
  estagioVivo = () => false,
  lerEnvioManual = () => false,
  marcarEnvioManual = () => {},
  marcarTrocando = () => {},
  escrever = () => {},
  parar = async () => {},
  iniciar = () => {},
  enviar = async () => {},
  comEstado = (texto) => texto,
  avisar = () => {},
  alertarDono = async () => {},
  alertarReserva = async () => {},
  registrarEspera = async () => {},
  decidir = decidirCotaOrquestrador,
  lerRateLimitsCodex = () => null,
  lerRolloutCodex = () => null,
  inicio = () => null,
  evento = () => {},
  validarPerfil = () => null,
  perfilRotulo = (id) => id,
} = {}) {
  let limiteDesde = 0;
  let pendente = null;
  let emCurso = false;
  const cotasPorTurno = new Set();
  let rolloutCache = null;
  let rolloutLido = false;
  const lerRollout = () => {
    if (!rolloutLido) {
      rolloutLido = true;
      try { rolloutCache = typeof lerRolloutCodex === 'function' ? lerRolloutCodex() : lerRolloutCodex; } catch { rolloutCache = null; }
    }
    return rolloutCache;
  };
  const turnoRolloutAtual = () => turnoCodexDetalhado(lerRollout());
  // No Codex, turno terminado (task_complete ou turn_aborted) não está trabalhando, qualquer que seja o texto no fluxo.
  const estaOcupado = (harness = null) => {
    const h = harness || harnessAtual() || 'claude';
    if (h === 'codex') {
      const te = turnoRolloutAtual();
      if (te && (te.tipo === 'task_complete' || te.tipo === 'turn_aborted')) return false;
    }
    return !!ocupado();
  };

  // O menu de limite do Claude casa como pergunta; com a mensagem de cota na mesma parte da tela, não trava a troca.
  // Com a cota pendente e nenhum Enter depois da detecção, o menu também não trava (a linha de estado pode empurrar a cota para fora da janela).
  const perguntaTrava = (harness, parte) => {
    if (!pergunta()) return false;
    if (harness === 'claude') {
      if (parte != null && cotaNaTela(parte, harness)) return false;
      if (pendente && pendente.harness === 'claude' && pendente.turno === marcaTurno()
        && (pendente.pergunta || (parte != null && MENU_LIMITE_CLAUDE.test(compacto(parte))))) return false;
    }
    return true;
  };
  const travado = (harness = null, parte = null) => !!estaOcupado(harness) || !!estagioVivo() || !!digitando() || perguntaTrava(harness, parte) || !!lerEnvioManual();
  const ligarTroca = () => { marcarEnvioManual(true); marcarTrocando(true); };
  const soltarTroca = () => { marcarTrocando(false); marcarEnvioManual(false); };
  const parteDoTurno = () => {
    const turno = marcaTurno();
    return turno == null ? '' : textoDesde(turno, 1200);
  };
  const eventoComProtecao = (obj) => { if (!obj) return; try { evento(obj); } catch { /* registro: melhor esforço */ } };

  async function trocarPerfil(reg, agora, parte) {
    if (travado('claude', parte)) return 'bloqueado';
    ligarTroca();
    try {
      if (reg.reservaEm && agora - Date.parse(reg.reservaEm) < JANELA_PERFIL_MS) { pendente = null; return 'cooldown'; }
      const erro = validarPerfil(reg.reserva);
      if (erro) {
        avisar(`a cota do Claude acabou, mas a reserva ${reg.reserva} não abre: ${erro}`, 'erro');
        gravarReg({ reservaEm: new Date(agora).toISOString() });
        pendente = null;
        return 'perfil_invalido';
      }
      gravarReg({ perfil: reg.reserva, reservaEm: new Date(agora).toISOString() });
      const rotulo = perfilRotulo(reg.reserva);
      avisar(`a cota do Claude acabou; o orquestrador foi reiniciado com ${rotulo}, na mesma conversa`);
      pendente = null;
      try {
        await parar();
        if (lerReg()?.paradoPeloDono) return 'parado';
        iniciar();
        await enviar(comEstado(`[agy-sdlc] A cota do Claude acabou e o Estúdio reiniciou você com o perfil ${rotulo}, na mesma conversa. Continue de onde parou, sem perguntar.`), true);
      } catch (e) {
        if (lerReg()?.paradoPeloDono) return 'parado';
        const erroEnvio = motivoErro(e);
        avisar(`o ${NOME_HARNESS.claude} não ficou pronto com o perfil ${rotulo}: ${erroEnvio}`, 'erro');
        return 'perfil_falha';
      }
      return 'perfil';
    } finally { soltarTroca(); }
  }

  async function agir(harness, reg, team, agora, parte) {
    if (!pendente) return 'sem_cota';
    if (harness === 'claude' && !reg.perfil && reg.reserva) return trocarPerfil(reg, agora, parte);
    const resetMs = Math.max(0, prazoPendente(pendente) - agora);
    const decisao = decidir({ team, harness, resetMs, agora });
    if (decisao.acao === 'esperar') {
      pendente = null;
      if (harness === 'claude' && pergunta() && cotaNaTela(parte || '', 'claude')) {
        try { escrever('\x1b'); } catch { /* terminal fechado */ }
      }
      try { await registrarEspera(decisao); } catch { /* registro: melhor esforço */ }
      return 'esperar';
    }
    if (travado(harness, parte)) return 'bloqueado';
    ligarTroca();
    let resultado = 'reserva';
    let eventoFalha = null;
    try {
      const principal = decisao.harness;
      const reserva = decisao.reserva;
      try { anotarSessao(); } catch { /* registro: melhor esforço */ }
      const atual = lerReg() || {};
      const sessaoPrincipal = (atual.harness || 'claude') === principal ? (atual.sessionId || null) : null;
      const emReserva = {
        motor: reserva.harness,
        modelo: reserva.modelo || null,
        principal,
        desde: new Date(agora).toISOString(),
        voltaEm: decisao.voltaEm,
        sessaoPrincipal,
        perfilPrincipal: atual.perfil || null,
      };
      gravarReg({ emReserva, perfil: null });
      eventoComProtecao({ tipo: 'orquestrador_reserva', de: principal, para: reserva.harness, motivo: 'cota', voltaEm: decisao.voltaEm });
      pendente = null;
      try { await alertarReserva(decisao); } catch { /* registro: melhor esforço */ }
      const nomeP = NOME_HARNESS[principal] || principal;
      const nomeR = NOME_HARNESS[reserva.harness] || reserva.harness;
      let erroEnvio = null;
      let parado = false;
      try {
        await parar();
        if (lerReg()?.paradoPeloDono) parado = true;
        else {
          iniciar();
          await enviar(comEstado(`[agy-sdlc · reserva] A cota do ${nomeP} (orquestrador) acabou: esta é uma conversa nova na reserva ${nomeR}. O estado do projeto está no resumo acima e no \`HUB status\`: continue de onde parou, sem perguntar; sem demanda em andamento, só confirme que está pronto.`), true);
        }
      } catch (e) {
        if (lerReg()?.paradoPeloDono) parado = true;
        else {
          erroEnvio = motivoErro(e);
          avisar(`a reserva ${nomeR} não ficou pronta depois da cota do ${nomeP}: ${erroEnvio}`, 'erro');
          try { await alertarDono({ tipo: 'cota_orquestrador', texto: `A cota do ${nomeP} acabou, mas a reserva ${nomeR} não ficou pronta: ${erroEnvio}` }); } catch { /* melhor esforço */ }
        }
      }
      if (parado) resultado = 'parado';
      else if (erroEnvio) {
        resultado = 'reserva_falha';
        eventoFalha = { tipo: 'orquestrador_troca_falhou', de: principal, para: reserva.harness, erro: erroEnvio };
      } else resultado = 'reserva';
    } finally { soltarTroca(); }
    eventoComProtecao(eventoFalha);
    return resultado;
  }

  async function voltarPrincipal(reg, agora) {
    const em = reg.emReserva;
    const aberto = !!vivo();
    if (aberto && travado()) return 'bloqueado_volta';
    ligarTroca();
    let resultado = 'volta';
    let eventoFalha = null;
    try {
      pendente = null;
      limiteDesde = 0;
      const principal = em.principal;
      const reserva = em.motor;
      gravarReg({ emReserva: null, harness: principal, sessionId: em.sessaoPrincipal || null, perfil: em.perfilPrincipal ?? null });
      eventoComProtecao({ tipo: 'orquestrador_principal', de: reserva, para: principal, motivo: 'cota_voltou', voltaEm: em.voltaEm });
      if (!aberto) {
        resultado = 'volta_registro';
      } else {
        const nomeP = NOME_HARNESS[principal] || principal;
        const nomeR = NOME_HARNESS[reserva] || reserva;
        let erroEnvio = null;
        let parado = false;
        try {
          await parar();
          if (lerReg()?.paradoPeloDono) parado = true;
          else {
            iniciar();
            await enviar(comEstado(`[agy-sdlc · volta] A cota do ${nomeP} voltou: o orquestrador retoma o ${nomeP} como principal depois do trabalho feito pela reserva ${nomeR}. O estado do projeto está no resumo acima e no \`HUB status\`: continue de onde parou, sem perguntar; sem demanda em andamento, só confirme que está pronto.`), true);
          }
        } catch (e) {
          if (lerReg()?.paradoPeloDono) parado = true;
          else {
            erroEnvio = motivoErro(e);
            avisar(`o ${nomeP} não ficou pronto na volta ao principal: ${erroEnvio}`, 'erro');
            try { await alertarDono({ tipo: 'cota_orquestrador', texto: `A cota do ${nomeP} voltou, mas o ${nomeP} não ficou pronto: ${erroEnvio}` }); } catch { /* melhor esforço */ }
          }
        }
        if (parado) resultado = 'parado';
        else if (erroEnvio) {
          resultado = 'volta_falha';
          eventoFalha = { tipo: 'orquestrador_troca_falhou', de: reserva, para: principal, erro: erroEnvio };
        } else resultado = 'volta';
      }
    } finally { soltarTroca(); }
    eventoComProtecao(eventoFalha);
    return resultado;
  }

  async function executar() {
    rolloutLido = false;
    const agora = relogio();
    const bruto = lerReg() || {};
    const team = lerTeam() || {};
    if (team?.estudio?.orquestrador_cmd) return 'legado';
    if (bruto.emReserva) {
      if (!emReservaVale(team, bruto)) {
        gravarReg({ emReserva: null });
        pendente = null;
        limiteDesde = 0;
        return 'reserva_invalida';
      }
      const volta = Date.parse(bruto.emReserva.voltaEm);
      if (Number.isFinite(volta) && agora >= volta) return voltarPrincipal(bruto, agora);
    }
    if (!vivo()) return 'fechado';
    const harness = harnessAtual() || 'claude';
    const reg = lerReg() || {};
    const efetivo = equipeComOrquestradorEfetivo(team, reg);
    if (configOrq(efetivo).motor !== harness) { pendente = null; limiteDesde = 0; return 'harness_divergente'; }
    if (pendente) {
      if (pendente.harness !== harness) pendente = null;
      else {
        if (agora >= prazoPendente(pendente)) { pendente = null; limiteDesde = 0; return 'pendente_vencido'; }
        if (estaOcupado(harness)) { pendente = null; limiteDesde = 0; return 'ocupado'; }
        return agir(harness, reg, team, agora, parteDoTurno());
      }
    }
    const tam = bufferLength();
    if (tam <= lerVisto()) { limiteDesde = 0; return 'sem_saida'; }
    const turno = marcaTurno();
    if (turno == null) { limiteDesde = 0; return 'sem_turno'; }
    const marca = Math.max(lerVisto(), turno);
    if (tam <= marca) { limiteDesde = 0; return 'sem_saida'; }
    const screen = textoDesde(marca, 1200);
    const rateLimits = harness === 'codex' ? lerRateLimitsCodex() : null;
    let turnoRollout = null;
    let cotaTurno = null;
    let cotaRollout = null;
    if (harness === 'codex') {
      turnoRollout = turnoRolloutAtual();
      cotaRollout = cotaDoRolloutCodex(lerRollout(), { inicio: typeof inicio === 'function' ? inicio() : inicio, agora, rateLimits });
      if (cotaRollout === 'sem_cota') { limiteDesde = 0; return 'sem_cota'; }
    }
    const porRollout = cotaRollout === 'cota';
    if (porRollout) {
      cotaTurno = turnoRollout?.turnId ?? (Number.isFinite(turnoRollout?.t) ? `t:${turnoRollout.t}` : null);
      if (cotaTurno != null && cotasPorTurno.has(cotaTurno)) { limiteDesde = 0; return 'sem_cota'; }
    } else {
      if (!cotaNaTela(screen, harness)) { limiteDesde = 0; return 'sem_cota'; }
      const marcador = harness === 'codex' && codexLimiteMarcado(screen);
      if (harness === 'codex' && !codexLimiteConfirma(rateLimits, agora, { marcador })) { limiteDesde = 0; return 'codex_sem_limite'; }
    }
    if (estaOcupado(harness)) { limiteDesde = 0; return 'ocupado'; }
    if (!limiteDesde) { limiteDesde = agora; return 'primeira'; }
    limiteDesde = 0;
    marcarVisto(tam);
    if (cotaTurno != null) cotasPorTurno.add(cotaTurno);
    const resetMs = resetDoHarness({ harness, tela: screen, rateLimits, agora });
    pendente = { harness, detectadoEm: agora, voltaEm: resetMs != null && resetMs > 0 ? agora + resetMs : null, turno, pergunta: pergunta() };
    return agir(harness, lerReg() || {}, team, agora, screen);
  }

  return {
    reiniciar() { limiteDesde = 0; pendente = null; cotasPorTurno.clear(); },
    async tocar() {
      if (emCurso) return 'em_curso';
      emCurso = true;
      try { return await executar(); } finally { emCurso = false; }
    },
  };
}
