// Troca automática do orquestrador para o harness reserva quando a cota acaba e volta ao principal.
import './home-temp.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { configOrq, emReservaVale, equipeComOrquestradorEfetivo, rotulosDoOrq } from '../plugin/estudio/orq-config.mjs';
import { orquestradorDoTeam } from '../plugin/hub/lib/capacidades.mjs';
import { codexLimiteConfirma, codexLimiteMarcado, cotaDoRolloutCodex, cotaNaTela, criarTrocaCota, limitesDoCodex, rateLimitsDoRollout, resetDoHarness } from '../plugin/estudio/orq-cota.mjs';
import { decidirCotaOrquestrador } from '../plugin/hub/lib/cota-orquestrador.mjs';
import { grafoVazio } from '../plugin/estudio/modelo.mjs';
import { criarOrqEstado } from '../plugin/estudio/orq-estado.mjs';

test('A1: configOrq e orquestradorDoTeam leem igual o motor, inclusive o harness antigo', () => {
  const teams = [
    {},
    { orquestrador: { motor: 'claude' } },
    { orquestrador: { motor: 'codex' } },
    { orquestrador: { motor: 'agy' } },
    { orquestrador: { harness: 'codex' } },
    { orquestrador: { harness: 'agy' } },
    { orquestrador: { motor: 'codex', harness: 'agy' } },
    { orquestrador: { motor: '  codex  ' } },
    { orquestrador: { harness: ' codex ' } },
    { estudio: { modelo_claude: 'opus', esforco_orq: 'high' } },
  ];
  for (const team of teams) {
    assert.equal(configOrq(team).motor, orquestradorDoTeam(team).harness, JSON.stringify(team));
  }
});

const T0 = Date.parse('2026-12-16T12:00:00.000Z');

test('REQ-1: cotaNaTela reconhece só as mensagens de cota de cada harness, com ou sem espaços', () => {
  const claude = "You've hit your limit · resets 3pm (America/Sao_Paulo)";
  assert.equal(cotaNaTela(claude, 'claude'), true);
  assert.equal(cotaNaTela(claude.replace(/\s+/g, ''), 'claude'), true);
  assert.equal(cotaNaTela('Implementei o limite de 5 tentativas no rate limiter.', 'claude'), false);

  const codex = [
    "You've hit your usage limit.",
    "You've hit your usage limit. Upgrade to Pro (https://chatgpt.com/pro)",
    "You've reached your usage limit",
    "You're out of credits",
    "Your workspace is out of credits",
    "You hit your spend cap",
  ];
  for (const tela of codex) {
    assert.equal(cotaNaTela(tela, 'codex'), true, tela);
    assert.equal(cotaNaTela(tela.replace(/\s+/g, ''), 'codex'), true, `sem espaços: ${tela}`);
  }
  assert.equal(cotaNaTela('A resposta fala de usage limit e de créditos.', 'codex'), false);
  assert.equal(cotaNaTela('O limite do rate limiter é 5.', 'codex'), false);

  const agy = '⚠ Individual quota reached. Please upgrade your subscription to increase your limits. Resets in 1h17m43s.\nError ID: fim-de-teste';
  assert.equal(cotaNaTela(agy, 'agy'), true);
  assert.equal(cotaNaTela(agy.replace(/\s+/g, ''), 'agy'), true);
  assert.equal(cotaNaTela('Individual quota reached.', 'agy'), false, 'sem Resets in, Error ID nem upgrade');
  assert.equal(cotaNaTela('Resets in 1h17m43s', 'agy'), false);
  assert.equal(cotaNaTela('Error ID: 123', 'agy'), false);
  assert.equal(cotaNaTela('O texto comum cita cota e limite.', 'agy'), false);
  assert.equal(cotaNaTela(claude, 'codex'), false);
  assert.equal(cotaNaTela(claude, 'agy'), false);
  assert.equal(cotaNaTela(codex[0], 'claude'), false);
  assert.equal(cotaNaTela(codex[0], null), false);
});

const segundosEm = (ms) => Math.floor(ms / 1000);

test('REQ-1: resetDoHarness lê as janelas do Codex, o Resets in do agy e a hora do Claude no fuso da máquina', () => {
  const rl = {
    primary: { used_percent: 95, resets_at: segundosEm(T0 + 3600000) },
    secondary: { used_percent: 91, resets_at: segundosEm(T0 + 7200000) },
    rate_limit_reached_type: null,
  };
  assert.equal(resetDoHarness({ harness: 'codex', rateLimits: rl, agora: T0 }), 7200000);
  assert.equal(resetDoHarness({
    harness: 'codex', agora: T0,
    rateLimits: { primary: { used_percent: 89, resets_at: segundosEm(T0 + 3600000) }, secondary: null, rate_limit_reached_type: null },
  }), null, 'janela abaixo de 90 não vale');
  assert.equal(resetDoHarness({
    harness: 'codex', agora: T0,
    rateLimits: { primary: { used_percent: 10, resets_at: segundosEm(T0 + 3600000) }, secondary: { used_percent: 20, resets_at: segundosEm(T0 + 7200000) }, rate_limit_reached_type: 'primary' },
  }), 7200000, 'com rate_limit_reached_type valem todas as janelas');
  assert.equal(resetDoHarness({
    harness: 'codex', agora: T0,
    rateLimits: { primary: { used_percent: 99, resets_at: segundosEm(T0 - 1000) }, secondary: null, rate_limit_reached_type: null },
  }), null, 'reset no passado não vale');
  assert.equal(resetDoHarness({ harness: 'codex', rateLimits: null, agora: T0 }), null);
  assert.equal(codexLimiteConfirma(null, T0), true);
  assert.equal(codexLimiteConfirma(rl, T0), true);
  assert.equal(codexLimiteConfirma({ primary: { used_percent: 50 }, secondary: null, rate_limit_reached_type: null }, T0), false);
  assert.equal(codexLimiteConfirma({ primary: { used_percent: 50 }, secondary: null, rate_limit_reached_type: 'primary' }, T0), true);

  assert.equal(resetDoHarness({ harness: 'agy', tela: 'Resets in 1h17m43s', agora: T0 }), (3600 + 17 * 60 + 43) * 1000);
  assert.equal(resetDoHarness({ harness: 'agy', tela: '⚠ quota reached. Resetsin45m', agora: T0 }), 45 * 60000);
  assert.equal(resetDoHarness({ harness: 'agy', tela: 'sem hora de volta', agora: T0 }), null);

  const local = (dia, hora, min = 0) => new Date(2026, 11, dia, hora, min, 0, 0).getTime();
  const meioDia = local(16, 12);
  assert.equal(resetDoHarness({ harness: 'claude', tela: "You've hit your limit · resets 3pm", agora: meioDia }), 3 * 3600000);
  assert.equal(resetDoHarness({ harness: 'claude', tela: "You'vehityourlimit·resets3:30pm", agora: meioDia }), 3.5 * 3600000);
  assert.equal(resetDoHarness({ harness: 'claude', tela: "You've hit your limit · resets 3pm", agora: local(16, 16) }), 23 * 3600000, 'próxima ocorrência é amanhã');
  assert.equal(resetDoHarness({ harness: 'claude', tela: "You've hit your limit · resets Dec 20, 3pm", agora: meioDia }), local(20, 15) - meioDia);
  assert.equal(resetDoHarness({ harness: 'claude', tela: "You've hit your limit · resets Dec 20, 3pm", agora: local(20, 16) }), new Date(2027, 11, 20, 15, 0, 0, 0).getTime() - local(20, 16), 'data passada vai para o ano seguinte');
  const fuso = Intl.DateTimeFormat().resolvedOptions().timeZone;
  assert.equal(resetDoHarness({ harness: 'claude', tela: `You've hit your limit · resets 3pm (${fuso})`, agora: meioDia }), 3 * 3600000);
  const outro = fuso === 'Asia/Tokyo' ? 'America/Sao_Paulo' : 'Asia/Tokyo';
  assert.equal(resetDoHarness({ harness: 'claude', tela: `You've hit your limit · resets 3pm (${outro})`, agora: meioDia }), null, 'outro fuso');
  assert.equal(resetDoHarness({ harness: 'claude', tela: "You've hit your limit", agora: meioDia }), null, 'sem hora');
  assert.equal(resetDoHarness({ harness: 'claude', tela: "resets qualquer coisa", agora: meioDia }), null);
});

test('D3: codexLimiteConfirma ignora janela com resets_at no passado, mesmo com rate_limit_reached_type', () => {
  const passado = segundosEm(T0 - 1000);
  const futuro = segundosEm(T0 + 3600000);
  assert.equal(codexLimiteConfirma({ primary: { used_percent: 95, resets_at: passado }, secondary: null, rate_limit_reached_type: null }, T0), false);
  assert.equal(codexLimiteConfirma({ primary: { used_percent: 95, resets_at: passado }, secondary: null, rate_limit_reached_type: 'primary' }, T0), false);
  assert.equal(codexLimiteConfirma({ primary: { used_percent: 95, resets_at: futuro }, secondary: null, rate_limit_reached_type: null }, T0), true);
  assert.equal(codexLimiteConfirma({ primary: { used_percent: 50, resets_at: futuro }, secondary: null, rate_limit_reached_type: 'primary' }, T0), true);
  assert.equal(codexLimiteConfirma({ primary: { used_percent: 50, resets_at: passado }, secondary: { used_percent: 20, resets_at: futuro }, rate_limit_reached_type: 'primary' }, T0), true);
});

test('E2: a mensagem do Codex com ■ conta sempre, mesmo com rate_limits antigo abaixo de 90%; sem marcador segue o rollout', () => {
  const rl = { primary: { used_percent: 82, resets_at: segundosEm(T0 + 3600000) }, secondary: null, rate_limit_reached_type: null };
  const tela = "■ You've hit your usage limit. Upgrade to Pro (https://chatgpt.com/pro)";
  assert.equal(codexLimiteMarcado(tela), true);
  assert.equal(codexLimiteMarcado("■You've hit your usage limit."), true);
  assert.equal(codexLimiteMarcado("You've hit your usage limit."), false);
  assert.equal(codexLimiteConfirma(rl, T0, { marcador: true }), true);
  assert.equal(codexLimiteConfirma(rl, T0, { marcador: false }), false);
  const vencido = { primary: { used_percent: 95, resets_at: segundosEm(T0 - 1000) }, secondary: null, rate_limit_reached_type: null };
  assert.equal(codexLimiteConfirma(vencido, T0, { marcador: false }), false, 'janelas vencidas não confirmam sem marcador');
  assert.equal(codexLimiteConfirma(vencido, T0, { marcador: true }), true, 'o marcador conta sempre');
});

test('E2: o marcador ■ vale com ANSI e espaços; o D3 sem marcador continua barrando', () => {
  assert.equal(codexLimiteMarcado('\x1b[31m■\x1b[0m  You\'ve hit your usage limit.'), true);
  assert.equal(codexLimiteMarcado('■ You\'re out of credits'), true);
  assert.equal(codexLimiteMarcado('texto ■ antes de outra frase You\'ve hit your usage limit'), false, '■ precisa vir logo antes');
  assert.equal(codexLimiteConfirma(null, T0, { marcador: false }), true);
});

const linhaTurnoCodex = (tipo, extra = {}) => JSON.stringify({
  timestamp: new Date(extra.tempo ?? T0).toISOString(),
  type: 'event_msg',
  payload: { type: tipo, ...extra },
});
const linhaTaskComplete = ({ turno = 't1', t = T0, erro = undefined, incErro = false, ultima = null } = {}) => linhaTurnoCodex('task_complete', {
  turn_id: turno,
  last_agent_message: ultima,
  ...(incErro ? { error: erro } : {}),
  completed_at: segundosEm(t),
});
const CUPOM_CODEX = { message: "You’ve hit your usage limit. try again at 3:23 PM.", codex_error_info: 'usage_limit_exceeded' };

test('REQ-2/3: cotaDoRolloutCodex decide pelo task_complete com error; sem rollout ou sem o campo error cai na tela', () => {
  const inicio = new Date(T0).toISOString();
  const comErro = (erro, extra = {}) => linhaTaskComplete({ erro, incErro: true, ...extra });
  assert.equal(cotaDoRolloutCodex('', { inicio }), null, 'sem rollout');
  assert.equal(cotaDoRolloutCodex(null, { inicio }), null);
  assert.equal(cotaDoRolloutCodex('lixo\n{quebrado', { inicio }), null, 'sem evento de turno');
  assert.equal(cotaDoRolloutCodex(comErro(CUPOM_CODEX), { inicio, agora: T0 }), 'cota');
  assert.equal(cotaDoRolloutCodex(comErro({ message: 'limite', codex_error_info: { usage_limit_exceeded: {} } }), { inicio, agora: T0 }), 'cota');
  assert.equal(cotaDoRolloutCodex(comErro({ message: 'falha', codex_error_info: 'server_overloaded' }), { inicio, agora: T0 }), 'sem_cota', 'outro erro');
  assert.equal(cotaDoRolloutCodex(linhaTaskComplete({ incErro: true, erro: null, ultima: 'ok' }), { inicio, agora: T0 }), 'sem_cota', 'error nulo, com agente');
  assert.equal(cotaDoRolloutCodex(linhaTaskComplete({ incErro: true, erro: null }), { inicio, agora: T0 }), 'sem_cota', 'error nulo');
  assert.equal(cotaDoRolloutCodex(linhaTaskComplete({ ultima: 'pronto' }), { inicio, agora: T0 }), 'sem_cota', 'sem erro e com resposta');
  assert.equal(cotaDoRolloutCodex(linhaTaskComplete(), { inicio, agora: T0 }), null, 'Codex antigo sem o campo error: regra da tela');
  assert.equal(cotaDoRolloutCodex(linhaTurnoCodex('task_started', { turn_id: 't1' }), { inicio, agora: T0 }), null);
  assert.equal(cotaDoRolloutCodex(linhaTurnoCodex('turn_aborted', { turn_id: 't1' }), { inicio, agora: T0 }), null, 'turn_aborted sem campo error cai na tela');
  // Só o último evento de turno conta.
  const comStarted = [comErro(CUPOM_CODEX), linhaTurnoCodex('task_started', { turn_id: 't2', tempo: T0 + 1000 })].join('\n');
  assert.equal(cotaDoRolloutCodex(comStarted, { inicio, agora: T0 + 1000 }), null);
  // Só turno desta sessão (tolerância de 1 s pelo completed_at em segundos inteiros).
  assert.equal(cotaDoRolloutCodex(comErro(CUPOM_CODEX, { t: T0 - 60000 }), { inicio, agora: T0 }), 'sem_cota');
  assert.equal(cotaDoRolloutCodex(comErro(CUPOM_CODEX, { t: T0 - 2000 }), { inicio, agora: T0 }), 'sem_cota');
  assert.equal(cotaDoRolloutCodex(comErro(CUPOM_CODEX, { t: T0 - 1000 }), { inicio, agora: T0 }), 'cota');
  // Janela vencida não conta.
  const vencida = { primary: { used_percent: 100, resets_at: segundosEm(T0 - 1000) }, secondary: null, rate_limit_reached_type: null };
  const aberta = { primary: { used_percent: 100, resets_at: segundosEm(T0 + 3600000) }, secondary: null, rate_limit_reached_type: null };
  assert.equal(cotaDoRolloutCodex(comErro(CUPOM_CODEX), { inicio, agora: T0, rateLimits: vencida }), 'sem_cota');
  assert.equal(cotaDoRolloutCodex(comErro(CUPOM_CODEX), { inicio, agora: T0, rateLimits: aberta }), 'cota');
  assert.equal(cotaDoRolloutCodex(comErro(CUPOM_CODEX), { inicio, agora: T0, rateLimits: { primary: { used_percent: 12, resets_at: segundosEm(T0 + 60000) }, secondary: null, rate_limit_reached_type: null } }), 'cota', 'não depende de used_percent');
});

