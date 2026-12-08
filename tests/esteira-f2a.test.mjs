import './home-temp.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { reprovacoesSeguidas, alvoDoRefazer, refazerIntegracao } from '../plugin/hub/lib/convergencia.mjs';
import { baseDoDiff } from '../plugin/hub/lib/base-remota.mjs';
import { criarPipeline, transicionar, TEAM_PADRAO } from '../plugin/hub/lib/pipeline.mjs';
import { promptTester } from '../plugin/hub/lib/prompts.mjs';
import { ehAmbiente } from '../plugin/hub/lib/verify-falhas.mjs';
import { tamanhoDoDiff } from '../plugin/hub/lib/revisao.mjs';
import { protegidosDaBranch } from '../plugin/hub/lib/freios.mjs';
import { git } from './projeto-hub.mjs';

test('convergência quebra sequência quando gaps diminuem e trata históricos antigos', () => {
  const hist = (nums) => ({ historico: nums.map((gaps_n) => ({ estagio: 'review', resultado: 'fail', gaps_n })) });
  assert.equal(reprovacoesSeguidas(hist([10, 2])), 1);
  assert.equal(reprovacoesSeguidas(hist([2, 2])), 2);
  assert.equal(reprovacoesSeguidas(hist([2, 3])), 2);
  assert.equal(reprovacoesSeguidas({ historico: [{ estagio: 'review', resultado: 'fail' }, { estagio: 'review', resultado: 'fail' }] }), 2);
});

test('refazer preserva revisão aprovada e junta base remota atualizada', () => {
  const dir = mkdtempSync(join(tmpdir(), 'agy-refazer-f2a-'));
  const bare = mkdtempSync(join(tmpdir(), 'agy-remoto-f2a-'));
  const g = (...args) => execFileSync('git', args, { cwd: dir, encoding: 'utf8', windowsHide: true });
  execFileSync('git', ['init', '-q', '--bare', bare], { windowsHide: true });
  execFileSync('git', ['init', '-q', '-b', 'main', dir], { windowsHide: true });
  g('config', 'user.name', 'test'); g('config', 'user.email', 'test@test');
  writeFileSync(join(dir, 'base.txt'), 'init'); g('add', '.'); g('commit', '-q', '-m', 'init');
  g('remote', 'add', 'origin', bare); g('push', '-q', '-u', 'origin', 'main');
  const inicial = g('rev-parse', 'HEAD').trim();
  writeFileSync(join(dir, 'aprovado.txt'), 'aprovado'); g('add', '.'); g('commit', '-q', '-m', 'aprovado');
  const revisado = g('rev-parse', 'HEAD').trim();
  const p = { commit_inicial: inicial, historico: [{ estagio: 'review', resultado: 'pass', commit_revisado: revisado }] };
  assert.equal(alvoDoRefazer(p), revisado);
  g('branch', 'integracao'); g('checkout', '-q', 'integracao');
  assert.equal(refazerIntegracao(dir, p, 'main').ok, true);
  assert.ok(g('show', 'HEAD:aprovado.txt'));
  const outro = mkdtempSync(join(tmpdir(), 'agy-outro-f2a-'));
  execFileSync('git', ['clone', '-q', '--branch', 'main', bare, outro], { windowsHide: true });
  const go = (...args) => execFileSync('git', args, { cwd: outro, encoding: 'utf8', windowsHide: true });
  go('config', 'user.name', 'test'); go('config', 'user.email', 'test@test');
  writeFileSync(join(outro, 'remoto.txt'), 'remoto');
  writeFileSync(join(outro, 'AGENTS.md'), 'instruções da base remota');
  go('add', '.'); go('commit', '-q', '-m', 'remoto'); go('push', '-q');
  assert.equal(refazerIntegracao(dir, p, 'main').ok, true);
  assert.equal(baseDoDiff(dir, 'main'), 'origin/main');
  assert.equal(tamanhoDoDiff(dir, baseDoDiff(dir, 'main'), 'x').arquivos, 1, 'só aprovado.txt da demanda conta; remoto.txt não entra no diff');
  assert.deepEqual(protegidosDaBranch(dir, baseDoDiff(dir, 'main'), 'HEAD', {}, dir), []);
  assert.deepEqual(protegidosDaBranch(dir, 'main', 'HEAD', {}, dir), ['AGENTS.md']);
  assert.ok(g('show', 'HEAD:remoto.txt'));
  const semRemoto = mkdtempSync(join(tmpdir(), 'agy-sem-remoto-'));
  execFileSync('git', ['init', '-q', semRemoto], { windowsHide: true });
  assert.equal(baseDoDiff(semRemoto, 'main'), 'main');
});

test('contador de ambiente exige falha ambiental e sucesso zera sem contar negações', () => {
  assert.equal(ehAmbiente({ resultado: 'pass', ambiente: true }), false);
  assert.equal(ehAmbiente({ resultado: 'fail', negacoes: 1, motivo: 'erro no código' }), false);
  assert.equal(ehAmbiente({ resultado: 'fail', negacoes: 1, motivo: 'sem resultado' }), true);
  const repo = mkdtempSync(join(tmpdir(), 'agy-pipeline-f2a-'));
  mkdirSync(join(repo, '.agy-sdlc'), { recursive: true });
  let p = criarPipeline(repo, 'x', 'hotfix', 'main');
  p.tentativas_ambiente = 2;
  p = transicionar(repo, p, TEAM_PADRAO, { resultado: 'pass', negacoes: 3 });
  assert.equal(p.tentativas_ambiente, 0);
});

test('reprovação e2e só ambiental permanece no e2e sem avançar tentativa', () => {
  const repo = mkdtempSync(join(tmpdir(), 'agy-e2e-ambiente-f2a-'));
  mkdirSync(join(repo, '.agy-sdlc'), { recursive: true });
  const p = { slug: 'x', estado: 'rodando', estagio: 'e2e', estagios: ['build', 'review', 'e2e'], tentativa_build: 4, tentativas_ambiente: 0, historico: [] };
  const next = transicionar(repo, p, TEAM_PADRAO, { resultado: 'fail', ambiente: true, so_ambiente: true, motivo: 'e2e não executado por ambiente: A1', gaps: [] });
  assert.equal(next.estado, 'rodando');
  assert.equal(next.estagio, 'e2e');
  assert.equal(next.tentativa_build, 4);
});

test('prompt tester informa pasta temporária, motivo de ambiente e saída em log', () => {
  const p = promptTester({ slug: 'x', wt: '/w', spec: '/s', url: 'http://localhost', criterios: 'A1', tarefas: [], resultado: '/r', tmp: '/runs/e2e-1/tester/tmp' });
  assert.match(p, /\/runs\/e2e-1\/tester\/tmp/);
  assert.match(p, /nao_executado/);
});
