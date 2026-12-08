import './home-temp.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { falhasDoLog, envSemEstudio, comandoIsolado, reverificarIsolado, ehAmbiente } from '../plugin/hub/lib/verify-falhas.mjs';
import { criarPipeline, transicionar, TEAM_PADRAO } from '../plugin/hub/lib/pipeline.mjs';
import { promptTester, promptReviewer, promptDocument } from '../plugin/hub/lib/prompts.mjs';
import { lerJsonl } from '../plugin/hub/lib/util.mjs';
import { rodarVerify } from '../plugin/hub/lib/stages.mjs';
import { git, projetoHub } from './projeto-hub.mjs';

test('falhasDoLog extrai no máximo cinco falhas TAP com erro e arquivo', () => {
  const log = Array.from({ length: 7 }, (_, i) => `not ok ${i + 1} - teste ${i + 1}\n  ---\n  error: |-\n    erro ${i + 1}\n    detalhe\n  location: 'tests/a-${i + 1}.test.mjs:3:4'\n  ...`).join('\n');
  const falhas = falhasDoLog(log);
  assert.equal(falhas.length, 5);
  assert.deepEqual(falhas[0], { n: 1, nome: 'teste 1', erro: 'erro 1', arquivo: 'tests/a-1.test.mjs' });
});

test('ambiente e comando isolado removem variáveis do Estúdio e aplicam timeout', () => {
  assert.deepEqual(envSemEstudio({ AGY_SDLC_DENTRO_ESTUDIO: '1', PATH: 'x' }), { PATH: 'x' });
  assert.deepEqual(envSemEstudio({ PATH: 'x', AGY_SDLC_UNIT: '1' }), { PATH: 'x' });
  assert.equal(comandoIsolado({ verify: { cmd: 'npm test', isolado: 'node {arquivos}' } }, ['a test.mjs', 'b.mjs']), 'node "a test.mjs" "b.mjs"');
  assert.equal(comandoIsolado({}, ['a.mjs']), 'node --test "a.mjs"');
  assert.equal(reverificarIsolado(process.cwd(), [{ arquivo: '../package.json' }], {}, '').status, 'sem_arquivo');
  assert.equal(reverificarIsolado(process.cwd(), [{ arquivo: '..' }], {}, '').status, 'sem_arquivo');
  assert.equal(reverificarIsolado(process.cwd(), [{ arquivo: 'tests/home-temp.test.mjs' }], { verify: { isolado: 'node tests/rodar.mjs {arquivos}', timeout_s: 60 } }, '').status, 'instavel');
  assert.equal(ehAmbiente({ resultado: 'fail', motivo: 'infra: falhou' }), true);
  assert.equal(ehAmbiente({ resultado: 'fail', negacoes: 1 }), false);
  assert.equal(ehAmbiente({ resultado: 'fail', negacoes: 1, motivo: 'sem resultado' }), true);
  assert.equal(ehAmbiente({ resultado: 'pass', ambiente: true }), false);
  const antiga = process.env.AGY_SDLC_DENTRO_ESTUDIO;
  process.env.AGY_SDLC_DENTRO_ESTUDIO = '1';
  try { assert.equal(rodarVerify(process.cwd(), { cmd: 'node -e "process.stdout.write(process.env.AGY_SDLC_DENTRO_ESTUDIO || \'\')"', timeout_s: 10 }).saida.trim(), ''); }
  finally { if (antiga === undefined) delete process.env.AGY_SDLC_DENTRO_ESTUDIO; else process.env.AGY_SDLC_DENTRO_ESTUDIO = antiga; }
});

