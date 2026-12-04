// Motor reserva: segue a configuração do papel (D3), avisa a troca e a volta (D1), marca a cota por motor e família de
// modelo (D2).
import './home-temp.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { familiaModelo, limparForaDoAr, marcarForaDoAr, motorForaDoAr } from '../plugin/hub/lib/motores.mjs';
import { itensDoProjeto } from '../plugin/hub/lib/caixa.mjs';
import { lerTeam } from '../plugin/hub/lib/pipeline.mjs';
import { lerEstadoFake } from './estado-fake.mjs';
import { motorParado } from '../plugin/hub/lib/resumo-estado.mjs';
import { abrirTroca, avisarVolta, esforcoAjustado } from '../plugin/hub/lib/troca-motor.mjs';

const AQUI = dirname(fileURLToPath(import.meta.url));
const HUB = join(AQUI, '..', 'plugin', 'hub', 'agy-hub.mjs');
const FAKE = join(AQUI, 'fake-agy.mjs');
const TERCEIROS = 'api do modelo falhou: cota esgotada (⚠ Third-party quota reached. Please switch to Gemini models)';
const jsonl = (arq) => (existsSync(arq) ? readFileSync(arq, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)) : []);

function projeto(team, cenario, devs = 1) {
  const repo = mkdtempSync(join(tmpdir(), 'agy-reserva-'));
  const g = (...a) => execFileSync('git', a, { windowsHide: true, cwd: repo, stdio: 'ignore' });
  g('init', '-q', '-b', 'main');
  writeFileSync(join(repo, '.gitignore'), '.agy-sdlc/\nspecs/*/runs/\nspecs/*/.lock\ncenario.json\nestado*.json\n');
  g('add', '.'); g('-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-q', '-m', 'init');
  g('branch', 'dev');
  mkdirSync(join(repo, '.agy-sdlc'), { recursive: true });
  writeFileSync(join(repo, '.agy-sdlc', 'team.json'), JSON.stringify({ pr_base: 'dev', execucao: 'acp', verify: { cmd: '' }, revisao: { cruzada: false }, ...team }));
  mkdirSync(join(repo, 'specs', 'x', 'tarefas'), { recursive: true });
  writeFileSync(join(repo, 'specs', 'x', 'SPEC.md'), '# SPEC\n');
  for (let n = 1; n <= devs; n++) writeFileSync(join(repo, 'specs', 'x', 'tarefas', `dev-${n}.md`), `# dev-${n}\n`);
  writeFileSync(join(repo, 'cenario.json'), JSON.stringify(cenario));
  const estado = join(repo, 'estado-fake.json');
  const env = { ...process.env, AGY_SDLC_AGY_BIN: `${process.execPath}|${FAKE}`, AGY_SDLC_OPENCODE_BIN: `${process.execPath}|${FAKE}`, FAKE_AGY_CENARIO: join(repo, 'cenario.json'), FAKE_AGY_ESTADO: estado, AGY_SDLC_ESTUDIO_AUTO: '0', AGY_SDLC_ESPERA_API: '0' };
  const hub = (...a) => JSON.parse(execFileSync(process.execPath, [HUB, ...a], { windowsHide: true, cwd: repo, env, encoding: 'utf8' }).trim().split('\n').pop());
  return { repo, hub, estado, sessao: (run, ag) => JSON.parse(readFileSync(join(repo, 'specs', 'x', 'runs', run, ag, 'sessao.json'), 'utf8')) };
}

test('D2: família do modelo pelo id (sem o provedor)', () => {
  assert.equal(familiaModelo('gemini-4-hydrogen-high'), 'gemini');
  assert.equal(familiaModelo('claude-sonnet-5-5'), 'claude');
  assert.equal(familiaModelo('opencode-go/kimi-k3.1-pro'), 'kimi');
  assert.equal(familiaModelo('opencode-go/glm-5.3-flash'), 'glm');
  assert.equal(familiaModelo(null), '*');
});