test('REQ-1: limitesDoCodex devolve o último rate_limits não nulo do fim do rollout', () => {
  const a = { primary: { used_percent: 82, resets_at: 1798132435 }, secondary: null, rate_limit_reached_type: null };
  const b = { primary: { used_percent: 94, resets_at: 1798139999 }, secondary: null, rate_limit_reached_type: null };
  const linhas = [
    JSON.stringify({ type: 'event_msg', payload: { type: 'token_count', rate_limits: a } }),
    JSON.stringify({ type: 'event_msg', payload: { type: 'token_count', rate_limits: b } }),
    JSON.stringify({ type: 'event_msg', payload: { type: 'token_count', rate_limits: null } }),
    'linha cortada {',
    JSON.stringify({ type: 'outro', payload: {} }),
  ];
  assert.deepEqual(limitesDoCodex(linhas.join('\n')), b);
  assert.deepEqual(limitesDoCodex(linhas.filter((l) => !l.includes('1798139999')).join('\n')), a, 'último não nulo');
  assert.equal(limitesDoCodex([JSON.stringify({ type: 'event_msg', payload: { type: 'token_count', rate_limits: null } })].join('\n')), null);
  assert.equal(limitesDoCodex(''), null);
  assert.equal(limitesDoCodex('{quebrado'), null);
});

const emReservaBase = {
  motor: 'claude', modelo: 'sonnet', principal: 'codex',
  desde: '2026-12-16T12:00:00.000Z', voltaEm: '2026-12-16T13:00:00.000Z', sessaoPrincipal: '11111111-2222-3333-4444-555555555555',
};

test('REQ-8: equipeComOrquestradorEfetivo troca o orquestrador pela reserva sem alterar o team original', () => {
  const team = { orquestrador: { motor: 'codex', modelo: 'gpt-6-luna', esforco: 'high', reserva: { motor: 'claude', modelo: 'sonnet' } }, modelos: { codex: { padrao: 'gpt-6-luna' } } };
  const antes = JSON.stringify(team);
  const reg = { emReserva: emReservaBase, harness: 'claude', sessionId: '22222222-2222-3333-4444-555555555555' };
  assert.equal(emReservaVale(team, reg), true);
  const efetivo = equipeComOrquestradorEfetivo(team, reg);
  assert.notEqual(efetivo, team);
  assert.equal(JSON.stringify(team), antes, 'team.json original intacto');
  assert.equal(configOrq(efetivo).motor, 'claude');
  assert.equal(configOrq(efetivo).modelo, 'sonnet');
  assert.deepEqual(rotulosDoOrq(efetivo), { sub: 'Claude Code · reserva', motor: 'Claude' });
  assert.equal(emReservaVale(team, { emReserva: { ...emReservaBase, modelo: null } }), false, 'modelo da reserva mudou');
  assert.equal(emReservaVale(team, {}), false);
});

test('REQ-9: emReserva deixa de valer se o dono mudar o principal ou a reserva; orquestrador_cmd desliga tudo', () => {
  const team = { orquestrador: { motor: 'codex', reserva: { motor: 'claude', modelo: 'sonnet' } } };
  const reg = { emReserva: emReservaBase };
  assert.equal(emReservaVale(team, reg), true);
  for (const mudado of [
    { ...team, orquestrador: { ...team.orquestrador, motor: 'agy' } },
    { ...team, orquestrador: { ...team.orquestrador, reserva: { motor: 'agy', modelo: 'sonnet' } } },
    { ...team, orquestrador: { ...team.orquestrador, reserva: { motor: 'claude', modelo: 'opus' } } },
    { ...team, orquestrador: { motor: 'codex' } },
    { ...team, estudio: { orquestrador_cmd: 'node falso.mjs' } },
  ]) {
    assert.equal(emReservaVale(mudado, reg), false, JSON.stringify(mudado));
    assert.equal(equipeComOrquestradorEfetivo(mudado, reg), mudado, 'devolve o team como está');
  }
  // team.estudio.orquestrador_cmd desliga a lógica mesmo com emReserva válido no resto
  const legado = { ...team, estudio: { orquestrador_cmd: 'node falso.mjs' } };
  assert.equal(emReservaVale(legado, reg), false);
});

function montarControle(extra = {}) {
  const estado = {
    agora: T0, team: { orquestrador: { motor: 'codex', reserva: { motor: 'claude', modelo: 'sonnet' } } },
    reg: { harness: 'codex', sessionId: 'sessao-principal' }, harness: 'codex',
    tela: '', buffer: '', visto: 0, turno: 0, vivo: true, ocupado: false, digitando: false, pergunta: false, estagioVivo: false,
    envioManual: false, trocando: false, enviarErro: null, rateLimits: null, perfilErro: null,
    rollout: null, inicio: new Date(T0).toISOString(),
    alertarReservaErro: null, registrarEsperaErro: null, eventoErro: null, aoParar: null, aoEnviar: null,
    ...extra,
  };
  const calls = {
    paradas: [], inicios: [], enviados: [], tentativas: [], avisos: [], alertas: [], alertasDono: [], esperas: [], eventos: [], gravacoes: [], telas: [], escritos: [],
    envioManualNaParada: null, envioManualNoInicio: null, envioManualNoEnvio: null,
    trocandoNaParada: null, trocandoNoInicio: null, trocandoNoEnvio: null,
    envioManualNoAlerta: null, trocandoNoAlerta: null, envioManualNoEvento: null, trocandoNoEvento: null,
    gravacoesComMarca: [],
  };
  let ctl = null;
  ctl = criarTrocaCota({
    relogio: () => estado.agora,
    tela: (n) => { calls.telas.push(n); return estado.tela; },
    textoDesde: (marca, n) => { calls.telas.push(n); return estado.tela; },
    marcaTurno: () => (estado.turno == null ? null : estado.turno),
    bufferLength: () => estado.buffer.length,
    lerVisto: () => estado.visto,
    marcarVisto: (n) => { estado.visto = n; },
    lerReg: () => estado.reg,
    gravarReg: (x) => { estado.reg = { ...estado.reg, ...x }; calls.gravacoes.push(x); calls.gravacoesComMarca.push({ envioManual: estado.envioManual, trocando: estado.trocando }); },
    lerTeam: () => estado.team,
    harnessAtual: () => estado.harness,
    vivo: () => estado.vivo,
    ocupado: extra.ocupadoFn || (() => estado.ocupado),
    digitando: () => estado.digitando,
    pergunta: () => estado.pergunta,
    estagioVivo: () => estado.estagioVivo,
    lerEnvioManual: () => estado.envioManual,
    marcarEnvioManual: (v) => { estado.envioManual = !!v; },
    marcarTrocando: (v) => { estado.trocando = !!v; },
    escrever: (d) => { calls.escritos.push(d); },
    parar: async () => {
      calls.paradas.push(estado.agora);
      calls.envioManualNaParada = estado.envioManual;
      calls.trocandoNaParada = estado.trocando;
      estado.vivo = false;
      if (estado.aoParar) await estado.aoParar(estado);
    },
    iniciar: () => {
      calls.inicios.push(estado.agora);
      calls.envioManualNoInicio = estado.envioManual;
      calls.trocandoNoInicio = estado.trocando;
      estado.vivo = true;
      estado.harness = configOrq(equipeComOrquestradorEfetivo(estado.team, estado.reg)).motor;
      estado.tela = ''; estado.buffer = ''; estado.visto = 0; estado.turno = null;
      ctl.reiniciar();
    },
    enviar: async (texto, novo) => {
      calls.tentativas.push({ texto, novo });
      calls.envioManualNoEnvio = estado.envioManual;
      calls.trocandoNoEnvio = estado.trocando;
      if (estado.aoEnviar) await estado.aoEnviar(estado);
      if (estado.enviarErro) throw new Error(estado.enviarErro);
      calls.enviados.push({ texto, novo });
    },
    comEstado: (texto) => `<batuta_estado>teste</batuta_estado>\n${texto}`,
    avisar: (texto, nivel) => calls.avisos.push({ texto, nivel }),
    alertarReserva: async (d) => {
      calls.envioManualNoAlerta = estado.envioManual;
      calls.trocandoNoAlerta = estado.trocando;
      if (estado.alertarReservaErro) throw new Error(estado.alertarReservaErro);
      calls.alertas.push(d);
    },
    alertarDono: async (a) => { calls.alertasDono.push(a); },
    registrarEspera: async (d) => {
      if (estado.registrarEsperaErro) throw new Error(estado.registrarEsperaErro);
      calls.esperas.push(d);
    },
    decidir: decidirCotaOrquestrador,
    lerRateLimitsCodex: () => estado.rateLimits,
    lerRolloutCodex: () => estado.rollout,
    inicio: () => estado.inicio,
    evento: (o) => {
      calls.envioManualNoEvento = estado.envioManual;
      calls.trocandoNoEvento = estado.trocando;
      if (estado.eventoErro) throw new Error(estado.eventoErro);
      calls.eventos.push(o);
    },
    validarPerfil: () => estado.perfilErro,
    perfilRotulo: (id) => `Perfil ${id}`,
    anotarSessao: extra.anotarSessao,
  });
  return { estado, calls, ctl };
}

const CODEX_COTA = "You've hit your usage limit. Upgrade to Pro ou Try again at 3pm";
const CLAUDE_COTA = "You've hit your limit · resets 3pm (America/Sao_Paulo)";
const AGY_COTA = '⚠ Individual quota reached. Please upgrade your subscription. Resets in 1h17m43s.';

async function duasChecagens(c, extra = {}) {
  const r1 = await c.ctl.tocar();
  if (!extra.manter) c.estado.agora += 5000;
  const r2 = await c.ctl.tocar();
  return [r1, r2];
}

test('E2: no Codex a mensagem com ■ troca mesmo com o último rate_limits em 82%', async () => {
  const c = montarControle({
    tela: "■ You've hit your usage limit. Upgrade to Pro.\n", buffer: 'x',
    rateLimits: { primary: { used_percent: 82, resets_at: segundosEm(T0 + 3600000) }, secondary: null, rate_limit_reached_type: null },
  });
  const [r1, r2] = await duasChecagens(c);
  assert.equal(r1, 'primeira');
  assert.equal(r2, 'reserva');
  assert.equal(c.estado.reg.emReserva?.motor, 'claude');
});

test('D2: sem Enter desde a abertura da sessão não há turno nem cota', async () => {
  const c = montarControle({ tela: CODEX_COTA, buffer: 'saida', turno: null });
  const [r1, r2] = await duasChecagens(c);
  assert.equal(r1, 'sem_turno');
  assert.equal(r2, 'sem_turno');
  assert.equal(c.estado.reg.emReserva, undefined);
  assert.equal(c.calls.paradas.length, 0);
});

test('REQ-3/5/13: Codex bate a cota: grava emReserva, alerta uma vez, fecha, abre Claude e manda a mensagem com estado', async () => {
  const c = montarControle({ tela: CODEX_COTA, buffer: 'saida' });
  const teamAntes = JSON.stringify(c.estado.team);
  const [r1, r2] = await duasChecagens(c);
  assert.equal(r1, 'primeira');
  assert.equal(r2, 'reserva');
  assert.equal(JSON.stringify(c.estado.team), teamAntes, 'team.json intacto');
  const em = c.estado.reg.emReserva;
  assert.equal(em.motor, 'claude');
  assert.equal(em.modelo, 'sonnet');
  assert.equal(em.principal, 'codex');
  assert.equal(em.sessaoPrincipal, 'sessao-principal');
  assert.equal(em.desde, new Date(T0 + 5000).toISOString());
  assert.equal(em.voltaEm, new Date(T0 + 5000 + 3600000).toISOString());
  assert.equal(c.calls.alertas.length, 1);
  assert.equal(c.calls.alertas[0].alerta.tipo, 'cota_orquestrador');
  assert.equal(c.calls.paradas.length, 1);
  assert.equal(c.calls.inicios.length, 1);
  assert.equal(c.calls.enviados.length, 1);
  assert.equal(c.calls.enviados[0].novo, true);
  const texto = c.calls.enviados[0].texto;
  assert.match(texto, /<batuta_estado>/);
  assert.match(texto, /cota do Codex/i);
  assert.match(texto, /conversa nova na reserva/i);
  assert.match(texto, /HUB status/);
  assert.match(texto, /continue de onde parou, sem perguntar/i);
  assert.match(texto, /só confirme que está pronto/i);
  assert.deepEqual(c.calls.eventos.map((e) => [e.tipo, e.de, e.para, e.motivo]), [['orquestrador_reserva', 'codex', 'claude', 'cota']]);
  assert.equal(c.calls.eventos[0].voltaEm, em.voltaEm);
  assert.ok(!JSON.stringify(c.calls.eventos).includes('saida'), 'evento sem texto de conversa');
  assert.equal(c.estado.harness, 'claude');
  assert.equal((await c.ctl.tocar()), 'sem_saida', 'a cota não é tratada duas vezes');
  assert.equal(c.calls.alertas.length, 1);
});