test('identidade das falhas dirige o thrash e seis falhas ambientais bloqueiam sem gastar build', () => {
  const repo = mkdtempSync(join(tmpdir(), 'agy-esteira-fix-limite-'));
  const team = { ...TEAM_PADRAO, max_tentativas_build: 3 };
  let p = { slug: 'x', estado: 'rodando', estagio: 'build', estagios: ['build', 'review', 'aprovar'], tentativa_build: 1, historico: [] };
  p = transicionar(repo, p, team, { resultado: 'pass', inicio: 'a' });
  p = transicionar(repo, p, team, { resultado: 'fail', motivo: 'review 1', gaps: [{ dono: 'dev-1', descricao: 'texto original', falhas: ['teste A', 'teste B'] }], inicio: 'a' });
  p = transicionar(repo, p, team, { resultado: 'pass', inicio: 'a' });
  p = transicionar(repo, p, team, { resultado: 'fail', motivo: 'review 2; saída diferente', gaps: [{ dono: 'dev-1', descricao: 'texto alterado', falhas: ['teste B', 'teste A'] }], inicio: 'a' });
  assert.equal(p.estado, 'bloqueado');
  assert.match(p.motivo, /thrash/);

  let q = { slug: 'ambiente', estado: 'rodando', estagio: 'build', estagios: ['build', 'review'], tentativa_build: 1, historico: [] };
  for (let n = 0; n < 6; n++) q = transicionar(repo, q, TEAM_PADRAO, { resultado: 'fail', motivo: `permissão negada ${n}`, ambiente: true, inicio: 'a' });
  assert.equal(q.estado, 'bloqueado');
  assert.match(q.motivo, /^ambiente:.*permissão negada/);
  assert.equal(q.tentativa_build, 1);
  assert.equal(q.tentativas_ambiente, 6);
  assert.ok(lerJsonl(join(repo, '.agy-sdlc', 'alertas.jsonl')).some((a) => a.codigo === 'ambiente'));
});

test('pipeline classifica as três origens de ambiente sem gastar build e roteia checklist da primeira reprovação do review', () => {
  const repo = mkdtempSync(join(tmpdir(), 'agy-esteira-fix-'));
  const team = { ...TEAM_PADRAO, max_tentativas_build: 3 };
  const p = { slug: 'teste-fix', estado: 'rodando', estagio: 'build', estagios: ['build', 'review', 'aprovar'], tentativa_build: 1, historico: [], gaps_pendentes: [] };
  let estado = p;
  mkdirSync(join(repo, 'specs', p.slug, 'runs', 'permissao'), { recursive: true });
  writeFileSync(join(repo, 'specs', p.slug, 'runs', 'permissao', 'eventos.jsonl'), JSON.stringify({ tipo: 'permissao', decisao: 'negar' }) + '\n');
  for (const r of [
    { resultado: 'fail', motivo: 'infra: repetição esgotada' },
    { resultado: 'fail', motivo: 'sem_resultado: agente não entregou' },
    { resultado: 'fail', motivo: 'bloqueado: execução interrompida', run: 'permissao' },
  ]) estado = transicionar(repo, estado, team, { ...r, inicio: 'agora' });
  assert.equal(estado.tentativa_build, 1);
  assert.equal(estado.tentativas_ambiente, 3);
  estado.estagio = 'review';
  estado.tentativa_build = 3;
  estado = transicionar(repo, estado, team, { resultado: 'fail', gaps: [{ dono: 'dev-1', descricao: 'K1: corrigir' }], motivo: 'review', inicio: 'agora' });
  assert.equal(estado.estado, 'rodando');
  assert.equal(estado.estagio, 'build');
  assert.equal(estado.revisao_ao_dev, true);
  assert.match(estado.gaps_pendentes[0].descricao, /K1/);
});

test('erro de infra/ambiente aguarda infra sem gastar build', () => {
  const repo = mkdtempSync(join(tmpdir(), 'agy-esteira-fix-erro-ambiente-'));
  const p = { slug: 'erro-ambiente', estado: 'rodando', estagio: 'build', estagios: ['build', 'review'], tentativa_build: 1, historico: [] };
  const estado = transicionar(repo, p, TEAM_PADRAO, { resultado: 'erro', motivo: 'infra: verify isolado estourou o tempo', inicio: 'agora' });
  assert.equal(estado.estado, 'aguardando_infra');
  assert.equal(estado.tentativa_build, 1);
  assert.ok(!estado.tentativas_ambiente, 'D-34: erro de infra não conta em tentativas_ambiente');
  assert.equal(estado.infra.tipo, 'infra');
  assert.ok(estado.infra.proxima);
  assert.match(estado.motivo, /^erro de infraestrutura em build: infra: verify isolado estourou o tempo/);
});

