import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// O Estúdio mostra o que o orquestrador está executando, lido da conversa do Claude Code (o arquivo da sessão).
test('atividade do orquestrador: última ferramenta com a descrição; texto quando não há ferramenta', async () => {
  const casa = mkdtempSync(join(tmpdir(), 'agy-casa-claude-'));
  const id = '11111111-2222-3333-4444-555555555555';
  const pasta = join(casa, '.claude', 'projects', 'C--projeto');
  mkdirSync(pasta, { recursive: true });
  const arq = join(pasta, `${id}.jsonl`);
  const linha = (o) => JSON.stringify(o);
  writeFileSync(arq, [
    linha({ type: 'user', message: { content: 'oi' } }),
    linha({ type: 'assistant', timestamp: '2026-11-20T17:00:00Z', message: { content: [{ type: 'text', text: 'Vou rodar a varredura' }, { type: 'tool_use', name: 'Bash', input: { command: 'node varre.mjs', description: 'Esperar a varredura' } }] } }),
    linha({ type: 'user', message: { content: [{ type: 'tool_result' }] } }),
  ].join('\n') + '\n');
  const antes = { USERPROFILE: process.env.USERPROFILE, HOME: process.env.HOME };
  process.env.USERPROFILE = casa; process.env.HOME = casa;
  try {
    const { atividadeClaude } = await import('../plugin/estudio/server.mjs');
    assert.deepEqual(atividadeClaude(id), { texto: 'Bash: Esperar a varredura', t: '2026-11-20T17:00:00Z' });
    // Arquivo novo (mtime muda): ferramenta MCP perde o prefixo; só texto vira o começo do texto.
    await new Promise((r) => setTimeout(r, 20));
    writeFileSync(arq, linha({ type: 'assistant', timestamp: 'x', message: { content: [{ type: 'tool_use', name: 'mcp__claude-in-chrome__navigate', input: { url: 'http://127.0.0.1:3040/' } }] } }) + '\n');
    assert.equal(atividadeClaude(id).texto, 'navigate: http://127.0.0.1:3040/');
    await new Promise((r) => setTimeout(r, 20));
    writeFileSync(arq, linha({ type: 'assistant', timestamp: 'y', message: { content: [{ type: 'text', text: 'Pronto.\nTudo ok' }] } }) + '\n');
    assert.equal(atividadeClaude(id).texto, 'Pronto. Tudo ok');
    assert.equal(atividadeClaude('nao-e-uuid'), null);
  } finally {
    process.env.USERPROFILE = antes.USERPROFILE; process.env.HOME = antes.HOME;
  }
});
