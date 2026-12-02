import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const WORKER = pathToFileURL(join(dirname(fileURLToPath(import.meta.url)), '..', 'plugin', 'hub', 'lib', 'worker-tui.mjs')).href;

// Vários devs abrem juntos: cada um marca a própria pasta como confiável no settings.json do agy.
// Nenhuma gravação pode apagar a de outro (foi o que deixou o dev-1 do Prumo parado na pergunta).
test('confiança: devs em paralelo não apagam a pasta um do outro', { timeout: 60000 }, async () => {
  const casa = mkdtempSync(join(tmpdir(), 'agy-casa-'));
  mkdirSync(join(casa, '.gemini', 'antigravity-cli'), { recursive: true });
  const arq = join(casa, '.gemini', 'antigravity-cli', 'settings.json');
  writeFileSync(arq, JSON.stringify({ model: 'x', trustedWorkspaces: ['C:\\ja\\existia'] }));
  const pastas = Array.from({ length: 6 }, (_, i) => `C:\\Meus Projetos\\wt-agy\\demanda\\dev-${i + 1}`);
  const codigo = `import(${JSON.stringify(WORKER)}).then((m) => m.confiarPasta(process.argv[1]))`;
  await Promise.all(pastas.map((p) => new Promise((ok, erro) => {
    const c = spawn(process.execPath, ['-e', codigo, p], { windowsHide: true, env: { ...process.env, USERPROFILE: casa, HOME: casa }, stdio: 'ignore' });
    c.on('exit', (cod) => (cod === 0 ? ok() : erro(new Error(`saiu com ${cod}`))));
  })));
  const lista = JSON.parse(readFileSync(arq, 'utf8')).trustedWorkspaces;
  for (const p of pastas) assert.ok(lista.includes(p), `faltou ${p}: ${JSON.stringify(lista)}`);
  assert.ok(lista.includes('C:\\ja\\existia'), 'o que já existia continua');
  assert.equal(lista.length, 7, 'sem duplicatas');
});
