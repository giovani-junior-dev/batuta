import './home-temp.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { removerArquivos } from '../plugin/hub/lib/remover.mjs';
import { commitar } from '../plugin/hub/lib/git.mjs';

const temp = () => mkdtempSync(join(tmpdir(), 'remover-test-'));
const git = (cwd, ...args) => execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true }).trim();
const canal = fileURLToPath(new URL('../plugin/hub/mcp-batuta.mjs', import.meta.url));
const inventario = (pasta) => readdirSync(pasta, { recursive: true }).sort().map((nome) => [nome, existsSync(join(pasta, nome)) ? readFileSync(join(pasta, nome), 'utf8') : null]);
test('removerArquivos remove itens do worktree e recusa caminhos fora/protegidos', () => {
  const base = temp();
  const cwd = join(base, 'repo');
  const fora = join(base, 'fora');
  mkdirSync(cwd); mkdirSync(fora);
  writeFileSync(join(fora, 'x.txt'), 'externo');
  mkdirSync(join(cwd, '.git'));
  mkdirSync(join(cwd, '.claude'));
  mkdirSync(join(cwd, 'pasta'));
  writeFileSync(join(cwd, 'um.txt'), '1');
  writeFileSync(join(cwd, 'dois.txt'), '2');
  writeFileSync(join(cwd, 'pasta', 'tres.txt'), '3');
  writeFileSync(join(cwd, '.git', 'config'), 'git');
  writeFileSync(join(cwd, '.claude', 'x'), 'protegido');
  writeFileSync(join(cwd, 'AGENTS.md'), 'protegido');
  const link = join(cwd, 'link-fora');
  symlinkSync(fora, link, process.platform === 'win32' ? 'junction' : 'dir');
  const inventarioAntes = inventario(fora);

  const r = removerArquivos({ cwd, caminhos: ['um.txt', 'dois.txt', 'pasta/tres.txt', '../fora/x.txt', join(fora, 'x.txt'), 'link-fora', 'link-fora/x.txt', '.git/config', '.claude/x', 'AGENTS.md'] });

  assert.deepEqual(r.removidos, ['um.txt', 'dois.txt', 'pasta/tres.txt']);
  assert.deepEqual(r.recusados, [
    { caminho: '../fora/x.txt', motivo: 'fora do worktree' },
    { caminho: join(fora, 'x.txt'), motivo: 'caminho absoluto' },
    { caminho: 'link-fora', motivo: 'link para fora do worktree' },
    { caminho: 'link-fora/x.txt', motivo: 'link para fora do worktree' },
    { caminho: '.git/config', motivo: 'pasta .git' },
    { caminho: '.claude/x', motivo: 'área protegida' },
    { caminho: 'AGENTS.md', motivo: 'área protegida' },
  ]);
  assert.equal(existsSync(join(cwd, 'um.txt')), false);
  assert.equal(existsSync(join(cwd, 'dois.txt')), false);
  assert.equal(existsSync(join(cwd, 'pasta', 'tres.txt')), false);
  assert.deepEqual(inventario(fora), inventarioAntes);
  assert.equal(readFileSync(join(cwd, '.git', 'config'), 'utf8'), 'git');

  const limite = removerArquivos({ cwd, caminhos: Array.from({ length: 201 }, (_, i) => `ausente-${i}`) });
  assert.equal(limite.removidos.length, 0);
  assert.ok(limite.recusados.every((item) => item.motivo === 'mais de 200 caminhos'));
});

