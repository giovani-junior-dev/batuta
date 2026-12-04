// D4: mudança de motor, modelo, esforço ou execução no team.json feita fora do painel do Estúdio vira alerta com o antes
// e o depois (caixa nos 3 idiomas, orquestrador, eventos.jsonl). O painel grava a origem junto.
import './home-temp.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { conferirOrigem, registrarOrigem } from '../plugin/hub/lib/config-origem.mjs';
import { itensDoProjeto } from '../plugin/hub/lib/caixa.mjs';

const AQUI = dirname(fileURLToPath(import.meta.url));
const HUB = join(AQUI, '..', 'plugin', 'hub', 'agy-hub.mjs');
const FAKE = join(AQUI, 'fake-agy.mjs');
const jsonl = (arq) => (existsSync(arq) ? readFileSync(arq, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)) : []);

function projeto(team) {
  const repo = mkdtempSync(join(tmpdir(), 'agy-origem-'));
  const g = (...a) => execFileSync('git', a, { windowsHide: true, cwd: repo, stdio: 'ignore' });
  g('init', '-q', '-b', 'main');
  writeFileSync(join(repo, '.gitignore'), '.agy-sdlc/\nspecs/*/runs/\nspecs/*/.lock\ncenario.json\nestado*.json\n');
  g('add', '.'); g('-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-q', '-m', 'init');
  g('branch', 'dev');
  mkdirSync(join(repo, '.agy-sdlc'), { recursive: true });
  writeFileSync(join(repo, '.agy-sdlc', 'team.json'), JSON.stringify({ pr_base: 'dev', execucao: 'acp', verify: { cmd: '' }, revisao: { cruzada: false }, ...team }));
  mkdirSync(join(repo, 'specs', 'x', 'tarefas'), { recursive: true });
  writeFileSync(join(repo, 'specs', 'x', 'SPEC.md'), '# SPEC\n');
  writeFileSync(join(repo, 'specs', 'x', 'tarefas', 'dev-1.md'), '# dev-1\n');
  writeFileSync(join(repo, 'cenario.json'), '{}');
  const env = { ...process.env, AGY_SDLC_AGY_BIN: `${process.execPath}|${FAKE}`, AGY_SDLC_OPENCODE_BIN: `${process.execPath}|${FAKE}`, FAKE_AGY_CENARIO: join(repo, 'cenario.json'), FAKE_AGY_ESTADO: join(repo, 'estado-fake.json'), AGY_SDLC_ESTUDIO_AUTO: '0' };
  const hub = (...a) => JSON.parse(execFileSync(process.execPath, [HUB, ...a], { windowsHide: true, cwd: repo, env, encoding: 'utf8' }).trim().split('\n').pop());
  return { repo, hub };
}

test('D4: mudança em motores/modelos/esforco/execucao fora do painel vira alerta com antes e depois, uma vez', () => {
  const repo = mkdtempSync(join(tmpdir(), 'agy-origem-'));
  mkdirSync(join(repo, '.agy-sdlc'), { recursive: true });
  const arq = join(repo, '.agy-sdlc', 'team.json');
  const t0 = { pr_base: 'dev', motores: { padrao: 'agy' }, modelos: { opencode: { padrao: 'opencode-go/glm-5.3-flash' } }, esforco: { padrao: 'high' } };
  writeFileSync(arq, JSON.stringify(t0));
  assert.equal(conferirOrigem(repo), null, 'primeira leitura: só a base');
  // Pelo painel: grava a origem junto, sem alerta.
  const t1 = { ...t0, esforco: { padrao: 'medium' } };
  registrarOrigem(repo, t1, t0); writeFileSync(arq, JSON.stringify(t1));
  assert.equal(conferirOrigem(repo), null, 'mudança do painel');
  // Campo fora da lista não conta.
  writeFileSync(arq, JSON.stringify({ ...t1, pr_base: 'main' }));
  assert.equal(conferirOrigem(repo), null);
  // À mão (o orquestrador, por exemplo): alerta com antes e depois.
  const t2 = { ...t1, pr_base: 'main', motores: { padrao: 'agy', reserva: 'opencode' }, modelos: { opencode: { padrao: 'opencode-go/kimi-k3.1-pro' } }, execucao: 'acp' };
  writeFileSync(arq, JSON.stringify(t2));
  const m = conferirOrigem(repo);
  assert.deepEqual(m, [
    { campo: 'execucao', antes: null, depois: 'acp' },
    { campo: 'modelos.opencode.padrao', antes: 'opencode-go/glm-5.3-flash', depois: 'opencode-go/kimi-k3.1-pro' },
    { campo: 'motores.reserva', antes: null, depois: 'opencode' },
  ]);
  assert.equal(conferirOrigem(repo), null, 'um alerta por mudança');
  const al = jsonl(join(repo, '.agy-sdlc', 'alertas.jsonl')).filter((a) => a.codigo === 'config_fora');
  assert.equal(al.length, 1);
  assert.match(al[0].detalhe, /modelos\.opencode\.padrao: opencode-go\/glm-5\.3-flash → opencode-go\/kimi-k3\.1-pro/);
  assert.equal(jsonl(join(repo, '.agy-sdlc', 'eventos.jsonl')).filter((e) => e.tipo === 'config_fora').length, 1);
  for (const [idioma, re] of [['pt', /fora do painel/], ['en', /outside the panel/], ['es', /fuera del panel/]]) {
    const i = itensDoProjeto(repo, Date.now(), { idioma }).find((x) => x.tipo === 'config_fora');
    assert.ok(i, idioma); assert.match(i.detalhe, re); assert.match(i.detalhe, /motores\.reserva: — → opencode/);
  }
});

