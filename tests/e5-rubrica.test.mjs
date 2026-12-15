// Etapa 5, T9: rubrica de entrega com evidência por papel (aceite, arquitetura, suíte central). O approve só lê o registro:
// recusa com o item que falta; "não se aplica" justificado conta como presente (projeto e demanda antigos não travam).
import './home-temp.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { appendFileSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { recusaDaRubrica, rubricaDaEntrega } from '../plugin/hub/lib/rubrica-entrega.mjs';
import { placarDe } from '../plugin/hub/lib/tdd-build.mjs';
import { projetoHub } from './projeto-hub.mjs';

const QUALIDADE = { pasta: 'tests/aceite', cmd: 'node --test "tests/aceite/*.test.mjs"' };
const LEI = 'docs/arquitetura/arquitetura.json';

function repoVazio() {
  const repo = mkdtempSync(join(tmpdir(), 'agy-rub-'));
  mkdirSync(join(repo, '.agy-sdlc'), { recursive: true });
  return repo;
}
const registro = (repo) => join(repo, '.agy-sdlc', 'eventos.jsonl');
const gravar = (repo, slug, ...evs) => { for (const e of evs) appendFileSync(registro(repo), `${JSON.stringify({ t: new Date().toISOString(), slug, ...e })}\n`); };
const demanda = (extra = {}) => ({ slug: 'x', adw: 'feature', estagios: ['aceite', 'build', 'review', 'e2e', 'document', 'aprovar'], historico: [], ...extra });
const curta = { estagios: ['build', 'review', 'aprovar'] };
const comLei = () => { const wt = mkdtempSync(join(tmpdir(), 'agy-rub-wt-')); mkdirSync(join(wt, 'docs', 'arquitetura'), { recursive: true }); writeFileSync(join(wt, LEI), '{}'); return wt; };

test('projeto sem qualidade nem arquitetura.json: três linhas "não se aplica" com motivo, e a rubrica passa', () => {
  const r = rubricaDaEntrega(repoVazio(), demanda(curta), {});
  assert.equal(r.ok, true);
  for (const l of ['aceite', 'arquitetura', 'suite_central']) { assert.equal(r.linhas[l].estado, 'nao_se_aplica', l); assert.ok(r.linhas[l].motivo, l); }
  assert.equal(recusaDaRubrica(r), null);
});

test('há arquitetura.json mas nenhum evento arquitetura_lei: falta, com o item na mensagem', () => {
  const r = rubricaDaEntrega(repoVazio(), demanda(curta), {}, comLei());
  assert.equal(r.ok, false);
  assert.deepEqual(r.faltando.map((f) => f.linha), ['arquitetura']);
  assert.match(recusaDaRubrica(r), /falta: arquitetura .*arquitetura_lei/);
});

test('arquitetura: lei ok passa; lente sem veredito falta; lente com veredito junta o arquiteto', () => {
  const repo = repoVazio(); const wt = comLei();
  gravar(repo, 'x', { tipo: 'arquitetura_lei', estado: 'ok' });
  let r = rubricaDaEntrega(repo, demanda(curta), {}, wt);
  assert.equal(r.linhas.arquitetura.estado, 'presente');
  assert.equal(r.linhas.arquitetura.quem, 'hub');
  gravar(repo, 'x', { tipo: 'revisao_lente', lente: 'arquitetura', veredito: null });
  r = rubricaDaEntrega(repo, demanda(curta), {}, wt);
  assert.equal(r.linhas.arquitetura.estado, 'falta');
  assert.match(r.linhas.arquitetura.motivo, /lente do arquiteto não deu veredito/);
  gravar(repo, 'x', { tipo: 'revisao_lente', lente: 'arquitetura', veredito: 'aprovado', gaps: 0 });
  r = rubricaDaEntrega(repo, demanda(curta), {}, wt);
  assert.equal(r.linhas.arquitetura.quem, 'hub, arquiteto');
});

