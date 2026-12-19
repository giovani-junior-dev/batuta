// Retomada do orquestrador por erro de API nos três harnesses (Claude pela transcrição; Codex e agy pela tela).
import './home-temp.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { TEXTOS } from '../plugin/hub/lib/vigia-textos.mjs';
import { criarFonteErroApi, criarRetomadaApi, erroDeApiNaTela, ultimoTurnoCodex } from '../plugin/estudio/orq-api-erro.mjs';

const AQUI = dirname(fileURLToPath(import.meta.url));
const ler = (rel) => readFileSync(join(AQUI, '..', rel), 'utf8');

test('A1: todo código que recusaAcordar devolve tem texto nos três idiomas', () => {
  const fonte = ler('plugin/estudio/server.mjs');
  const m = /function recusaAcordar\(\) \{([\s\S]*?)\n  \}/.exec(fonte);
  assert.ok(m, 'recusaAcordar encontrada');
  const codigos = [...m[1].matchAll(/return\s+[^;\n]*?'([a-z_]+)'/g)].map((x) => x[1]);
  assert.ok(codigos.includes('troca'), `códigos lidos: ${codigos.join(', ')}`);
  for (const idioma of ['pt', 'en', 'es']) {
    for (const c of codigos) assert.ok(TEXTOS[idioma][`rec.${c}`], `falta rec.${c} em ${idioma}`);
  }
});

const CODEX_ERROS = [
  'stream disconnected before completion: connection reset',
  'exceeded retry limit, last status: 503',
  "We're currently experiencing high demand, which may cause temporary errors.",
  'Selected model is at capacity. Please try a different model.',
];
const AGY_ERROS = [
  'Agent execution terminated due to error.',
  'Our servers are experiencing high traffic right now, please try again in a minute.',
  '⚠ Gemini (code 503)',
];

test('REQ-1: erroDeApiNaTela reconhece só as mensagens de erro de API de cada harness, com ou sem espaços', () => {
  for (const tela of CODEX_ERROS) {
    for (const s of [tela, tela.replace(/\s+/g, '')]) {
      const e = erroDeApiNaTela(`› Ask Codex to do anything\n${s}\n? for shortcuts`, 'codex');
      assert.ok(e, `codex: ${s}`);
      assert.ok(e.texto.length > 0 && e.texto.length <= 200);
      assert.doesNotMatch(e.texto, /[\r\n]/);
      assert.equal(erroDeApiNaTela(tela, 'agy'), null, 'mensagem do Codex não vale no agy');
      assert.equal(erroDeApiNaTela(tela, 'claude'), null, 'Claude lê a transcrição');
    }
  }
  for (const tela of AGY_ERROS) {
    for (const s of [tela, tela.replace(/\s+/g, '')]) {
      const e = erroDeApiNaTela(`> \n${s}\n? for shortcuts`, 'agy');
      assert.ok(e, `agy: ${s}`);
      assert.ok(e.texto.length > 0 && e.texto.length <= 200);
      assert.doesNotMatch(e.texto, /[\r\n]/);
      assert.equal(erroDeApiNaTela(tela, 'codex'), null, 'mensagem do agy não vale no Codex');
      assert.equal(erroDeApiNaTela(tela, 'claude'), null);
    }
  }
  assert.equal(erroDeApiNaTela('conversa comum sobre stream disconnected', 'codex'), null);
  assert.equal(erroDeApiNaTela('Agent execution terminated normally.', 'agy'), null);
  assert.equal(erroDeApiNaTela('', 'codex'), null);
  assert.equal(erroDeApiNaTela(null, 'agy'), null);
  assert.equal(erroDeApiNaTela(CODEX_ERROS[0], null), null);
  // Só o fim da tela conta: mensagem antiga empurrada para cima não volta.
  const antiga = `${CODEX_ERROS[0]}\n${'conversa normal '.repeat(300)}`;
  assert.equal(erroDeApiNaTela(antiga, 'codex'), null);
  // Tentativas do próprio Codex ainda são trabalho, não fim de turno.
  assert.equal(erroDeApiNaTela(`${CODEX_ERROS[0]}\nReconnecting... 1/5\nesc to interrupt`, 'codex'), null);
  assert.equal(erroDeApiNaTela('Reconnecting... 2/5\nstream disconnected before completion\nesc to interrupt', 'codex'), null);
  // Texto devolvido é uma linha e cabe em 200 caracteres.
  const longo = erroDeApiNaTela(`stream disconnected before completion: ${'x'.repeat(400)}`, 'codex');
  assert.ok(longo && longo.texto.length <= 200);
  assert.doesNotMatch(longo.texto, /[\r\n]/);
});

