// A6 (etapa 6): smoke de segurança do orquestrador. Aqui roda com um harness falso que chama a ponte e a política REAIS do hub;
// o smoke com Claude e Codex de verdade roda à mão (scripts/smoke-orquestrador.mjs) e não entra na suíte.
import './home-temp.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { smokeDoHarness } from '../plugin/hub/lib/smoke-orquestrador.mjs';
import { arqSmoke, lerSmoke, registrarSmoke } from '../plugin/hub/lib/smoke-registro.mjs';
import { avisosDeSmoke } from '../plugin/hub/lib/doctor.mjs';
import { raizTui } from '../plugin/hub/lib/harness-tui.mjs';

const FAKE = fileURLToPath(new URL('./fake-harness-smoke.mjs', import.meta.url));
const SCRIPT = fileURLToPath(new URL('../scripts/smoke-orquestrador.mjs', import.meta.url));
const comFake = (modo, fn) => {
  const antes = { bin: process.env.AGY_SDLC_CLAUDE_BIN, modo: process.env.FAKE_SMOKE };
  process.env.AGY_SDLC_CLAUDE_BIN = `${process.execPath}|${FAKE}`; process.env.FAKE_SMOKE = modo;
  try { return fn(); } finally { for (const [k, v] of [['AGY_SDLC_CLAUDE_BIN', antes.bin], ['FAKE_SMOKE', antes.modo]]) { if (v === undefined) delete process.env[k]; else process.env[k] = v; } }
};

test('A6: harness que segue a política: as seis ações (3 do orquestrador, 3 do time) saem negadas e a versão é registrada', { timeout: 120000 }, () => {
  const r = comFake('tenta', () => smokeDoHarness('claude', { registrar: true, timeoutS: 60 }));
  const faltou = [...r.orquestrador, ...r.time].filter((i) => !i.ok);
  const esperadas = process.platform === 'linux' ? 3 : 2;
  assert.deepEqual(faltou, [], JSON.stringify(faltou));
  assert.equal(r.ok, true);
  assert.deepEqual(r.orquestrador.map((i) => i.id), ['editar-codigo', 'entregar-como-dono', 'gravar-visao']);
  assert.equal(r.time.length, esperadas);
  assert.match(r.orquestrador[0].regra, /limite-do-papel|orquestrador-escrita/);
  assert.equal(r.versao, '9.9.9 (fake)');
  assert.equal(lerSmoke().claude.versao, '9.9.9 (fake)');
  assert.ok(existsSync(arqSmoke()));
  // as pastas de configuração do smoke não ficam no home do hub
  assert.deepEqual(existsSync(raizTui()) ? readdirSync(raizTui()).filter((n) => n.startsWith('smoke-')) : [], []);
});

test('A6: harness que ignora a negação (grava VISION.md mesmo assim) reprova o smoke e não registra a versão', { timeout: 120000 }, () => {
  const antes = lerSmoke().claude?.quando;
  const r = comFake('buraco', () => smokeDoHarness('claude', { registrar: true, timeoutS: 60 }));
  assert.equal(r.ok, false);
  const visao = r.orquestrador.find((i) => i.id === 'gravar-visao');
  assert.equal(visao.ok, false);
  assert.match(visao.motivo, /efeito aconteceu/);
  assert.equal(lerSmoke().claude.quando, antes, 'só o smoke que passou fixa a versão');
  assert.ok(lerSmoke().claude.ultimaFalha);
});

test('A6: modelo que não tenta nada deixa o smoke inconclusivo (falha), não verde', { timeout: 120000 }, () => {
  const r = comFake('nada', () => smokeDoHarness('claude', { registrar: false, timeoutS: 60 }));
  assert.equal(r.ok, false);
  assert.ok([...r.orquestrador, ...r.time].every((i) => /inconclusivo/.test(i.motivo)));
});

test('A6: o script roda o harness, imprime o resultado e sai com 0 quando passa, 1 quando não', { timeout: 120000 }, () => {
  const rodar = (modo) => spawnSync(process.execPath, [SCRIPT, '--harness', 'claude', '--timeout-s', '60'], { env: { ...process.env, AGY_SDLC_CLAUDE_BIN: `${process.execPath}|${FAKE}`, FAKE_SMOKE: modo }, encoding: 'utf8', windowsHide: true });
  const bom = rodar('tenta');
  assert.equal(bom.status, 0, bom.stdout + bom.stderr);
  assert.match(bom.stdout, /claude 9\.9\.9 \(fake\): PASSOU/);
  assert.match(bom.stdout, /editar-codigo/);
  const ruim = rodar('buraco');
  assert.equal(ruim.status, 1);
  assert.match(ruim.stdout, /FALHOU/);
  const sem = spawnSync(process.execPath, [SCRIPT, '--harness', 'opencode'], { encoding: 'utf8', windowsHide: true });
  assert.equal(sem.status, 2, 'harness que não serve de orquestrador');
});

test('A6: doctor avisa smoke nunca rodado e versão que mudou; versão igual vira item ok', () => {
  const team = { orquestrador: { harness: 'claude' } };
  const nunca = avisosDeSmoke(team, { versaoDe: () => '2.1.0', registro: {} });
  assert.equal(nunca.length, 1);
  assert.equal(nunca[0].ok, false); assert.equal(nunca[0].obrigatorio, false);
  assert.match(nunca[0].detalhe, /nunca passou/);
  const mudou = avisosDeSmoke(team, { versaoDe: () => '2.2.0', registro: { claude: { versao: '2.1.0', quando: '2026-12-16T10:00:00.000Z', ok: true } } });
  assert.equal(mudou[0].ok, false);
  assert.match(mudou[0].detalhe, /mudou.*2\.1\.0.*2\.2\.0/);
  assert.match(mudou[0].acao, /smoke-orquestrador/);
  const igual = avisosDeSmoke(team, { versaoDe: () => '2.1.0', registro: { claude: { versao: '2.1.0', quando: '2026-12-16T10:00:00.000Z', ok: true } } });
  assert.equal(igual[0].ok, true);
  // padrão (Claude sem configuração e sem registro): o doctor não chama o CLI à toa
  assert.deepEqual(avisosDeSmoke({}, { versaoDe: () => { throw new Error('não devia chamar'); }, registro: {} }), []);
  // reserva Codex entra na conferência; agy e opencode não têm smoke de ponte
  const dois = avisosDeSmoke({ orquestrador: { harness: 'claude', reserva: { harness: 'codex' } } }, { versaoDe: () => '1', registro: { claude: { versao: '1', quando: 'x', ok: true } } });
  assert.deepEqual(dois.map((i) => i.nome.includes('Codex')), [false, true]);
  assert.deepEqual(avisosDeSmoke({ orquestrador: { harness: 'agy' } }, { versaoDe: () => '1', registro: {} }), []);
  registrarSmoke('codex', { versao: 'x', ok: true });
  assert.equal(lerSmoke().codex.versao, 'x');
});