test('REQ-3: só olha saída nova, fim da tela (1200), com o harness parado e em duas checagens seguidas', async () => {
  const c = montarControle({ tela: CODEX_COTA, buffer: 'saida', visto: 5 });
  await duasChecagens(c);
  assert.equal(c.calls.paradas.length, 0, 'nada depois do início da sessão');
  c.estado.visto = 0;
  c.estado.ocupado = true;
  await c.ctl.tocar();
  await c.ctl.tocar();
  assert.equal(c.calls.paradas.length, 0, 'harness trabalhando não conta');
  c.estado.ocupado = false;
  assert.equal(await c.ctl.tocar(), 'primeira', 'depois de ocupado precisa de duas checagens de novo');
  assert.equal(await c.ctl.tocar(), 'reserva');
  assert.deepEqual(c.calls.telas.filter((n) => n === 1200).length >= 2, true);
});

test('REQ-2: no Codex a frase na tela só conta com rate_limits ausente, reached ou janela >= 90%', async () => {
  const c = montarControle({ tela: CODEX_COTA, buffer: 'saida' });
  c.estado.rateLimits = { primary: { used_percent: 50, resets_at: segundosEm(T0 + 3600000) }, secondary: null, rate_limit_reached_type: null };
  await duasChecagens(c, { manter: true });
  assert.equal(c.calls.paradas.length, 0, 'resposta citando a frase não troca');
  assert.equal(c.estado.reg.emReserva, undefined);
  c.estado.rateLimits = { primary: { used_percent: 92, resets_at: segundosEm(T0 + 7200000) }, secondary: { used_percent: 95, resets_at: segundosEm(T0 + 3600000) }, rate_limit_reached_type: null };
  c.estado.visto = 0;
  await duasChecagens(c);
  assert.equal(c.calls.paradas.length, 1);
  assert.equal(c.estado.reg.emReserva.voltaEm, new Date(T0 + 7200000).toISOString(), 'maior resets_at das janelas >= 90');
});

test('REQ-2: no Codex o task_complete com usage_limit_exceeded troca sem depender da tela, do marcador nem de used_percent', async () => {
  const rollout = linhaTaskComplete({ turno: 't1', t: T0, erro: CUPOM_CODEX, incErro: true });
  const c = montarControle({
    tela: 'trabalho sem frase de cota', buffer: 'x', rollout,
    rateLimits: { primary: { used_percent: 12, resets_at: segundosEm(T0 + 3600000) }, secondary: null, rate_limit_reached_type: null },
  });
  const [r1, r2] = await duasChecagens(c);
  assert.equal(r1, 'primeira');
  assert.equal(r2, 'reserva');
  assert.equal(c.estado.reg.emReserva?.motor, 'claude');
});

test('REQ-2: último turno com outro erro ou sem erro não é cota mesmo com a frase na tela', async () => {
  const casos = [
    linhaTaskComplete({ erro: { message: 'falha', codex_error_info: 'server_overloaded' }, incErro: true }),
    linhaTaskComplete({ incErro: true, erro: null, ultima: 'ok' }),
    linhaTaskComplete({ incErro: true, erro: null }),
    linhaTaskComplete({ ultima: 'ok' }),
  ];
  for (const rollout of casos) {
    const c = montarControle({ tela: CODEX_COTA, buffer: 'x', rollout });
    const [r1, r2] = await duasChecagens(c, { manter: true });
    assert.equal(r1, 'sem_cota', rollout);
    assert.equal(r2, 'sem_cota');
    assert.equal(c.calls.paradas.length, 0);
  }
});

test('REQ-2/7: cota do rollout só vale para turno desta sessão, com janela aberta, e uma vez por turnId', async () => {
  const antigo = linhaTaskComplete({ turno: 't-old', t: T0 - 60000, erro: CUPOM_CODEX, incErro: true });
  const c = montarControle({ tela: CODEX_COTA, buffer: 'x', rollout: antigo });
  await duasChecagens(c);
  assert.equal(c.calls.paradas.length, 0, 'turno de ontem não troca');

  const vencida = linhaTaskComplete({ turno: 't-venc', t: T0, erro: CUPOM_CODEX, incErro: true });
  const v = montarControle({
    tela: CODEX_COTA, buffer: 'x', rollout: vencida,
    rateLimits: { primary: { used_percent: 100, resets_at: segundosEm(T0 - 1000) }, secondary: null, rate_limit_reached_type: null },
  });
  await duasChecagens(v);
  assert.equal(v.calls.paradas.length, 0, 'janela vencida não troca');

  const novo = linhaTaskComplete({ turno: 't1', t: T0, erro: CUPOM_CODEX, incErro: true });
  const d = montarControle({ team: { orquestrador: { motor: 'codex' } }, tela: 'sem tela', buffer: 'x', rollout: novo });
  assert.equal(await d.ctl.tocar(), 'primeira');
  d.estado.agora += 5000;
  assert.equal(await d.ctl.tocar(), 'esperar');
  assert.equal(d.calls.esperas.length, 1);
  d.estado.agora += 5000;
  d.estado.buffer = 'xx'; d.estado.tela = 'outro texto';
  assert.equal(await d.ctl.tocar(), 'sem_cota');
  assert.equal(d.calls.esperas.length, 1, 'mesmo turnId não conta duas vezes');
});

test('REQ-3: sem rollout ou com Codex antigo sem o campo error vale a regra da tela', async () => {
  for (const rollout of [null, linhaTaskComplete({ turno: 't-old', t: T0 })]) {
    const c = montarControle({ tela: CODEX_COTA, buffer: 'x', rollout });
    const [r1, r2] = await duasChecagens(c);
    assert.equal(r1, 'primeira');
    assert.equal(r2, 'reserva');
  }
  const velho = montarControle({
    tela: CODEX_COTA, buffer: 'x', rollout: linhaTaskComplete({}),
    rateLimits: { primary: { used_percent: 50, resets_at: segundosEm(T0 + 3600000) }, secondary: null, rate_limit_reached_type: null },
  });
  await duasChecagens(velho, { manter: true });
  assert.equal(velho.calls.paradas.length, 0, 'rate_limits baixo continua barrando a tela antiga');
});

test('REQ-1: Codex com último turno task_complete ou turn_aborted não está trabalhando, mesmo com ocupado injetado', async () => {
  const rolos = [
    linhaTaskComplete({ turno: 't1', t: T0, erro: CUPOM_CODEX, incErro: true }),
    linhaTurnoCodex('turn_aborted', { turn_id: 't2', tempo: T0 }),
  ];
  for (const rollout of rolos) {
    const c = montarControle({ tela: CODEX_COTA, buffer: 'x', rollout, ocupado: true });
    const [r1, r2] = await duasChecagens(c);
    assert.equal(r1, 'primeira', rollout);
    assert.equal(r2, 'reserva', rollout);
  }
  const trabalho = montarControle({
    tela: CODEX_COTA, buffer: 'x', ocupado: true,
    rollout: linhaTurnoCodex('task_started', { turn_id: 't3', tempo: T0 }),
  });
  await duasChecagens(trabalho);
  assert.equal(trabalho.calls.paradas.length, 0, 'task_started com texto de trabalho continua ocupado');
});

test('REQ-4: no Claude o ocupado da máquina da cota usa estado().ocupado (60 s sem saída é resto)', async () => {
  let agora = T0 + 59000;
  const orq = {
    vivo: true, proc: null, harness: 'claude', inicio: new Date(T0).toISOString(), ultimaSaida: T0,
    tela: () => '❯ \nWorking (esc to interrupt)', saidaRecente: () => '❯ \nWorking (esc to interrupt)',
  };
  const orqEstado = criarOrqEstado({ orq, ocupado: () => true, lerReg: () => ({}), gravarReg: () => {}, relogio: () => agora });
  const c = montarControle({
    harness: 'claude', reg: { harness: 'claude', sessionId: 'sessao-claude' },
    team: { orquestrador: { motor: 'claude', reserva: { motor: 'codex' } } },
    tela: CLAUDE_COTA, buffer: 'x', agora, ocupadoFn: () => orqEstado.estado().ocupado,
  });
  await c.ctl.tocar();
  assert.equal(c.calls.paradas.length, 0, 'menos de 60 s ainda é trabalho');
  agora = T0 + 60000;
  c.estado.agora = agora;
  const [r1, r2] = await duasChecagens(c);
  assert.equal(r1, 'primeira');
  assert.equal(r2, 'reserva');
  assert.equal(c.estado.reg.emReserva?.motor, 'codex');
  const fonte = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', 'plugin', 'estudio', 'server.mjs'), 'utf8');
  assert.match(fonte, /ocupado:\s*\(\)\s*=>\s*orqEstado\.estado\(\)\.ocupado/, 'server injeta estado().ocupado na máquina da cota');
});

test('REQ-4: Claude sem perfil e com perfil reserva mantém a troca de perfil; os outros casos vão para a decisão', async () => {
  const perfil = montarControle({
    team: { orquestrador: { motor: 'claude', reserva: { motor: 'codex' } } },
    reg: { harness: 'claude', reserva: 'glm', sessionId: 'sessao-claude' }, harness: 'claude', tela: CLAUDE_COTA, buffer: 'x',
  });
  await duasChecagens(perfil);
  assert.equal(perfil.estado.reg.perfil, 'glm');
  assert.equal(perfil.estado.reg.reservaEm, new Date(T0 + 5000).toISOString());
  assert.equal(perfil.calls.paradas.length, 1);
  assert.equal(perfil.calls.inicios.length, 1);
  assert.match(perfil.calls.enviados[0].texto, /perfil Perfil glm/);
  assert.equal(perfil.estado.reg.emReserva, undefined);
  assert.equal(perfil.calls.alertas.length, 0);

  const jaPerfil = montarControle({
    team: { orquestrador: { motor: 'claude', reserva: { motor: 'codex' } } },
    reg: { harness: 'claude', reserva: 'glm', perfil: 'glm', sessionId: 'sessao-claude' }, harness: 'claude', tela: CLAUDE_COTA, buffer: 'x',
  });
  await duasChecagens(jaPerfil);
  assert.equal(jaPerfil.estado.reg.emReserva.motor, 'codex');
  assert.equal(jaPerfil.estado.reg.emReserva.principal, 'claude');
});

test('REQ-4: Claude sem perfil reserva chama a decisão com o harness que está rodando (sem reserva: esperar)', async () => {
  const c = montarControle({
    team: { orquestrador: { motor: 'claude' } }, reg: { harness: 'claude', sessionId: 'sessao-claude' },
    harness: 'claude', tela: CLAUDE_COTA, buffer: 'x',
  });
  await duasChecagens(c);
  assert.equal(c.calls.esperas.length, 1);
  assert.equal(c.calls.esperas[0].acao, 'esperar');
  assert.equal(c.calls.esperas[0].harness, 'claude');
  assert.equal(c.calls.paradas.length, 0);
  assert.equal(c.estado.reg.emReserva, undefined);
});

test('REQ-6: decisão esperar agenda o despertar e alerta, sem fechar o terminal e só uma vez', async () => {
  const c = montarControle({ team: { orquestrador: { motor: 'codex' } }, tela: CODEX_COTA, buffer: 'x' });
  await duasChecagens(c);
  assert.equal(c.calls.esperas.length, 1);
  assert.equal(c.calls.esperas[0].acao, 'esperar');
  assert.equal(c.calls.paradas.length, 0);
  assert.equal(c.calls.alertas.length, 0);
  assert.equal(c.calls.eventos.length, 0);
  await c.ctl.tocar();
  await c.ctl.tocar();
  assert.equal(c.calls.esperas.length, 1, 'mesma cota não repete');
});

test('REQ-7: estágio vivo, dono digitando ou pergunta na tela seguram a troca; a cota vista continua pendente', async () => {
  for (const trava of ['estagioVivo', 'digitando', 'pergunta']) {
    const c = montarControle({ tela: CODEX_COTA, buffer: 'x', [trava]: true });
    await duasChecagens(c);
    assert.equal(c.calls.paradas.length, 0, `${trava}: não fecha`);
    assert.equal(c.calls.alertas.length, 0, `${trava}: não alerta`);
    assert.equal(c.estado.reg.emReserva, undefined, `${trava}: não grava`);
    c.estado[trava] = false;
    const r = await c.ctl.tocar();
    assert.equal(r, 'reserva', `${trava}: pendente age na checagem seguinte sem saída nova`);
    assert.equal(c.calls.paradas.length, 1, trava);
  }
});

test('REQ-7: perfil reserva de hoje também espera as travas', async () => {
  const c = montarControle({
    team: { orquestrador: { motor: 'claude' } }, reg: { harness: 'claude', reserva: 'glm' }, harness: 'claude', tela: CLAUDE_COTA, buffer: 'x', digitando: true,
  });
  await duasChecagens(c);
  assert.equal(c.calls.paradas.length, 0);
  assert.equal(c.estado.reg.perfil, undefined);
  c.estado.digitando = false;
  assert.equal(await c.ctl.tocar(), 'perfil');
  assert.equal(c.estado.reg.perfil, 'glm');
});