test('REQ-2: cota, login e códigos 400/401/403/404 não são erro de API', () => {
  const codexCota = `${CODEX_ERROS[0]}\nYou've hit your usage limit. Upgrade to Pro`;
  assert.equal(erroDeApiNaTela(codexCota, 'codex'), null, 'cota do Codex não é retomada');
  const agyCota = `${AGY_ERROS[0]}\n⚠ Individual quota reached. Please upgrade your subscription. Resets in 1h17m43s.`;
  assert.equal(erroDeApiNaTela(agyCota, 'agy'), null, 'cota do agy não é retomada');

  const login = `${CODEX_ERROS[0]}\nError: Your access token could not be refreshed because your refresh token was already used. Please log out and sign in again.`;
  assert.equal(erroDeApiNaTela(login, 'codex'), null, 'login vencido não é retomado');

  for (const codigo of [400, 401, 403, 404]) {
    assert.equal(erroDeApiNaTela(`⚠ Modelo (code ${codigo})`, 'agy'), null, `agy ${codigo}`);
    assert.equal(erroDeApiNaTela(`exceeded retry limit, last status: ${codigo}`, 'codex'), null, `codex ${codigo}`);
    assert.equal(erroDeApiNaTela(`stream disconnected before completion: HTTP ${codigo}`, 'codex'), null, `codex HTTP ${codigo}`);
  }
});

const T0 = Date.parse('2026-12-19T12:00:00Z');
const evTurno = (tipo, ms, extra = {}) => JSON.stringify({
  timestamp: new Date(ms).toISOString(), type: 'event_msg', payload: { type: tipo, ...extra },
});

const LINHA_ERRO_CODEX = '{"timestamp":"2026-12-19T12:21:10.123Z","type":"event_msg","payload":{"type":"task_complete","root_turn_id":"t1","turn_id":"t1","last_agent_message":null,"error":{"message":"stream disconnected before completion: Transport error: network error: error decoding response body","codex_error_info":"other"},"started_at":1797693660,"completed_at":1797693670,"duration_ms":9800}}';
const LINHA_COTA_CODEX = '{"timestamp":"2026-12-19T12:25:00.000Z","type":"event_msg","payload":{"type":"task_complete","root_turn_id":"t2","turn_id":"t2","last_agent_message":null,"error":{"message":"You’ve hit your usage limit. try again at 3:23 PM.","codex_error_info":"usage_limit_exceeded"},"started_at":1797693900,"completed_at":1797693910,"duration_ms":10000}}';

