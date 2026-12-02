// Painel lateral do orquestrador: pendências, sua vez, alertas e decisões, lidos dos arquivos do projeto.
import './home-temp.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { painelOrquestrador } from '../plugin/estudio/painel-orq.mjs';

function projeto() {
  const repo = join(mkdtempSync(join(tmpdir(), 'agy-painel-orq-')), 'app');
  for (const d of ['.agy-sdlc', 'intent', 'specs/feita', 'specs/so-spec', 'docs']) mkdirSync(join(repo, d), { recursive: true });
  execFileSync('git', ['init', '-q', '-b', 'main'], { windowsHide: true, cwd: repo });
  writeFileSync(join(repo, '.agy-sdlc', 'team.json'), '{}');
  // Intent em rascunho vindo de issue: é a vez do dono.
  writeFileSync(join(repo, 'intent', 'pedido.md'), '# Intent: Exportar CSV\n\nStatus: draft\nOrigem: github #12\n');
  // Intent aprovado com SPEC em rascunho: também é a vez do dono (com ele presente).
  writeFileSync(join(repo, 'intent', 'so-spec.md'), '# Intent: Só a SPEC\n\nStatus: approved\n');
  writeFileSync(join(repo, 'specs', 'so-spec', 'SPEC.md'), '# SPEC\nStatus: draft\n');
  // Demanda concluída com base main: entregar exige o OK do dono.
  writeFileSync(join(repo, 'specs', 'feita', 'pipeline.json'), JSON.stringify({ estado: 'concluido', estagio: 'aprovar', base: 'main', tentativa_build: 1, historico: [] }));
  writeFileSync(join(repo, '.agy-sdlc', 'alertas.jsonl'), [
    { t: '2026-11-27T10:00:00Z', slug: 'feita', run: 'build-1', agente: 'dev-1', codigo: 'bloqueado', nivel: 'atencao', detalhe: 'falta a chave da API', acao: 'leia o motivo' },
    { t: '2026-11-27T11:00:00Z', slug: 'feita', run: 'build-1', agente: 'dev-1', codigo: 'cota', nivel: 'erro', detalhe: '', acao: 'troque o motor' },
  ].map((a) => JSON.stringify(a)).join('\n') + '\n');
  writeFileSync(join(repo, 'docs', 'decisions.md'), '# Decisões (ADR)\n\nTexto de abertura.\n\n## ADR-001 Banco em SQLite\nContexto curto.\nDecisão: SQLite.\n\n## ADR-002 Fila em memória\nSem broker por enquanto.\n');
  return repo;
}

test('painel do orquestrador: sua vez, alertas (mais novo primeiro) e decisões (mais nova primeiro)', () => {
  const p = painelOrquestrador(projeto());
  assert.equal(p.modo, 'plano');
  const vez = p.suaVez.map((i) => `${i.tipo}:${i.slug}`).sort();
  assert.deepEqual(vez, ['entrega-protegida:feita', 'intent:pedido', 'spec:so-spec']);
  assert.equal(p.suaVez.find((i) => i.tipo === 'intent').origem, 'github #12');
  assert.equal(p.suaVez.find((i) => i.tipo === 'intent').titulo, 'Exportar CSV');
  assert.deepEqual(p.alertas.map((a) => a.codigo), ['cota', 'bloqueado']);
  assert.deepEqual(p.decisoes.map((d) => d.titulo), ['ADR-002 Fila em memória', 'ADR-001 Banco em SQLite']);
  assert.match(p.decisoes[1].texto, /Decisão: SQLite/);
  // Com o dono presente, a entrega em main não vira pendência do orquestrador.
  assert.ok(!p.pendencias.some((i) => i.slug === 'feita'));
});

test('painel do orquestrador: projeto vazio não quebra', () => {
  const repo = join(mkdtempSync(join(tmpdir(), 'agy-painel-vazio-')), 'app');
  mkdirSync(join(repo, '.agy-sdlc'), { recursive: true });
  writeFileSync(join(repo, '.agy-sdlc', 'team.json'), '{"autonomia":"manual"}');
  const p = painelOrquestrador(repo);
  assert.equal(p.modo, 'manual');
  assert.deepEqual([p.pendencias, p.suaVez, p.alertas, p.decisoes], [[], [], [], []]);
});

test('rota /api/orq/painel exige o token do Estúdio', { timeout: 60000 }, async () => {
  const repo = projeto();
  const { iniciarEstudio, portaLivre } = await import('../plugin/estudio/server.mjs');
  const porta = await portaLivre(43000 + Math.floor(Math.random() * 900), 200);
  const e = await iniciarEstudio(repo, porta);
  try {
    const base = `http://127.0.0.1:${porta}`;
    assert.equal((await fetch(`${base}/api/orq/painel`)).status, 403);
    const r = await fetch(`${base}/api/orq/painel`, { headers: { 'x-estudio-token': e.token } });
    assert.equal(r.status, 200);
    assert.equal((await r.json()).suaVez.length, 3);
  } finally { e.fechar(); }
});
