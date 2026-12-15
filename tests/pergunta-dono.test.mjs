import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ALERTAS } from '../plugin/hub/lib/alertas.mjs';

const HOOK = join(dirname(fileURLToPath(import.meta.url)), '..', 'plugin', 'hooks', 'pergunta-ausente.mjs');
const rodar = (entrada) => execFileSync(process.execPath, [HOOK], { windowsHide: true, input: JSON.stringify(entrada), encoding: 'utf8', env: { ...process.env, AGY_SDLC_ESTUDIO_AUTO: '0', AGY_SDLC_DENTRO_ESTUDIO: '1' } });
const jsonl = (arq) => readFileSync(arq, 'utf8').trim().split('\n').map((l) => JSON.parse(l));

test('código pergunta_dono existe e avisa o dono', () => {
  assert.ok(ALERTAS.pergunta_dono);
  assert.notEqual(ALERTAS.pergunta_dono.nivel, 'info');
});

test('AskUserQuestion: dono presente também é negado, com a orientação de perguntar no texto, e o evento é registrado', () => {
  const dir = mkdtempSync(join(tmpdir(), 'agy-perg-neg-'));
  mkdirSync(join(dir, '.agy-sdlc'), { recursive: true });
  writeFileSync(join(dir, '.agy-sdlc', 'team.json'), '{}');
  const s = JSON.parse(rodar({ cwd: dir, tool_name: 'AskUserQuestion', tool_use_id: 'toolu_neg', tool_input: { questions: [{ question: 'Qual banco?', options: [{ label: 'SQLite' }, { label: 'Postgres' }] }] } }));
  assert.equal(s.hookSpecificOutput.permissionDecision, 'deny');
  const motivo = s.hookSpecificOutput.permissionDecisionReason;
  assert.match(motivo, /texto da resposta/);
  assert.match(motivo, /opções numeradas/);
  assert.match(motivo, /recomendação/);
  assert.doesNotMatch(motivo, /ausente/);
  const ev = jsonl(join(dir, '.agy-sdlc', 'eventos.jsonl'));
  assert.equal(ev.length, 1);
  assert.equal(ev[0].tipo, 'pergunta_orquestrador');
  assert.deepEqual(ev[0].perguntas[0].opcoes, ['SQLite', 'Postgres']);
  assert.equal(jsonl(join(dir, '.agy-sdlc', 'alertas.jsonl'))[0].codigo, 'pergunta_dono');
  // Fora do Estúdio (outra sessão do dono) a ferramenta segue livre.
  const fora = execFileSync(process.execPath, [HOOK], { windowsHide: true, input: JSON.stringify({ cwd: dir, tool_name: 'AskUserQuestion', tool_use_id: 'x' }), encoding: 'utf8', env: { ...process.env, AGY_SDLC_DENTRO_ESTUDIO: '0' } });
  assert.equal(fora, '');
});

test('AskUserQuestion: evento e alerta uma vez por tool_use_id', () => {
  const dir = mkdtempSync(join(tmpdir(), 'agy-perg-ev-'));
  mkdirSync(join(dir, '.agy-sdlc'), { recursive: true });
  writeFileSync(join(dir, '.agy-sdlc', 'team.json'), '{}');
  const ent = (id) => ({ cwd: dir, tool_name: 'AskUserQuestion', tool_use_id: id, tool_input: { questions: [{ question: 'Faço o merge agora?', header: 'Merge', options: [{ label: 'Sim', description: 'x' }, { label: 'Não', description: 'y' }], multiSelect: false }] } });
  assert.match(rodar(ent('toolu_1')), /"deny"/, 'dono presente: nega, pergunta vai no texto');
  rodar(ent('toolu_1'));
  const ev = jsonl(join(dir, '.agy-sdlc', 'eventos.jsonl'));
  assert.equal(ev.length, 1, 'a mesma tool_use não duplica');
  assert.equal(ev[0].tipo, 'pergunta_orquestrador');
  assert.equal(ev[0].id, 'toolu_1');
  assert.equal(ev[0].perguntas[0].pergunta, 'Faço o merge agora?');
  assert.deepEqual(ev[0].perguntas[0].opcoes, ['Sim', 'Não']);
  const al = jsonl(join(dir, '.agy-sdlc', 'alertas.jsonl'));
  assert.equal(al.length, 1);
  assert.equal(al[0].codigo, 'pergunta_dono');
  assert.equal(al[0].agente, 'orquestrador');
  assert.match(al[0].detalhe, /Faço o merge agora\?/);
  rodar(ent('toolu_2'));
  assert.equal(jsonl(join(dir, '.agy-sdlc', 'alertas.jsonl')).length, 2, 'pergunta nova alerta de novo');
});

test('AskUserQuestion: texto longo é truncado', () => {
  const dir = mkdtempSync(join(tmpdir(), 'agy-perg-trunc-'));
  mkdirSync(join(dir, '.agy-sdlc'), { recursive: true });
  writeFileSync(join(dir, '.agy-sdlc', 'team.json'), '{}');
  rodar({ cwd: dir, tool_name: 'AskUserQuestion', tool_use_id: 'toolu_9', tool_input: { questions: [{ question: 'x'.repeat(5000), options: [{ label: 'y'.repeat(500) }] }] } });
  const ev = jsonl(join(dir, '.agy-sdlc', 'eventos.jsonl'))[0];
  assert.ok(ev.perguntas[0].pergunta.length <= 400);
  assert.ok(ev.perguntas[0].opcoes[0].length <= 100);
});
