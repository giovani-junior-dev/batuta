// E6 / W4: a fundação no modo ausente. Pergunta fechada sem resposta (e a aprovação) é do dono: o laço do ausente não cobra
// o orquestrador por ela, nenhum papel decide a divergência, e o init de feature segue barrado até o dono aprovar.
import './home-temp.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { assinatura, deveAcordar, pendencias } from '../plugin/hub/lib/ausente.mjs';
import { esperaDoDono, iniciarFundacao, lerFundacao, rodarAteODono } from '../plugin/hub/lib/fundacao.mjs';
import { listarAlertas } from '../plugin/hub/lib/alertas.mjs';
import { lerJson } from '../plugin/hub/lib/util.mjs';
import { itensDoProjeto, paraAvisar } from '../plugin/hub/lib/caixa.mjs';

const AQUI = dirname(fileURLToPath(import.meta.url));
const HUB = join(AQUI, '..', 'plugin', 'hub', 'agy-hub.mjs');
const HOOK = join(AQUI, '..', 'plugin', 'hooks', 'continuar-ausente.mjs');

const PERGUNTA = { id: 'Q1', tema: 'Banco de dados', estrutural: true, opcoes: [{ id: 'O1', escolha: 'SQLite', papeis: ['produto'] }, { id: 'O2', escolha: 'Postgres', papeis: ['arquiteto'] }] };

/** Projeto em modo ausente, com a fundação no estado dado e um intent aprovado com SPEC aprovada (`tipo`: linha Tipo: do intent). */
function projeto({ modo = 'exigir', estado = 'aguardando_dono', tipo = '', ausente = true, git = false } = {}) {
  const repo = mkdtempSync(join(tmpdir(), 'agy-fundausente-'));
  if (git) {
    const g = (...a) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...a], { windowsHide: true, cwd: repo, stdio: 'ignore' });
    g('init', '-q', '-b', 'main');
    writeFileSync(join(repo, 'README.md'), '# x\n');
    g('add', '.'); g('commit', '-q', '-m', 'init');
  }
  mkdirSync(join(repo, '.agy-sdlc'), { recursive: true });
  writeFileSync(join(repo, '.agy-sdlc', 'team.json'), JSON.stringify({ pr_base: 'main', fundacao: modo, verify: { cmd: '' } }));
  if (estado) writeFileSync(join(repo, '.agy-sdlc', 'fundacao.json'), JSON.stringify({ versao: 1, estado, estagio: estado === 'aguardando_dono' ? 'debate' : 'aprovar', descricao: 'um produto qualquer para teste', atualizada: '2026-12-15T10:00:00Z', decisoes: [], perguntas: estado === 'aguardando_dono' ? [PERGUNTA] : [], adrs: [] }));
  mkdirSync(join(repo, 'intent'), { recursive: true });
  mkdirSync(join(repo, 'specs', 'd3', 'tarefas'), { recursive: true });
  writeFileSync(join(repo, 'intent', 'd3.md'), `# Intent\n${tipo ? `Tipo: ${tipo}\n` : ''}\nStatus: approved (2026-12-15, dono)\n`);
  writeFileSync(join(repo, 'specs', 'd3', 'SPEC.md'), '# SPEC\nStatus: approved (modo ausente, orquestrador)\n');
  writeFileSync(join(repo, 'specs', 'd3', 'tarefas', 'dev-1.md'), '# dev-1\n');
  const aus = { desde: '2026-12-15T09:00:00Z', merge: true, limite_voltas: 8, voltas: 0, assinatura: '', parado: null };
  if (ausente) writeFileSync(join(repo, '.agy-sdlc', 'ausente.json'), JSON.stringify(aus));
  return { repo, aus };
}

const parar = (repo) => execFileSync(process.execPath, [HOOK], { windowsHide: true, input: JSON.stringify({ cwd: repo }), encoding: 'utf8', env: { ...process.env, AGY_SDLC_ESTUDIO_AUTO: '0', AGY_SDLC_DENTRO_ESTUDIO: '1' } });
const hub = (repo, args, env = {}) => {
  const r = spawnSync(process.execPath, [HUB, ...args, '--repo', repo], { windowsHide: true, cwd: repo, encoding: 'utf8', env: { ...process.env, AGY_SDLC_ESTUDIO_AUTO: '0', ...env } });
  return { status: r.status, ...JSON.parse(String(r.stdout).trim().split('\n').pop()) };
};

