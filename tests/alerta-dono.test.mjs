// E6-3 / W5: `agy-hub alerta` leva ao dono o que o PushNotification levava (registro em alertas.jsonl + aviso nos canais do dono).
import './home-temp.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ALERTAS, alertarDono, listarAlertas } from '../plugin/hub/lib/alertas.mjs';

const AQUI = dirname(fileURLToPath(import.meta.url));
const HUB_MJS = join(AQUI, '..', 'plugin', 'hub', 'agy-hub.mjs');

function projeto() {
  const repo = mkdtempSync(join(tmpdir(), 'agy-alerta-dono-'));
  execFileSync('git', ['init', '-q', '-b', 'main'], { cwd: repo, windowsHide: true });
  mkdirSync(join(repo, '.agy-sdlc'), { recursive: true });
  writeFileSync(join(repo, '.agy-sdlc', 'team.json'), JSON.stringify({ pr_base: 'main' }));
  const hub = (...a) => {
    try { return { codigo: 0, ...JSON.parse(execFileSync(process.execPath, [HUB_MJS, ...a], { windowsHide: true, cwd: repo, encoding: 'utf8', env: { ...process.env, AGY_SDLC_ESTUDIO_AUTO: '0' } }).trim().split('\n').pop()) }; }
    catch (e) { return { codigo: e.status, ...JSON.parse(String(e.stdout).trim().split('\n').pop()) }; }
  };
  return { repo, hub };
}

test('alerta --tipo escala --texto grava em alertas.jsonl com nível e ação do tipo', () => {
  const { repo, hub } = projeto();
  const r = hub('alerta', '--tipo', 'escala', '--texto', 'falta credencial do banco', '--slug', 'x');
  assert.equal(r.ok, true);
  assert.equal(r.tipo, 'escala');
  assert.equal(r.nivel, ALERTAS.escala.nivel);
  const [a] = listarAlertas(repo);
  assert.equal(a.codigo, 'escala');
  assert.equal(a.agente, 'orquestrador');
  assert.equal(a.slug, 'x');
  assert.equal(a.detalhe, 'falta credencial do banco');
  assert.equal(a.acao, ALERTAS.escala.acao);
  assert.ok(a.t);
  assert.deepEqual(hub('alertas', 'x').alertas.map((x) => x.codigo), ['escala']);
});

test('alerta sem slug usa "-"; tipo existente da tabela também vale', () => {
  const { repo, hub } = projeto();
  assert.equal(hub('alerta', '--tipo', 'cota', '--texto', 'volta 17:15').ok, true);
  assert.equal(listarAlertas(repo)[0].slug, '-');
});

test('alerta recusa tipo desconhecido, tipo ou texto ausente e slug inválido; texto longo é cortado', () => {
  const { repo, hub } = projeto();
  for (const args of [['--tipo', 'inventado', '--texto', 'a'], ['--texto', 'a'], ['--tipo', 'escala'], ['--tipo', 'escala', '--texto', 'a', '--slug', '../x']]) {
    const r = hub('alerta', ...args);
    assert.equal(r.ok, false, args.join(' '));
    assert.equal(r.codigo, 1);
  }
  assert.equal(listarAlertas(repo).length, 0);
  const longo = hub('alerta', '--tipo', 'aviso', '--texto', 'z'.repeat(5000));
  assert.equal(longo.ok, true);
  assert.equal(listarAlertas(repo)[0].detalhe.length, 1200);
});

test('alertarDono avisa o dono pelos canais; sem canal configurado grava e informa configurado:false', async () => {
  const { repo } = projeto();
  const chamadas = [];
  const r = await alertarDono(repo, { tipo: 'pendencia', texto: 'merge em main é seu', avisar: async (a) => { chamadas.push(a); return { ok: true, configurado: true, envios: [{ canal: 'webpush', ok: true }] }; } });
  assert.equal(r.avisado.configurado, true);
  assert.equal(chamadas.length, 1);
  assert.ok(chamadas[0].texto.includes('merge em main é seu'));
  assert.equal(chamadas[0].gravidade, ALERTAS.pendencia.nivel);
  const sem = await alertarDono(repo, { tipo: 'aviso', texto: 'fim' });
  assert.equal(sem.ok, true);
  assert.equal(sem.avisado.configurado, false);
});