test('D4: pendente guarda a hora absoluta da volta e não soma o atraso da trava', async () => {
  const rl = { primary: { used_percent: 95, resets_at: segundosEm(T0 + 3600000) }, secondary: null, rate_limit_reached_type: null };
  const c = montarControle({ tela: CODEX_COTA, buffer: 'x', rateLimits: rl, estagioVivo: true });
  assert.equal(await c.ctl.tocar(), 'primeira');
  c.estado.agora = T0 + 5000;
  assert.equal(await c.ctl.tocar(), 'bloqueado');
  c.estado.agora = T0 + 5000 + 30 * 60000;
  c.estado.estagioVivo = false;
  assert.equal(await c.ctl.tocar(), 'reserva');
  assert.equal(c.estado.reg.emReserva.voltaEm, new Date(T0 + 3600000).toISOString());
});

test('D4: pendente é descartado quando a hora da volta passa', async () => {
  const rl = { primary: { used_percent: 95, resets_at: segundosEm(T0 + 60000) }, secondary: null, rate_limit_reached_type: null };
  const c = montarControle({ tela: CODEX_COTA, buffer: 'x', rateLimits: rl, estagioVivo: true });
  assert.equal(await c.ctl.tocar(), 'primeira');
  c.estado.agora = T0 + 5000;
  assert.equal(await c.ctl.tocar(), 'bloqueado');
  c.estado.agora = T0 + 70000;
  c.estado.estagioVivo = false;
  assert.equal(await c.ctl.tocar(), 'pendente_vencido');
  assert.equal(c.calls.paradas.length, 0);
  assert.equal(c.estado.reg.emReserva, undefined);
});

test('D4: pendente é descartado quando o harness volta a trabalhar', async () => {
  const c = montarControle({ tela: CODEX_COTA, buffer: 'x', estagioVivo: true });
  assert.equal(await c.ctl.tocar(), 'primeira');
  c.estado.agora = T0 + 5000;
  assert.equal(await c.ctl.tocar(), 'bloqueado');
  c.estado.estagioVivo = false;
  c.estado.ocupado = true;
  assert.equal(await c.ctl.tocar(), 'ocupado');
  c.estado.ocupado = false;
  assert.equal(await c.ctl.tocar(), 'sem_saida');
  assert.equal(c.calls.paradas.length, 0);
});

test('D4: com hora desconhecida o prazo conta da detecção', async () => {
  const c = montarControle({ tela: CODEX_COTA, buffer: 'x', estagioVivo: true });
  assert.equal(await c.ctl.tocar(), 'primeira');
  c.estado.agora = T0 + 5000;
  assert.equal(await c.ctl.tocar(), 'bloqueado');
  c.estado.agora = T0 + 5000 + 40 * 60000;
  c.estado.estagioVivo = false;
  assert.equal(await c.ctl.tocar(), 'reserva');
  assert.equal(c.estado.reg.emReserva.voltaEm, new Date(T0 + 5000 + 3600000).toISOString());
});

test('D5: envioManual em curso é trava da troca', async () => {
  const c = montarControle({ tela: CODEX_COTA, buffer: 'x', envioManual: true });
  await duasChecagens(c);
  assert.equal(c.calls.paradas.length, 0);
  assert.equal(c.estado.reg.emReserva, undefined);
  c.estado.envioManual = false;
  assert.equal(await c.ctl.tocar(), 'reserva');
});

test('D5: envioManual fica verdadeiro do fechamento até o fim do envio e volta a falso no finally', async () => {
  const c = montarControle({ tela: CODEX_COTA, buffer: 'x' });
  await duasChecagens(c);
  assert.equal(c.estado.reg.emReserva.motor, 'claude');
  assert.equal(c.calls.envioManualNaParada, true);
  assert.equal(c.calls.envioManualNoInicio, true);
  assert.equal(c.calls.envioManualNoEnvio, true);
  assert.equal(c.estado.envioManual, false);
});

test('D6: falha ao abrir a reserva avisa na tela e alerta o dono uma vez, com erro no evento', async () => {
  const c = montarControle({ tela: CODEX_COTA, buffer: 'x', enviarErro: 'x'.repeat(260) });
  const r = await duasChecagens(c);
  assert.equal(r[1], 'reserva_falha');
  assert.equal(c.estado.envioManual, false);
  const erros = c.calls.avisos.filter((a) => a.nivel === 'erro');
  assert.equal(erros.length, 1);
  assert.match(erros[0].texto, /Claude/);
  assert.equal(c.calls.alertasDono.length, 1);
  assert.equal(c.calls.alertasDono[0].tipo, 'cota_orquestrador');
  assert.match(c.calls.alertasDono[0].texto, /Claude/);
  assert.equal(c.calls.eventos.length, 2);
  assert.equal(c.calls.eventos[0].tipo, 'orquestrador_reserva');
  assert.equal(c.calls.eventos[1].tipo, 'orquestrador_troca_falhou');
  assert.deepEqual([c.calls.eventos[1].de, c.calls.eventos[1].para], ['codex', 'claude']);
  assert.equal(c.calls.eventos[1].erro.length, 200);
  assert.ok(!c.calls.eventos[1].erro.includes(CODEX_COTA));
  await c.ctl.tocar();
  assert.equal(c.calls.tentativas.length, 1, 'não repete a tentativa');
});

test('D6: falha na troca de perfil avisa na tela, sem alertar o dono', async () => {
  const c = montarControle({
    team: { orquestrador: { motor: 'claude', reserva: { motor: 'codex' } } },
    reg: { harness: 'claude', reserva: 'glm', sessionId: 'sessao-claude' },
    harness: 'claude', tela: CLAUDE_COTA, buffer: 'x', enviarErro: 'perfil não subiu',
  });
  const r = await duasChecagens(c);
  assert.equal(r[1], 'perfil_falha');
  assert.equal(c.estado.envioManual, false);
  const erros = c.calls.avisos.filter((a) => a.nivel === 'erro');
  assert.equal(erros.length, 1);
  assert.match(erros[0].texto, /Claude/);
  assert.match(erros[0].texto, /perfil não subiu/);
  assert.equal(c.calls.alertasDono.length, 0);
  await c.ctl.tocar();
  assert.equal(c.calls.tentativas.length, 1);
});

test('D6: falha na volta ao principal avisa na tela e alerta o dono, com erro no evento', async () => {
  const em = { motor: 'claude', modelo: 'sonnet', principal: 'codex', desde: new Date(T0).toISOString(), voltaEm: new Date(T0 + 1000).toISOString(), sessaoPrincipal: 'sessao-principal' };
  const c = montarControle({
    reg: { emReserva: em, harness: 'claude', sessionId: 'sessao-reserva' }, harness: 'claude', vivo: true, tela: 'pronto', enviarErro: 'login vencido',
  });
  c.estado.agora = T0 + 2000;
  assert.equal(await c.ctl.tocar(), 'volta_falha');
  assert.equal(c.estado.reg.emReserva, null);
  assert.equal(c.estado.envioManual, false);
  assert.equal(c.calls.envioManualNaParada, true);
  const erros = c.calls.avisos.filter((a) => a.nivel === 'erro');
  assert.equal(erros.length, 1);
  assert.match(erros[0].texto, /Codex/);
  assert.match(erros[0].texto, /login vencido/);
  assert.equal(c.calls.alertasDono.length, 1);
  assert.equal(c.calls.alertasDono[0].tipo, 'cota_orquestrador');
  const ev = c.calls.eventos.find((e) => e.tipo === 'orquestrador_troca_falhou');
  assert.equal(ev.erro, 'login vencido');
  assert.deepEqual([ev.de, ev.para], ['claude', 'codex']);
  assert.equal(c.calls.eventos.filter((e) => e.tipo === 'orquestrador_principal').length, 1);
  await c.ctl.tocar();
  assert.equal(c.calls.tentativas.length, 1);
});

test('REQ-10/13: passada a voltaEm, volta ao principal, restaura a sessão, reabre e avisa; com terminal fechado só limpa', async () => {
  const em = { motor: 'claude', modelo: 'sonnet', principal: 'codex', desde: new Date(T0).toISOString(), voltaEm: new Date(T0 + 1000).toISOString(), sessaoPrincipal: 'sessao-principal' };
  const c = montarControle({
    reg: { emReserva: em, harness: 'claude', sessionId: 'sessao-reserva' }, harness: 'claude', vivo: true, tela: 'pronto',
  });
  await c.ctl.tocar();
  assert.ok(c.estado.reg.emReserva, 'antes de voltaEm não volta');
  c.estado.agora = T0 + 2000;
  c.estado.estagioVivo = true;
  assert.equal(await c.ctl.tocar(), 'bloqueado_volta');
  assert.ok(c.estado.reg.emReserva);
  c.estado.estagioVivo = false;
  assert.equal(await c.ctl.tocar(), 'volta');
  assert.equal(c.estado.reg.emReserva, null);
  assert.equal(c.estado.reg.harness, 'codex');
  assert.equal(c.estado.reg.sessionId, 'sessao-principal');
  assert.equal(c.calls.paradas.length, 1);
  assert.equal(c.calls.inicios.length, 1);
  assert.equal(c.calls.enviados.length, 1);
  assert.match(c.calls.enviados[0].texto, /cota do Codex voltou/i);
  assert.match(c.calls.enviados[0].texto, /trabalho feito pela reserva/i);
  assert.match(c.calls.enviados[0].texto, /<batuta_estado>/);
  const ev = c.calls.eventos.find((e) => e.tipo === 'orquestrador_principal');
  assert.deepEqual([ev.de, ev.para, ev.motivo, ev.voltaEm], ['claude', 'codex', 'cota_voltou', em.voltaEm]);
  assert.equal(c.estado.harness, 'codex');

  const fechado = montarControle({
    reg: { emReserva: em, harness: 'claude', sessionId: 'sessao-reserva' }, harness: 'claude', vivo: false,
  });
  fechado.estado.agora = T0 + 2000;
  await fechado.ctl.tocar();
  assert.equal(fechado.estado.reg.emReserva, null);
  assert.equal(fechado.estado.reg.harness, 'codex');
  assert.equal(fechado.estado.reg.sessionId, 'sessao-principal');
  assert.equal(fechado.calls.paradas.length, 0);
  assert.equal(fechado.calls.inicios.length, 0);
  assert.equal(fechado.calls.enviados.length, 0);
  assert.equal(fechado.calls.eventos.length, 1);
});

test('REQ-10: o ciclo recomeça se o principal bater a cota de novo', async () => {
  const em = { motor: 'claude', modelo: 'sonnet', principal: 'codex', desde: new Date(T0).toISOString(), voltaEm: new Date(T0 + 1000).toISOString(), sessaoPrincipal: 'sessao-principal' };
  const c = montarControle({ reg: { emReserva: em, harness: 'claude', sessionId: 'sessao-reserva' }, harness: 'claude', vivo: true });
  c.estado.agora = T0 + 2000;
  assert.equal(await c.ctl.tocar(), 'volta');
  c.estado.tela = CODEX_COTA; c.estado.buffer = 'nova'; c.estado.turno = 0;
  await duasChecagens(c);
  assert.equal(c.estado.reg.emReserva.motor, 'claude');
  assert.equal(c.estado.reg.emReserva.principal, 'codex');
  assert.equal(c.calls.eventos.filter((e) => e.tipo === 'orquestrador_reserva').length, 1);
});

test('REQ-11: se a reserva também bate a cota, espera sem voltar antes de voltaEm', async () => {
  const em = { motor: 'claude', modelo: 'sonnet', principal: 'codex', desde: new Date(T0).toISOString(), voltaEm: new Date(T0 + 3600000).toISOString(), sessaoPrincipal: 'sessao-principal' };
  const c = montarControle({
    reg: { emReserva: em, harness: 'claude', sessionId: 'sessao-reserva' }, harness: 'claude', tela: CLAUDE_COTA, buffer: 'x',
  });
  await duasChecagens(c);
  assert.equal(c.calls.esperas.length, 1);
  assert.equal(c.calls.esperas[0].acao, 'esperar');
  assert.equal(c.calls.esperas[0].harness, 'claude');
  assert.equal(c.calls.paradas.length, 0);
  assert.equal(c.calls.alertas.length, 0);
  assert.deepEqual(c.estado.reg.emReserva, em, 'continua em reserva até voltaEm');
});

test('REQ-9: emReserva inválido é limpo sem trocar agora; orquestrador_cmd desliga toda a lógica', async () => {
  const em = { motor: 'claude', modelo: 'sonnet', principal: 'codex', desde: new Date(T0).toISOString(), voltaEm: new Date(T0 + 3600000).toISOString(), sessaoPrincipal: null };
  const c = montarControle({
    team: { orquestrador: { motor: 'agy', reserva: { motor: 'claude', modelo: 'sonnet' } } },
    reg: { emReserva: em, harness: 'claude', sessionId: 'sessao-reserva' }, harness: 'claude', tela: CLAUDE_COTA, buffer: 'x',
  });
  assert.equal(await c.ctl.tocar(), 'reserva_invalida');
  assert.equal(c.estado.reg.emReserva, null);
  assert.equal(c.calls.paradas.length, 0);
  assert.equal(c.calls.inicios.length, 0);
  assert.equal(c.calls.eventos.length, 0);

  const legado = montarControle({
    team: { estudio: { orquestrador_cmd: 'node falso.mjs' }, orquestrador: { motor: 'codex', reserva: { motor: 'claude' } } },
    reg: { emReserva: em }, tela: CODEX_COTA, buffer: 'x',
  });
  await duasChecagens(legado);
  assert.equal(legado.calls.paradas.length, 0);
  assert.equal(legado.calls.esperas.length, 0);
  assert.equal(legado.calls.alertas.length, 0);
  assert.ok(legado.estado.reg.emReserva, 'lógica legada não mexe no registro');
});

const MENU_LIMITE_CLAUDE = "\nWhat do you want to do?\n❯ 1. Stop and wait for limit to reset\n2. Switch to a different model\nEnter to confirm · Esc to cancel";