test('verify da integração instável libera build e registra as falhas identificadas', () => {
  const verify = { cmd: 'node verify-fixture.mjs', isolado: 'node -e "process.exit(0)"', timeout_s: 30 };
  const t = projetoHub({ iniciar: false, time: { verify } });
  mkdirSync(join(t.repo, 'tests'), { recursive: true });
  writeFileSync(join(t.repo, 'tests', 'falha.test.mjs'), '');
  writeFileSync(join(t.repo, 'verify-fixture.mjs'), `if (process.cwd().includes('integracao')) { console.log("not ok 1 - teste instavel\\n  ---\\n  error: | -\\n    falha de ambiente\\n  location: 'tests/falha.test.mjs:3:4'\\n  ..."); process.exitCode = 1; }`);
  git(t.repo, 'checkout', 'dev');
  git(t.repo, 'add', 'tests/falha.test.mjs', 'verify-fixture.mjs');
  git(t.repo, 'commit', '-q', '-m', 'verify fixture');
  assert.equal(t.hub('init', 'todo', '--adw', 'hotfix').ok, true);
  const r = t.hub('stage', 'todo');
  assert.equal(r.resultado, 'pass', JSON.stringify(r));
  assert.ok(t.eventos().some((e) => e.tipo === 'verify_instavel' && e.estagio === 'build' && e.falhas.includes('teste instavel')));
});

test('verify da integração e verify isolado falhando reprova build com nomes e gap de falhas', () => {
  const verify = { cmd: 'node verify-fixture.mjs', isolado: 'node -e "process.exit(1)"', timeout_s: 30 };
  const t = projetoHub({ iniciar: false, time: { verify } });
  mkdirSync(join(t.repo, 'tests'), { recursive: true });
  writeFileSync(join(t.repo, 'tests', 'falha.test.mjs'), '');
  writeFileSync(join(t.repo, 'verify-fixture.mjs'), `if (process.cwd().includes('integracao')) { console.log("not ok 1 - teste reproduzido\\n  ---\\n  error: |-\\n    falha persistente\\n  location: 'tests/falha.test.mjs:3:4'\\n  ..."); process.exitCode = 1; }`);
  git(t.repo, 'checkout', 'dev');
  git(t.repo, 'add', 'tests/falha.test.mjs', 'verify-fixture.mjs');
  git(t.repo, 'commit', '-q', '-m', 'verify fixture');
  assert.equal(t.hub('init', 'todo', '--adw', 'hotfix').ok, true);
  const r = t.hub('stage', 'todo');
  assert.equal(r.resultado, 'fail', JSON.stringify(r));
  assert.match(r.motivo, /teste reproduzido/);
  assert.ok(r.gaps.some((g) => g.falhas?.includes('teste reproduzido')));
});

test('app do e2e inicia sem variáveis herdadas do Estúdio', { timeout: 180000 }, () => {
  const fixture = join(tmpdir(), `agy-app-env-${process.pid}.mjs`);
  const marker = join(tmpdir(), `agy-app-env-${process.pid}.txt`);
  const run = { cmd: `node "${fixture}" {port}`, health: 'http://127.0.0.1:{port}/', timeout_s: 20 };
  const t = projetoHub({ adw: 'feature', time: { run } });
  writeFileSync(fixture, `import { writeFileSync } from 'node:fs';\nimport { createServer } from 'node:http';\nwriteFileSync(${JSON.stringify(marker)}, process.env.AGY_SDLC_DENTRO_ESTUDIO || '');\ncreateServer((_, r) => { r.end('ok'); }).listen(Number(process.argv[2]), '127.0.0.1');\n`);
  t.env.AGY_SDLC_DENTRO_ESTUDIO = '1';
  try {
    assert.equal(t.hub('stage', 'todo').resultado, 'pass', JSON.stringify(t.p()));
    assert.equal(t.hub('stage', 'todo').resultado, 'pass', JSON.stringify(t.p()));
    assert.equal(t.hub('stage', 'todo').resultado, 'pass', JSON.stringify(t.p()));
    assert.equal(readFileSync(marker, 'utf8'), '');
  } finally { try { unlinkSync(fixture); } catch { /* arquivo temporário */ } try { unlinkSync(marker); } catch { /* arquivo temporário */ } }
});