test('ausente + pergunta fechada sem resposta: o laço não cobra o init nem a decisão do orquestrador, e o dono vê a pendência', () => {
  const { repo, aus } = projeto();
  assert.equal(parar(repo), '', 'sem outro trabalho autorizado, o orquestrador pode parar');
  assert.deepEqual(pendencias(repo, aus), []);
  assert.deepEqual(pendencias(repo, aus, { plano: true }), []);

  const dono = pendencias(repo, aus, { comDono: true });
  assert.deepEqual(dono.map((i) => [i.slug, !!i.doDono]), [['fundacao', true], ['d3', true]]);
  assert.match(dono[0].situacao, /pergunta/i);
  assert.match(dono[0].instrucao, /não (responda|decida)/i);
  assert.match(dono[1].situacao, /fundação não aprovada/);
  assert.doesNotMatch(dono[1].instrucao, /HUB init/, 'o init barrado não vira ordem ao orquestrador');
});

test('ausente + pergunta aberta: o resto do trabalho autorizado continua, sem mandar init da demanda barrada', () => {
  const { repo } = projeto();
  mkdirSync(join(repo, 'specs', 'd4'), { recursive: true });
  writeFileSync(join(repo, 'intent', 'd4.md'), '# Intent\nTipo: feature\n\nStatus: approved (2026-12-15, dono)\n');
  writeFileSync(join(repo, 'specs', 'd4', 'SPEC.md'), '# SPEC\nStatus: draft\n');
  const r = JSON.parse(parar(repo)).reason;
  assert.match(r, /d4: SPEC em rascunho/);
  assert.doesNotMatch(r, /init d3/);
  assert.doesNotMatch(r, /fundacao.*(--responder|--aprovar)/);
  assert.doesNotMatch(r, /d3/, 'a demanda barrada pela fundação fica fora da lista do laço');
});

test('o item do dono não conta como progresso nem gira o laço: a assinatura só muda quando o dono age', () => {
  const { repo } = projeto();
  const a0 = assinatura(repo);
  assert.equal(parar(repo), '');
  assert.equal(assinatura(repo), a0);
  // O dono responde e o debate segue: a assinatura muda, e o ausente parado acorda por progresso quando o init é liberado.
  const parado = { quando: '2026-12-15T09:30:00Z', motivo: 'esperando o dono', assinatura: a0 };
  writeFileSync(join(repo, '.agy-sdlc', 'fundacao.json'), JSON.stringify({ versao: 1, estado: 'aprovada', estagio: 'fim', descricao: 'um produto qualquer', decisoes: [], perguntas: [], adrs: [], aprovada: { quando: '2026-12-15T11:00:00Z', por: 'dono' } }));
  assert.notEqual(assinatura(repo), a0);
  const w = deveAcordar(repo, { desde: 'x', parado }, Date.parse('2026-12-15T11:01:00Z'));
  assert.equal(w?.progresso, true, JSON.stringify(w));
});

test('o gate só vale onde a T4 manda: bug/hotfix, modo avisar e fundação aprovada seguem para o init', () => {
  const hotfix = projeto({ tipo: 'hotfix' });
  assert.match(JSON.parse(parar(hotfix.repo)).reason, /init d3/);
  const avisar = projeto({ modo: 'avisar' });
  assert.match(JSON.parse(parar(avisar.repo)).reason, /init d3/);
  const aprovada = projeto({ estado: 'aprovada' });
  assert.match(JSON.parse(parar(aprovada.repo)).reason, /init d3/);
  assert.deepEqual(pendencias(aprovada.repo, aprovada.aus, { comDono: true }).filter((i) => i.doDono), []);
});

test('fundação esperando a aprovação do dono também é pendência dele, não do orquestrador', () => {
  const { repo, aus } = projeto({ estado: 'aguardando_aprovacao' });
  assert.equal(esperaDoDono(repo).tipo, 'fundacao_aprovacao');
  assert.deepEqual(pendencias(repo, aus), []);
  assert.match(pendencias(repo, aus, { comDono: true })[0].situacao, /aprovação/i);
  assert.equal(esperaDoDono(projeto({ estado: 'aprovada' }).repo), null);
  assert.equal(esperaDoDono(projeto({ estado: null }).repo), null);
});