test('E1: o menu de limite do Claude não trava a detecção nem a pendência, e a decisão esperar manda um único ESC', async () => {
  const reserva = montarControle({
    team: { orquestrador: { motor: 'claude', reserva: { motor: 'codex' } } },
    reg: { harness: 'claude', sessionId: 'sessao-claude' }, harness: 'claude', tela: CLAUDE_COTA + MENU_LIMITE_CLAUDE, buffer: 'x', pergunta: true,
  });
  const [r1, r2] = await duasChecagens(reserva);
  assert.equal(r1, 'primeira');
  assert.equal(r2, 'reserva');
  assert.equal(reserva.calls.paradas.length, 1);
  assert.equal(reserva.estado.reg.emReserva?.motor, 'codex');

  const espera = montarControle({
    team: { orquestrador: { motor: 'claude' } }, reg: { harness: 'claude', sessionId: 'sessao-claude' }, harness: 'claude',
    tela: CLAUDE_COTA + MENU_LIMITE_CLAUDE, buffer: 'x', pergunta: true,
  });
  const [e1, e2] = await duasChecagens(espera);
  assert.equal(e1, 'primeira');
  assert.equal(e2, 'esperar');
  assert.deepEqual(espera.calls.escritos, ['\x1b']);
  assert.equal(espera.calls.esperas.length, 1);
  assert.equal(espera.calls.paradas.length, 0);
  await espera.ctl.tocar();
  assert.deepEqual(espera.calls.escritos, ['\x1b'], 'só um ESC');
});

test('E1: pergunta sem a mensagem de cota na mesma parte continua travando; a volta ao principal também', async () => {
  const c = montarControle({
    team: { orquestrador: { motor: 'claude', reserva: { motor: 'codex' } } },
    reg: { harness: 'claude', sessionId: 'sessao-claude' }, harness: 'claude', tela: CLAUDE_COTA, buffer: 'x', estagioVivo: true,
  });
  assert.equal(await c.ctl.tocar(), 'primeira');
  c.estado.agora += 5000;
  assert.equal(await c.ctl.tocar(), 'bloqueado');
  c.estado.estagioVivo = false;
  c.estado.tela = 'Allow command?\n❯ 1. Yes\nEsc to cancel';
  c.estado.pergunta = true;
  assert.equal(await c.ctl.tocar(), 'bloqueado', 'pergunta com tela sem cota trava');
  c.estado.pergunta = false;
  assert.equal(await c.ctl.tocar(), 'reserva');

  const em = { motor: 'claude', modelo: 'sonnet', principal: 'codex', desde: new Date(T0).toISOString(), voltaEm: new Date(T0 + 1000).toISOString(), sessaoPrincipal: 's', perfilPrincipal: null };
  const volta = montarControle({
    reg: { emReserva: em, harness: 'claude', sessionId: 'reserva' }, harness: 'claude', vivo: true, tela: CLAUDE_COTA + MENU_LIMITE_CLAUDE, pergunta: true,
  });
  volta.estado.agora = T0 + 2000;
  assert.equal(await volta.ctl.tocar(), 'bloqueado_volta');
  assert.equal(volta.calls.paradas.length, 0);
  volta.estado.pergunta = false;
  assert.equal(await volta.ctl.tocar(), 'volta');
  assert.equal(volta.calls.paradas.length, 1);
});

test('E1: decisão esperar sem menu aberto ou em outro harness não manda ESC', async () => {
  const semMenu = montarControle({ team: { orquestrador: { motor: 'claude' } }, harness: 'claude', tela: CLAUDE_COTA, buffer: 'x' });
  await duasChecagens(semMenu);
  assert.equal(semMenu.calls.esperas.length, 1);
  assert.equal(semMenu.calls.escritos.length, 0);

  const codex = montarControle({ team: { orquestrador: { motor: 'codex' } }, tela: CODEX_COTA, buffer: 'x' });
  await duasChecagens(codex);
  assert.equal(codex.calls.esperas.length, 1);
  assert.equal(codex.calls.escritos.length, 0);
});

test('E1: cota pendente do Claude sem Enter depois da detecção não trava mesmo com a linha de estado empurrando a cota para fora', async () => {
  const c = montarControle({
    team: { orquestrador: { motor: 'claude', reserva: { motor: 'codex' } } },
    reg: { harness: 'claude', sessionId: 'sessao-claude' }, harness: 'claude',
    tela: CLAUDE_COTA + MENU_LIMITE_CLAUDE, buffer: 'x', pergunta: true, turno: 0,
  });
  assert.equal(await c.ctl.tocar(), 'primeira');
  c.estado.agora += 5000;
  c.estado.estagioVivo = true; // troca segurada por um estágio longo
  assert.equal(await c.ctl.tocar(), 'bloqueado');
  assert.equal(c.estado.reg.emReserva, undefined);
  c.estado.tela = 'linha de estado '.repeat(120) + '\n' + MENU_LIMITE_CLAUDE;
  c.estado.estagioVivo = false;
  assert.equal(await c.ctl.tocar(), 'reserva');
  assert.equal(c.calls.paradas.length, 1);
  assert.equal(c.estado.reg.emReserva?.motor, 'codex');

  const depoisDoEnter = montarControle({
    team: { orquestrador: { motor: 'claude', reserva: { motor: 'codex' } } },
    reg: { harness: 'claude', sessionId: 'sessao-claude' }, harness: 'claude',
    tela: CLAUDE_COTA + MENU_LIMITE_CLAUDE, buffer: 'x', pergunta: true, turno: 0,
  });
  assert.equal(await depoisDoEnter.ctl.tocar(), 'primeira');
  depoisDoEnter.estado.agora += 5000;
  depoisDoEnter.estado.estagioVivo = true;
  assert.equal(await depoisDoEnter.ctl.tocar(), 'bloqueado');
  depoisDoEnter.estado.tela = 'linha de estado '.repeat(120) + '\n' + MENU_LIMITE_CLAUDE;
  depoisDoEnter.estado.estagioVivo = false;
  depoisDoEnter.estado.turno = 5; // Enter escrito depois da detecção: vale a regra atual
  assert.equal(await depoisDoEnter.ctl.tocar(), 'bloqueado');
  assert.equal(depoisDoEnter.calls.paradas.length, 0);
});

test('E3: a marca de envio e a troca ligam antes do alerta e são soltas no finally em todos os retornos', async () => {
  const c = montarControle({ tela: CODEX_COTA, buffer: 'x' });
  const [r1, r2] = await duasChecagens(c);
  assert.equal(r1, 'primeira');
  assert.equal(r2, 'reserva');
  assert.equal(c.calls.envioManualNoAlerta, true, 'marca já ligada antes do alerta');
  assert.equal(c.calls.trocandoNoAlerta, true);
  assert.equal(c.calls.trocandoNaParada, true);
  assert.equal(c.calls.trocandoNoInicio, true);
  assert.equal(c.calls.trocandoNoEnvio, true);
  assert.equal(c.estado.envioManual, false);
  assert.equal(c.estado.trocando, false);

  const cooldown = montarControle({
    team: { orquestrador: { motor: 'claude', reserva: { motor: 'codex' } } },
    reg: { harness: 'claude', reserva: 'glm', reservaEm: new Date(T0).toISOString(), sessionId: 'sessao-claude' }, harness: 'claude', tela: CLAUDE_COTA, buffer: 'x',
  });
  const rc = await duasChecagens(cooldown);
  assert.equal(rc[1], 'cooldown');
  assert.equal(cooldown.estado.envioManual, false);
  assert.equal(cooldown.estado.trocando, false);

  const invalido = montarControle({
    team: { orquestrador: { motor: 'claude', reserva: { motor: 'codex' } } },
    reg: { harness: 'claude', reserva: 'glm', sessionId: 'sessao-claude' }, harness: 'claude', tela: CLAUDE_COTA, buffer: 'x', perfilErro: 'sem chave',
  });
  const ri = await duasChecagens(invalido);
  assert.equal(ri[1], 'perfil_invalido');
  assert.equal(invalido.estado.envioManual, false);
  assert.equal(invalido.estado.trocando, false);

  const em = { motor: 'claude', modelo: 'sonnet', principal: 'codex', desde: new Date(T0).toISOString(), voltaEm: new Date(T0 + 1000).toISOString(), sessaoPrincipal: null };
  const fechado = montarControle({ reg: { emReserva: em, harness: 'claude' }, harness: 'claude', vivo: false });
  fechado.estado.agora = T0 + 2000;
  assert.equal(await fechado.ctl.tocar(), 'volta_registro');
  assert.equal(fechado.estado.envioManual, false);
  assert.equal(fechado.estado.trocando, false);
});

test('E5: dono parando entre parar() e iniciar() não reabre, e emReserva fica gravado', async () => {
  const c = montarControle({ tela: CODEX_COTA, buffer: 'x' });
  c.estado.aoParar = (e) => { e.reg = { ...e.reg, paradoPeloDono: 'agora' }; };
  const [r1, r2] = await duasChecagens(c);
  assert.equal(r1, 'primeira');
  assert.equal(r2, 'parado');
  assert.equal(c.calls.inicios.length, 0, 'não reabre');
  assert.equal(c.calls.enviados.length, 0);
  assert.equal(c.estado.reg.emReserva?.motor, 'claude');
  assert.equal(c.estado.reg.paradoPeloDono, 'agora');
  assert.equal(c.estado.envioManual, false);
  assert.equal(c.estado.trocando, false);
});

test('E5: dono parando durante o envio: a falha não gera alerta de erro e emReserva fica gravado', async () => {
  const c = montarControle({ tela: CODEX_COTA, buffer: 'x', enviarErro: 'o orquestrador fechou antes de receber a mensagem' });
  c.estado.aoEnviar = (e) => { e.reg = { ...e.reg, paradoPeloDono: 'agora' }; };
  const r = await duasChecagens(c);
  assert.equal(r[1], 'parado');
  assert.equal(c.estado.reg.emReserva?.motor, 'claude');
  assert.equal(c.estado.reg.paradoPeloDono, 'agora');
  assert.equal(c.calls.alertasDono.length, 0);
  assert.equal(c.calls.avisos.filter((a) => a.nivel === 'erro').length, 0);
  assert.equal(c.estado.envioManual, false);
  assert.equal(c.estado.trocando, false);
});

test('E6: falha em alertarReserva, registrarEspera ou evento não interrompe a troca', async () => {
  const c = montarControle({ tela: CODEX_COTA, buffer: 'x', alertarReservaErro: 'disco cheio' });
  const r = await duasChecagens(c);
  assert.equal(r[1], 'reserva');
  assert.equal(c.calls.paradas.length, 1);
  assert.equal(c.calls.enviados.length, 1);
  assert.equal(c.estado.envioManual, false);
  assert.equal(c.estado.trocando, false);

  const esp = montarControle({ team: { orquestrador: { motor: 'codex' } }, tela: CODEX_COTA, buffer: 'x', registrarEsperaErro: 'disco cheio' });
  const re = await duasChecagens(esp);
  assert.equal(re[1], 'esperar');
  assert.equal(esp.calls.paradas.length, 0);
  assert.equal(esp.estado.reg.emReserva, undefined);

  const ev = montarControle({ tela: CODEX_COTA, buffer: 'x', eventoErro: 'disco cheio' });
  const rv = await duasChecagens(ev);
  assert.equal(rv[1], 'reserva');
  assert.equal(ev.calls.enviados.length, 1);
  assert.equal(ev.estado.envioManual, false);

  const em = { motor: 'claude', modelo: 'sonnet', principal: 'codex', desde: new Date(T0).toISOString(), voltaEm: new Date(T0 + 1000).toISOString(), sessaoPrincipal: 's', perfilPrincipal: null };
  const volta = montarControle({ reg: { emReserva: em, harness: 'claude', sessionId: 'r' }, harness: 'claude', vivo: true, tela: 'pronto', eventoErro: 'disco cheio' });
  volta.estado.agora = T0 + 2000;
  assert.equal(await volta.ctl.tocar(), 'volta');
  assert.equal(volta.estado.reg.emReserva, null);
  assert.equal(volta.estado.trocando, false);
});

test('E7: perfil do Claude principal fica em emReserva e é restaurado na volta (null quando não havia)', async () => {
  const team = { orquestrador: { motor: 'claude', reserva: { motor: 'codex' } } };
  const c = montarControle({ team, reg: { harness: 'claude', perfil: 'glm', sessionId: 'sessao-claude' }, harness: 'claude', tela: CLAUDE_COTA, buffer: 'x' });
  await duasChecagens(c);
  assert.equal(c.estado.reg.emReserva?.motor, 'codex');
  assert.equal(c.estado.reg.emReserva?.perfilPrincipal, 'glm');
  assert.equal(c.estado.reg.perfil, null);

  const em = c.estado.reg.emReserva;
  const volta = montarControle({ team, reg: { emReserva: em, harness: 'codex', sessionId: 'sessao-reserva' }, harness: 'codex', vivo: true, tela: 'pronto' });
  volta.estado.agora = Date.parse(em.voltaEm) + 1000;
  assert.equal(await volta.ctl.tocar(), 'volta');
  assert.equal(volta.estado.reg.perfil, 'glm');
  assert.equal(volta.estado.reg.harness, 'claude');
  assert.equal(volta.estado.reg.sessionId, 'sessao-claude');

  const semPerfil = montarControle({ team, reg: { harness: 'claude', sessionId: 'sessao-claude' }, harness: 'claude', tela: CLAUDE_COTA, buffer: 'x' });
  await duasChecagens(semPerfil);
  assert.equal(semPerfil.estado.reg.emReserva.perfilPrincipal, null);
  const em2 = semPerfil.estado.reg.emReserva;
  const volta2 = montarControle({ team, reg: { emReserva: em2, harness: 'codex', sessionId: 'r' }, harness: 'codex', vivo: true, tela: 'pronto' });
  volta2.estado.agora = Date.parse(em2.voltaEm) + 1000;
  assert.equal(await volta2.ctl.tocar(), 'volta');
  assert.equal(volta2.estado.reg.perfil, null);
});