test('entregar aceita verify instável após atualizar a base e registra as falhas', { timeout: 180000 }, () => {
  const fixture = join(tmpdir(), `agy-verify-entrega-${process.pid}.mjs`);
  const verify = { cmd: `node "${fixture}"`, isolado: 'node -e "process.exit(0)"', timeout_s: 30 };
  const t = projetoHub({ adw: 'hotfix', time: { verify } });
  writeFileSync(fixture, `import { existsSync } from 'node:fs';\nif (existsSync('verify-marker')) { console.log("not ok 1 - teste instável\\n  ---\\n  error: |-\\n    falha transitória\\n  location: 'tests/falha.test.mjs:3:4'\\n  ..."); process.exitCode = 1; }\n`);
  try {
    assert.equal(t.hub('stage', 'todo').resultado, 'pass');
    assert.equal(t.hub('stage', 'todo').resultado, 'pass');
    const aprovado = t.hub('approve', 'todo', '--rubrica', join(t.repo, 'rubrica.md'));
    assert.equal(aprovado.estado, 'concluido', JSON.stringify(aprovado));

    git(t.repo, 'checkout', 'dev');
    writeFileSync(join(t.repo, 'verify-marker'), 'altera o verify da base atualizada\n');
    git(t.repo, 'add', 'verify-marker');
    git(t.repo, 'commit', '-q', '-m', 'verify marker');
    git(t.repo, 'checkout', 'main');

    assert.equal(git(t.integ, 'rev-parse', 'HEAD'), t.p().commit_aprovado);
    const entregue = t.hub('entregar', 'todo', '--confirmado');
    assert.equal(entregue.ok, true, JSON.stringify({ entregue, eventos: t.eventos().slice(-5) }));
    assert.deepEqual(t.p().entrega.instavel, ['teste instável']);
    assert.ok(t.eventos().some((e) => e.tipo === 'verify_instavel' && e.estagio === 'entrega' && e.falhas.includes('teste instável')));
  } finally {
    try { unlinkSync(fixture); } catch { /* arquivo temporário */ }
  }
});

test('entregar retorna ao build quando o verify reproduz falha isolada', { timeout: 180000 }, () => {
  const fixture = join(tmpdir(), `agy-verify-entrega-reproduzida-${process.pid}.mjs`);
  const verify = { cmd: `node "${fixture}"`, isolado: 'node -e "process.exit(1)"', timeout_s: 30 };
  const t = projetoHub({ adw: 'hotfix', time: { verify } });
  writeFileSync(fixture, `import { existsSync } from 'node:fs';\nif (existsSync('verify-marker')) { console.log("not ok 1 - teste reproduzido\\n  ---\\n  error: |-\\n    falha persistente\\n  location: 'tests/falha.test.mjs:3:4'\\n  ..."); process.exitCode = 1; }\n`);
  try {
    assert.equal(t.hub('stage', 'todo').resultado, 'pass');
    assert.equal(t.hub('stage', 'todo').resultado, 'pass');
    assert.equal(t.hub('approve', 'todo', '--rubrica', join(t.repo, 'rubrica.md')).estado, 'concluido');
    git(t.repo, 'checkout', 'dev');
    writeFileSync(join(t.repo, 'verify-marker'), 'ativa verify\n');
    git(t.repo, 'add', 'verify-marker'); git(t.repo, 'commit', '-q', '-m', 'verify marker'); git(t.repo, 'checkout', 'main');
    const entregue = t.hub('entregar', 'todo', '--confirmado');
    assert.equal(entregue.ok, false);
    assert.equal(t.p().estagio, 'build');
    assert.equal(t.p().gaps_pendentes[0].origem, 'entrega');
    assert.ok(t.p().gaps_pendentes[0].falhas.includes('teste reproduzido'));
  } finally { try { unlinkSync(fixture); } catch { /* arquivo temporário */ } }
});

