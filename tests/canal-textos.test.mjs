import './home-temp.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { decidir } from '../plugin/hub/lib/policy.mjs';
import { promptDev, promptDocument, promptReviewer, promptTester, secaoPassagem } from '../plugin/hub/lib/prompts.mjs';
import { entregasPorVia, metricas } from '../plugin/hub/lib/metricas.mjs';

const raiz = dirname(fileURLToPath(import.meta.url));
const req = (toolCall) => ({ toolCall });

test('politica: ferramentas batuta sempre liberadas sem MCP, navegador segue negado', () => {
  const ctx = { papel: 'dev', mcp: [] };
  for (const toolCall of [
    { title: 'MCP Tool entregar_resultado' },
    { name: 'batuta_entregar_resultado' },
    { name: 'mcp__batuta__reportar_bloqueio' },
  ]) {
    const r = decidir(req(toolCall), ctx);
    assert.equal(r.decisao, 'permitir');
    assert.equal(r.regra, 'canal-batuta');
  }
  const browser = decidir(req({ title: 'MCP Tool browser_navigate' }), ctx);
  assert.equal(browser.decisao, 'negar');
  assert.equal(browser.regra, 'mcp-nao-liberado-para-papel');
});

test('prompts de todos os papéis entregam pela ferramenta sem expor o caminho do resultado', () => {
  const resultado = 'C:/runs/build-1/dev-1/resultado.json';
  const base = { slug: 'x', wt: 'C:/wt', spec: 'C:/spec', resultado, gaps: [], tarefas: [], licoes: [] };
  const prompts = [
    promptDev({ ...base, n: 1, tentativa: 1, tarefa: 'implemente' }),
    promptReviewer(base),
    promptTester({ ...base, url: 'http://localhost', criterios: 'A1' }),
    promptDocument({ ...base, runsDir: 'C:/runs' }),
  ];
  for (const prompt of prompts) {
    assert.doesNotMatch(prompt, /C:\/runs\/build-1\/dev-1\/resultado\.json/);
    assert.match(prompt, /entregar_resultado/);
  }
  const passagem = secaoPassagem({ resumo: 'resumo', resultado });
  assert.match(passagem, /Entregue o resultado desta sessão pela ferramenta entregar_resultado/);
  assert.doesNotMatch(passagem, /C:\/runs\/build-1\/dev-1\/resultado\.json/);
});

function gravaEventos(repo, slug, run, eventos) {
  const dir = join(repo, 'specs', slug, 'runs', ...run.split('/'));
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(repo, 'specs', slug, 'pipeline.json'), JSON.stringify({ slug }));
  writeFileSync(join(dir, 'eventos.jsonl'), eventos.map((e) => JSON.stringify(e)).join('\n') + '\n');
}

test('metricas: conta entregas por via nos runs e inclui o corte no resumo', () => {
  const repo = mkdtempSync(join(tmpdir(), 'agy-metricas-canal-'));
  gravaEventos(repo, 'uma', 'build-1/dev-1', [
    { tipo: 'entrega', via: 'canal', motor: 'agy' },
    { tipo: 'entrega', via: 'resposta', motor: 'agy' },
    { tipo: 'entrega', via: 'arquivo', motor: 'opencode' },
    { tipo: 'fim', via: 'canal', motor: 'agy' },
  ]);
  gravaEventos(repo, 'duas', 'review-1/reviewer/lente', [
    { tipo: 'entrega', via: 'canal', motor: 'opencode' },
  ]);
  const esperadas = {
    agy: { canal: 1, resposta: 1, arquivo: 0 },
    opencode: { canal: 1, resposta: 0, arquivo: 1 },
  };
  assert.deepEqual(entregasPorVia(repo, ['uma', 'duas']), esperadas);
  assert.deepEqual(metricas(repo, { pr_base: 'main' }).entregas_por_via, esperadas);
});

test('personas e contrato prescrevem as ferramentas do canal', () => {
  for (const nome of ['sdlc-dev.md', 'sdlc-reviewer.md', 'sdlc-tester.md', 'sdlc-document.md']) {
    const texto = readFileSync(join(raiz, '..', 'plugin', 'agy-plugin', 'agents', nome), 'utf8');
    assert.match(texto, /entregar_resultado/, nome);
    assert.match(texto, /reportar_bloqueio/, nome);
  }
  const agentes = readFileSync(join(raiz, '..', 'plugin', 'agy-plugin', 'rules', 'AGENTS.md'), 'utf8');
  const contrato = readFileSync(join(raiz, '..', 'plugin', 'CONTRATO.md'), 'utf8');
  for (const texto of [agentes, contrato]) {
    assert.match(texto, /entregar_resultado/);
    assert.match(texto, /reportar_bloqueio/);
  }
  assert.match(contrato, /entrega-canal\.json/);
  assert.match(contrato, /entrega_canal/);
  assert.match(contrato, /team\.json.*canal/s);
});