test('E8: evento gravado antes de fechar o terminal; falha acrescenta orquestrador_troca_falhou com de, para e erro curto', async () => {
  const c = montarControle({ tela: CODEX_COTA, buffer: 'x', enviarErro: 'x'.repeat(260) });
  let eventosNaParada = null;
  c.estado.aoParar = () => { eventosNaParada = c.calls.eventos.map((e) => e.tipo); };
  const r = await duasChecagens(c);
  assert.equal(r[1], 'reserva_falha');
  assert.deepEqual(c.calls.eventos.map((e) => e.tipo), ['orquestrador_reserva', 'orquestrador_troca_falhou']);
  assert.deepEqual(eventosNaParada, ['orquestrador_reserva'], 'evento antes de fechar o terminal');
  const ev = c.calls.eventos[1];
  assert.deepEqual([ev.tipo, ev.de, ev.para], ['orquestrador_troca_falhou', 'codex', 'claude']);
  assert.equal(ev.erro.length, 200);
  assert.ok(!ev.erro.includes(CODEX_COTA));

  const ok = montarControle({ tela: CODEX_COTA, buffer: 'x' });
  let okNaParada = null;
  ok.estado.aoParar = () => { okNaParada = ok.calls.eventos.map((e) => e.tipo); };
  await duasChecagens(ok);
  assert.equal(ok.calls.eventos.length, 1);
  assert.equal(ok.calls.eventos[0].tipo, 'orquestrador_reserva');
  assert.equal(ok.calls.eventos[0].erro, undefined);
  assert.deepEqual(okNaParada, ['orquestrador_reserva'], 'evento antes de fechar o terminal');
});

test('E8: dono parando no meio da troca ainda deixa o evento do destino gravado', async () => {
  const c = montarControle({ tela: CODEX_COTA, buffer: 'x' });
  c.estado.aoParar = (e) => { e.reg = { ...e.reg, paradoPeloDono: 'agora' }; };
  const r = await duasChecagens(c);
  assert.equal(r[1], 'parado');
  assert.deepEqual(c.calls.eventos.map((e) => [e.tipo, e.de, e.para]), [['orquestrador_reserva', 'codex', 'claude']]);
});

test('E8: na volta o evento orquestrador_principal é gravado antes de fechar o terminal', async () => {
  const em = { motor: 'claude', modelo: 'sonnet', principal: 'codex', desde: new Date(T0).toISOString(), voltaEm: new Date(T0 + 1000).toISOString(), sessaoPrincipal: 'sessao-principal' };
  const c = montarControle({
    reg: { emReserva: em, harness: 'claude', sessionId: 'sessao-reserva' }, harness: 'claude', vivo: true, tela: 'pronto',
  });
  let eventosNaParada = null;
  c.estado.aoParar = () => { eventosNaParada = c.calls.eventos.map((e) => e.tipo); };
  c.estado.agora = T0 + 2000;
  assert.equal(await c.ctl.tocar(), 'volta');
  assert.deepEqual(eventosNaParada, ['orquestrador_principal']);
  assert.deepEqual(c.calls.eventos.map((e) => e.tipo), ['orquestrador_principal']);
});

test('REQ-1/2: rateLimitsDoRollout lê o fim do rollout do Codex da sessão certa', () => {
  const base = mkdtempSync(join(tmpdir(), 'agy-cota-rollout-'));
  try {
    const codexHome = join(base, 'codex');
    const dir = join(codexHome, 'sessions', '2026', '12', '16');
    mkdirSync(dir, { recursive: true });
    const id = '11111111-2222-3333-4444-555555555555';
    const rl = { primary: { used_percent: 93, resets_at: 1798139999 }, secondary: null, rate_limit_reached_type: null };
    const linhas = [
      JSON.stringify({ type: 'event_msg', payload: { type: 'token_count', rate_limits: { primary: { used_percent: 50 }, secondary: null, rate_limit_reached_type: null } } }),
      ...Array.from({ length: 100 }, (_, i) => JSON.stringify({ type: 'event_msg', payload: { type: 'token_count', rate_limits: null, i } })),
      JSON.stringify({ type: 'event_msg', payload: { type: 'token_count', rate_limits: rl } }),
    ];
    writeFileSync(join(dir, `rollout-2026-12-16T12-00-00-${id}.jsonl`), linhas.join('\n') + '\n');
    assert.deepEqual(rateLimitsDoRollout({ codexHome }), rl);
    assert.deepEqual(rateLimitsDoRollout({ codexHome, sessionId: id }), rl);
    assert.deepEqual(rateLimitsDoRollout({ codexHome, sessionId: '99999999-2222-3333-4444-555555555555' }), rl, 'sem a sessão pedida, o mais recente');
    assert.equal(rateLimitsDoRollout({ codexHome: join(base, 'vazio') }), null);
  } finally { rmSync(base, { recursive: true, force: true }); }
});

test('REQ-8: o card do orquestrador mostra o harness da reserva com · reserva e o team.json não muda', () => {
  const repo = mkdtempSync(join(tmpdir(), 'agy-cota-card-'));
  try {
    mkdirSync(join(repo, '.agy-sdlc'), { recursive: true });
    const team = { orquestrador: { motor: 'codex', reserva: { motor: 'claude', modelo: 'sonnet' } } };
    writeFileSync(join(repo, '.agy-sdlc', 'team.json'), JSON.stringify(team));
    writeFileSync(join(repo, '.agy-sdlc', 'orquestrador.json'), JSON.stringify({ emReserva: emReservaBase }));
    const card = grafoVazio(repo).nos.find((n) => n.id === 'orq');
    assert.equal(card.sub, 'Claude Code · reserva');
    assert.equal(card.motor, 'Claude');
    assert.deepEqual(JSON.parse(readFileSync(join(repo, '.agy-sdlc', 'team.json'), 'utf8')), team);
  } finally { rmSync(repo, { recursive: true, force: true }); }
});

const esperarAte = async (cond, oque, ms = 45000) => {
  const fim = Date.now() + ms;
  while (Date.now() < fim) {
    if (cond()) return;
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error(`esperei ${ms} ms e não aconteceu: ${oque}`);
};

const receptor = (arq, tela) => `import { appendFileSync } from 'node:fs';
process.stdout.write(${JSON.stringify(tela)});
process.stdin.setRawMode?.(true);
process.stdin.resume();
process.stdin.on('data', (d) => appendFileSync(${JSON.stringify(arq)}, d));
setInterval(() => {}, 1000);
`;

async function estudioCotaE2E({ team, registro = null, codexScript, claudeScript, envExtra = {} }) {
  const base = mkdtempSync(join(tmpdir(), 'agy-cota-e2e-'));
  const casa = join(base, 'casa'); mkdirSync(casa, { recursive: true });
  const kit = join(base, 'kit'); mkdirSync(kit, { recursive: true });
  const auth = join(base, 'auth.json'); writeFileSync(auth, 'conteudo-de-teste');
  const repo = join(base, 'repo'); mkdirSync(join(repo, '.agy-sdlc'), { recursive: true });
  writeFileSync(join(repo, '.agy-sdlc', 'team.json'), JSON.stringify(team));
  if (registro) writeFileSync(join(repo, '.agy-sdlc', 'orquestrador.json'), JSON.stringify(registro));
  const fakeCodex = join(base, 'codex-falso.mjs'); writeFileSync(fakeCodex, codexScript(base));
  const fakeClaude = join(base, 'claude-falso.mjs'); writeFileSync(fakeClaude, claudeScript(base));
  const salvo = {};
  const novo = {
    HOME: casa, USERPROFILE: casa, CLAUDE_KIT_HOME: kit, AGY_SDLC_CODEX_AUTH: auth,
    AGY_SDLC_CODEX_BIN: `${process.execPath}|${fakeCodex}`, AGY_SDLC_CLAUDE_BIN: `${process.execPath}|${fakeClaude}`,
    AGY_SDLC_ESTUDIO_REGISTRAR: '0', AGY_SDLC_CODEX_SANDBOX: 'ok', AGY_SDLC_COTA_ORQ_MS: '150',
    ...envExtra,
  };
  for (const [k, v] of Object.entries(novo)) { salvo[k] = process.env[k]; process.env[k] = v; }
  const { iniciarEstudio } = await import('../plugin/estudio/server.mjs');
  const e = await iniciarEstudio(repo, 0);
  const ptys = new Set(); // processos falsos que saem sozinhos: o teste fecha o pty no finally (Terminal.encerrar não mata)
  const iniciarOrq = e.orq.iniciar.bind(e.orq);
  e.orq.iniciar = () => { iniciarOrq(); if (e.orq.proc) ptys.add(e.orq.proc); };
  const H = { 'x-estudio-token': e.token, 'content-type': 'application/json', connection: 'close' };
  const url = `http://127.0.0.1:${e.porta}`;
  const ler = (rel) => { try { return readFileSync(join(repo, '.agy-sdlc', rel), 'utf8'); } catch { return ''; } };
  const jsonl = (rel) => ler(rel).split('\n').filter(Boolean).map((l) => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean);
  return {
    base, repo, e, H, url, ler, jsonl,
    lerReg: () => JSON.parse(ler('orquestrador.json') || '{}'),
    async fim() {
      try { await fetch(`${url}/api/orq/parar`, { method: 'POST', headers: H, body: '{}' }); } catch { /* já parou */ }
      await new Promise((ok) => setTimeout(ok, 400));
      try { e.orq?.parar?.(); } catch { /* já parou */ }
      try { e.fechar(); e.srv?.closeAllConnections?.(); } catch { /* fechando */ }
      await new Promise((ok) => setTimeout(ok, 800));
      for (const p of ptys) { try { p.kill?.(); } catch { /* já saiu */ } }
      for (const [k, v] of Object.entries(salvo)) { if (v === undefined) delete process.env[k]; else process.env[k] = v; }
      try { rmSync(base, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }); } catch { /* temp */ }
    },
  };
}

const codexQuotaDepoisDoEnter = (quota = "You've hit your usage limit. Upgrade to Pro.\n") => `process.stdin.setRawMode?.(true);
process.stdin.resume();
let respondeu = false;
process.stdin.on('data', () => { if (!respondeu) { respondeu = true; process.stdout.write(${JSON.stringify(quota)}); } });
process.stdout.write('PRONTO\\n');
setInterval(() => {}, 1000);
`;

const codexQuotaRealDepoisDoEnter = (base) => `import { appendFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
const codexHome = process.env.CODEX_HOME;
const dir = join(codexHome, 'sessions', '2026', '12', '19');
mkdirSync(dir, { recursive: true });
const rollout = join(dir, 'rollout-2026-12-19T12-00-00-quota.jsonl');
const grava = (obj) => appendFileSync(rollout, JSON.stringify(obj) + '\\n');
const ev = (tipo, extra = {}) => grava({ timestamp: new Date().toISOString(), type: 'event_msg', payload: { type: tipo, turn_id: 't1', ...extra } });
const volta = Math.floor(Date.now() / 1000) + 3600;
writeFileSync(${JSON.stringify(join(base, 'volta.txt'))}, String(volta));
process.stdin.setRawMode?.(true);
process.stdin.resume();
let respondeu = false;
process.stdin.on('data', (d) => {
  if (respondeu || !String(d).includes('\\r')) return;
  respondeu = true;
  process.stdout.write('\\u2022Working(0s \\u2022 esc to interrupt)');
  ev('task_started');
  setTimeout(() => {
    process.stdout.write('\\n\\u25a0 You\\u2019ve hit your usage limit. Visit https://chatgpt.com/settings/usage to purchase more credits or try again at 3:23 PM.\\n');
    ev('token_count', { rate_limits: { primary: { used_percent: 100, resets_at: volta }, secondary: null, rate_limit_reached_type: null } });
    ev('task_complete', { root_turn_id: 't1', last_agent_message: null, error: { message: 'You\\u2019ve hit your usage limit. Visit https://chatgpt.com/settings/usage to purchase more credits or try again at 3:23 PM.', codex_error_info: 'usage_limit_exceeded' }, completed_at: Math.floor(Date.now() / 1000) });
  }, 300);
});
process.stdout.write('OpenAI Codex\\n\\u203a Ask Codex to do anything\\n? for shortcuts\\n');
setInterval(() => {}, 1000);
`;

const MENU_LIMITE_E2E = "You've hit your limit · resets 3pm\nWhat do you want to do?\n❯ 1. Stop and wait for limit to reset\n2. Switch to a different model\nEnter to confirm · Esc to cancel\n";
const claudeQuotaMenuDepoisDoEnter = (menu = MENU_LIMITE_E2E) => `process.stdin.setRawMode?.(true);
process.stdin.resume();
let respondeu = false;
process.stdin.on('data', (d) => { if (!respondeu && String(d).includes('\\r')) { respondeu = true; process.stdout.write(${JSON.stringify(menu)}); } });
process.stdout.write('❯ \\n');
setInterval(() => {}, 1000);
`;
const claudeQuotaMenuEsc = (arq, menu = MENU_LIMITE_E2E) => `import { appendFileSync } from 'node:fs';
process.stdin.setRawMode?.(true);
process.stdin.resume();
let respondeu = false;
process.stdin.on('data', (d) => {
  appendFileSync(${JSON.stringify(arq)}, d);
  const s = String(d);
  if (!respondeu && s.includes('\\r')) { respondeu = true; process.stdout.write(${JSON.stringify(menu)}); }
  else if (s.includes('\\x1b')) { process.stdout.write('❯ \\n' + ' '.repeat(1600) + '\\n'); }
});
process.stdout.write('❯ \\n');
setInterval(() => {}, 1000);
`;
const wsDasRotas = () => createRequire(join(dirname(fileURLToPath(import.meta.url)), '..', 'plugin', 'estudio', 'server.mjs'))('ws').WebSocket;