test('D4: o hub confere a origem do team.json ao rodar um estágio', { timeout: 180000 }, () => {
  const p = projeto({ motores: { padrao: 'agy' } });
  p.hub('init', 'x', '--adw', 'hotfix');
  assert.equal(p.hub('stage', 'x').resultado, 'pass');
  const arq = join(p.repo, '.agy-sdlc', 'team.json');
  writeFileSync(arq, JSON.stringify({ ...JSON.parse(readFileSync(arq, 'utf8')), esforco: { padrao: 'max' } }));
  assert.equal(p.hub('stage', 'x').resultado, 'pass');
  const al = jsonl(join(p.repo, '.agy-sdlc', 'alertas.jsonl')).filter((a) => a.codigo === 'config_fora');
  assert.equal(al.length, 1);
  assert.deepEqual(al[0].dados.mudancas, [{ campo: 'esforco.padrao', antes: null, depois: 'max' }]);
});

test('D4: o painel do Estúdio grava a origem junto (salvarTime não gera alerta)', async () => {
  const { salvarTime } = await import('../plugin/estudio/server.mjs');
  const repo = mkdtempSync(join(tmpdir(), 'agy-painel-'));
  mkdirSync(join(repo, '.agy-sdlc'), { recursive: true });
  writeFileSync(join(repo, '.agy-sdlc', 'team.json'), JSON.stringify({ motores: { padrao: 'agy' } }));
  assert.equal(conferirOrigem(repo), null);
  salvarTime(repo, { porPapel: { dev: { motor: 'opencode', modelo: 'opencode-go/glm-5.3-flash', esforco: 'high' } } });
  assert.equal(conferirOrigem(repo), null);
  assert.equal(jsonl(join(repo, '.agy-sdlc', 'alertas.jsonl')).length, 0);
});

test('A1: o anterior do painel vale uma vez só: voltar ao modelo anterior à mão alerta', () => {
  const repo = mkdtempSync(join(tmpdir(), 'agy-origem-a1-'));
  mkdirSync(join(repo, '.agy-sdlc'), { recursive: true });
  const arq = join(repo, '.agy-sdlc', 'team.json');
  const A = { motores: { padrao: 'agy', reserva: 'opencode' }, modelos: { opencode: { padrao: 'opencode-go/kimi-k3.1-pro' } } };
  const N = { ...A, modelos: { opencode: { padrao: 'opencode-go/glm-5.3' } } };
  writeFileSync(arq, JSON.stringify(A));
  assert.equal(conferirOrigem(repo), null, 'base');
  // Dono troca A→N no painel; o hub lê N; o orquestrador grava A à mão.
  registrarOrigem(repo, N, A); writeFileSync(arq, JSON.stringify(N));
  assert.equal(conferirOrigem(repo), null, 'mudança do painel');
  writeFileSync(arq, JSON.stringify(A));
  assert.deepEqual(conferirOrigem(repo), [{ campo: 'modelos.opencode.padrao', antes: 'opencode-go/glm-5.3', depois: 'opencode-go/kimi-k3.1-pro' }]);
  // Sem o hub ler N no meio: depois de 10 s o anterior não vale mais.
  registrarOrigem(repo, N, A); writeFileSync(arq, JSON.stringify(N));
  writeFileSync(arq, JSON.stringify(A));
  assert.ok(conferirOrigem(repo, Date.now() + 11000), 'anterior vencido: alerta');
  // Dentro dos 10 s (o painel gravou a origem e ainda não o team.json), o anterior vale.
  registrarOrigem(repo, N, A);
  assert.equal(conferirOrigem(repo), null);
});