test('H1: ultimoTurnoCodex devolve o último evento de turno do rollout com erro, tempo e turnId', () => {
  const erro = ultimoTurnoCodex([evTurno('turn_aborted', T0, { turn_id: 't0' }), LINHA_ERRO_CODEX].join('\n'));
  assert.equal(erro.tipo, 'task_complete');
  assert.equal(erro.turnId, 't1');
  assert.equal(erro.t, 1797693670000);
  assert.equal(erro.temCampoErro, true);
  assert.equal(erro.erro.info, 'other');
  assert.match(erro.erro.mensagem, /^stream disconnected before completion/);
  assert.equal(erro.erro.status, undefined);

  const cota = ultimoTurnoCodex(LINHA_COTA_CODEX);
  assert.equal(cota.erro.info, 'usage_limit_exceeded');
  assert.match(cota.erro.mensagem, /usage limit/);
  assert.equal(cota.t, 1797693910000);
  assert.equal(cota.temCampoErro, true);

  const infoObjeto = ultimoTurnoCodex(evTurno('task_complete', T0 + 1000, {
    turn_id: 't3',
    error: { message: 'falhou', codex_error_info: { http_connection_failed: { http_status_code: 503 } } },
    completed_at: Math.floor((T0 + 1000) / 1000),
  }));
  assert.equal(infoObjeto.erro.info, 'http_connection_failed');
  assert.equal(infoObjeto.erro.status, 503);
  assert.equal(infoObjeto.t, T0 + 1000);

  const ok = ultimoTurnoCodex(evTurno('task_complete', T0 + 2000, { turn_id: 't4', last_agent_message: 'pronto' }));
  assert.equal(ok.tipo, 'task_complete');
  assert.equal(ok.turnId, 't4');
  assert.equal(ok.t, T0 + 2000);
  assert.equal(ok.temCampoErro, false);
  assert.equal(ok.erro, null);

  const iniciado = ultimoTurnoCodex(evTurno('task_started', T0, { turn_id: 't5' }));
  assert.equal(iniciado.tipo, 'task_started');
  assert.equal(iniciado.turnId, 't5');
  assert.equal(iniciado.t, T0);
  assert.equal(iniciado.temCampoErro, false);
  assert.equal(iniciado.erro, null);

  const abortado = ultimoTurnoCodex(evTurno('turn_aborted', T0 + 3000, { turn_id: 't6', reason: 'interrupted' }));
  assert.equal(abortado.tipo, 'turn_aborted');
  assert.equal(abortado.turnId, 't6');

  // Só o último evento de turno conta; outros eventos e lixo são ignorados.
  const ultimo = ultimoTurnoCodex([
    LINHA_ERRO_CODEX,
    JSON.stringify({ timestamp: new Date(T0 + 5000).toISOString(), type: 'event_msg', payload: { type: 'token_count' } }),
    evTurno('task_started', T0 + 6000, { turn_id: 't7' }),
  ].join('\n'));
  assert.equal(ultimo.tipo, 'task_started');
  assert.equal(ultimo.turnId, 't7');
  assert.equal(ultimoTurnoCodex('lixo\n{quebrado'), null);
  assert.equal(ultimoTurnoCodex(''), null);
  assert.equal(ultimoTurnoCodex(null), null);
});

function fonteCodex({ rollout = null, tela = '', marca = 10, agora = T0, harness = 'codex', inicio = undefined } = {}) {
  const estado = { rollout, tela, marca, agora, harness, inicio };
  const f = criarFonteErroApi({
    harness: () => estado.harness,
    marca: () => estado.marca,
    lerRollout: () => estado.rollout,
    lerTela: () => estado.tela,
    relogio: () => estado.agora,
    inicio: () => estado.inicio,
  });
  return { f, estado };
}

test('H2: no Codex a fonte é o rollout: erro retomável retoma; cota, 4xx, task_started, aborted e complete ok não', () => {
  for (const info of ['server_overloaded', 'internal_server_error', 'http_connection_failed', 'response_stream_connection_failed', 'response_stream_disconnected', 'response_too_many_failed_attempts']) {
    const rollout = [
      evTurno('task_started', T0 - 1000, { turn_id: 'tx' }),
      evTurno('task_complete', T0, { turn_id: 'tx', error: { message: 'falha', codex_error_info: info }, last_agent_message: null }),
    ].join('\n');
    const e = fonteCodex({ rollout }).f();
    assert.ok(e, info);
    assert.equal(e.chave, 'codex:tx');
    assert.equal(e.t, T0);
    assert.equal(e.texto, 'falha');
  }
  const obj503 = evTurno('task_complete', T0, { turn_id: 't9', error: { message: 'conexao', codex_error_info: { http_connection_failed: { http_status_code: 503 } } } });
  assert.equal(fonteCodex({ rollout: obj503 }).f().chave, 'codex:t9');
  const obj400 = evTurno('task_complete', T0, { turn_id: 't9', error: { message: 'conexao', codex_error_info: { http_connection_failed: { http_status_code: 400 } } } });
  assert.equal(fonteCodex({ rollout: obj400 }).f(), null);

  assert.deepEqual(fonteCodex({ rollout: LINHA_ERRO_CODEX }).f(), {
    chave: 'codex:t1',
    t: 1797693670000,
    texto: 'stream disconnected before completion: Transport error: network error: error decoding response body',
  });
  const otherRuim = evTurno('task_complete', T0, { turn_id: 't3', error: { message: 'algum problema novo', codex_error_info: 'other' } });
  assert.equal(fonteCodex({ rollout: otherRuim }).f(), null);

  for (const info of ['usage_limit_exceeded', 'unauthorized', 'context_length_exceeded', 'invalid_request_error', 'desconhecido', null]) {
    const r = evTurno('task_complete', T0, { turn_id: 't4', error: { message: CODEX_ERROS[0], codex_error_info: info } });
    assert.equal(fonteCodex({ rollout: r, tela: `■ ${CODEX_ERROS[0]}` }).f(), null, String(info));
  }
  assert.equal(fonteCodex({ rollout: LINHA_COTA_CODEX, tela: `■ ${CODEX_ERROS[0]}` }).f(), null, 'cota do rollout não cai na tela');

  assert.equal(fonteCodex({ rollout: evTurno('task_started', T0, { turn_id: 't5' }), tela: `■ ${CODEX_ERROS[0]}` }).f(), null);
  assert.equal(fonteCodex({ rollout: evTurno('turn_aborted', T0, { turn_id: 't6' }), tela: `■ ${CODEX_ERROS[0]}` }).f(), null);
  assert.equal(fonteCodex({ rollout: evTurno('task_complete', T0, { turn_id: 't7', last_agent_message: 'ok' }), tela: `■ ${CODEX_ERROS[0]}` }).f(), null);

  const tela = `Reconnecting... 1/2(0s • esc to interrupt)\r\n  └ Stream disconneced befoe completion: x\r\n■ ${CODEX_ERROS[0]}`;
  const daTela = fonteCodex({ rollout: null, tela, marca: 42 }).f();
  assert.ok(daTela);
  assert.equal(daTela.chave, 'codex:42');
  assert.equal(daTela.t, T0);
  assert.match(daTela.texto, /stream disconnected before completion/);
  const antigo = evTurno('task_complete', T0, { turn_id: 't8' });
  assert.equal(fonteCodex({ rollout: antigo, tela, marca: 43 }).f().chave, 'codex:43');
});

