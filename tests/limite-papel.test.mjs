// Etapa 5 / T1: o hub nega a escrita fora do `escreve:` (ou dentro do `nunca:`) da persona e registra o evento.
import './home-temp.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { decidir } from '../plugin/hub/lib/policy.mjs';
import { casaGlob } from '../plugin/hub/lib/limite-papel.mjs';
import { explicarNegacao } from '../plugin/hub/lib/aviso-negacao.mjs';
import { executarPonte } from '../plugin/hub/lib/ponte-tui.mjs';

const opts = [{ optionId: 'allow', kind: 'allow_once' }, { optionId: 'deny', kind: 'reject_once' }];
const CWD = 'C:/proj/wt/x/integracao';
const RUN = 'C:/proj/runs/x';
const ctxDe = (papel) => ({ papel, cwd: CWD, leitura: ['C:/proj'], escrita: [CWD, RUN], mcp: [], rede: ['127.0.0.1'] });
const escreve = (papel, rel, nome = 'write_file') => decidir({ toolCall: { name: nome, kind: 'edit', locations: [{ path: `${CWD}/${rel}` }] }, options: opts }, ctxDe(papel));

test('glob: ** atravessa pastas, * não, ? vale um caractere, sem diferença de caixa', () => {
  assert.ok(casaGlob('docs/**', 'docs/a/b.md'));
  assert.ok(casaGlob('docs/**', 'docs'));
  assert.ok(!casaGlob('docs/**', 'docsx/a.md'));
  assert.ok(casaGlob('**', 'qualquer/coisa.js'));
  assert.ok(casaGlob('**/x.json', 'x.json'));
  assert.ok(casaGlob('**/x.json', 'a/b/x.json'));
  assert.ok(casaGlob('CHANGELOG*.md', 'CHANGELOG.en.md'));
  assert.ok(!casaGlob('*.md', 'a/b.md'));
  assert.ok(casaGlob('VISION.md', 'vision.MD'));
});

// Um agente falso de cada papel tenta escrever fora do próprio `escreve:` (ou no `nunca:`): o hub nega.
const FORA = {
  dev: ['VISION.md', 'specs/x/SPEC.md', 'tests/aceite/a.test.mjs', 'docs/arquitetura/arquitetura.json'],
  reviewer: ['src/a.js', 'docs/progress.md'],
  tester: ['src/a.js', 'tests/a.test.mjs'],
  batedor: ['src/a.js', 'docs/progress.md'],
  document: ['src/a.js', 'tests/a.test.mjs', 'docs/arquitetura/arquitetura.json'],
  gerente: ['VISION.md', 'intent/x.md', 'docs/arquitetura/arquitetura.json'],
  orquestrador: ['src/a.js', 'tests/a.test.mjs', 'docs/adr/0001.md'],
};
for (const [papel, alvos] of Object.entries(FORA)) {
  test(`limite: ${papel} é negado fora do seu limite`, () => {
    for (const rel of alvos) {
      const d = escreve(papel, rel);
      assert.equal(d.decisao, 'negar', `${papel} ${rel}`);
      assert.equal(d.regra, 'limite-do-papel', `${papel} ${rel}`);
    }
  });
}

const DENTRO = { dev: ['src/a.js', 'tests/a.test.mjs'], document: ['docs/progress.md', 'docs/decisions.md'], gerente: ['src/a.js'], orquestrador: ['intent/x.md', 'specs/x/SPEC.md', 'docs/decisions.md'] };
for (const [papel, alvos] of Object.entries(DENTRO)) {
  test(`limite: ${papel} segue livre dentro do seu limite`, () => {
    for (const rel of alvos) assert.equal(escreve(papel, rel).decisao, 'permitir', `${papel} ${rel}`);
  });
}

test('limite: soma aos freios existentes, nunca afrouxa', () => {
  const fora = decidir({ toolCall: { name: 'write_file', kind: 'edit', locations: [{ path: 'C:/outro/a.js' }] }, options: opts }, ctxDe('dev'));
  assert.equal(fora.regra, 'escrita-fora-da-area-do-papel');
  assert.equal(escreve('dev', 'docs/planos/x/plano.html').decisao, 'negar');
  assert.equal(escreve('dev', 'src/../VISION.md').regra, 'limite-do-papel');
  // Fora do cwd (a pasta do run) vale só a área do papel: o reviewer grava o resultado lá.
  const res = decidir({ toolCall: { name: 'write_file', kind: 'edit', locations: [{ path: `${RUN}/resultado.json` }] }, options: opts }, ctxDe('reviewer'));
  assert.equal(res.decisao, 'permitir');
});

test('limite: a negação passa pela negação explicada com o limite do papel', () => {
  const d = escreve('document', 'src/a.js');
  const txt = explicarNegacao(d, ctxDe('document'));
  assert.match(txt, /limite-do-papel/);
  assert.match(txt, /escreve: docs\/\*\*/);
  assert.match(txt, /nunca: /);
});

test('limite: o hook registra o evento de negação no run', () => {
  const dir = mkdtempSync(join(tmpdir(), 'lim-'));
  const ponte = join(dir, 'ponte.json');
  const eventosRun = join(dir, 'run.jsonl');
  const eventos = join(dir, 'eventos.jsonl');
  writeFileSync(ponte, JSON.stringify({ harness: 'claude', eventosRun, eventos, ctx: ctxDe('dev') }));
  const entrada = JSON.stringify({ hook_event_name: 'PreToolUse', tool_name: 'Write', tool_input: { file_path: `${CWD}/VISION.md` }, cwd: CWD });
  const r = executarPonte(entrada, ponte);
  assert.equal(r.codigo, 0);
  assert.match(r.saida, /"deny"/);
  assert.match(r.saida, /limite-do-papel/);
  const ev = readFileSync(eventosRun, 'utf8').trim().split('\n').map((l) => JSON.parse(l));
  assert.ok(ev.some((e) => e.tipo === 'permissao' && e.decisao === 'negar' && e.regra === 'limite-do-papel'));
  assert.ok(readFileSync(eventos, 'utf8').includes('limite-do-papel'));
});