test('removerArquivos valida pasta recursiva inteira antes de apagar', () => {
  const cwd = temp();
  mkdirSync(join(cwd, 'dir', 'sub'), { recursive: true });
  writeFileSync(join(cwd, 'dir', 'sub', 'ok.txt'), 'ok');
  writeFileSync(join(cwd, 'dir', 'AGENTS.md'), 'protegido');

  const semRecursivo = removerArquivos({ cwd, caminhos: ['dir'] });
  assert.deepEqual(semRecursivo.recusados, [{ caminho: 'dir', motivo: 'pasta exige recursivo: true' }]);
  const comProtegido = removerArquivos({ cwd, caminhos: ['dir'], recursivo: true });
  assert.deepEqual(comProtegido.removidos, []);
  assert.deepEqual(comProtegido.recusados, [{ caminho: 'dir', motivo: 'área protegida' }]);
  assert.equal(existsSync(join(cwd, 'dir', 'sub', 'ok.txt')), true);
  assert.deepEqual(removerArquivos({ cwd, caminhos: ['ausente'] }).recusados, [{ caminho: 'ausente', motivo: 'não existe' }]);
  mkdirSync(join(cwd, 'seguro', 'sub'), { recursive: true });
  writeFileSync(join(cwd, 'seguro', 'sub', 'ok.txt'), 'ok');
  assert.deepEqual(removerArquivos({ cwd, caminhos: ['seguro'], recursivo: true }), { removidos: ['seguro'], recusados: [] });
  assert.equal(existsSync(join(cwd, 'seguro')), false);
});

test('removerArquivos apaga o próprio link interno sem seguir o alvo', () => {
  const cwd = temp();
  mkdirSync(join(cwd, 'alvo'));
  writeFileSync(join(cwd, 'alvo', 'x.txt'), 'alvo');
  symlinkSync(join(cwd, 'alvo'), join(cwd, 'atalho'), process.platform === 'win32' ? 'junction' : 'dir');

  const r = removerArquivos({ cwd, caminhos: ['atalho'] });
  assert.deepEqual(r.removidos, ['atalho']);
  assert.equal(existsSync(join(cwd, 'alvo', 'x.txt')), true);
});

test('removerArquivos para se uma pasta pai vira link antes de apagar', () => {
  const base = temp();
  const cwd = join(base, 'repo');
  const fora = join(base, 'fora');
  mkdirSync(join(cwd, 'seguro', 'sub'), { recursive: true });
  mkdirSync(fora);
  writeFileSync(join(cwd, 'seguro', 'sub', 'arquivo.txt'), 'interno');
  writeFileSync(join(fora, 'vitima.txt'), 'externo');
  let trocou = false;

  const r = removerArquivos({
    cwd,
    caminhos: ['seguro'],
    recursivo: true,
    _antesDeApagar: (caminho) => {
      if (trocou || !caminho.endsWith('arquivo.txt')) return;
      trocou = true;
      renameSync(join(cwd, 'seguro'), join(cwd, 'seguro-original'));
      symlinkSync(fora, join(cwd, 'seguro'), process.platform === 'win32' ? 'junction' : 'dir');
    },
  });

  assert.deepEqual(r, { removidos: [], recusados: [{ caminho: 'seguro', motivo: 'caminho mudou durante a remoção' }] });
  assert.equal(readFileSync(join(fora, 'vitima.txt'), 'utf8'), 'externo');
  assert.equal(readFileSync(join(cwd, 'seguro-original', 'sub', 'arquivo.txt'), 'utf8'), 'interno');
});

test('remoção pelo canal entra no commit do hub como arquivo removido', () => {
  const cwd = temp();
  git(cwd, 'init', '-q');
  git(cwd, 'config', 'user.name', 'teste');
  git(cwd, 'config', 'user.email', 'teste@local');
  writeFileSync(join(cwd, 'apagar.txt'), 'conteudo');
  git(cwd, 'add', '.');
  git(cwd, 'commit', '-q', '-m', 'inicio');

  assert.deepEqual(removerArquivos({ cwd, caminhos: ['apagar.txt'] }), { removidos: ['apagar.txt'], recusados: [] });
  const commit = commitar(cwd, 'remove arquivo');
  assert.deepEqual(commit.arquivos, ['apagar.txt']);
  assert.equal(git(cwd, 'status', '--porcelain'), '');
  assert.equal(git(cwd, 'show', '--format=', '--name-status', 'HEAD'), 'D\tapagar.txt');
});