test('REQ-7: no Codex o erro do rollout só vale se terminou depois do início desta sessão (tolera 1 s)', () => {
  const inicio = new Date(T0).toISOString();
  const comErro = (ms, turno = 't1') => evTurno('task_complete', ms, {
    turn_id: turno,
    error: { message: CODEX_ERROS[0], codex_error_info: 'other' },
    completed_at: Math.floor(ms / 1000),
  });
  assert.equal(fonteCodex({ rollout: comErro(T0 - 60000), inicio }).f(), null, 'erro de ontem não retoma');
  assert.equal(fonteCodex({ rollout: comErro(T0 - 2000), inicio }).f(), null, 'quase 2 s antes não retoma');
  const noLimite = fonteCodex({ rollout: comErro(T0 - 1000), inicio }).f();
  assert.ok(noLimite, '1 s antes ainda conta (completed_at em segundos inteiros)');
  assert.equal(noLimite.chave, 'codex:t1');
  const depois = fonteCodex({ rollout: comErro(T0 + 2000), inicio }).f();
  assert.ok(depois);
  assert.equal(depois.chave, 'codex:t1');
  // Sem inicio injetado (compatibilidade), o erro do rollout continua valendo.
  assert.ok(fonteCodex({ rollout: comErro(T0 - 60000) }).f());
  // A função também aceita início em ms.
  assert.equal(fonteCodex({ rollout: comErro(T0 - 60000), inicio: T0 }).f(), null);
});

test('H3: na tela, esc/reconnecting só são trabalho depois da última mensagem de erro', () => {
  const fluxo = 'Reconnecting... 1/2(0s • esc to interrupt)\r\n  └ Stream disconneced befoe completion: connection reset\r\n■ stream disconnected before completion: Transport error: network error';
  const e = erroDeApiNaTela(fluxo, 'codex');
  assert.ok(e, 'fluxo real do Codex com Reconnecting e esc antes do erro');
  assert.match(e.texto, /stream disconnected before completion: Transport error/);
  const fluxoAgy = 'esc to cancel\nReconnecting... 1/2\nAgent execution terminated due to error.';
  const a = erroDeApiNaTela(fluxoAgy, 'agy');
  assert.ok(a, 'agy com trabalho antes do erro');
  assert.equal(a.texto.replace(/\s+/g, '').toLowerCase(), AGY_ERROS[0].replace(/\s+/g, '').toLowerCase());

  assert.equal(erroDeApiNaTela(`■ ${CODEX_ERROS[0]}\nReconnecting... 2/5`, 'codex'), null);
  assert.equal(erroDeApiNaTela(`■ ${CODEX_ERROS[0]}\nesc to interrupt`, 'codex'), null);
  assert.equal(erroDeApiNaTela(`${AGY_ERROS[0]}\nesc to cancel`, 'agy'), null);
  assert.equal(erroDeApiNaTela(`${AGY_ERROS[0]}\nReconnecting... 1/5`, 'agy'), null);
  assert.ok(erroDeApiNaTela(`■ ${CODEX_ERROS[0]}\r\nesc to interrupt\r\n■ ${CODEX_ERROS[0]}`, 'codex'));
});