test('D2: a marca vale para o motor e a família; "Third-party quota" do agy vale para tudo que não é Gemini', () => {
  const repo = mkdtempSync(join(tmpdir(), 'agy-marca-'));
  const team = lerTeam(repo);
  const comClaude = { ...team, modelos: { ...team.modelos, agy: { ...team.modelos.agy, padrao: 'claude-sonnet-5-5' } } };
  marcarForaDoAr(repo, 'agy', TERCEIROS, null, { modelo: 'claude-sonnet-5-5', team: comClaude });
  assert.ok(motorForaDoAr(repo, 'agy', 'claude-sonnet-5-5', comClaude), 'Claude fora');
  assert.ok(motorForaDoAr(repo, 'agy', 'gpt-oss-120b-medium', comClaude), 'terceiros: GPT também');
  assert.equal(motorForaDoAr(repo, 'agy', 'gemini-4-hydrogen-high', comClaude), null, 'Gemini segue no ar');
  assert.equal(motorForaDoAr(repo, 'opencode', 'opencode-go/glm-5.3-flash', comClaude), null, 'outro motor');
  assert.equal(motorForaDoAr(repo, 'agy', 'claude-sonnet-5-5', comClaude).familia, 'terceiros');
  // Sem reset no texto: 30 min.
  assert.ok(Date.parse(motorForaDoAr(repo, 'agy', 'claude-sonnet-5-5', comClaude).ate) - Date.now() <= 30 * 60000 + 1000);
  // Troca de modelo daquela família no team.json (ou no painel) limpa a marca.
  const outroClaude = { ...comClaude, modelos: { ...comClaude.modelos, agy: { ...comClaude.modelos.agy, padrao: 'claude-opus-5-5' } } };
  assert.equal(motorForaDoAr(repo, 'agy', 'claude-opus-5-5', outroClaude), null, 'modelo trocado: marca não vale');
  // Sessão bem-sucedida no motor e família limpa; sucesso do Gemini não limpa a marca dos terceiros.
  marcarForaDoAr(repo, 'opencode', 'api do modelo falhou: 429', null, { modelo: 'opencode-go/kimi-k3.1-pro', team });
  limparForaDoAr(repo, 'agy', 'gemini-4-hydrogen-high');
  assert.ok(motorForaDoAr(repo, 'agy', 'claude-sonnet-5-5', comClaude), 'gemini não limpa terceiros');
  limparForaDoAr(repo, 'agy', 'claude-sonnet-5-5');
  assert.equal(motorForaDoAr(repo, 'agy', 'claude-sonnet-5-5', comClaude), null);
  assert.ok(motorForaDoAr(repo, 'opencode', 'opencode-go/kimi-k3.1-pro', team), 'a do outro motor fica');
  assert.equal(motorForaDoAr(repo, 'opencode', 'opencode-go/glm-5.3-flash', team), null, 'outra família no mesmo motor');
  // Arquivo do formato antigo (chave = motor): vale para o motor inteiro até vencer.
  writeFileSync(join(repo, '.agy-sdlc', 'motor-fora-do-ar.json'), JSON.stringify({ agy: { desde: new Date().toISOString(), ate: new Date(Date.now() + 60000).toISOString(), motivo: 'cota' } }));
  assert.ok(motorForaDoAr(repo, 'agy', 'gemini-4-hydrogen-high', team));
  assert.ok(motorForaDoAr(repo, 'agy'));
});

test('D2 caso real: cota de terceiros no agy, dev passou a Gemini → o agy volta a ser usado, sem reserva', { timeout: 180000 }, () => {
  const team = { motores: { padrao: 'agy', reserva: 'opencode' }, modelos: { agy: { padrao: 'gemini-4-hydrogen-high', reservas: [] } } };
  const p = projeto(team, { cota_terceiros: true });
  const antes = { ...lerTeam(p.repo), modelos: { ...lerTeam(p.repo).modelos, agy: { padrao: 'claude-sonnet-5-5', reservas: [] } } };
  marcarForaDoAr(p.repo, 'agy', TERCEIROS, null, { modelo: 'claude-sonnet-5-5', team: antes });
  p.hub('init', 'x', '--adw', 'hotfix');
  const b = p.hub('stage', 'x');
  assert.equal(b.resultado, 'pass', JSON.stringify(b));
  const s = p.sessao('build-1', 'dev-1');
  assert.equal(s.motor, 'agy', 'dev no agy com Gemini');
  assert.equal(s.modelo, 'gemini-4-hydrogen-high');
  assert.doesNotMatch(readFileSync(join(p.repo, 'specs', 'x', 'runs', 'build-1', 'dev-1', 'eventos.jsonl'), 'utf8'), /"tipo":"reserva"/);
});