test('A2: team-origem.json esvaziado ou estragado depois da base vira alerta, não base nova', () => {
  for (const lixo of ['{}', 'null', '{"hash":', '[]']) {
    const repo = mkdtempSync(join(tmpdir(), 'agy-origem-a2-'));
    mkdirSync(join(repo, '.agy-sdlc'), { recursive: true });
    const arq = join(repo, '.agy-sdlc', 'team.json');
    writeFileSync(arq, JSON.stringify({ motores: { padrao: 'agy' }, modelos: { opencode: { padrao: 'opencode-go/glm-5.3' } } }));
    assert.equal(conferirOrigem(repo), null, 'base');
    writeFileSync(join(repo, '.agy-sdlc', 'team-origem.json'), lixo);
    writeFileSync(arq, JSON.stringify({ motores: { padrao: 'agy' }, modelos: { opencode: { padrao: 'kimi-hack' } } }));
    const m = conferirOrigem(repo);
    assert.ok(m?.length, `${lixo}: alerta`);
    const al = jsonl(join(repo, '.agy-sdlc', 'alertas.jsonl')).filter((a) => a.codigo === 'config_fora');
    assert.equal(al.length, 1, lixo);
    assert.equal(al[0].dados.origemInvalida, true);
    assert.match(al[0].detalhe, /team-origem\.json/);
    assert.match(al[0].detalhe, /kimi-hack/);
    const i = itensDoProjeto(repo, Date.now(), { idioma: 'en' }).find((x) => x.tipo === 'config_fora');
    assert.match(i.detalhe, /team-origem\.json/);
    assert.equal(conferirOrigem(repo), null, `${lixo}: uma vez`);
  }
});

test('M1: mudança feita fora do painel alerta mesmo quando o dono salva no painel logo depois', async () => {
  const { salvarTime } = await import('../plugin/estudio/server.mjs');
  const repo = mkdtempSync(join(tmpdir(), 'agy-origem-m1-'));
  mkdirSync(join(repo, '.agy-sdlc'), { recursive: true });
  const arq = join(repo, '.agy-sdlc', 'team.json');
  writeFileSync(arq, JSON.stringify({ motores: { padrao: 'agy' } }));
  assert.equal(conferirOrigem(repo), null, 'base');
  writeFileSync(arq, JSON.stringify({ motores: { padrao: 'agy', reserva: 'opencode' } })); // à mão
  salvarTime(repo, { porPapel: { dev: { motor: 'agy', modelo: '', esforco: 'high' } } });
  const al = jsonl(join(repo, '.agy-sdlc', 'alertas.jsonl')).filter((a) => a.codigo === 'config_fora');
  assert.equal(al.length, 1);
  assert.deepEqual(al[0].dados.mudancas, [{ campo: 'motores.reserva', antes: null, depois: 'opencode' }]);
  assert.equal(conferirOrigem(repo), null, 'o que o painel gravou não alerta');
});

test('R1: depois da primeira base, origem apagado conta como inválido: mudar o team alerta uma vez', async () => {
  const { rmSync } = await import('node:fs');
  const repo = mkdtempSync(join(tmpdir(), 'agy-origem-r1-'));
  mkdirSync(join(repo, '.agy-sdlc'), { recursive: true });
  const arq = join(repo, '.agy-sdlc', 'team.json');
  writeFileSync(arq, JSON.stringify({ motores: { padrao: 'agy' } }));
  assert.equal(conferirOrigem(repo), null, 'base');
  assert.equal(jsonl(join(repo, '.agy-sdlc', 'eventos.jsonl')).filter((e) => e.tipo === 'config_base').length, 1, 'a base fica no registro');
  rmSync(join(repo, '.agy-sdlc', 'team-origem.json'));
  writeFileSync(arq, JSON.stringify({ motores: { padrao: 'agy', reserva: 'opencode' } }));
  assert.ok(conferirOrigem(repo)?.length, 'alerta');
  assert.equal(conferirOrigem(repo), null, 'uma vez');
  const al = jsonl(join(repo, '.agy-sdlc', 'alertas.jsonl')).filter((a) => a.codigo === 'config_fora');
  assert.equal(al.length, 1);
  assert.equal(al[0].dados.origemInvalida, true);
  assert.equal(jsonl(join(repo, '.agy-sdlc', 'eventos.jsonl')).filter((e) => e.tipo === 'config_base').length, 1, 'não vira base nova');
});

test('B-a: a marca da base fica também fora do projeto: apagar eventos.jsonl e o origem não volta à primeira leitura', async () => {
  const { rmSync, readdirSync } = await import('node:fs');
  const repo = mkdtempSync(join(tmpdir(), 'agy-origem-ba-'));
  mkdirSync(join(repo, '.agy-sdlc'), { recursive: true });
  const arq = join(repo, '.agy-sdlc', 'team.json');
  writeFileSync(arq, JSON.stringify({ motores: { padrao: 'agy' } }));
  assert.equal(conferirOrigem(repo), null, 'base');
  assert.ok(readdirSync(join(process.env.AGY_SDLC_HOME, 'origens')).length >= 1, 'marcador em homeAgy()/origens');
  rmSync(join(repo, '.agy-sdlc', 'eventos.jsonl'));
  rmSync(join(repo, '.agy-sdlc', 'team-origem.json'));
  writeFileSync(arq, JSON.stringify({ motores: { padrao: 'agy', reserva: 'opencode' } }));
  assert.ok(conferirOrigem(repo)?.length, 'alerta');
  const al = jsonl(join(repo, '.agy-sdlc', 'alertas.jsonl')).filter((a) => a.codigo === 'config_fora');
  assert.equal(al.length, 1);
  assert.equal(al[0].dados.origemInvalida, true);
});