test('modo ausente não fura o gate: init de feature recusado, e responder/aprovar a fundação são do dono', () => {
  const { repo } = projeto({ git: true });
  const init = hub(repo, ['init', 'd3']);
  assert.equal(init.status, 1, JSON.stringify(init));
  assert.match(init.erro, /fundação não aprovada/);
  assert.equal(lerJson(join(repo, 'specs', 'd3', 'pipeline.json'), null), null, 'nenhuma demanda aberta');

  const orq = { AGY_SDLC_ORQ: '1' };
  for (const args of [['fundacao', '--responder', 'Q1=O1'], ['fundacao', '--aprovar']]) {
    const r = spawnSync(process.execPath, [HUB, ...args, '--repo', repo], { windowsHide: true, cwd: repo, encoding: 'utf8', env: { ...process.env, ...orq, AGY_SDLC_ESTUDIO_AUTO: '0' } });
    assert.notEqual(r.status, 0, args.join(' '));
    assert.match(r.stdout + r.stderr, /é do dono/);
  }
  const f = lerFundacao(repo);
  assert.equal(f.estado, 'aguardando_dono');
  assert.equal(f.perguntas[0].resposta, undefined, 'a divergência continua sem resposta');
});

test('caixa do dono: a pergunta da fundação aparece (alta, com push da caixa) e some quando o dono responde', () => {
  const { repo } = projeto();
  const itens = itensDoProjeto(repo);
  const i = itens.find((x) => x.tipo === 'fundacao_pergunta');
  assert.ok(i, JSON.stringify(itens));
  assert.equal(i.gravidade, 'alta');
  assert.equal(paraAvisar(itens).some((x) => x.tipo === 'fundacao_pergunta'), true, 'o vigia não cobre este tipo: a caixa avisa');
  writeFileSync(join(repo, '.agy-sdlc', 'fundacao.json'), JSON.stringify({ versao: 1, estado: 'aguardando_aprovacao', estagio: 'aprovar', decisoes: [], perguntas: [], adrs: [], atualizada: '2026-12-15T12:00:00Z' }));
  assert.deepEqual(itensDoProjeto(repo).filter((x) => x.tipo.startsWith('fundacao')).map((x) => x.tipo), ['fundacao_aprovacao']);
  writeFileSync(join(repo, '.agy-sdlc', 'fundacao.json'), JSON.stringify({ versao: 1, estado: 'aprovada', estagio: 'fim', decisoes: [], perguntas: [], adrs: [] }));
  assert.deepEqual(itensDoProjeto(repo).filter((x) => x.tipo.startsWith('fundacao')), []);
});

test('o debate que acaba em pergunta fechada alerta o orquestrador de que é do dono (e só isso)', async () => {
  const { repo } = projeto({ estado: null, git: true });
  iniciarFundacao(repo, { descricao: 'Um gerenciador de tarefas para equipes pequenas, com visão por pessoa.' });
  const executar = async (o) => {
    const etapa = /debate-(r1|r2)/.exec(o.nome)?.[0];
    const papel = /-(produto|arquiteto|qualidade)$/.exec(o.nome)[1];
    if (etapa === 'debate-r2') return { ok: true, resultado: { papel, status: 'ok', arquivos: [], objecoes: [] } };
    const escolha = { produto: 'SQLite', arquiteto: 'Postgres', qualidade: 'SQLite' }[papel];
    return { ok: true, resultado: { papel, status: 'ok', arquivos: [], posicao: { resumo: 'x', decisoes: [{ tema: 'Banco de dados', escolha, motivo: 'm', estrutural: true }] } } };
  };
  const r = await rodarAteODono(repo, lerJson(join(repo, '.agy-sdlc', 'team.json'), {}), { executar });
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal(lerFundacao(repo).estado, 'aguardando_dono');
  const al = listarAlertas(repo).filter((a) => a.codigo === 'fundacao_dono');
  assert.equal(al.length, 1);
  assert.match(al[0].detalhe, /pergunta/i);
  assert.match(al[0].acao, /do dono/);
  assert.match(al[0].acao, /não decida/i);
  assert.notEqual(al[0].nivel, 'info');
});