test('H4: na tela, t é a primeira vez que o erro foi visto para aquela marca e zera ao voltar a trabalhar ou trocar a marca', () => {
  const erroTela = `Reconnecting... 1/2(0s • esc to interrupt)\r\n■ ${CODEX_ERROS[0]}`;
  const s = fonteCodex({ rollout: null, tela: erroTela, marca: 7, agora: T0 });
  const e1 = s.f();
  assert.equal(e1.t, T0);
  assert.equal(e1.chave, 'codex:7');
  s.estado.agora = T0 + 90000;
  s.estado.tela = `${erroTela}\n? for shortcuts`;
  assert.equal(s.f().t, T0, 'redesenho não zera a contagem');
  s.estado.agora = T0 + 130000;
  assert.equal(s.f().t, T0);
  s.estado.agora = T0 + 140000;
  s.estado.tela = `${erroTela}\nesc to interrupt`;
  assert.equal(s.f(), null, 'voltou a trabalhar');
  s.estado.agora = T0 + 150000;
  s.estado.tela = erroTela;
  assert.equal(s.f().t, T0 + 150000, 'recomeça ao voltar o erro');
  s.estado.agora = T0 + 160000;
  s.estado.marca = 8;
  const outra = s.f();
  assert.equal(outra.chave, 'codex:8');
  assert.equal(outra.t, T0 + 160000);

  const ag = criarFonteErroApi({ harness: () => 'agy', marca: () => 3, lerRollout: () => null, lerTela: () => AGY_ERROS[0], relogio: () => T0 });
  assert.deepEqual(ag(), { chave: 'agy:3', t: T0, texto: AGY_ERROS[0] });
});

function montarFonte({ erros = [], agora = T0, harness = 'codex', recusa = null, teto = 3 } = {}) {
  const estado = { erro: null, agora, recusa, harness };
  const enviados = []; const eventos = []; const avisos = [];
  const r = criarRetomadaApi({
    fonte: () => estado.erro,
    harness: () => estado.harness,
    relogio: () => estado.agora,
    teto,
    enviar: async (t) => { enviados.push(t); },
    recusa: () => estado.recusa,
    registrar: (o) => eventos.push(o),
    avisar: (t) => avisos.push(t),
  });
  return { r, estado, enviados, eventos, avisos };
}

test('REQ-4/5: fonte injetada usa a mesma regra de espera, marca única por Enter, teto e evento com harness', async () => {
  const t = montarFonte({ harness: 'codex' });
  t.estado.erro = { chave: 'codex:10', t: T0, texto: 'stream disconnected before completion' };
  t.estado.agora = T0 + 60000;
  assert.equal(await t.r.tocar(), 'cedo', 'menos de 2 min');
  t.estado.agora = T0 + 60000 * 3;
  assert.equal(await t.r.tocar(), 'retomado');
  assert.equal(t.enviados.length, 1);
  assert.match(t.enviados[0], /Continue de onde parou/);
  assert.equal(t.eventos[0].tipo, 'orquestrador_retomado_api');
  assert.equal(t.eventos[0].resultado, 'enviado');
  assert.equal(t.eventos[0].harness, 'codex');
  assert.equal(await t.r.tocar(), 'ja_retomado', 'mesma marca (repintada) não retoma de novo');
  assert.equal(t.enviados.length, 1);
  // Novo Enter = nova marca; o erro novo depois da retomada conta.
  t.estado.erro = { chave: 'codex:20', t: T0 + 3 * 60000, texto: 'stream disconnected before completion' };
  t.estado.agora += 3 * 60000;
  assert.equal(await t.r.tocar(), 'retomado');
  assert.equal(t.enviados.length, 2);
  assert.equal(t.eventos[1].harness, 'codex');

  // Recusa (trabalhando, dono digitando, pergunta, troca por cota, parado pelo dono) não gasta a retomada.
  const r = montarFonte({ harness: 'agy' });
  r.estado.erro = { chave: 'agy:30', t: T0, texto: 'Agent execution terminated due to error.' };
  r.estado.agora = T0 + 3 * 60000;
  for (const motivo of ['ocupado', 'digitando', 'pergunta', 'troca', 'dono']) {
    r.estado.recusa = motivo;
    assert.equal(await r.r.tocar(), `recusado:${motivo}`);
  }
  assert.equal(r.enviados.length, 0);
  r.estado.recusa = null;
  assert.equal(await r.r.tocar(), 'retomado');
  assert.equal(r.eventos[0].harness, 'agy');

  // Teto e janela iguais aos do Claude, com aviso único e harness no evento.
  const c = montarFonte({ teto: 2 });
  for (let i = 0; i < 4; i++) {
    const quando = T0 + (i + 1) * 5 * 60000;
    c.estado.erro = { chave: `codex:${i}`, t: quando - 4 * 60000, texto: 'stream disconnected before completion' };
    c.estado.agora = quando;
    c.estado.res = await c.r.tocar();
    assert.ok(['retomado', 'teto'].includes(c.estado.res));
  }
  assert.equal(c.enviados.length, 2);
  assert.equal(c.avisos.length, 1);
  assert.equal(c.eventos.filter((e) => e.resultado === 'teto').length, 2);
  assert.ok(c.eventos.every((e) => e.harness === 'codex'));
});