test('D3+D1: o reserva usa o modelo e o esforço do papel no motor reserva; um alerta por troca, com o esforço ajustado; a volta também avisa', { timeout: 240000 }, () => {
  const team = {
    motores: { padrao: 'agy', reserva: 'opencode' },
    modelos: { agy: { padrao: 'gemini-4-hydrogen-medium', reservas: [] }, opencode: { padrao: 'opencode-go/kimi-k3.1-pro', dev: 'opencode-go/glm-5.3-flash' } },
    esforco: { padrao: 'high', dev: 'medium' },
  };
  const p = projeto(team, { cota_agy: true }, 2);
  p.hub('init', 'x', '--adw', 'hotfix');
  const b = p.hub('stage', 'x');
  assert.equal(b.resultado, 'pass', JSON.stringify(b));
  for (const ag of ['dev-1', 'dev-2']) {
    const s = p.sessao('build-1', ag);
    assert.equal(s.motor, 'opencode');
    assert.equal(s.modelo, 'opencode-go/glm-5.3-flash', `${ag}: modelos.opencode.dev, não o padrão do motor`);
    assert.equal(s.esforco, 'low', `${ag}: esforco.dev medium → low (glm: low/high/max)`);
  }
  const alertas = jsonl(join(p.repo, '.agy-sdlc', 'alertas.jsonl'));
  const trocas = alertas.filter((a) => a.codigo === 'reserva');
  assert.equal(trocas.length, 1, `um alerta por troca: ${JSON.stringify(trocas)}`);
  const d = trocas[0].dados;
  assert.deepEqual(d.de, { motor: 'agy', modelo: 'gemini-4-hydrogen-medium' });
  assert.deepEqual(d.para, { motor: 'opencode', modelo: 'opencode-go/glm-5.3-flash' });
  assert.equal(d.estagio, 'build');
  assert.match(d.agente, /^dev-[12]$/);
  assert.match(d.motivo, /quota/i);
  assert.deepEqual(d.esforco, { pedido: 'medium', aplicado: 'low' });
  assert.match(trocas[0].detalhe, /agy \(gemini-4-hydrogen-medium\) → opencode \(opencode-go\/glm-5\.3-flash\)/);
  assert.match(trocas[0].detalhe, /medium → low/);
  const ev = jsonl(join(p.repo, '.agy-sdlc', 'eventos.jsonl'));
  assert.equal(ev.filter((e) => e.tipo === 'motor_reserva').length, 1, 'registro no eventos.jsonl do projeto');
  // Caixa nos 3 idiomas.
  for (const [idioma, re] of [['pt', /Esforço medium → low/], ['en', /Effort medium → low/], ['es', /Esfuerzo medium → low/]]) {
    const i = itensDoProjeto(p.repo, Date.now(), { idioma }).find((x) => x.tipo === 'troca_motor');
    assert.ok(i, idioma); assert.match(i.detalhe, re);
  }
  // A cota renovou: o reviewer roda no agy e a volta do motor principal vira alerta e evento.
  writeFileSync(join(p.repo, 'cenario.json'), '{}');
  rmSync(join(p.repo, '.agy-sdlc', 'motor-fora-do-ar.json'));
  const r = p.hub('stage', 'x');
  assert.equal(r.resultado, 'pass', JSON.stringify(r));
  assert.equal(p.sessao('review-1', 'reviewer').motor, 'agy');
  const voltas = jsonl(join(p.repo, '.agy-sdlc', 'alertas.jsonl')).filter((a) => a.codigo === 'motor_volta');
  assert.equal(voltas.length, 1);
  assert.equal(voltas[0].dados.para.motor, 'agy');
  assert.equal(jsonl(join(p.repo, '.agy-sdlc', 'eventos.jsonl')).filter((e) => e.tipo === 'motor_volta').length, 1);
  assert.ok(itensDoProjeto(p.repo, Date.now(), { idioma: 'en' }).some((x) => x.tipo === 'motor_volta'));
});