test('prompts incorporam orientação opcional e tester recebe instruções de uso do navegador', () => {
  const dados = { slug: 'x', wt: '/w', spec: '/s', tarefas: [], resultado: '/r', orientacao: 'Oriente 1', url: 'http://localhost', criterios: 'A1', runsDir: '/runs', base: 'main' };
  for (const p of [promptTester(dados), promptReviewer(dados), promptReviewer({ ...dados, rodada: 2, desde: 'abc' }), promptDocument(dados)]) assert.match(p, /## Orientação do orquestrador\nOriente 1/);
  for (const p of [promptTester({ ...dados, orientacao: '' }), promptReviewer({ ...dados, orientacao: '' }), promptDocument({ ...dados, orientacao: '' })]) assert.doesNotMatch(p, /## Orientação do orquestrador/);
  const tester = promptTester(dados);
  for (const trecho of ['curl e wget são negados pela política', 'o hub já conferiu o health', 'use o MCP playwright', 'uma negação não é bloqueio: tente o caminho permitido']) assert.ok(tester.includes(trecho));
});

test('approve incorpora SPEC, orientação e tarefa atualizadas sem commitar sobras; entrega passa', { timeout: 180000 }, () => {
  const t = projetoHub({ adw: 'hotfix' });
  assert.equal(t.hub('stage', 'todo').resultado, 'pass');
  assert.equal(t.hub('stage', 'todo').resultado, 'pass');
  const spec = '# SPEC atualizada\n';
  const orientacao = 'Priorize compatibilidade.\n';
  const tarefa = '# Tarefa atualizada\n';
  writeFileSync(join(t.repo, 'specs', 'todo', 'SPEC.md'), spec);
  writeFileSync(join(t.repo, 'specs', 'todo', 'orientacao.md'), orientacao);
  writeFileSync(join(t.repo, 'specs', 'todo', 'tarefas', 'dev-1.md'), tarefa);
  writeFileSync(join(t.repo, 'specs', 'todo', 'tarefas', '.env'), 'nao commitar\n');
  writeFileSync(join(t.integ, 'sobra.js'), 'não deve entrar no commit de approve\n');
  const aprovado = t.hub('approve', 'todo', '--rubrica', join(t.repo, 'rubrica.md'));
  assert.equal(aprovado.estado, 'concluido', JSON.stringify(aprovado));
  assert.equal(readFileSync(join(t.integ, 'specs', 'todo', 'SPEC.md'), 'utf8'), spec);
  assert.equal(readFileSync(join(t.integ, 'specs', 'todo', 'orientacao.md'), 'utf8'), orientacao);
  assert.equal(readFileSync(join(t.integ, 'specs', 'todo', 'tarefas', 'dev-1.md'), 'utf8'), tarefa);
  const commit = execFileSync('git', ['show', '--format=', '--name-only', 'HEAD'], { cwd: t.integ, encoding: 'utf8', windowsHide: true });
  assert.match(commit, /specs[\\/]todo[\\/]tarefas[\\/]dev-1\.md/);
  assert.doesNotMatch(commit, /specs[\\/]todo[\\/]tarefas[\\/]\.env/);
  assert.match(execFileSync('git', ['log', '-1', '--format=%s'], { cwd: t.integ, encoding: 'utf8', windowsHide: true }), /docs\(todo\): cronograma final/);
  assert.ok(t.eventos().some((e) => e.tipo === 'sobra' && e.estagio === 'aprovar' && e.arquivos.includes('sobra.js')));
  const entregue = t.hub('entregar', 'todo', '--confirmado');
  assert.equal(entregue.ok, true, JSON.stringify(entregue));
  assert.equal(t.p().entrega.quando !== undefined, true);
});

test('adopt inclui os arquivos de estado da origem e autonomia na lista de ignorados', () => {
  const t = projetoHub({ iniciar: false });
  const adotado = t.hub('adopt');
  assert.equal(adotado.ok, true, JSON.stringify(adotado));
  const ignore = readFileSync(join(t.repo, '.gitignore'), 'utf8');
  assert.match(ignore, /^\.agy-sdlc\/team-origem\.json$/m);
  assert.match(ignore, /^\.agy-sdlc\/autonomia\.json$/m);
});

test('D-34: erro de infra não incrementa tentativas_ambiente; só o fail de ambiente conta', () => {
  const repo = mkdtempSync(join(tmpdir(), 'agy-esteira-fix-d34-'));
  let p = { slug: 'd34', estado: 'rodando', estagio: 'build', estagios: ['build', 'review'], tentativa_build: 1, tentativas_ambiente: 0, historico: [] };
  p = transicionar(repo, p, TEAM_PADRAO, { resultado: 'erro', motivo: 'infra: caiu', inicio: 'a' });
  assert.equal(p.estado, 'aguardando_infra');
  assert.equal(p.tentativas_ambiente, 0);
  p.estado = 'rodando';
  p = transicionar(repo, p, TEAM_PADRAO, { resultado: 'fail', motivo: 'permissão negada', ambiente: true, inicio: 'a' });
  assert.equal(p.tentativas_ambiente, 1);
});