test('arquitetura: a última checagem com violações é falta; hotfix/docs/bug sem evidência é não se aplica', () => {
  const repo = repoVazio(); const wt = comLei();
  gravar(repo, 'x', { tipo: 'arquitetura_lei', estado: 'violacoes', violacoes: 2 });
  assert.equal(rubricaDaEntrega(repo, demanda(), {}, wt).linhas.arquitetura.estado, 'falta');
  for (const adw of ['hotfix', 'docs', 'bug']) {
    const r = rubricaDaEntrega(repoVazio(), demanda({ adw, ...curta }), { qualidade: QUALIDADE }, wt);
    assert.equal(r.ok, true, adw);
    assert.match(r.linhas.arquitetura.motivo, new RegExp(adw));
  }
});

test('aceite e suíte central: com qualidade e estágio aceite exigem os eventos; com eles passam com placar e comando', () => {
  const repo = repoVazio(); const team = { qualidade: QUALIDADE };
  let r = rubricaDaEntrega(repo, demanda(), team);
  assert.deepEqual(r.faltando.map((f) => f.linha), ['aceite', 'suite_central']);
  gravar(repo, 'x', { tipo: 'aceite', ok: true, arquivos: ['tests/aceite/a.test.mjs'] }, { tipo: 'aceite_produto', veredito: 'aprovado' },
    { tipo: 'suite_aceite', estado: 'ok', duracao_s: 3, placar: '7/7', comando: QUALIDADE.cmd });
  r = rubricaDaEntrega(repo, demanda({ aceite: { comando: QUALIDADE.cmd } }), team);
  assert.equal(r.linhas.aceite.quem, 'hub, produto');
  assert.match(r.linhas.aceite.resumo, /node --test/);
  assert.match(r.linhas.suite_central.resumo, /7\/7/);
  assert.equal(r.ok, true);
});

test('suíte central: reprovada por último é falta; demanda sem estágio aceite e aceite pulado não travam', () => {
  const repo = repoVazio(); const team = { qualidade: QUALIDADE };
  gravar(repo, 'x', { tipo: 'suite_aceite', estado: 'reprovada' });
  assert.equal(rubricaDaEntrega(repo, demanda(), team).linhas.suite_central.estado, 'falta');
  assert.equal(rubricaDaEntrega(repoVazio(), demanda(curta), team).ok, true);
  const pulado = rubricaDaEntrega(repoVazio(), demanda({ historico: [{ estagio: 'aceite', resultado: 'pass', motivo: 'aceite pulado: sem qualidade' }] }), team);
  assert.equal(pulado.linhas.aceite.estado, 'nao_se_aplica');
});

test('placarDe lê o resumo do node:test', () => {
  assert.deepEqual(placarDe('ℹ tests 7\nℹ pass 6\nℹ fail 1\n'), { placar: '6/7' });
  assert.deepEqual(placarDe('# pass 4\n# fail 0\n'), { placar: '4/4' });
  assert.deepEqual(placarDe('sem resumo'), {});
});

test('approve: recusa sem a linha de arquitetura (com o item) e passa com ela', { timeout: 120000 }, () => {
  const proj = projetoHub({ adw: 'hotfix' });
  proj.gravarP({ ...proj.p(), adw: 'feature', estagio: 'aprovar', estado: 'rodando' });
  mkdirSync(join(proj.repo, 'docs', 'arquitetura'), { recursive: true });
  writeFileSync(join(proj.repo, LEI), '{}');
  const recusado = proj.hub('approve', 'todo', '--rubrica', join(proj.repo, 'rubrica.md'));
  assert.notEqual(recusado.ok, true, JSON.stringify(recusado));
  assert.match(JSON.stringify(recusado), /rubrica de entrega incompleta, falta: arquitetura/);
  gravar(proj.repo, 'todo', { tipo: 'arquitetura_lei', estado: 'ok' });
  const ok = proj.hub('approve', 'todo', '--rubrica', join(proj.repo, 'rubrica.md'));
  assert.equal(ok.ok, true, JSON.stringify(ok));
  assert.equal(ok.estado, 'concluido');
});
