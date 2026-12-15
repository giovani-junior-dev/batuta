// Limpeza por pasta (encerrarProcessosEm / encerrarDemanda): nunca o Estúdio, o portal, outro hub, nem a cadeia de pais;
// nunca a raiz de um repositório adotado. Foi o que derrubou o Estúdio da VPS (SIGKILL) no fim da sessão do produto.
import './home-temp.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ancestraisDe, ehRaizAdotada, encerrarDemanda, encerrarProcessosEm, filtrarProcessos } from '../plugin/hub/lib/processos.mjs';

test('poupa a cadeia de pais, o Estúdio, o portal e outro hub, mesmo citando a pasta', () => {
  const repo = 'C:\\proj\\encurtador'; // caminho do Windows fica como está também no Linux
  const lista = [
    { ProcessId: 1, ParentProcessId: 0, Name: 'systemd', CommandLine: '/sbin/init' },
    { ProcessId: 20, ParentProcessId: 1, Name: 'node', CommandLine: `node agy-hub.mjs estudio --repo ${repo}` },
    { ProcessId: 21, ParentProcessId: 20, Name: 'node', CommandLine: `node agy-hub.mjs fundacao --rodar --repo ${repo}` }, // o hub que roda a limpeza
    { ProcessId: 22, ParentProcessId: 1, Name: 'node', CommandLine: `node agy-hub.mjs portal --repo ${repo}` },
    { ProcessId: 23, ParentProcessId: 1, Name: 'node', CommandLine: `node agy-hub.mjs stage x --repo ${repo}` },
    { ProcessId: 30, ParentProcessId: 21, Name: 'node', CommandLine: `node mcp-batuta.mjs --sessao ${repo}` }, // canal do agente: sai
    { ProcessId: 31, ParentProcessId: 20, Name: 'bash', CommandLine: `bash -c cd ${repo}` }, // filho do Estúdio, mas não é o Estúdio
  ];
  const eu = ancestraisDe(lista, 21);
  assert.deepEqual([...eu].sort((a, b) => a - b), [0, 1, 20, 21]);
  const alvos = filtrarProcessos(lista, repo, { poupar: eu, poupaHubs: true }).map((p) => p.pid).sort((a, b) => a - b);
  assert.deepEqual(alvos, [30, 31]);
  // Sem a defesa (o comportamento antigo) o Estúdio e os hubs entravam na lista.
  const antigo = filtrarProcessos(lista, repo).map((p) => p.pid);
  for (const pid of [20, 21, 22, 23]) assert.ok(antigo.includes(pid), `sem defesa, ${pid} entrava`);
});

test('a raiz de um repositório adotado é recusada com aviso (nada é encerrado)', () => {
  const raiz = mkdtempSync(join(tmpdir(), 'agy-raiz-'));
  mkdirSync(join(raiz, '.git'), { recursive: true });
  mkdirSync(join(raiz, '.agy-sdlc'), { recursive: true });
  writeFileSync(join(raiz, '.agy-sdlc', 'team.json'), '{}');
  assert.equal(ehRaizAdotada(raiz), true);
  const r = encerrarProcessosEm(raiz);
  assert.deepEqual([...r], []);
  assert.match(r.aviso, /raiz de um repositório adotado/);
  assert.equal(encerrarDemanda(null, raiz).avisos.some((a) => /raiz de um repositório adotado/.test(a.motivo)), true);
  // Worktree (.git é arquivo) não é raiz.
  const wt = mkdtempSync(join(tmpdir(), 'agy-wt-'));
  mkdirSync(join(wt, '.agy-sdlc'), { recursive: true });
  writeFileSync(join(wt, '.agy-sdlc', 'team.json'), '{}');
  writeFileSync(join(wt, '.git'), 'gitdir: x');
  assert.equal(ehRaizAdotada(wt), false);
});
