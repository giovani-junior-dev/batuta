// F6: e2e em modo delta (só o que falhou por inteiro) e document que não repete sem mudança em docs/.
import './home-temp.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { promptTester, secaoRodadaDeCorrecao } from '../plugin/hub/lib/prompts.mjs';
import { deltaDoE2e } from '../plugin/hub/lib/stages.mjs';
import { git, projetoHub } from './projeto-hub.mjs';

const RUN = { cmd: 'node -e "require(\'http\').createServer((q,s)=>s.end(\'ok\')).listen({port})"', health: 'http://127.0.0.1:{port}/', port: 18772, timeout_s: 20 };
const TIME = { verify: { cmd: 'node -e "process.exit(0)"', timeout_s: 60 }, run: RUN };
const base = { slug: 'x', wt: '/wt', spec: '/spec.md', url: 'http://127.0.0.1:1/', criterios: 'seção "Critérios de aceite"', tarefas: [{ n: 1, resumo: 'a' }], licoes: [], resultado: '/r.json', orientacao: '', tmp: '/tmp' };

test('C3: o prompt do tester em modo delta traz o que refazer por inteiro e o que só conferir', () => {
  const t = promptTester({ ...base, delta: { refazer: ['A2'], relance: ['A1', 'A3'] } });
  assert.match(t, /## Rodada de correção\nExecute por inteiro: A2\.\nConfira de relance \(só se a tela mudou no que eles usam\): A1, A3\./);
  assert.doesNotMatch(promptTester(base), /Rodada de correção/, 'sem delta o prompt é o de sempre');
  assert.doesNotMatch(promptTester({ ...base, delta: { refazer: [], relance: ['A1'] } }), /Rodada de correção/, 'sem critério a refazer não há modo delta');
  assert.doesNotMatch(secaoRodadaDeCorrecao({ refazer: ['A2'], relance: [] }), /Confira de relance/);
  assert.equal(secaoRodadaDeCorrecao({ refazer: ['A2', 'A3'], relance: ['A2', 'A1'] }).includes('relance (só se a tela mudou no que eles usam): A1.'), true, 'o que é refazer não repete em relance');
  assert.equal(secaoRodadaDeCorrecao(null), '');
});

test('deltaDoE2e: usa os critérios falhos gravados; sem eles, ou com volta_seletiva false, o e2e é por inteiro', () => {
  assert.equal(deltaDoE2e({}, {}, null, null), null);
  assert.equal(deltaDoE2e({ ultimos_criterios_falhos: [] }, {}, null, null), null);
  assert.equal(deltaDoE2e({ ultimos_criterios_falhos: ['A2'] }, { volta_seletiva: false }, null, null), null);
  assert.deepEqual(deltaDoE2e({ ultimos_criterios_falhos: ['A2'], ultimos_criterios_ok: ['A1', 'A3'] }, {}, null, null), { refazer: ['A2'], relance: ['A1', 'A3'] });
});

const gaps = (t, dono, descricao) => { const arq = join(t.repo, 'gaps.json'); writeFileSync(arq, JSON.stringify([{ dono, descricao }])); return arq; };
const etapas = (t, n) => { const r = []; for (let k = 0; k < n; k++) { const x = t.hub('stage', 'todo'); r.push(`${x.estagio}:${x.resultado}`); } return r; };

test('A7: e2e reprova o critério A2; o tester da rodada 2 recebe "Execute por inteiro: A2" e os outros de relance', { timeout: 400000 }, () => {
  const t = projetoHub({ adw: 'feature', cenario: { e2e: ['reprovado', 'aprovado'], criterios_e2e: ['A1', 'A2', 'A3'], falha_e2e: ['A2'] }, time: TIME });
  assert.deepEqual(etapas(t, 3), ['build:pass', 'review:pass', 'e2e:fail']);
  assert.deepEqual(t.p().ultimos_criterios_falhos, ['A2']);
  assert.deepEqual(t.p().ultimos_criterios_ok, ['A1', 'A3']);
  assert.equal(t.p().aprovados.e2e, undefined);
  const primeiro = readFileSync(t.run('e2e-1', 'tester', 'prompt.md'), 'utf8');
  assert.doesNotMatch(primeiro, /Rodada de correção/, 'a rodada 1 é por inteiro');
  assert.deepEqual(etapas(t, 3), ['build:pass', 'review:pass', 'e2e:pass']);
  const segundo = readFileSync(t.run('e2e-2', 'tester', 'prompt.md'), 'utf8');
  assert.match(segundo, /Execute por inteiro: A2\./);
  assert.match(segundo, /Confira de relance \(só se a tela mudou no que eles usam\): A1, A3\./);
  assert.equal(t.p().ultimos_criterios_falhos, undefined, 'o pass do e2e apaga os critérios falhos');
  assert.ok(t.p().aprovados.e2e);
});

test('A7: com volta_seletiva false o tester da rodada 2 roda tudo, sem modo delta', { timeout: 400000 }, () => {
  const t = projetoHub({ adw: 'feature', cenario: { e2e: ['reprovado', 'aprovado'], criterios_e2e: ['A1', 'A2'], falha_e2e: ['A2'] }, time: { ...TIME, volta_seletiva: false } });
  etapas(t, 6);
  assert.doesNotMatch(readFileSync(t.run('e2e-2', 'tester', 'prompt.md'), 'utf8'), /Rodada de correção/);
});

test('A8: o document aprovado não roda de novo quando a correção não toca docs/ nem o app', { timeout: 400000 }, () => {
  const t = projetoHub({ adw: 'feature', cenario: { correcao_em: 'tests/c-{n}.test.mjs', dono_gap: 'dev-2' }, time: TIME });
  assert.deepEqual(etapas(t, 4), ['build:pass', 'review:pass', 'e2e:pass', 'document:pass']);
  t.hub('reject', 'todo', '--gaps', gaps(t, 'dev-2', 'falta teste'));
  assert.deepEqual(etapas(t, 2), ['build:pass', 'review:pass']);
  const p = t.p();
  assert.equal(p.estagio, 'aprovar');
  assert.equal(p.historico.filter((h) => h.estagio === 'document').length, 1, 'document rodou uma vez');
  assert.equal(existsSync(t.run('document-2')), false);
  assert.equal(p.historico.filter((h) => h.estagio === 'e2e').length, 1);
});

test('A8: correção que toca docs/ roda o document de novo (e o e2e não)', { timeout: 400000 }, () => {
  const t = projetoHub({ adw: 'feature', cenario: { correcao_em: 'docs/nota-{n}.md', dono_gap: 'dev-2' }, time: TIME });
  assert.deepEqual(etapas(t, 4), ['build:pass', 'review:pass', 'e2e:pass', 'document:pass']);
  t.hub('reject', 'todo', '--gaps', gaps(t, 'dev-2', 'falta nota'));
  const volta = etapas(t, 3);
  assert.deepEqual(volta, ['build:pass', 'review:pass', 'document:pass']);
  assert.equal(t.p().historico.filter((h) => h.estagio === 'e2e').length, 1, 'só docs/ mudou: o e2e continua valendo');
  assert.equal(t.p().historico.filter((h) => h.estagio === 'document').length, 2);
});

test('gap 3: a aprovação do e2e fica com o commit que ele testou, mesmo se a integração mudar durante o e2e', { timeout: 400000 }, () => {
  const cmd = `node -e "require('child_process').execFileSync('git',['-c','user.email=t@t','-c','user.name=t','commit','--allow-empty','-qm','mudou durante o e2e'],{windowsHide:true});require('http').createServer((q,s)=>s.end('ok')).listen({port})"`;
  const t = projetoHub({ adw: 'feature', time: { ...TIME, run: { ...RUN, cmd, port: 18773 } } });
  assert.deepEqual(etapas(t, 3), ['build:pass', 'review:pass', 'e2e:pass']);
  const p = t.p();
  const ponta = git(t.integ, 'rev-parse', 'HEAD');
  assert.notEqual(p.aprovados.e2e, ponta, 'a integração andou durante o e2e');
  assert.equal(p.aprovados.e2e, git(t.integ, 'rev-parse', 'HEAD~1'), 'a aprovação é do commit testado');
  assert.equal(p.aprovados.e2e, p.aprovados.review);
});
