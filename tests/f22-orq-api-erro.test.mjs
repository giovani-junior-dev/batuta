// F22: turno do orquestrador morto por "API Error:" é retomado uma vez por erro, com teto, e registra o evento.
import './home-temp.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { arquivoDaSessao, criarRetomadaApi, erroDeApiNoFim, fimDoArquivo } from '../plugin/estudio/orq-api-erro.mjs';

const T0 = Date.parse('2026-12-10T12:00:00Z');
const iso = (ms) => new Date(ms).toISOString();
const linha = (o) => JSON.stringify(o);
const assistente = (texto, ms, uuid = `a${ms}`) => linha({ type: 'assistant', uuid, timestamp: iso(ms), message: { role: 'assistant', content: [{ type: 'text', text: texto }] } });
const usuario = (texto, ms) => linha({ type: 'user', uuid: `u${ms}`, timestamp: iso(ms), message: { role: 'user', content: texto } });
const meta = (ms) => linha({ type: 'last-prompt', timestamp: iso(ms) });
const ERRO = 'API Error: Connection lost mid-response';

test('F22: só conta erro de API que é a última entrada da conversa', () => {
  assert.equal(erroDeApiNoFim([usuario('oi', T0), assistente(ERRO, T0 + 1000), meta(T0 + 2000)].join('\n')).texto, ERRO, 'metadado depois não conta');
  assert.equal(erroDeApiNoFim([assistente(ERRO, T0), usuario('continue', T0 + 5000)].join('\n')), null, 'turno depois do erro');
  assert.equal(erroDeApiNoFim([usuario('oi', T0), assistente('Pronto, feito.', T0 + 1000)].join('\n')), null);
  assert.equal(erroDeApiNoFim('lixo\n{quebrado'), null);
  assert.equal(erroDeApiNoFim(''), null);
});

function montar({ transcricao, agora, recusa = null, falha = false, teto = 3 }) {
  const enviados = []; const eventos = []; const avisos = [];
  const estado = { transcricao, agora };
  const r = criarRetomadaApi({
    lerFim: () => estado.transcricao, relogio: () => estado.agora, teto,
    enviar: async (t) => { if (falha) throw new Error('terminal fechado'); enviados.push(t); },
    recusa: () => recusa, registrar: (o) => eventos.push(o), avisar: (t) => avisos.push(t),
  });
  return { r, estado, enviados, eventos, avisos };
}

test('F22: erro parado há mais de 2 min: manda "continue de onde parou" uma vez e registra o evento', async () => {
  const t = montar({ transcricao: [usuario('x', T0), assistente(ERRO, T0 + 1000)].join('\n'), agora: T0 + 1000 + 60000 });
  assert.equal(await t.r.tocar(), 'cedo', 'só 1 min: ainda não');
  t.estado.agora = T0 + 1000 + 3 * 60000;
  assert.equal(await t.r.tocar(), 'retomado');
  assert.equal(t.enviados.length, 1);
  assert.match(t.enviados[0], /Continue de onde parou/);
  assert.match(t.enviados[0], /API Error: Connection lost/);
  assert.equal(t.eventos[0].tipo, 'orquestrador_retomado_api');
  assert.equal(t.eventos[0].resultado, 'enviado');
  assert.equal(await t.r.tocar(), 'ja_retomado', 'o mesmo erro não é retomado de novo, mesmo que o Claude não responda');
  assert.equal(t.enviados.length, 1);
});

test('F22: terminal ocupado ou dono digitando: espera sem gastar a retomada', async () => {
  const t = montar({ transcricao: assistente(ERRO, T0), agora: T0 + 5 * 60000, recusa: 'digitando' });
  assert.equal(await t.r.tocar(), 'recusado:digitando');
  assert.equal(t.enviados.length, 0);
});

test('F22: envio que falha registra e não repete o mesmo erro', async () => {
  const t = montar({ transcricao: assistente(ERRO, T0), agora: T0 + 5 * 60000, falha: true });
  assert.equal(await t.r.tocar(), 'falhou');
  assert.equal(t.eventos[0].resultado, 'falhou');
  assert.equal(await t.r.tocar(), 'ja_retomado');
});

test('F22: erro que se repete tem teto por hora, com um aviso só', async () => {
  const t = montar({ transcricao: '', agora: T0 + 5 * 60000, teto: 2 });
  const resultados = [];
  for (let i = 0; i < 4; i++) {
    const quando = T0 + (i + 1) * 5 * 60000;
    t.estado.transcricao = assistente(ERRO, quando - 4 * 60000, `e${i}`);
    t.estado.agora = quando;
    resultados.push(await t.r.tocar());
  }
  assert.deepEqual(resultados, ['retomado', 'retomado', 'teto', 'teto']);
  assert.equal(t.enviados.length, 2);
  assert.equal(t.avisos.length, 1);
  assert.equal(t.eventos.filter((e) => e.resultado === 'teto').length, 2);
});

test('F22: lê a transcrição pelo id da sessão, só o fim do arquivo', () => {
  const raiz = mkdtempSync(join(tmpdir(), 'agy-f22-'));
  const id = '11111111-2222-3333-4444-555555555555';
  mkdirSync(join(raiz, 'C--proj'), { recursive: true });
  const linhas = Array.from({ length: 3000 }, (_, i) => usuario(`mensagem ${i} ${'x'.repeat(200)}`, T0 + i));
  linhas.push(assistente(ERRO, T0 + 99999));
  writeFileSync(join(raiz, 'C--proj', `${id}.jsonl`), linhas.join('\n') + '\n');
  const arq = arquivoDaSessao(id, raiz);
  assert.ok(arq);
  assert.equal(arquivoDaSessao('nao-e-id', raiz), null);
  assert.equal(erroDeApiNoFim(fimDoArquivo(arq, 20000))?.texto, ERRO);
});