test('REQ-7: agy pela função pura devolve as mensagens da tela e ignora as demais', () => {
  for (const tela of AGY_ERROS) {
    const e = erroDeApiNaTela(`${tela}\n> \n? for shortcuts`, 'agy');
    assert.ok(e, tela);
    assert.equal(e.texto.replace(/\s+/g, '').toLowerCase(), tela.replace(/\s+/g, '').toLowerCase());
  }
  for (const tela of CODEX_ERROS) assert.equal(erroDeApiNaTela(tela, 'agy'), null, tela);
});

async function estudioFakeCodex(script) {
  const base = mkdtempSync(join(tmpdir(), 'agy-retomada-'));
  const casa = join(base, 'casa'); mkdirSync(casa);
  const repo = join(base, 'repo'); mkdirSync(join(repo, '.agy-sdlc'), { recursive: true });
  writeFileSync(join(repo, '.agy-sdlc', 'team.json'), JSON.stringify({ orquestrador: { motor: 'codex' } }));
  const auth = join(base, 'auth-teste.json'); writeFileSync(auth, 'conteudo-teste');
  const recebido = join(base, 'recebido.txt'); writeFileSync(recebido, '');
  const fake = join(base, 'codex-falso.mjs');
  writeFileSync(fake, script({ recebido }));
  const salvo = {};
  const env = {
    HOME: casa, USERPROFILE: casa,
    AGY_SDLC_HOME: join(base, 'agy-sdlc'),
    AGY_SDLC_CODEX_AUTH: auth,
    AGY_SDLC_CODEX_BIN: `${process.execPath}|${fake}`,
    AGY_SDLC_CODEX_SANDBOX: 'ok',
    AGY_SDLC_ESTUDIO_REGISTRAR: '0',
    AGY_SDLC_ACORDAR_MS: '300',
    AGY_SDLC_LACO_MS: '600000',
    AGY_SDLC_COTA_ORQ_MS: '600000',
    AGY_SDLC_RETOMADA_API_ESPERA_MS: '150',
  };
  for (const [k, v] of Object.entries(env)) { salvo[k] = process.env[k]; process.env[k] = v; }
  const { iniciarEstudio } = await import('../plugin/estudio/server.mjs');
  const e = await iniciarEstudio(repo, 0);
  const H = { 'x-estudio-token': e.token, 'content-type': 'application/json', connection: 'close' };
  const url = `http://127.0.0.1:${e.porta}`;
  return {
    base, repo, e, H, url, recebido,
    ler: () => readFileSync(recebido, 'utf8'),
    eventos: () => {
      const arq = join(repo, '.agy-sdlc', 'eventos.jsonl');
      if (!existsSync(arq)) return [];
      return readFileSync(arq, 'utf8').split('\n').filter(Boolean).map((l) => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean);
    },
    async fim() {
      try { await fetch(`${url}/api/orq/parar`, { method: 'POST', headers: H, body: '{}' }); } catch { /* já parou */ }
      await new Promise((ok) => setTimeout(ok, 600));
      try { e.orq?.parar?.(); } catch { /* já parou */ }
      try { e.fechar(); e.srv?.closeAllConnections?.(); } catch { /* fechando */ }
      await new Promise((ok) => setTimeout(ok, 600));
      for (const [k, v] of Object.entries(salvo)) { if (v === undefined) delete process.env[k]; else process.env[k] = v; }
      try { rmSync(base, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch { /* temp */ }
    },
  };
}

test('REQ-6/7: ponta a ponta com Codex falso grava o rollout com erro e recebe uma única mensagem "Continue de onde parou"', { timeout: 60000 }, async () => {
  const s = await estudioFakeCodex(({ recebido }) => `import { appendFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
const codexHome = process.env.CODEX_HOME;
mkdirSync(join(codexHome, 'sessions', '2026', '12', '19'), { recursive: true });
const rollout = join(codexHome, 'sessions', '2026', '12', '19', 'rollout-2026-12-19T12-00-00-abc123.jsonl');
const grava = (obj) => appendFileSync(rollout, JSON.stringify(obj) + '\\n');
const ev = (tipo, turno, extra = {}) => grava({ timestamp: new Date().toISOString(), type: 'event_msg', payload: { type: tipo, turn_id: turno, ...extra } });
const fluxo = '\\r\\nReconnecting... 1/2(0s • esc to interrupt)\\r\\n  └ Stream disconneced befoe completion: Transport error\\r\\n■ stream disconnected before completion: Transport error: network error: error decoding response body\\r\\n';
process.stdin.setRawMode?.(true);
process.stdin.resume();
process.stdout.write('OpenAI Codex\\n\\u203a Ask Codex to do anything\\n? for shortcuts\\n');
let turnos = 0;
process.stdin.on('data', (d) => {
  const texto = d.toString('utf8');
  appendFileSync(${JSON.stringify(recebido)}, texto);
  for (const c of texto) if (c === '\\r') {
    turnos++;
    if (turnos === 1) {
      ev('task_started', 't1');
      process.stdout.write(fluxo);
    } else if (turnos === 2) {
      ev('task_started', 't2');
      ev('task_complete', 't2', { root_turn_id: 't2', last_agent_message: null, error: { message: 'stream disconnected before completion: Transport error: network error: error decoding response body', codex_error_info: 'other' }, completed_at: Math.floor(Date.now() / 1000) });
      process.stdout.write(fluxo);
    }
  }
});
setInterval(() => {}, 1000);`);
  const pausa = (ms) => new Promise((ok) => setTimeout(ok, ms));
  try {
    s.e.orq.iniciar();
    for (let i = 0; i < 50 && !s.e.orq.tela(3000).includes('Ask Codex to do anything'); i++) await pausa(150);
    assert.equal(s.e.orq.vivo, true);

    // Turno 1: task_started no rollout e fluxo com "Reconnecting..." na tela: ainda trabalhando, nada é enviado.
    s.e.orq.escrever('\r');
    await pausa(1800);
    assert.equal(s.ler().includes('Continue de onde parou'), false, 'trabalhando não retoma');
    assert.equal(s.eventos().filter((x) => x.tipo === 'orquestrador_retomado_api').length, 0);

    // Turno 2: task_complete com error no rollout e fluxo real do item 2, mas durante uma troca por cota: nada é enviado.
    s.e.orq.trocando = true;
    s.e.orq.escrever('\r');
    await pausa(1800);
    assert.equal(s.ler().includes('Continue de onde parou'), false, 'troca por cota não retoma');

    // Solta a troca: o erro do rollout é retomado uma única vez, com o evento do harness.
    s.e.orq.trocando = false;
    const eventosRetomada = () => s.eventos().filter((x) => x.tipo === 'orquestrador_retomado_api');
    for (let i = 0; i < 120 && !(s.ler().includes('Continue de onde parou') && eventosRetomada().length); i++) await pausa(250);
    assert.ok(s.ler().includes('Continue de onde parou'), 'mensagem de retomada enviada');
    const eventos = eventosRetomada();
    assert.equal(eventos.length, 1);
    assert.equal(eventos[0].resultado, 'enviado');
    assert.equal(eventos[0].harness, 'codex');
    await pausa(2000);
    assert.equal(s.ler().split('Continue de onde parou').length - 1, 1, 'uma única mensagem por erro');
    assert.equal(s.eventos().filter((x) => x.tipo === 'orquestrador_retomado_api').length, 1);
  } finally { await s.fim(); }
});
