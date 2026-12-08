import './home-temp.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:net';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { iniciarEstudio, portaLivre } from '../plugin/estudio/server.mjs';
import { iniciarPortal } from '../plugin/estudio/portal.mjs';

test('servidores aceitam porta 0 mesmo com outra porta ocupada e publicam a porta real [estúdio real]', { timeout: 60000 }, async () => {
  const ocupado = createServer();
  await new Promise((ok) => ocupado.listen(0, '127.0.0.1', ok));
  const portaOcupada = ocupado.address().port;
  const repo = mkdtempSync(join(tmpdir(), 'agy-porta-zero-'));
  const pastaRotas = mkdtempSync(join(tmpdir(), 'agy-porta-zero-rotas-'));
  const estudio = await iniciarEstudio(repo, 0, { pastaRotas, aoEncerrar: () => {} });
  const portal = await iniciarPortal(0, { pastaRotas: mkdtempSync(join(tmpdir(), 'agy-portal-porta-zero-')) });
  try {
    assert.notEqual(estudio.porta, 0);
    assert.notEqual(estudio.porta, portaOcupada);
    assert.equal(new URL(estudio.url).port, String(estudio.porta));
    assert.equal(JSON.parse((await import('node:fs')).readFileSync(join(repo, '.agy-sdlc', 'estudio-servidor.json'), 'utf8')).porta, estudio.porta);
    assert.notEqual(portal.porta, 0);
    assert.notEqual(portal.porta, portaOcupada);
    assert.equal(new URL(portal.url).port, String(portal.porta));
    assert.equal(JSON.parse((await import('node:fs')).readFileSync(join(process.env.AGY_SDLC_HOME, 'portal.json'), 'utf8')).porta, portal.porta);
  } finally {
    estudio.fechar();
    portal.fechar();
    await new Promise((ok) => ocupado.close(ok));
  }
});

test('portaLivre continua coberta e a skill documenta consumidores do contrato', async () => {
  const porta = await portaLivre(19000);
  assert.ok(porta > 0);
  const { readFileSync } = await import('node:fs');
  const skill = readFileSync(new URL('../plugin/skills/planf3/SKILL.md', import.meta.url), 'utf8');
  assert.match(skill, /Consumidores do contrato com dono[\s\S]*Liste consumidores desses contratos e o dono de cada consumidor\./);
});