test('D3: o dono muda o team.json no meio do estágio → o reserva usa a configuração nova', { timeout: 180000 }, () => {
  const team = { motores: { padrao: 'agy', reserva: 'opencode' }, modelos: { agy: { padrao: 'gemini-x', reservas: [] }, opencode: { padrao: 'opencode-go/kimi-k3.1-pro' } }, esforco: { padrao: 'medium' } };
  const p = projeto(team, {});
  const novo = { pr_base: 'dev', execucao: 'acp', verify: { cmd: '' }, revisao: { cruzada: false }, ...team, modelos: { ...team.modelos, opencode: { padrao: 'opencode-go/kimi-k3.1-pro', dev: 'opencode-go/glm-5.3-flash' } }, esforco: { padrao: 'medium', dev: 'high' } };
  writeFileSync(join(p.repo, 'cenario.json'), JSON.stringify({ cota_agy: true, antes_da_cota: { arq: join(p.repo, '.agy-sdlc', 'team.json'), json: novo } }));
  p.hub('init', 'x', '--adw', 'hotfix');
  assert.equal(p.hub('stage', 'x').resultado, 'pass');
  const s = p.sessao('build-1', 'dev-1');
  assert.equal(s.motor, 'opencode');
  assert.equal(s.modelo, 'opencode-go/glm-5.3-flash');
  assert.equal(s.esforco, 'high');
  assert.ok(lerEstadoFake(p.estado)['modelo:opencode-go/glm-5.3-flash'] >= 1);
});

test('D1/D4: rótulos dos tipos novos na caixa do Estúdio e do portal, nos 3 idiomas', () => {
  const PUBLICO = join(AQUI, '..', 'plugin', 'estudio', 'public');
  for (const [arq, pre] of [[join(PUBLICO, 'mod', 'caixa.js'), 'caixa.tipo.'], [join(PUBLICO, 'mod-portal', 'caixa.js'), 'tipo.']]) {
    const js = readFileSync(arq, 'utf8');
    for (const tipo of ['troca_motor', 'motor_volta', 'config_fora']) assert.equal(js.split(`'${pre}${tipo}':`).length - 1, 3, `${arq}: ${tipo} em pt, en e es`);
  }
});

test('M2: o ajuste de esforço do alerta vem só da sessão do reserva (depois do último evento reserva)', () => {
  const run = join(mkdtempSync(join(tmpdir(), 'agy-esf-')), 'specs', 'x', 'runs', 'build-1', 'dev-1');
  mkdirSync(run, { recursive: true });
  const ev = join(run, 'eventos.jsonl');
  const agora = new Date().toISOString();
  const linha = (o) => writeFileSync(ev, `${existsSync(ev) ? readFileSync(ev, 'utf8') : ''}${JSON.stringify({ t: agora, ...o })}
`);
  // A sessão do principal falhou em menos de 1 s, depois de ajustar o esforço dela.
  linha({ tipo: 'esforco', pedido: 'medium', aplicado: 'low', niveis: ['low', 'high'] });
  linha({ tipo: 'fim', status: 'erro' });
  linha({ tipo: 'reserva', de: 'agy', para: 'opencode' });
  assert.equal(esforcoAjustado(run), undefined, 'o reserva ainda não disse o esforço');
  linha({ tipo: 'esforco', pedido: 'high', aplicado: 'high', niveis: ['low', 'high'] });
  assert.equal(esforcoAjustado(run), null, 'sem ajuste no reserva');
  linha({ tipo: 'reserva', de: 'agy', para: 'opencode' });
  linha({ tipo: 'esforco', pedido: 'medium', aplicado: 'high', niveis: ['high'] });
  assert.deepEqual(esforcoAjustado(run), { pedido: 'medium', aplicado: 'high' });
});

test('M3: dois processos gravando marcas e trocas ao mesmo tempo não perdem nada (trava wx + gravação atômica)', { timeout: 60000 }, async () => {
  const { spawn } = await import('node:child_process');
  const { pathToFileURL } = await import('node:url');
  const repo = mkdtempSync(join(tmpdir(), 'agy-trava-'));
  mkdirSync(join(repo, '.agy-sdlc'), { recursive: true });
  const lib = (n) => pathToFileURL(join(AQUI, '..', 'plugin', 'hub', 'lib', n)).href;
  const script = (letra) => `
    const M = await import(${JSON.stringify(lib('motores.mjs'))});
    const T = await import(${JSON.stringify(lib('troca-motor.mjs'))});
    const repo = ${JSON.stringify(repo)};
    for (let i = 0; i < 25; i++) {
      M.marcarForaDoAr(repo, 'agy', 'api do modelo falhou: 429', null, { modelo: '${letra}' + i + '-x' });
      T.abrirTroca(repo, { motor: 'agy', modelo: '${letra}' + i + '-x', nome: 'dev-1', runDir: repo + '/specs/x/runs/build-1/dev-1' }, { motor: 'opencode', modelo: 'glm' }, 'cota', '${letra}' + i);
    }`;
  const rodar = (letra) => new Promise((ok, falha) => {
    const p = spawn(process.execPath, ['--input-type=module', '-e', script(letra)], { windowsHide: true, stdio: ['ignore', 'ignore', 'pipe'] });
    let err = ''; p.stderr.on('data', (d) => { err += d; });
    p.on('exit', (c) => (c === 0 ? ok() : falha(new Error(err))));
  });
  await Promise.all([rodar('a'), rodar('b')]);
  const marcas = JSON.parse(readFileSync(join(repo, '.agy-sdlc', 'motor-fora-do-ar.json'), 'utf8'));
  const trocas = JSON.parse(readFileSync(join(repo, '.agy-sdlc', 'motor-trocas.json'), 'utf8'));
  assert.equal(Object.keys(marcas).length, 50, 'marcas');
  assert.equal(Object.keys(trocas).length, 50, 'trocas');
  assert.ok(!existsSync(join(repo, '.agy-sdlc', 'motor-fora-do-ar.json.trava')), 'trava solta');
});

