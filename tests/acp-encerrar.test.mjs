// O hub espera o processo do agente sair de verdade (kill só pede): sem isso um PID ainda vivo aparecia depois do estágio.
import './home-temp.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AcpClient } from '../plugin/hub/lib/acp.mjs';

const vivo = (pid) => { try { process.kill(pid, 0); return true; } catch { return false; } };

test('encerrar: quando volta, o processo do agente já saiu; de novo é imediato', async () => {
  const c = new AcpClient({ comando: [process.execPath, '-e', 'setInterval(() => {}, 1000)'], onPermission: () => null });
  const pid = c.proc.pid;
  assert.equal(vivo(pid), true);
  assert.equal(await c.encerrar(), true);
  assert.equal(vivo(pid), false, 'nenhum PID vivo depois do encerrar');
  assert.equal(await c.encerrar(), true);
});

test('encerrar: processo que ignora o pedido é morto à força depois do teto', async () => {
  const c = new AcpClient({ comando: [process.execPath, '-e', "process.on('SIGTERM', () => {}); process.on('SIGINT', () => {}); setInterval(() => {}, 1000)"], onPermission: () => null });
  const pid = c.proc.pid;
  assert.equal(await c.encerrar(300), true);
  assert.equal(vivo(pid), false);
});
