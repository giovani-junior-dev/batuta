// M1: no Windows, com várias TUIs, o node-pty anuncia o fim sem código ("AttachConsole failed") com o processo vivo.
// Fim sem código e PID vivo não é fim: o terminal segue vivo até o PID sair.
import './home-temp.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { pidVivo, saidaFalsa } from '../plugin/estudio/server.mjs';

test('M1: pidVivo confere se o processo existe', () => {
  assert.equal(pidVivo(process.pid), true);
  const r = spawnSync(process.execPath, ['-e', 'console.log(process.pid)'], { encoding: 'utf8', windowsHide: true });
  assert.equal(pidVivo(Number(r.stdout.trim())), false, 'processo que já saiu');
  for (const p of [undefined, null, 0, -1, 'x', 1.5]) assert.equal(pidVivo(p), false, String(p));
});

test('M1: só é fim falso no Windows, sem código e com o PID vivo', () => {
  const vivo = () => true; const morto = () => false;
  assert.equal(saidaFalsa({ exitCode: undefined, pid: 10, plataforma: 'win32', vivo }), true);
  assert.equal(saidaFalsa({ exitCode: null, pid: 10, plataforma: 'win32', vivo }), true);
  assert.equal(saidaFalsa({ exitCode: 0, pid: 10, plataforma: 'win32', vivo }), false, 'com código é fim de verdade');
  assert.equal(saidaFalsa({ exitCode: 1, pid: 10, plataforma: 'win32', vivo }), false);
  assert.equal(saidaFalsa({ exitCode: undefined, pid: 10, plataforma: 'win32', vivo: morto }), false, 'PID morto é fim');
  assert.equal(saidaFalsa({ exitCode: undefined, pid: 10, plataforma: 'linux', vivo }), false, 'só no Windows');
});