test('REQ-14: ponta a ponta do Estúdio: Codex falso bate a cota, Claude falso abre e recebe a mensagem, team.json não muda', { timeout: 90000 }, async () => {
  const team = { orquestrador: { motor: 'codex', reserva: { motor: 'claude', modelo: 'sonnet' } } };
  const s = await estudioCotaE2E({
    team,
    codexScript: () => codexQuotaDepoisDoEnter(),
    claudeScript: (base) => receptor(join(base, 'recebido-claude.txt'), '❯ \n'),
  });
  try {
    const antes = readFileSync(join(s.repo, '.agy-sdlc', 'team.json'), 'utf8');
    s.e.orq.iniciar();
    await esperarAte(() => s.e.orq.saidaRecente().includes('PRONTO'), 'prompt do Codex falso');
    await new Promise((r) => setTimeout(r, 150));
    s.e.orq.escrever('\r');
    await esperarAte(() => { try { return s.lerReg().emReserva?.motor === 'claude'; } catch { return false; } }, 'emReserva gravado');
    const recebido = join(s.base, 'recebido-claude.txt');
    await esperarAte(() => existsSync(recebido) && readFileSync(recebido, 'utf8').includes('cota do Codex'), 'mensagem no Claude falso');
    assert.equal(readFileSync(join(s.repo, '.agy-sdlc', 'team.json'), 'utf8'), antes, 'team.json não muda');
    const reg = s.lerReg();
    assert.equal(reg.emReserva.principal, 'codex');
    assert.equal(reg.emReserva.modelo, 'sonnet');
    assert.equal(s.jsonl('alertas.jsonl').filter((a) => a.codigo === 'cota_orquestrador').length, 1);
    await esperarAte(() => s.jsonl('eventos.jsonl').filter((x) => x.tipo === 'orquestrador_reserva').length === 1, 'evento da reserva');
    assert.equal(s.jsonl('eventos.jsonl').filter((x) => x.tipo === 'orquestrador_reserva').length, 1);
    const perfis = await (await fetch(`${s.url}/api/orq/perfis`, { headers: s.H })).json();
    assert.equal(perfis.motor, 'claude', '/api/orq/perfis lê a reserva');
  } finally { await s.fim(); }
});

test('REQ-6: ponta a ponta Codex real: Working e task_started, depois quota e task_complete no rollout, troca e voltaEm é resets_at', { timeout: 90000 }, async () => {
  const team = { orquestrador: { motor: 'codex', reserva: { motor: 'claude', modelo: 'sonnet' } } };
  const s = await estudioCotaE2E({
    team,
    codexScript: (base) => codexQuotaRealDepoisDoEnter(base),
    claudeScript: (base) => receptor(join(base, 'recebido-claude.txt'), '❯ \n'),
  });
  try {
    s.e.orq.iniciar();
    await esperarAte(() => s.e.orq.saidaRecente().includes('Ask Codex to do anything'), 'prompt do Codex falso');
    await new Promise((r) => setTimeout(r, 150));
    s.e.orq.escrever('\r');
    await esperarAte(() => s.e.orq.saidaRecente().includes('Working') && s.e.orq.saidaRecente().includes('usage limit'), 'fluxo real na tela', 15000);
    await esperarAte(() => { try { return s.lerReg().emReserva?.motor === 'claude'; } catch { return false; } }, 'emReserva gravado', 20000);
    const recebido = join(s.base, 'recebido-claude.txt');
    await esperarAte(() => existsSync(recebido) && readFileSync(recebido, 'utf8').includes('cota do Codex'), 'mensagem no Claude falso');
    const volta = Number(readFileSync(join(s.base, 'volta.txt'), 'utf8'));
    const reg = s.lerReg();
    assert.equal(reg.emReserva.principal, 'codex');
    assert.equal(reg.emReserva.modelo, 'sonnet');
    assert.equal(reg.emReserva.voltaEm, new Date(volta * 1000).toISOString(), 'voltaEm é o resets_at');
  } finally { await s.fim(); }
});

test('REQ-14: ponta a ponta da volta ao principal depois de voltaEm, com Codex falso de novo', { timeout: 90000 }, async () => {
  const team = { orquestrador: { motor: 'codex', reserva: { motor: 'claude', modelo: 'sonnet' } } };
  const em = {
    motor: 'claude', modelo: 'sonnet', principal: 'codex',
    desde: new Date(Date.now() - 10000).toISOString(), voltaEm: new Date(Date.now() + 60000).toISOString(), sessaoPrincipal: null,
  };
  const s = await estudioCotaE2E({
    team,
    registro: { emReserva: em, harness: 'claude', sessionId: null },
    codexScript: (base) => receptor(join(base, 'recebido-codex.txt'), '› Ask Codex to do anything\n'),
    claudeScript: (base) => receptor(join(base, 'recebido-claude-volta.txt'), '❯ \n'),
  });
  try {
    const antes = readFileSync(join(s.repo, '.agy-sdlc', 'team.json'), 'utf8');
    s.e.orq.iniciar();
    // O terminal da reserva já abriu: vence a volta e o Estúdio deve retomar o principal.
    const arqReg = join(s.repo, '.agy-sdlc', 'orquestrador.json');
    const regAgora = JSON.parse(readFileSync(arqReg, 'utf8'));
    regAgora.emReserva.voltaEm = new Date(Date.now() - 1000).toISOString();
    writeFileSync(arqReg, JSON.stringify(regAgora));
    await esperarAte(() => { try { return s.lerReg().emReserva === null; } catch { return false; } }, 'emReserva limpo na volta');
    const recebido = join(s.base, 'recebido-codex.txt');
    await esperarAte(() => existsSync(recebido) && readFileSync(recebido, 'utf8').includes('cota do Codex voltou'), 'mensagem no Codex falso');
    assert.equal(s.lerReg().harness, 'codex');
    assert.equal(readFileSync(join(s.repo, '.agy-sdlc', 'team.json'), 'utf8'), antes, 'team.json não muda');
    await esperarAte(() => s.jsonl('eventos.jsonl').filter((x) => x.tipo === 'orquestrador_principal').length === 1, 'evento da volta');
    assert.equal(s.jsonl('eventos.jsonl').filter((x) => x.tipo === 'orquestrador_principal').length, 1);
  } finally { await s.fim(); }
});

const travarEstagio = (repo) => {
  const dir = join(repo, 'specs', 'demo');
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'pipeline.json'), JSON.stringify({ estado: 'rodando', estagio: 'build', tentativa_build: 1, atualizado: new Date().toISOString() }));
  writeFileSync(join(dir, '.lock'), JSON.stringify({ pid: process.pid, inicio: Date.now(), batida: Date.now(), laco: true }));
};

test('D2 (a): sessão que abre já mostrando aviso antigo, sem Enter, não troca', { timeout: 90000 }, async () => {
  const team = { orquestrador: { motor: 'codex', reserva: { motor: 'claude', modelo: 'sonnet' } } };
  const s = await estudioCotaE2E({
    team,
    codexScript: () => `process.stdout.write(${JSON.stringify("You've hit your usage limit. Upgrade to Pro.\n")}); process.stdin.resume(); setInterval(() => {}, 1000);`,
    claudeScript: (base) => receptor(join(base, 'recebido-claude.txt'), '❯ \n'),
  });
  try {
    s.e.orq.iniciar();
    await esperarAte(() => s.e.orq.saidaRecente().includes('usage limit'), 'aviso antigo na tela');
    await new Promise((r) => setTimeout(r, 900));
    assert.equal(s.lerReg().emReserva, undefined);
    assert.equal(s.jsonl('eventos.jsonl').filter((x) => x.tipo === 'orquestrador_reserva').length, 0);
  } finally { await s.fim(); }
});

test('D1: depois de encher o buffer (mais de 600000), a cota ainda é vista pelo contador total', { timeout: 120000 }, async () => {
  const team = { orquestrador: { motor: 'codex', reserva: { motor: 'claude', modelo: 'sonnet' } } };
  const s = await estudioCotaE2E({
    team,
    codexScript: (base) => `import { appendFileSync } from 'node:fs';
process.stdin.setRawMode?.(true);
process.stdin.resume();
let respondeu = false;
process.stdin.on('data', () => { if (!respondeu) { respondeu = true; process.stdout.write(${JSON.stringify("You've hit your usage limit. Upgrade to Pro.\n")}); } });
process.stdout.write('x'.repeat(650000));
appendFileSync(${JSON.stringify(join(base, 'saida-codex.txt'))}, 'FIM\\n');
setInterval(() => {}, 1000);
`,
    claudeScript: (base) => receptor(join(base, 'recebido-claude.txt'), '❯ \n'),
  });
  try {
    const marca = join(s.base, 'saida-codex.txt');
    const saidas = () => { try { return readFileSync(marca, 'utf8').split('\n').filter((l) => l === 'FIM').length; } catch { return 0; } };
    s.e.orq.iniciar();
    await esperarAte(() => saidas() >= 1, 'primeira saída grande');
    assert.ok(s.e.orq.buffer.length >= 600000, 'buffer cheio');
    s.e.orq.parar();
    await esperarAte(() => !s.e.orq.vivo, 'primeiro terminal encerrado', 15000);
    s.e.orq.iniciar();
    await esperarAte(() => saidas() >= 2, 'segunda saída grande');
    await new Promise((r) => setTimeout(r, 150));
    s.e.orq.escrever('\r');
    await esperarAte(() => { try { return s.lerReg().emReserva?.motor === 'claude'; } catch { return false; } }, 'emReserva depois do buffer cheio', 15000);
  } finally { await s.fim(); }
});

test('D5 (b): modo ausente ligado com pendência durante a troca: o Claude falso recebe uma mensagem só', { timeout: 90000 }, async () => {
  const team = { orquestrador: { motor: 'codex', reserva: { motor: 'claude', modelo: 'sonnet' } } };
  const s = await estudioCotaE2E({
    team,
    codexScript: () => codexQuotaDepoisDoEnter(),
    claudeScript: (base) => receptor(join(base, 'recebido-claude.txt'), '❯ \n'),
  });
  try {
    s.e.orq.iniciar();
    await esperarAte(() => s.e.orq.saidaRecente().includes('PRONTO'), 'prompt do Codex falso');
    await new Promise((r) => setTimeout(r, 150));
    writeFileSync(join(s.repo, '.agy-sdlc', 'ausente.json'), JSON.stringify({ desde: new Date(Date.now() - 60000).toISOString(), merge: false, limite_voltas: 3, voltas: 0, assinatura: '', parado: null }));
    mkdirSync(join(s.repo, 'specs', 'demo'), { recursive: true });
    writeFileSync(join(s.repo, 'specs', 'demo', 'pipeline.json'), JSON.stringify({ estado: 'rodando', estagio: 'build', tentativa_build: 1, base: 'main', atualizado: new Date().toISOString() }));
    s.e.orq.escrever('\r');
    await esperarAte(() => { try { return s.lerReg().emReserva?.motor === 'claude'; } catch { return false; } }, 'emReserva gravado');
    const recebido = join(s.base, 'recebido-claude.txt');
    await esperarAte(() => existsSync(recebido) && readFileSync(recebido, 'utf8').includes('cota do Codex'), 'mensagem no Claude falso');
    await new Promise((r) => setTimeout(r, 1500));
    const texto = readFileSync(recebido, 'utf8');
    assert.equal((texto.match(/\[agy-sdlc · reserva\]/g) || []).length, 1);
    assert.ok(!texto.includes('[agy-sdlc · modo ausente]'), 'não manda o continuar automático durante a troca');
  } finally { await s.fim(); }
});

test('G1: TUI vista nesta sessão continua pronta depois de mais de 60000 caracteres sem o prompt', { timeout: 120000 }, async () => {
  const team = { orquestrador: { motor: 'claude' } };
  const s = await estudioCotaE2E({
    team,
    codexScript: () => 'setInterval(() => {}, 1000);',
    claudeScript: (base) => `import { appendFileSync, existsSync } from 'node:fs';
const recebido = ${JSON.stringify(join(base, 'recebido-claude.txt'))};
const marca = ${JSON.stringify(join(base, 'marca-saida.txt'))};
process.stdin.setRawMode?.(true);
process.stdin.resume();
process.stdin.on('data', (d) => appendFileSync(recebido, d));
process.stdout.write('❯ \\n');
const t = setInterval(() => {
  if (!existsSync(marca)) return;
  clearInterval(t);
  process.stdout.write('x'.repeat(61000) + '\\n');
}, 50);
setInterval(() => {}, 1000);
`,
  });
  try {
    const marca = join(s.base, 'marca-saida.txt');
    const recebido = join(s.base, 'recebido-claude.txt');
    s.e.orq.iniciar();
    await esperarAte(() => s.e.orq.saidaRecente().includes('❯'), 'prompt do Claude falso');
    const v = await (await fetch(`${s.url}/api/vigia`, { headers: s.H })).json();
    assert.equal(v.orq.vivo, true);
    writeFileSync(marca, '1');
    await esperarAte(() => s.e.orq.saidaRecente().length >= 60000 && !s.e.orq.saidaRecente().includes('❯'), 'saída longa sem o prompt', 15000);
    const r = await fetch(`${s.url}/api/orq/enviar`, { method: 'POST', headers: s.H, body: JSON.stringify({ texto: 'OLA-DEPOIS-DO-BUFFER' }) });
    assert.equal(r.status, 200);
    await esperarAte(() => existsSync(recebido) && readFileSync(recebido, 'utf8').includes('OLA-DEPOIS-DO-BUFFER'), 'mensagem recebida pelo Claude falso', 15000);
  } finally { await s.fim(); }
});