test('B1: a marca da falha usa o team.json da hora (mudado no meio do estágio), não o do começo', { timeout: 180000 }, () => {
  const team = { motores: { padrao: 'agy', reserva: 'opencode' }, modelos: { agy: { padrao: 'gemini-x', reservas: [] } } };
  const p = projeto(team, {});
  const novo = { pr_base: 'dev', execucao: 'acp', verify: { cmd: '' }, revisao: { cruzada: false }, ...team, modelos: { agy: { padrao: 'gemini-x', reviewer: 'gemini-z', reservas: [] } } };
  writeFileSync(join(p.repo, 'cenario.json'), JSON.stringify({ cota_agy: true, antes_da_cota: { arq: join(p.repo, '.agy-sdlc', 'team.json'), json: novo } }));
  p.hub('init', 'x', '--adw', 'hotfix');
  assert.equal(p.hub('stage', 'x').resultado, 'pass');
  assert.ok(motorForaDoAr(p.repo, 'agy', 'gemini-x', lerTeam(p.repo)), 'marca vale com o team.json de agora');
});

test('B2: Gemini é o que começa com "gemini" (gemini_flash, "Gemini 3 Pro"): a marca de terceiros não o alcança', () => {
  const repo = mkdtempSync(join(tmpdir(), 'agy-gemini-'));
  marcarForaDoAr(repo, 'agy', TERCEIROS, null, { modelo: 'claude-sonnet-5-5' });
  for (const m of ['gemini_flash', 'Gemini 3 Pro', 'google/gemini-2.5-pro']) assert.equal(motorForaDoAr(repo, 'agy', m), null, m);
  assert.ok(motorForaDoAr(repo, 'agy', 'gpt-oss-120b-medium'));
  limparForaDoAr(repo, 'agy', 'gemini_flash');
  assert.ok(motorForaDoAr(repo, 'agy', 'claude-sonnet-5-5'), 'sucesso do Gemini não limpa terceiros');
});

test('B3: a falha marca o modelo que rodou (sessao.json), não o pedido', { timeout: 180000 }, () => {
  const team = { motores: { padrao: 'agy', reserva: 'opencode' }, modelos: { agy: { padrao: 'claude-x', reservas: ['gpt-y'] } } };
  const p = projeto(team, { api_erro: 99 });
  p.hub('init', 'x', '--adw', 'hotfix');
  p.hub('stage', 'x');
  assert.equal(p.sessao('build-1', 'dev-1').modelo !== undefined, true);
  const marcas = JSON.parse(readFileSync(join(p.repo, '.agy-sdlc', 'motor-fora-do-ar.json'), 'utf8'));
  assert.ok(marcas['agy:gpt'], `o agy caiu no gpt-y (a reserva do modelo): ${Object.keys(marcas)}`);
  assert.equal(marcas['agy:claude'], undefined, 'o claude-x não é o que falhou por último');
  assert.equal(marcas['agy:gpt'].modelo, 'gpt-y');
});

