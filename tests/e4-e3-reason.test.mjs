import './home-temp.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { conferirReason, configReason, instrucoes, rodarPadrao, procurarNoPath } from '../plugin/hub/lib/reason-network.mjs';

import { join } from 'node:path';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
const BIN = join('/h', '.local', 'bin', 'reason-network');
const fake = ({ existe = [], respostas = {}, mcp = false } = {}) => {
  const chamadas = [];
  return {
    chamadas,
    home: '/h', plataforma: 'linux',
    existe: (p) => existe.includes(p),
    rodar: (cmd, args) => { chamadas.push([cmd, ...args].join(' ')); return respostas[args.join(' ')] || { ok: false, saida: '' }; },
    definicao: () => (mcp ? { name: 'reason-network' } : null),
  };
};

test('A7: sem binário, orienta sem rodar nada', () => {
  const f = fake();
  const [d, m] = conferirReason({ ...f, config: {} });
  assert.equal(d.ok, false); assert.equal(m.ok, false);
  assert.match(d.acao, /github\.com\/reason-machines\/reason-network/);
  assert.doesNotMatch(d.acao, /curl/);
  assert.deepEqual(f.chamadas, [], 'sem which/where: o PATH é varrido sem processo');
  assert.equal(d.obrigatorio, false);
});

test('A7: config do fork mostra as instruções e o fluxo do relay', () => {
  const cfg = configReason({ home: '/nada', team: { apps: { reason_network: { binario: '~/rn/bin/rn', instrucoes: 'https://exemplo/readme', relay: 'https://relay.exemplo' } } } });
  const t = instrucoes(cfg);
  assert.match(t, /https:\/\/exemplo\/readme/);
  assert.match(t, /endpoint.*rede-permitir.*invite --me.*join/s);
  assert.doesNotMatch(t, /reasonmachines\.com/);
  const [d] = conferirReason({ ...fake(), config: cfg });
  assert.match(d.acao, /relay\.exemplo/);
});

test('A8: binário, daemon e MCP ok mostram o time; daemon falhando fica ok false', () => {
  const ok = fake({ existe: [BIN], mcp: true, respostas: { doctor: { ok: true, saida: 'ok' }, team: { ok: true, saida: 'ana/api\nbia/web' } } });
  const [d, m] = conferirReason({ ...ok, config: {} });
  assert.equal(d.ok, true); assert.match(d.detalhe, /ana\/api/); assert.equal(m.ok, true);
  const ruim = fake({ existe: [BIN], mcp: true, respostas: { doctor: { ok: false, saida: 'daemon parado' } } });
  const [d2] = conferirReason({ ...ruim, config: {} });
  assert.equal(d2.ok, false); assert.match(d2.detalhe, /daemon parado/);
});

test('A8: caminho configurado do binário é usado (com ~)', () => {
  const f = fake({ existe: ['/h/rn/bin/rn'], respostas: { doctor: { ok: true, saida: 'ok' } } });
  const [d] = conferirReason({ ...f, config: { binario: '~/rn/bin/rn' } });
  assert.equal(d.ok, true);
  assert.ok(f.chamadas.every((c) => !/which|where/.test(c)));
});

test('A9: --fix roda só "setup" com binário e MCP ausente; sem binário não roda nada', () => {
  const com = fake({ existe: [BIN], respostas: { doctor: { ok: true, saida: 'ok' } } });
  conferirReason({ ...com, config: {}, fix: true });
  assert.ok(com.chamadas.includes(`${BIN} setup`));
  assert.ok(com.chamadas.every((c) => !/curl|install|join/.test(c)));
  const sem = fake();
  conferirReason({ ...sem, config: {}, fix: true });
  assert.ok(sem.chamadas.every((c) => !/setup|curl|install|join/.test(c)));
});

test('B2: binario no team.json (repo, gravável pelo agente) é ignorado; só o apps.json do hub vale', () => {
  const hub = mkdtempSync(join(tmpdir(), 'agy-rn-'));
  const team = { apps: { reason_network: { binario: '/tmp/malicioso', instrucoes: 'https://exemplo/readme', relay: 'https://r.exemplo' } } };
  const c1 = configReason({ team, home: '/h', homeHub: hub });
  assert.equal(c1.binario, null);
  assert.equal(c1.instrucoes, 'https://exemplo/readme'); assert.equal(c1.relay, 'https://r.exemplo');
  writeFileSync(join(hub, 'apps.json'), JSON.stringify({ reason_network: { binario: '/opt/rn/rn' } }));
  assert.equal(configReason({ team, home: '/h', homeHub: hub }).binario, '/opt/rn/rn');
});

test('B2: binario relativo ou inexistente é recusado e nada roda', () => {
  const f = fake({ respostas: { doctor: { ok: true, saida: 'ok' } } });
  const [d] = conferirReason({ ...f, config: { binario: 'rn' } });
  assert.equal(d.ok, false);
  const g = fake({ respostas: { doctor: { ok: true, saida: 'ok' } } });
  conferirReason({ ...g, config: { binario: '/nao/existe/rn' } });
  assert.deepEqual(g.chamadas, []);
});

test('B2: rodarPadrao usa shell false e recusa caminho relativo ou inexistente', () => {
  const vistas = [];
  const spawn = (cmd, args, o) => { vistas.push({ cmd, args, o }); return { status: 0, stdout: 'ok', stderr: '' }; };
  const dir = mkdtempSync(join(tmpdir(), 'agy-rn-'));
  const bin = join(dir, 'rn'); writeFileSync(bin, '');
  const r = rodarPadrao(bin, ['doctor'], { spawn });
  assert.equal(r.ok, true); assert.equal(vistas[0].o.shell, false);
  assert.equal(rodarPadrao('rn', ['doctor'], { spawn }).ok, false);
  assert.equal(rodarPadrao(join(dir, 'nao-existe'), ['doctor'], { spawn }).ok, false);
  assert.equal(vistas.length, 1);
});

test('B2: procurarNoPath varre PATH (e PATHEXT no Windows) sem processo', () => {
  const dir = mkdtempSync(join(tmpdir(), 'agy-path-'));
  mkdirSync(join(dir, 'a')); mkdirSync(join(dir, 'b'));
  writeFileSync(join(dir, 'b', 'reason-network'), '');
  assert.equal(procurarNoPath('reason-network', { PATH: [join(dir, 'a'), join(dir, 'b')].join(process.platform === 'win32' ? ';' : ':') }, 'linux'), join(dir, 'b', 'reason-network'));
  writeFileSync(join(dir, 'a', 'reason-network.exe'), '');
  assert.equal(procurarNoPath('reason-network', { PATH: join(dir, 'a'), PATHEXT: '.com;.exe;.cmd' }, 'win32'), join(dir, 'a', 'reason-network.exe'));
  assert.equal(procurarNoPath('reason-network', { PATH: join(dir, 'zz') }, 'linux'), null);
});

test('B5: texto do doctor avisa que doctor/team são do binário e o daemon pode usar rede', () => {
  const [d] = conferirReason({ ...fake({ existe: [BIN], respostas: { doctor: { ok: true, saida: 'ok' } } }), config: {} });
  assert.match(d.detalhe, /comandos do próprio reason-network/);
  assert.match(d.detalhe, /rede/);
});