test('D6 (c): reserva cujo processo falso sai na hora gera alerta de erro para o dono e erro no evento', { timeout: 90000 }, async () => {
  const team = { orquestrador: { motor: 'codex', reserva: { motor: 'claude', modelo: 'sonnet' } } };
  const s = await estudioCotaE2E({
    team,
    codexScript: () => codexQuotaDepoisDoEnter(),
    claudeScript: () => "process.stdout.write('SEGREDO-DA-TELA\n'); process.exit(0);",
  });
  try {
    s.e.orq.iniciar();
    await esperarAte(() => s.e.orq.saidaRecente().includes('PRONTO'), 'prompt do Codex falso');
    await new Promise((r) => setTimeout(r, 150));
    s.e.orq.escrever('\r');
    await esperarAte(() => { try { return s.lerReg().emReserva?.motor === 'claude'; } catch { return false; } }, 'emReserva gravado');
    const falha = () => s.jsonl('alertas.jsonl').filter((a) => a.codigo === 'cota_orquestrador' && /não ficou pronta/i.test(a.detalhe));
    await esperarAte(() => falha().length === 1, 'alerta de falha da reserva', 15000);
    await new Promise((r) => setTimeout(r, 1000));
    const alertas = falha();
    assert.equal(alertas.length, 1);
    assert.match(alertas[0].detalhe, /Claude/);
    const evs = s.jsonl('eventos.jsonl').filter((x) => x.tipo === 'orquestrador_troca_falhou');
    assert.equal(evs.length, 1);
    assert.deepEqual([evs[0].de, evs[0].para], ['codex', 'claude']);
    assert.ok(typeof evs[0].erro === 'string' && evs[0].erro.length > 0 && evs[0].erro.length <= 200);
    assert.ok(!evs[0].erro.includes('SEGREDO-DA-TELA'));
    assert.equal(s.jsonl('eventos.jsonl').filter((x) => x.tipo === 'orquestrador_reserva').length, 1);
  } finally { await s.fim(); }
});

test('D7: com team.laco hub o estágio vivo não trava a troca; sem ele, continua travando', { timeout: 120000 }, async () => {
  const reserva = { motor: 'claude', modelo: 'sonnet' };
  const hub = await estudioCotaE2E({
    team: { laco: 'hub', orquestrador: { motor: 'codex', reserva } },
    codexScript: () => codexQuotaDepoisDoEnter(),
    claudeScript: (base) => receptor(join(base, 'recebido-claude.txt'), '❯ \n'),
  });
  try {
    travarEstagio(hub.repo);
    hub.e.orq.iniciar();
    await esperarAte(() => hub.e.orq.saidaRecente().includes('PRONTO'), 'prompt do Codex falso');
    await new Promise((r) => setTimeout(r, 150));
    hub.e.orq.escrever('\r');
    await esperarAte(() => { try { return hub.lerReg().emReserva?.motor === 'claude'; } catch { return false; } }, 'emReserva com laco hub', 15000);
  } finally { await hub.fim(); }

  const laco = await estudioCotaE2E({
    team: { orquestrador: { motor: 'codex', reserva } },
    codexScript: () => codexQuotaDepoisDoEnter(),
    claudeScript: (base) => receptor(join(base, 'recebido-claude.txt'), '❯ \n'),
  });
  try {
    travarEstagio(laco.repo);
    laco.e.orq.iniciar();
    await esperarAte(() => laco.e.orq.saidaRecente().includes('PRONTO'), 'prompt do Codex falso');
    await new Promise((r) => setTimeout(r, 150));
    laco.e.orq.escrever('\r');
    await esperarAte(() => laco.e.orq.limiteVisto > 0, 'cota vista e pendente com a trava do estágio', 15000);
    assert.equal(laco.lerReg().emReserva, undefined, 'preso pela trava do estágio');
    rmSync(join(laco.repo, 'specs', 'demo', '.lock'), { force: true });
    await esperarAte(() => { try { return laco.lerReg().emReserva?.motor === 'claude'; } catch { return false; } }, 'troca depois de soltar a trava do estágio', 15000);
  } finally { await laco.fim(); }
});

test('E1 (a): ponta a ponta Claude falso com menu de limite troca para a reserva Codex e recebe a mensagem', { timeout: 90000 }, async () => {
  const team = { orquestrador: { motor: 'claude', reserva: { motor: 'codex', modelo: 'gpt-5-codex' } } };
  const s = await estudioCotaE2E({
    team,
    codexScript: (base) => receptor(join(base, 'recebido-codex.txt'), '› Ask Codex to do anything\n'),
    claudeScript: () => claudeQuotaMenuDepoisDoEnter(),
  });
  try {
    s.e.orq.iniciar();
    await esperarAte(() => s.e.orq.saidaRecente().includes('❯'), 'prompt do Claude falso');
    s.e.orq.escrever('\r');
    await esperarAte(() => { try { return s.lerReg().emReserva?.motor === 'codex'; } catch { return false; } }, 'emReserva codex');
    const recebido = join(s.base, 'recebido-codex.txt');
    await esperarAte(() => existsSync(recebido) && readFileSync(recebido, 'utf8').includes('cota do Claude'), 'mensagem no Codex falso');
    assert.equal(s.lerReg().emReserva.principal, 'claude');
    await esperarAte(() => s.jsonl('eventos.jsonl').filter((x) => x.tipo === 'orquestrador_reserva').length === 1, 'evento da reserva');
    assert.equal(s.jsonl('eventos.jsonl').filter((x) => x.tipo === 'orquestrador_reserva').length, 1);
  } finally { await s.fim(); }
});

test('E1 (b): sem reserva o menu de limite recebe um único ESC, o terminal fica aberto e o despertar é agendado', { timeout: 90000 }, async () => {
  const team = { orquestrador: { motor: 'claude' } };
  const s = await estudioCotaE2E({
    team,
    codexScript: () => 'setInterval(() => {}, 1000);',
    claudeScript: (base) => claudeQuotaMenuEsc(join(base, 'recebido-claude.txt')),
  });
  try {
    const recebido = join(s.base, 'recebido-claude.txt');
    s.e.orq.iniciar();
    await esperarAte(() => s.e.orq.saidaRecente().includes('❯'), 'prompt do Claude falso');
    s.e.orq.escrever('\r');
    await esperarAte(() => existsSync(recebido) && readFileSync(recebido, 'utf8').includes('\x1b'), 'ESC no Claude falso', 15000);
    const despertar = () => { try { return JSON.parse(s.ler('despertadores.json')); } catch { return []; } };
    await esperarAte(() => despertar().some((d) => String(d.nota).startsWith('[cota-orquestrador]')), 'despertar agendado', 15000);
    assert.equal(s.e.orq.vivo, true, 'terminal continua aberto');
    assert.equal((readFileSync(recebido, 'utf8').match(/\x1b/g) || []).length, 1, 'um único ESC');
    assert.equal(s.lerReg().emReserva, undefined);
  } finally { await s.fim(); }
});

test('E5 (c): parar do dono durante a troca deixa o terminal fechado e paradoPeloDono no registro', { timeout: 90000 }, async () => {
  const team = { orquestrador: { motor: 'claude', reserva: { motor: 'codex', modelo: 'gpt-5-codex' } } };
  const s = await estudioCotaE2E({
    team,
    codexScript: (base) => receptor(join(base, 'recebido-codex.txt'), '› Ask Codex to do anything\n'),
    claudeScript: () => claudeQuotaMenuDepoisDoEnter(),
  });
  try {
    s.e.orq.iniciar();
    await esperarAte(() => s.e.orq.saidaRecente().includes('❯'), 'prompt do Claude falso');
    s.e.orq.escrever('\r');
    await esperarAte(() => { try { return s.lerReg().emReserva?.motor === 'codex'; } catch { return false; } }, 'emReserva codex');
    await esperarAte(() => s.e.orq.trocando === true, 'troca em curso');
    const r = await fetch(`${s.url}/api/orq/parar`, { method: 'POST', headers: s.H, body: '{}' });
    assert.equal(r.status, 200);
    await esperarAte(() => s.e.orq.trocando === false, 'troca encerrada após o dono parar', 15000);
    assert.equal(s.e.orq.vivo, false, 'terminal fica fechado');
    const reg = s.lerReg();
    assert.ok(reg.paradoPeloDono, 'paradoPeloDono continua no registro');
    assert.equal(reg.emReserva?.motor, 'codex');
    assert.equal(s.jsonl('alertas.jsonl').filter((a) => /não ficou pronta|não ficou pronto/i.test(a.detalhe)).length, 0, 'sem alerta de erro');
  } finally { await s.fim(); }
});

test('E4 (d): enviar e iniciar recusam na troca; alerta do hub chega depois, inteiro e uma vez só', { timeout: 120000 }, async () => {
  const team = { orquestrador: { motor: 'claude', reserva: { motor: 'codex', modelo: 'gpt-5-codex' } } };
  const s = await estudioCotaE2E({
    team,
    codexScript: (base) => receptor(join(base, 'recebido-codex.txt'), '› Ask Codex to do anything\n'),
    claudeScript: () => claudeQuotaMenuDepoisDoEnter(),
  });
  try {
    const recebido = join(s.base, 'recebido-codex.txt');
    s.e.orq.iniciar();
    await esperarAte(() => s.e.orq.saidaRecente().includes('❯'), 'prompt do Claude falso');
    s.e.orq.escrever('\r');
    await esperarAte(() => { try { return s.lerReg().emReserva?.motor === 'codex'; } catch { return false; } }, 'emReserva codex');
    await esperarAte(() => s.e.orq.trocando === true, 'troca em curso');
    const msg = 'o Estúdio está trocando o orquestrador por causa da cota: tente de novo em um minuto';
    const env = await fetch(`${s.url}/api/orq/enviar`, { method: 'POST', headers: s.H, body: JSON.stringify({ texto: 'oi' }) });
    assert.equal(env.status, 409);
    assert.equal((await env.json()).erro, msg);
    const ws = new (wsDasRotas())(`ws://127.0.0.1:${s.e.porta}/api/terminal?id=orq&t=${s.e.token}`);
    try {
      const erroWs = await new Promise((ok, falha) => {
        const t = setTimeout(() => falha(new Error('sem erro do aoPedirInicio no WS')), 5000);
        ws.on('open', () => ws.send(JSON.stringify({ tipo: 'iniciar' })));
        ws.on('message', (raw) => { try { const m = JSON.parse(String(raw)); if (m.tipo === 'erro') { clearTimeout(t); ok(m); } } catch { /* outra mensagem */ } });
        ws.on('error', falha);
      });
      assert.equal(erroWs.texto, msg);
    } finally { ws.close(); }
    const alerta = await fetch(`${s.url}/api/orq/alerta`, {
      method: 'POST', headers: s.H,
      body: JSON.stringify({ codigo: 'aviso', nivel: 'info', slug: 'demo', run: 'r1', agente: 'dev-1', detalhe: 'ALERTA-UNICO-DURANTE-A-TROCA', acao: 'seguir' }),
    });
    assert.equal(alerta.status, 200);
    await esperarAte(() => {
      try { const x = readFileSync(recebido, 'utf8'); return x.includes('cota do Claude') && x.includes('ALERTA-UNICO-DURANTE-A-TROCA'); } catch { return false; }
    }, 'alerta entregue depois da troca', 45000);
    const texto = readFileSync(recebido, 'utf8');
    assert.ok(texto.indexOf('cota do Claude') < texto.indexOf('ALERTA-UNICO-DURANTE-A-TROCA'), 'alerta depois da troca');
    assert.equal((texto.match(/ALERTA-UNICO-DURANTE-A-TROCA/g) || []).length, 1, 'uma vez só');
    assert.ok(texto.includes('O que fazer: seguir.'), 'alerta inteiro');
    assert.ok(texto.includes('[agy-sdlc · alerta info] dev-1 (demo, r1) — aviso'), 'cabeçalho do alerta');
  } finally { await s.fim(); }
});

test('D8: no modo de teste a cota não roda e a volta com terminal fechado não altera orquestrador.json', { timeout: 90000 }, async () => {
  const team = { orquestrador: { motor: 'codex', reserva: { motor: 'claude', modelo: 'sonnet' } } };
  const em = { motor: 'claude', modelo: 'sonnet', principal: 'codex', desde: new Date(Date.now() - 10000).toISOString(), voltaEm: new Date(Date.now() - 1000).toISOString(), sessaoPrincipal: null };
  const s = await estudioCotaE2E({
    team,
    registro: { emReserva: em, harness: 'claude', sessionId: null },
    envExtra: { AGY_ESTUDIO_MODO_TESTE: '1', AGY_SDLC_COTA_ORQ_MS: '100' },
    codexScript: () => 'setInterval(() => {}, 1000);',
    claudeScript: () => 'setInterval(() => {}, 1000);',
  });
  try {
    const arq = join(s.repo, '.agy-sdlc', 'orquestrador.json');
    const antes = readFileSync(arq, 'utf8');
    await new Promise((r) => setTimeout(r, 800));
    assert.equal(readFileSync(arq, 'utf8'), antes);
    assert.equal(s.jsonl('eventos.jsonl').filter((x) => x.tipo === 'orquestrador_principal').length, 0);
  } finally { await s.fim(); }
});

test('REQ-3: anotarSessao copia o id para o registro antes de montar emReserva; falha não interrompe a troca', async () => {
  const c = montarControle({
    reg: { harness: 'codex', sessionId: null },
    tela: CODEX_COTA, buffer: 'x',
    anotarSessao: () => { c.estado.reg = { ...c.estado.reg, sessionId: 'sessao-recem-nascida' }; },
  });
  const [r1, r2] = await duasChecagens(c);
  assert.equal(r1, 'primeira');
  assert.equal(r2, 'reserva');
  assert.equal(c.estado.reg.emReserva.sessaoPrincipal, 'sessao-recem-nascida');
  assert.equal(c.calls.paradas.length, 1);

  let chamadas = 0;
  const falha = montarControle({
    reg: { harness: 'codex', sessionId: null },
    tela: CODEX_COTA, buffer: 'x',
    anotarSessao: () => { chamadas += 1; throw new Error('ponte fora do ar'); },
  });
  const [f1, f2] = await duasChecagens(falha);
  assert.equal(chamadas, 1);
  assert.equal(f1, 'primeira');
  assert.equal(f2, 'reserva');
  assert.equal(falha.estado.reg.emReserva.motor, 'claude');
  assert.equal(falha.estado.reg.emReserva.sessaoPrincipal, null);
  assert.equal(falha.calls.paradas.length, 1);
  assert.equal(falha.estado.envioManual, false);
});