test('MCP lista ferramentas pelo papel e impede remoção para reviewer', () => {
  const cwd = temp();
  const runDir = temp();
  mkdirSync(join(cwd, '.claude'));
  writeFileSync(join(cwd, '.claude', 'x'), 'protegido');
  writeFileSync(join(cwd, 'manter.txt'), 'conteudo');
  writeFileSync(join(cwd, 'apagar.txt'), 'conteudo');
  const pedir = (papel, reqs) => spawnSync(process.execPath, [canal], {
    cwd,
    input: `${reqs.map((req) => JSON.stringify(req)).join('\n')}\n`,
    encoding: 'utf8',
    windowsHide: true,
    env: { ...process.env, BATUTA_RUN_DIR: runDir, BATUTA_PAPEL: papel, BATUTA_CWD: cwd, BATUTA_TOKEN: 'token' },
  });
  const listaDev = pedir('dev', [{ jsonrpc: '2.0', id: 1, method: 'tools/list' }]);
  assert.equal(listaDev.status, 0, listaDev.stderr);
  const ferramentasDev = JSON.parse(listaDev.stdout).result.tools;
  assert.deepEqual(ferramentasDev.map((f) => f.name), ['entregar_resultado', 'reportar_bloqueio', 'remover_arquivos']);
  assert.equal(ferramentasDev[2].description, 'Remove arquivos ou pastas dentro do seu worktree (o hub confere cada caminho).');
  assert.deepEqual(ferramentasDev[2].inputSchema.required, ['caminhos']);
  assert.equal(ferramentasDev[2].inputSchema.properties.caminhos.maxItems, 200);
  const chamadaDev = pedir('dev', [{ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'remover_arquivos', arguments: { caminhos: ['apagar.txt'] } } }]);
  assert.equal(chamadaDev.status, 0, chamadaDev.stderr);
  assert.match(JSON.parse(chamadaDev.stdout).result.content[0].text, /^removidos: 1; recusados: 0$/);
  const eventos = readFileSync(join(runDir, 'eventos.jsonl'), 'utf8').trim().split(/\r?\n/).map(JSON.parse);
  assert.equal(eventos.at(-1).tipo, 'remocao');
  assert.deepEqual(eventos.at(-1).removidos, ['apagar.txt']);
  assert.deepEqual(eventos.at(-1).recusados, []);
  const chamadaComRecusa = pedir('dev', [{ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'remover_arquivos', arguments: { caminhos: ['.claude/x'] } } }]);
  assert.equal(chamadaComRecusa.status, 0, chamadaComRecusa.stderr);
  assert.match(JSON.parse(chamadaComRecusa.stdout).result.content[0].text, /^removidos: 0; recusados: 1\n- \.claude\/x: área protegida$/);
  const eventoComRecusa = readFileSync(join(runDir, 'eventos.jsonl'), 'utf8').trim().split(/\r?\n/).map(JSON.parse).at(-1);
  assert.equal(eventoComRecusa.tipo, 'remocao');
  assert.deepEqual(eventoComRecusa.recusados, [{ caminho: '.claude/x', motivo: 'área protegida' }]);
  const reviewer = pedir('reviewer', [
    { jsonrpc: '2.0', id: 1, method: 'tools/list' },
    { jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'remover_arquivos', arguments: { caminhos: ['manter.txt'] } } },
  ]);
  assert.equal(reviewer.status, 0, reviewer.stderr);
  const respostas = reviewer.stdout.trim().split(/\r?\n/).map(JSON.parse);
  assert.deepEqual(respostas[0].result.tools.map((f) => f.name), ['entregar_resultado', 'reportar_bloqueio']);
  assert.equal(respostas[1].result.content[0].text, 'remover_arquivos é só do dev');
  assert.equal(respostas[1].result.isError, true);
  assert.equal(existsSync(join(cwd, 'manter.txt')), true);
});