test('B4: episódio vencido fecha sem avisar; a volta só avisa numa sessão de verdade da família', async () => {
  const repo = mkdtempSync(join(tmpdir(), 'agy-volta-'));
  mkdirSync(join(repo, '.agy-sdlc'), { recursive: true });
  const runDir = join(repo, 'specs', 'x', 'runs', 'build-1', 'dev-1');
  mkdirSync(runDir, { recursive: true });
  const voltas = () => jsonl(join(repo, '.agy-sdlc', 'alertas.jsonl')).filter((a) => a.codigo === 'motor_volta').length;
  const trocas = () => Object.keys(JSON.parse(readFileSync(join(repo, '.agy-sdlc', 'motor-trocas.json'), 'utf8')));
  // Terceiros caiu no reserva; a marca já venceu (não há marca). Uma sessão Gemini dá certo no agy: não é a volta.
  abrirTroca(repo, { motor: 'agy', modelo: 'claude-x', nome: 'dev-1', runDir }, { motor: 'opencode', modelo: 'glm' }, 'cota', 'terceiros');
  await avisarVolta(repo, { motor: 'agy', modelo: 'gemini-4-hydrogen-high', nome: 'dev-1', runDir });
  assert.equal(voltas(), 0, 'gemini não é a família que caiu');
  assert.deepEqual(trocas(), [], 'episódio vencido fecha calado');
  // Sem modelo (sessão sem família conhecida) também não avisa.
  abrirTroca(repo, { motor: 'agy', modelo: 'claude-x', nome: 'dev-1', runDir }, { motor: 'opencode', modelo: 'glm' }, 'cota', 'claude');
  await avisarVolta(repo, { motor: 'agy', modelo: null, nome: 'dev-1', runDir });
  assert.equal(voltas(), 0);
  // Uma sessão Claude de verdade no agy: a volta avisa.
  await avisarVolta(repo, { motor: 'agy', modelo: 'claude-sonnet-5-5', nome: 'dev-1', runDir });
  assert.equal(voltas(), 1);
  assert.deepEqual(trocas(), []);
});

test('B5: motor parado considera todos os modelos configurados do motor, não só o padrão', () => {
  const repo = mkdtempSync(join(tmpdir(), 'agy-parado-'));
  mkdirSync(join(repo, '.agy-sdlc'), { recursive: true });
  const team = lerTeam(repo);
  const t = { ...team, motores: { padrao: 'agy' }, modelos: { ...team.modelos, agy: { padrao: 'gemini-x', reviewer: 'claude-y', reservas: [] } } };
  marcarForaDoAr(repo, 'agy', TERCEIROS, null, { modelo: 'claude-y', team: t });
  const p = motorParado(repo, t);
  assert.equal(p?.motor, 'agy', 'o reviewer (Claude) está parado sem reserva');
  assert.equal(motorParado(repo, { ...t, motores: { padrao: 'agy', reserva: 'opencode' } }), null, 'o reserva cobre');
  assert.equal(motorParado(repo, { ...t, modelos: { ...t.modelos, agy: { padrao: 'gemini-x', reservas: [] } } }), null, 'sem Claude configurado: nada parado');
});

test('B3: set_model recusado → a falha marca o modelo padrão do ACP (o que rodou), não o pedido', { timeout: 180000 }, () => {
  const team = { motores: { padrao: 'agy', reserva: 'opencode' }, modelos: { agy: { padrao: 'claude-x', reservas: [] } } };
  const p = projeto(team, { api_erro: 99, set_model_falha: true });
  p.hub('init', 'x', '--adw', 'hotfix');
  p.hub('stage', 'x');
  const s = p.sessao('build-1', 'dev-1');
  const marcas = JSON.parse(readFileSync(join(p.repo, '.agy-sdlc', 'motor-fora-do-ar.json'), 'utf8'));
  assert.ok(marcas['agy:gemini'], `rodou no padrão do ACP (gemini-4-neon-high): ${Object.keys(marcas)} ${JSON.stringify(s)}`);
  assert.equal(marcas['agy:gemini'].modelo, 'gemini-4-neon-high');
  assert.equal(marcas['agy:claude'], undefined);
});

test('B-c: sessao.json sem modelo e sem modelo_padrao_acp → marca o modelo pedido, nunca a família "*"', { timeout: 180000 }, () => {
  const team = { motores: { padrao: 'agy', reserva: 'opencode' }, modelos: { agy: { padrao: 'claude-x', reservas: [] } } };
  const p = projeto(team, { api_erro: 99, set_model_falha: true, sem_modelo_padrao: true });
  p.hub('init', 'x', '--adw', 'hotfix');
  p.hub('stage', 'x');
  const marcas = JSON.parse(readFileSync(join(p.repo, '.agy-sdlc', 'motor-fora-do-ar.json'), 'utf8'));
  assert.ok(marcas['agy:claude'], `vale o pedido: ${Object.keys(marcas)}`);
  assert.equal(marcas['agy:*'], undefined);
});
