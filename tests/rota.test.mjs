// F6: a reprovação volta só ao necessário. Pular um estágio exige prova (aprovação gravada, commit ancestral, diff que não
// toca o que ele cobria); sem prova, repete.
import './home-temp.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, renameSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { codigoDoApp, conferirPulados, deltaDesde, e2eEmAberto, ehCodigoEm, importadoFora, proximoEstagio, TESTE_GLOBS } from '../plugin/hub/lib/rota.mjs';
import { ADW, transicionar, TEAM_PADRAO } from '../plugin/hub/lib/pipeline.mjs';
import { lerPlano } from '../plugin/hub/lib/plano.mjs';
import { git as gitProjeto, projetoHub } from './projeto-hub.mjs';

const LISTA = ADW.feature;

// ---------- proximoEstagio (função pura): a tabela de C1 ----------
const APP = ['plugin/hub/lib/x.mjs'];
const TESTE = ['tests/x.test.mjs'];
const DOCS = ['docs/a.md'];
const aprov = { review: 'r', e2e: 'e', document: 'd' };
const linhas = [
  // [descrição, apos, origem, aprovados, delta, esperado]
  ['depois do build da correção vem sempre review', 'build', 'review', aprov, { e2e: TESTE, document: TESTE }, 'review'],
  ['build depois de reprovar o aprovar: review', 'build', 'aprovar', aprov, { e2e: [], document: [] }, 'review'],
  ['sem origem (primeira passagem) segue a lista', 'review', undefined, aprov, { e2e: TESTE, document: TESTE }, 'e2e'],
  ['review ok, origem review, delta com código do app: e2e', 'review', 'review', aprov, { e2e: APP, document: APP }, 'e2e'],
  ['review ok, origem review, delta só em teste: pula e2e e document', 'review', 'review', aprov, { e2e: TESTE, document: TESTE }, 'aprovar'],
  ['review ok, origem review, e2e nunca aprovado: e2e', 'review', 'review', { review: 'r' }, {}, 'e2e'],
  ['review ok, origem e2e: e2e (modo delta), mesmo com delta só em teste', 'review', 'e2e', aprov, { e2e: TESTE, document: TESTE }, 'e2e'],
  ['review ok, origem aprovar, delta com código: e2e', 'review', 'aprovar', aprov, { e2e: APP, document: APP }, 'e2e'],
  ['review ok, origem aprovar, delta só em teste: aprovar', 'review', 'aprovar', aprov, { e2e: TESTE, document: TESTE }, 'aprovar'],
  ['review ok, origem aprovar, delta só em docs/: pula e2e, document roda', 'review', 'aprovar', aprov, { e2e: DOCS, document: DOCS }, 'document'],
  ['review ok, document nunca aprovado: document', 'review', 'aprovar', { review: 'r', e2e: 'e' }, { e2e: TESTE }, 'document'],
  ['review ok, delta ilegível (null): repete e2e', 'review', 'aprovar', aprov, { e2e: null, document: null }, 'e2e'],
  ['review ok, sem delta nenhum: repete e2e', 'review', 'aprovar', aprov, undefined, 'e2e'],
  ['e2e ok, document já aprovado e delta sem docs/ nem código: aprovar', 'e2e', 'aprovar', aprov, { document: TESTE }, 'aprovar'],
  ['e2e ok, document já aprovado mas o delta tocou docs/: document', 'e2e', 'aprovar', aprov, { document: [...TESTE, ...DOCS] }, 'document'],
  ['e2e ok, document já aprovado mas o delta tocou código: document', 'e2e', 'e2e', aprov, { document: APP }, 'document'],
  ['e2e ok, document nunca aprovado: document', 'e2e', 'e2e', { review: 'r', e2e: 'e' }, { document: TESTE }, 'document'],
  ['document ok: aprovar', 'document', 'aprovar', aprov, { e2e: TESTE }, 'aprovar'],
  ['aprovar não tem próximo', 'aprovar', 'aprovar', aprov, {}, null],
  ['delta em lista única vale para os dois estágios', 'review', 'aprovar', aprov, TESTE, 'aprovar'],
  ['delta em lista única com código: e2e', 'review', 'aprovar', aprov, [...TESTE, ...APP], 'e2e'],
];
for (const [nome, apos, origem, aprovados, delta, esperado] of linhas) {
  test(`proximoEstagio: ${nome}`, () => {
    assert.equal(proximoEstagio({ estagios: LISTA, aprovados }, { apos, origem, delta }), esperado);
  });
}

test('proximoEstagio: e2e em aberto no plano nunca é pulado; fase que não é a última não tem document', () => {
  const p = { estagios: LISTA, aprovados: aprov };
  assert.equal(proximoEstagio(p, { apos: 'review', origem: 'aprovar', delta: { e2e: TESTE, document: TESTE }, e2eAberto: true }), 'e2e');
  const semDocument = LISTA.filter((s) => s !== 'document');
  assert.equal(proximoEstagio(p, { apos: 'review', origem: 'aprovar', delta: { e2e: APP }, lista: semDocument }), 'e2e');
  assert.equal(proximoEstagio(p, { apos: 'e2e', origem: 'aprovar', delta: { document: DOCS }, lista: semDocument }), 'aprovar', 'a lista da fase não traz o document');
  assert.equal(proximoEstagio({ estagios: ADW.hotfix, aprovados: aprov }, { apos: 'review', origem: 'review', delta: TESTE }), 'aprovar');
});

// ---------- codigoDoApp (A2) ----------
test('codigoDoApp: teste e texto de docs/ não são código; o resto é, na dúvida também', () => {
  assert.equal(codigoDoApp('tests/x.test.mjs'), false);
  assert.equal(codigoDoApp('docs/a.md'), false);
  assert.equal(codigoDoApp('plugin/hub/lib/x.mjs'), true);
  assert.equal(codigoDoApp('src/app.test.ts'), true, 'teste fora de pasta de teste: na dúvida é código');
  assert.equal(codigoDoApp('src/__tests__/app.test.ts'), false, '__tests__');
  assert.equal(codigoDoApp('app.spec.js'), true);
  assert.equal(codigoDoApp('test/helper.js'), false);
  assert.equal(codigoDoApp('tests/fixtures/dados/a.js'), false, 'tests/** atravessa pastas');
  assert.equal(codigoDoApp('tests/fixtures/dados/a.json'), true, 'dado dentro de tests/ pode alimentar o app');
  // config é código do app: muda o que o app faz
  for (const f of ['package.json', 'package-lock.json', 'vite.config.js', '.env.example', '.agy-sdlc/team.json', 'Dockerfile', 'next.config.mjs']) assert.equal(codigoDoApp(f), true, f);
  // dúvida: script em docs/, link, caminho estranho, caixa diferente, teste que só parece teste
  for (const f of ['docs/gerar.js', 'docs/x.html', '../fora.md', '/abs/a.md', 'docs\\a.md', 'tests/../src/a.mjs', 'Tests/x.mjs', 'src/tests/x.mjs', 'src/attests.mjs', '', null, '(modo 120000) tests/link', '(modo 120000) tests/a.test.mjs']) assert.equal(codigoDoApp(f), true, String(f));
});

test('codigoDoApp: team.teste_globs substitui o padrão', () => {
  const team = { teste_globs: ['spec/**', '**/*.t.js'] };
  assert.equal(codigoDoApp('spec/a.js', team), false);
  assert.equal(codigoDoApp('src/a.t.js', team), false);
  assert.equal(codigoDoApp('tests/x.test.mjs', team), true, 'o padrão não vale mais');
  assert.equal(codigoDoApp('tests/x.test.mjs', { teste_globs: [] }), false, 'lista vazia volta ao padrão');
  assert.equal(codigoDoApp('tests/x.test.mjs', { teste_globs: 'tests/**' }), false, 'valor que não é lista volta ao padrão');
  assert.deepEqual(TEAM_PADRAO.teste_globs, TESTE_GLOBS);
  assert.equal(TEAM_PADRAO.volta_seletiva, true);
});

// ---------- deltaDesde, num git de verdade ----------
const g = (dir, ...a) => gitProjeto(dir, ...a);

function integracao(slug = 'x') {
  const repo = mkdtempSync(join(tmpdir(), 'agy-rota-'));
  mkdirSync(join(repo, '.agy-sdlc'), { recursive: true });
  writeFileSync(join(repo, '.agy-sdlc', 'team.json'), '{}');
  const wt = join(repo, '.agy-sdlc', 'wt', slug, 'integracao');
  mkdirSync(wt, { recursive: true });
  g(wt, 'init', '-q', '-b', 'feat/x');
  const grava = (rel, txt = `${rel}\n`) => { mkdirSync(dirname(join(wt, rel)), { recursive: true }); writeFileSync(join(wt, rel), txt); };
  const commita = (msg = 'c') => { g(wt, 'add', '-A'); g(wt, 'commit', '-q', '--allow-empty', '-m', msg); return g(wt, 'rev-parse', 'HEAD'); };
  grava('src/app.js'); grava('tests/a.test.mjs'); grava('docs/a.md'); grava('package.json', '{}\n');
  const inicial = commita('init');
  return { repo, wt, grava, commita, inicial, apaga: (rel) => rmSync(join(wt, rel)), mover: (de, para) => { mkdirSync(dirname(join(wt, para)), { recursive: true }); renameSync(join(wt, de), join(wt, para)); } };
}

test('deltaDesde: lista o que mudou, apagado e renomeado incluídos (o caminho velho e o novo)', () => {
  const t = integracao();
  t.grava('tests/a.test.mjs', 'mudou\n'); t.grava('docs/novo.md');
  const c1 = t.commita('teste e doc');
  assert.deepEqual(deltaDesde(t.wt, t.inicial).sort(), ['docs/novo.md', 'tests/a.test.mjs']);
  t.apaga('src/app.js');
  const c2 = t.commita('apaga');
  assert.deepEqual(deltaDesde(t.wt, c1), ['src/app.js'], 'arquivo apagado entra');
  t.mover('tests/a.test.mjs', 'src/virou-codigo.mjs');
  t.commita('renomeia teste para código');
  assert.deepEqual(deltaDesde(t.wt, c2).sort(), ['src/virou-codigo.mjs', 'tests/a.test.mjs'], 'renomeação traz os dois caminhos, não só o do teste');
  assert.deepEqual(deltaDesde(t.wt, t.inicial, 'HEAD').length >= 3, true);
  assert.deepEqual(deltaDesde(t.wt, g(t.wt, 'rev-parse', 'HEAD')), [], 'sem mudança: lista vazia (provado), não null');
});

test('deltaDesde: sem prova devolve null (não é ancestral, hash inválido, fora do histórico)', () => {
  const t = integracao();
  const base = t.commita('base');
  g(t.wt, 'checkout', '-q', '-b', 'outra', t.inicial);
  t.grava('src/outra.js');
  const outra = t.commita('outra linha');
  g(t.wt, 'checkout', '-q', 'feat/x');
  assert.equal(deltaDesde(t.wt, outra), null, 'commit de outra linha da história não é ancestral');
  assert.equal(deltaDesde(t.wt, 'zzzz'), null);
  assert.equal(deltaDesde(t.wt, '--output=x'), null);
  assert.equal(deltaDesde(t.wt, ''), null);
  assert.equal(deltaDesde(t.wt, undefined), null);
  assert.equal(deltaDesde(t.wt, 'abcdef1234567890'), null, 'commit que não existe');
  assert.equal(deltaDesde(join(t.repo, 'nao-existe'), base), null);
  assert.deepEqual(deltaDesde(t.wt, t.inicial, base), [], 'ate explícito');
  assert.equal(deltaDesde(t.wt, t.inicial, '--help'), null);
});

test('deltaDesde: link simbólico em tests/ não passa por teste', (ctx) => {
  const t = integracao();
  try { mkdirSync(join(t.wt, 'tests'), { recursive: true }); symlinkSync('../src/app.js', join(t.wt, 'tests', 'atalho.test.mjs')); } catch { ctx.skip('sem permissão de link simbólico neste sistema'); return; }
  const c = t.commita('link');
  const d = deltaDesde(t.wt, t.inicial);
  assert.ok(d.some((f) => /^\(modo 120000\) tests\/atalho\.test\.mjs$/.test(f)), JSON.stringify(d));
  assert.equal(d.some((f) => codigoDoApp(f)), true);
  assert.ok(c);
});

// ---------- e2eEmAberto ----------
const li = (id, tipo, extra, status) => `<li data-id="${id}" data-tipo="${tipo}"${extra}><code class="status">${status}</code> ${id} <span class="evid" data-run="">${status === '[x]' ? 'r1 · evidência' : ''}</span></li>`;
const planoCom = (statusTela) => lerPlano(`<!doctype html><html lang="pt-BR"><body data-slug="x" data-intent="intent/x.md"><h1>x</h1>
<section id="objetivo">o</section><section id="contrato">c</section><section id="comportamento">b</section><section id="nao-fazer">n</section>
<div class="phase" data-fase="1" data-status="approved"><ul>
${li('T1', 'tarefa', ' data-dono="dev-1" data-arquivos="a.txt"', '[x]')}${li('A1', 'aceite', ' data-por="e2e"', statusTela)}${li('A2', 'aceite', '', '[x]')}
</ul></div></body></html>`);
test('e2eEmAberto: A de tela ou V e2e ainda sem [x] impede pular o e2e; sem plano não há o que fechar', () => {
  assert.equal(e2eEmAberto(null, null), false);
  assert.equal(e2eEmAberto(planoCom('[f]'), null), true);
  assert.equal(e2eEmAberto(planoCom('[]'), null), true);
  assert.equal(e2eEmAberto(planoCom('[x]'), null), false);
});

// ---------- transicionar (A3): aprovados, volta e pulados num git de verdade ----------
const novoP = (extra = {}) => ({ slug: 'x', adw: 'feature', estado: 'rodando', estagio: 'build', tentativa_build: 1, tentativas_ambiente: 0, estagios: LISTA, historico: [], branch: 'feat/x', base: 'main', ...extra });
const gapAprovar = [{ dono: 'dev-1', descricao: 'ajustar' }];

/** Percorre a esteira até o aprovar e o orquestrador reprova: devolve o pipeline no build, com tudo aprovado antes. */
function ateAReprovacaoDoAprovar(t, team = TEAM_PADRAO) {
  let p = novoP();
  p = transicionar(t.repo, p, team, { resultado: 'pass', inicio: 'a' }); // build
  p = transicionar(t.repo, p, team, { resultado: 'pass', inicio: 'a', commit_revisado: g(t.wt, 'rev-parse', 'HEAD') }); // review
  p = transicionar(t.repo, p, team, { resultado: 'pass', inicio: 'a' }); // e2e
  t.grava('docs/progress.md'); t.commita('docs do document');
  p = transicionar(t.repo, p, team, { resultado: 'pass', inicio: 'a' }); // document
  assert.equal(p.estagio, 'aprovar'); assert.equal(p.estado, 'aguardando_aprovacao');
  p = transicionar(t.repo, p, team, { resultado: 'fail', motivo: 'reprovado pelo orquestrador', gaps: gapAprovar, inicio: 'a' });
  assert.equal(p.estagio, 'build');
  return p;
}
const correcao = (t, p, team = TEAM_PADRAO) => {
  const b = transicionar(t.repo, p, team, { resultado: 'pass', inicio: 'a' });
  assert.equal(b.estagio, 'review');
  return transicionar(t.repo, b, team, { resultado: 'pass', inicio: 'a', commit_revisado: g(t.wt, 'rev-parse', 'HEAD') });
};

test('A3: cada pass grava o commit em aprovados; fail de e2e/document apaga o dele', () => {
  const t = integracao();
  let p = novoP();
  p = transicionar(t.repo, p, TEAM_PADRAO, { resultado: 'pass', inicio: 'a' });
  const rev = g(t.wt, 'rev-parse', 'HEAD');
  p = transicionar(t.repo, p, TEAM_PADRAO, { resultado: 'pass', inicio: 'a', commit_revisado: rev });
  assert.equal(p.aprovados.review, rev);
  p = transicionar(t.repo, p, TEAM_PADRAO, { resultado: 'pass', inicio: 'a' });
  assert.equal(p.aprovados.e2e, rev);
  t.grava('docs/progress.md'); const doc = t.commita('doc');
  p = transicionar(t.repo, p, TEAM_PADRAO, { resultado: 'pass', inicio: 'a' });
  assert.equal(p.aprovados.document, doc);
  assert.deepEqual(Object.keys(p.aprovados).sort(), ['document', 'e2e', 'review']);
  p = transicionar(t.repo, p, TEAM_PADRAO, { resultado: 'fail', motivo: 'x', gaps: gapAprovar, inicio: 'a' }); // aprovar reprova: nada se perde
  assert.equal(p.origem_volta, 'aprovar'); assert.equal(p.aprovados.e2e, rev);
  p = transicionar(t.repo, p, TEAM_PADRAO, { resultado: 'pass', inicio: 'a' });
  p = transicionar(t.repo, p, TEAM_PADRAO, { resultado: 'pass', inicio: 'a', commit_revisado: g(t.wt, 'rev-parse', 'HEAD') });
  t.grava('src/app.js', 'mudou\n'); t.commita('codigo');
  assert.equal(p.estagio, 'aprovar', 'sem mudança nenhuma desde as aprovações: nada a repetir');
});

test('A3: sem integração para ler o HEAD não há aprovação gravada, então nada é pulado', () => {
  const repo = mkdtempSync(join(tmpdir(), 'agy-rota-sem-'));
  mkdirSync(join(repo, '.agy-sdlc'), { recursive: true });
  let p = novoP();
  for (const e of ['build', 'review', 'e2e', 'document']) p = transicionar(repo, p, TEAM_PADRAO, { resultado: 'pass', inicio: 'a' });
  assert.equal(p.aprovados?.e2e, undefined); assert.equal(p.aprovados?.document, undefined);
  p = transicionar(repo, p, TEAM_PADRAO, { resultado: 'fail', motivo: 'x', gaps: gapAprovar, inicio: 'a' });
  p = transicionar(repo, p, TEAM_PADRAO, { resultado: 'pass', inicio: 'a' });
  p = transicionar(repo, p, TEAM_PADRAO, { resultado: 'pass', inicio: 'a' });
  assert.equal(p.estagio, 'e2e', 'sem prova repete');
});

test('1: correção só em teste depois da reprovação do aprovar não roda e2e nem document; fica preso ao commit que aprovou', () => {
  const t = integracao();
  let p = ateAReprovacaoDoAprovar(t);
  const e2eAprovado = p.aprovados.e2e; const docAprovado = p.aprovados.document;
  t.grava('tests/novo.test.mjs', 'correção\n'); t.commita('teste da correção');
  p = correcao(t, p);
  assert.equal(p.estagio, 'aprovar'); assert.equal(p.estado, 'aguardando_aprovacao');
  assert.deepEqual(p.pulados.e2e.commit, e2eAprovado); assert.equal(p.pulados.document.commit, docAprovado);
  assert.deepEqual(conferirPulados(t.wt, p, TEAM_PADRAO), []);
  // review nunca é pulado: o histórico mostra o review da correção
  assert.equal(p.historico.filter((h) => h.estagio === 'review').length, 2);
});

test('correção em código do app depois do aprovar roda o e2e e o document de novo', () => {
  const t = integracao();
  let p = ateAReprovacaoDoAprovar(t);
  t.grava('src/app.js', 'corrigido\n'); t.commita('código');
  p = correcao(t, p);
  assert.equal(p.estagio, 'e2e'); assert.equal(p.pulados, undefined);
  p = transicionar(t.repo, p, TEAM_PADRAO, { resultado: 'pass', inicio: 'a' });
  assert.equal(p.estagio, 'document', 'código mudou: a documentação também pode estar velha');
});

test('correção só em docs/ pula o e2e e roda o document', () => {
  const t = integracao();
  let p = ateAReprovacaoDoAprovar(t);
  t.grava('docs/a.md', 'novo texto\n'); t.commita('doc');
  p = correcao(t, p);
  assert.equal(p.estagio, 'document');
  assert.ok(p.pulados.e2e); assert.equal(p.pulados.document, undefined);
  assert.deepEqual(conferirPulados(t.wt, p, TEAM_PADRAO), []);
});

test('config mexida (package.json) roda o e2e', () => {
  const t = integracao();
  let p = ateAReprovacaoDoAprovar(t);
  t.grava('package.json', '{"scripts":{"start":"x"}}\n'); t.commita('config');
  p = correcao(t, p);
  assert.equal(p.estagio, 'e2e');
});

test('config e teste juntos: o e2e roda (um arquivo de código basta)', () => {
  const t = integracao();
  let p = ateAReprovacaoDoAprovar(t);
  t.grava('tests/b.test.mjs'); t.grava('.env.example', 'A=1\n'); t.commita('mistura');
  p = correcao(t, p);
  assert.equal(p.estagio, 'e2e');
});

test('arquivo do app apagado roda o e2e; teste apagado não', () => {
  const t = integracao();
  let p = ateAReprovacaoDoAprovar(t);
  t.apaga('src/app.js'); t.commita('apaga código');
  p = correcao(t, p);
  assert.equal(p.estagio, 'e2e');
  const u = integracao();
  let q = ateAReprovacaoDoAprovar(u);
  u.apaga('tests/a.test.mjs'); u.commita('apaga teste');
  q = correcao(u, q);
  assert.equal(q.estagio, 'aprovar');
});

test('renomeação: código virando teste ou teste virando código roda o e2e; teste para teste não', () => {
  const t = integracao();
  let p = ateAReprovacaoDoAprovar(t);
  t.mover('src/app.js', 'tests/app.test.mjs'); t.commita('some do app, aparece como teste');
  p = correcao(t, p);
  assert.equal(p.estagio, 'e2e', 'o caminho velho era código do app');
  const u = integracao();
  let q = ateAReprovacaoDoAprovar(u);
  u.mover('tests/a.test.mjs', 'src/virou.mjs'); u.commita('teste vira código');
  q = correcao(u, q);
  assert.equal(q.estagio, 'e2e', 'o caminho novo é código do app');
  const v = integracao();
  let r = ateAReprovacaoDoAprovar(v);
  v.mover('tests/a.test.mjs', 'tests/b.test.mjs'); v.commita('renomeia teste');
  r = correcao(v, r);
  assert.equal(r.estagio, 'aprovar');
  const w = integracao();
  let s = ateAReprovacaoDoAprovar(w);
  w.mover('docs/a.md', 'src/doc.md'); w.commita('doc sai de docs/');
  s = correcao(w, s);
  assert.equal(s.estagio, 'e2e', 'saiu de docs/ para o código');
});

test('origem review: e2e só se o delta tocou o app', () => {
  const t = integracao();
  let p = novoP();
  const aprovaTudo = (h) => { for (const e of ['build', 'review', 'e2e', 'document']) { if (e === 'document') { t.grava('docs/progress.md'); t.commita('d'); } p = transicionar(t.repo, p, TEAM_PADRAO, { resultado: 'pass', inicio: 'a', ...(e === 'review' ? { commit_revisado: g(t.wt, 'rev-parse', 'HEAD') } : {}) }); } return h; };
  aprovaTudo();
  p = transicionar(t.repo, p, TEAM_PADRAO, { resultado: 'fail', motivo: 'aprovar', gaps: gapAprovar, inicio: 'a' });
  t.grava('src/app.js', 'x\n'); t.commita('codigo');
  p = transicionar(t.repo, p, TEAM_PADRAO, { resultado: 'pass', inicio: 'a' });
  p = transicionar(t.repo, p, TEAM_PADRAO, { resultado: 'fail', motivo: 'review reprova', gaps: [{ dono: 'dev-1', descricao: 'K1' }], inicio: 'a', commit_revisado: g(t.wt, 'rev-parse', 'HEAD') });
  assert.equal(p.estagio, 'build'); assert.equal(p.origem_volta, 'review');
  t.grava('tests/z.test.mjs'); t.commita('teste');
  p = transicionar(t.repo, p, TEAM_PADRAO, { resultado: 'pass', inicio: 'a' });
  p = transicionar(t.repo, p, TEAM_PADRAO, { resultado: 'pass', inicio: 'a', commit_revisado: g(t.wt, 'rev-parse', 'HEAD') });
  assert.equal(p.estagio, 'e2e', 'o código mudou desde a aprovação do e2e (antes do review reprovar): repete');
});

test('e2e reprovado: a aprovação dele cai e o e2e volta mesmo com correção só em teste', () => {
  const t = integracao();
  let p = novoP();
  for (const e of ['build', 'review']) p = transicionar(t.repo, p, TEAM_PADRAO, { resultado: 'pass', inicio: 'a', ...(e === 'review' ? { commit_revisado: g(t.wt, 'rev-parse', 'HEAD') } : {}) });
  p = transicionar(t.repo, p, TEAM_PADRAO, { resultado: 'fail', motivo: 'e2e', gaps: [{ dono: 'dev-1', descricao: 'A2 falhou' }], criterios_falhos: ['A2'], criterios_ok: ['A1', 'A3'], inicio: 'a' });
  assert.equal(p.origem_volta, 'e2e');
  assert.deepEqual(p.ultimos_criterios_falhos, ['A2']); assert.deepEqual(p.ultimos_criterios_ok, ['A1', 'A3']);
  assert.equal(p.aprovados.e2e, undefined);
  t.grava('tests/z.test.mjs'); t.commita('teste');
  p = correcao(t, p);
  assert.equal(p.estagio, 'e2e');
  p = transicionar(t.repo, p, TEAM_PADRAO, { resultado: 'pass', inicio: 'a' });
  assert.equal(p.ultimos_criterios_falhos, undefined); assert.equal(p.ultimos_criterios_ok, undefined);
  assert.ok(p.aprovados.e2e);
});

test('e2e que já passou e depois reprovou numa volta antiga não vira prova: aprovação apagada, e2e roda', () => {
  const t = integracao();
  let p = ateAReprovacaoDoAprovar(t);
  t.grava('src/app.js', 'x\n'); t.commita('codigo');
  p = correcao(t, p);
  assert.equal(p.estagio, 'e2e');
  p = transicionar(t.repo, p, TEAM_PADRAO, { resultado: 'fail', motivo: 'e2e', gaps: [{ dono: 'dev-1', descricao: 'A1 falhou' }], criterios_falhos: ['A1'], inicio: 'a' });
  assert.equal(p.aprovados.e2e, undefined, 'a última palavra do e2e foi a reprovação');
  // o review reprova depois (origem passa a ser review) e a correção é só teste: mesmo assim o e2e tem de rodar
  p = transicionar(t.repo, p, TEAM_PADRAO, { resultado: 'pass', inicio: 'a' });
  p = transicionar(t.repo, p, TEAM_PADRAO, { resultado: 'fail', motivo: 'review', gaps: [{ dono: 'dev-1', descricao: 'K' }], inicio: 'a', commit_revisado: g(t.wt, 'rev-parse', 'HEAD') });
  t.grava('tests/q.test.mjs'); t.commita('só teste');
  p = correcao(t, p);
  assert.equal(p.estagio, 'e2e');
});

test('volta_seletiva: false: a volta percorre a lista inteira, como antes', () => {
  const t = integracao();
  const team = { ...TEAM_PADRAO, volta_seletiva: false };
  let p = ateAReprovacaoDoAprovar(t, team);
  t.grava('tests/novo.test.mjs'); t.commita('teste');
  p = correcao(t, p, team);
  assert.equal(p.estagio, 'e2e');
  p = transicionar(t.repo, p, team, { resultado: 'pass', inicio: 'a' });
  assert.equal(p.estagio, 'document');
  assert.equal(p.pulados, undefined);
});

test('o pass do aprovar encerra a volta; o record de aprovados fica', () => {
  const t = integracao();
  let p = ateAReprovacaoDoAprovar(t);
  t.grava('tests/novo.test.mjs'); t.commita('teste');
  p = correcao(t, p);
  p = transicionar(t.repo, p, TEAM_PADRAO, { resultado: 'pass', inicio: 'a' });
  assert.equal(p.estado, 'concluido');
  assert.equal(p.origem_volta, undefined);
  assert.ok(p.aprovados.e2e);
});

// ---------- approve: o gate confere cada estágio pulado ----------
test('conferirPulados: sem aprovação, commit trocado, não ancestral ou código mudado depois do pulo: barra', () => {
  const t = integracao();
  let p = ateAReprovacaoDoAprovar(t);
  t.grava('tests/novo.test.mjs'); t.commita('teste');
  p = correcao(t, p);
  assert.deepEqual(conferirPulados(t.wt, p, TEAM_PADRAO), []);
  // 1) aprovação apagada
  const sem = structuredClone(p); delete sem.aprovados.e2e;
  assert.match(conferirPulados(t.wt, sem, TEAM_PADRAO)[0].motivo, /sem aprovação gravada/);
  // 2) a marca aponta para outro commit que não o gravado
  const troca = structuredClone(p); troca.pulados.e2e.commit = 'a'.repeat(40);
  assert.match(conferirPulados(t.wt, troca, TEAM_PADRAO)[0].motivo, /mas a gravada é/);
  // 3) aprovação com commit que não existe ou fora da história
  const orfao = structuredClone(p); orfao.aprovados.e2e = 'b'.repeat(40); orfao.pulados.e2e.commit = orfao.aprovados.e2e;
  assert.match(conferirPulados(t.wt, orfao, TEAM_PADRAO)[0].motivo, /não é ancestral/);
  // 4) código mudou depois de pulado
  t.grava('src/app.js', 'depois do pulo\n'); t.commita('sorrateiro');
  const problemas = conferirPulados(t.wt, p, TEAM_PADRAO);
  assert.equal(problemas.length, 2, 'e2e e document');
  assert.match(problemas.find((x) => x.estagio === 'e2e').motivo, /src\/app\.js/);
  // 5) só docs/ mudou: o e2e continua valendo, o document não
  const u = integracao();
  let q = ateAReprovacaoDoAprovar(u);
  u.grava('tests/novo.test.mjs'); u.commita('teste');
  q = correcao(u, q);
  u.grava('docs/depois.md'); u.commita('doc depois do pulo');
  assert.deepEqual(conferirPulados(u.wt, q, TEAM_PADRAO).map((x) => x.estagio), ['document']);
  // 6) história reescrita: o commit aprovado deixou de ser ancestral
  const w = integracao();
  let r = ateAReprovacaoDoAprovar(w);
  w.grava('tests/novo.test.mjs'); w.commita('teste');
  r = correcao(w, r);
  g(w.wt, 'checkout', '-q', '--orphan', 'limpa'); g(w.wt, 'rm', '-rfq', '.'); w.grava('LEIAME.md'); g(w.wt, 'add', '-A'); g(w.wt, 'commit', '-q', '-m', 'outra história');
  assert.ok(conferirPulados(w.wt, r, TEAM_PADRAO).length >= 1);
  assert.deepEqual(conferirPulados(w.wt, { pulados: {} }, TEAM_PADRAO), []);
  assert.deepEqual(conferirPulados(w.wt, {}, TEAM_PADRAO), []);
});

// ---------- A5: a demanda do agy falso, de ponta a ponta ----------
const RUN = { cmd: 'node -e "require(\'http\').createServer((q,s)=>s.end(\'ok\')).listen({port})"', health: 'http://127.0.0.1:{port}/', port: 18771, timeout_s: 20 };

test('A5: reprovada no aprovar com a correção só em teste, chega ao aprovar sem e2e nem document de novo; approve e entregar passam', { timeout: 400000 }, () => {
  const t = projetoHub({ adw: 'feature', cenario: { correcao_em: 'tests/correcao-{n}.test.mjs', dono_gap: 'dev-2' }, time: { verify: { cmd: 'node -e "process.exit(0)"', timeout_s: 60 }, run: RUN } });
  const passos = [];
  for (let k = 0; k < 4; k++) { const r = t.hub('stage', 'todo'); passos.push(`${r.estagio}:${r.resultado}`); }
  assert.deepEqual(passos, ['build:pass', 'review:pass', 'e2e:pass', 'document:pass']);
  assert.equal(t.p().estagio, 'aprovar'); assert.equal(t.p().estado, 'aguardando_aprovacao');
  assert.ok(t.p().aprovados.review && t.p().aprovados.e2e && t.p().aprovados.document, 'A3: aprovados gravados');
  writeFileSync(join(t.repo, 'gaps.json'), JSON.stringify([{ dono: 'dev-2', descricao: 'falta teste' }]));
  const rej = t.hub('reject', 'todo', '--gaps', join(t.repo, 'gaps.json'));
  assert.equal(rej.estagio, 'build', JSON.stringify(rej));
  const e2eAntes = t.fake().e2e;
  const volta = [];
  for (let k = 0; k < 2; k++) { const r = t.hub('stage', 'todo'); volta.push(`${r.estagio}:${r.resultado}`); }
  assert.deepEqual(volta, ['build:pass', 'review:pass']);
  const p = t.p();
  assert.equal(p.estagio, 'aprovar', JSON.stringify(p.historico.slice(-3)));
  assert.equal(p.estado, 'aguardando_aprovacao');
  assert.equal(t.fake().e2e, e2eAntes, 'o e2e não rodou de novo');
  assert.deepEqual(Object.keys(p.pulados).sort(), ['document', 'e2e']);
  const arqs = g(t.integ, 'diff', '--name-only', p.aprovados.document, 'HEAD').split('\n').filter(Boolean);
  assert.ok(arqs.length && arqs.every((f) => /^tests\//.test(f)), `a correção só tocou testes: ${arqs}`);
  const a = t.hub('approve', 'todo', '--rubrica', join(t.repo, 'rubrica.md'));
  assert.equal(a.estado, 'concluido', JSON.stringify(a));
  const entregue = t.hub('entregar', 'todo', '--confirmado');
  assert.equal(entregue.ok, true, JSON.stringify(entregue));
  assert.equal(t.p().voltas_entrega, undefined, 'o gate da entrega não achou commit sem revisão');
});

test('A5: correção que mexe em código depois da reprovação roda o e2e de novo; approve barra estágio pulado sem prova e devolve a demanda', { timeout: 400000 }, () => {
  const t = projetoHub({ adw: 'feature', cenario: { dono_gap: 'dev-2' }, time: { verify: { cmd: 'node -e "process.exit(0)"', timeout_s: 60 }, run: RUN } });
  for (let k = 0; k < 4; k++) assert.equal(t.hub('stage', 'todo').resultado, 'pass');
  writeFileSync(join(t.repo, 'gaps.json'), JSON.stringify([{ dono: 'dev-2', descricao: 'ajuste no código' }]));
  t.hub('reject', 'todo', '--gaps', join(t.repo, 'gaps.json'));
  const e2eAntes = t.fake().e2e;
  assert.equal(t.hub('stage', 'todo').estagio, 'build');
  const r = t.hub('stage', 'todo');
  assert.equal(r.estagio, 'review'); assert.equal(r.proximo, 'e2e', 'o dev mexeu em arquivo do app: e2e repete');
  assert.equal(t.hub('stage', 'todo').estagio, 'e2e');
  assert.equal(t.fake().e2e, e2eAntes + 1);
  // approve com marca de pulado sem aprovação gravada: o gate barra e devolve ao estágio
  assert.equal(t.hub('stage', 'todo').estagio, 'document');
  const p = t.p();
  p.pulados = { e2e: { commit: p.aprovados.e2e } }; delete p.aprovados.e2e;
  t.gravarP(p);
  const barrado = t.hub('approve', 'todo', '--rubrica', join(t.repo, 'rubrica.md'));
  assert.equal(barrado.ok, false);
  assert.match(String(barrado.erro), /pulado sem prova/);
  assert.equal(t.p().estagio, 'e2e'); assert.equal(t.p().estado, 'rodando');
});

// ---------- revisão: config e dado dentro de pasta de teste, e extensões de teste ----------
test('config, dado e infra contam como código mesmo dentro de tests/ ou test/', () => {
  for (const f of ['tests/package.json', 'test/package.json', 'tests/package-lock.json', 'tests/yarn.lock', 'tests/pnpm-lock.yaml', 'tests/.env', 'tests/.env.test', 'test/.env.local',
    'tests/vitest.config.ts', 'tests/jest.config.js', 'tests/fixtures/seed.sql', 'test/helpers/schema.sql', 'tests/Dockerfile', 'tests/Dockerfile.e2e', 'tests/docker-compose.yml', 'tests/docker-compose.override.yml',
    'tests/fixtures/dados.json', 'tests/__snapshots__/a.snap', 'tests/dados.csv', 'tests/x.test.json']) assert.equal(codigoDoApp(f), true, f);
  for (const f of ['tests/unit/a.test.mjs', 'test/helpers/db.js', 'tests/a.py', 'src/__tests__/x.tsx', 'tests/x.test.cjs']) assert.equal(codigoDoApp(f), false, f);
  // lista do dono vale como está, mas config continua código
  assert.equal(codigoDoApp('spec/a.json', { teste_globs: ['spec/**'] }), false);
  assert.equal(codigoDoApp('spec/package.json', { teste_globs: ['spec/**'] }), true);
});

test('extensão de teste restrita: vendor/foo.test.min.js e *.test.json não são teste', () => {
  for (const f of ['vendor/foo.test.min.js', 'tests/vendor/foo.test.min.css', 'src/x.test.json', 'src/x.spec.sql', 'x.test.mjs']) assert.equal(codigoDoApp(f), true, f);
  assert.equal(codigoDoApp('tests/vendor/foo.test.min.js'), false, 'em pasta de teste, fonte js continua teste');
});

test('arquivo de tests/ importado por código de fora vira código (ehCodigoEm)', () => {
  const t = integracao();
  t.grava('tests/helpers/db.js', 'export const db = 1;\n');
  t.grava('tests/solto.test.mjs', 'x\n');
  t.grava('src/server.js', "import { db } from '../tests/helpers/db.js';\n");
  t.commita('helper usado pelo app');
  const e = ehCodigoEm(t.wt, {});
  assert.equal(e('tests/helpers/db.js'), true, 'o app importa');
  assert.equal(e('tests/solto.test.mjs'), false, 'ninguém de fora cita');
  assert.equal(e('src/server.js'), true);
  assert.equal(importadoFora(join(t.repo, 'nao-existe'), 'tests/x.js'), true, 'git falhou: na dúvida sim');
});

test('transicionar: helper de tests/ importado pelo app, ou tests/package.json, roda o e2e; teste solto não', () => {
  const t = integracao();
  t.grava('tests/helpers/db.js'); t.grava('src/server.js', "require('../tests/helpers/db.js')\n"); t.commita('base');
  let p = ateAReprovacaoDoAprovar(t);
  t.grava('tests/helpers/db.js', 'mudou\n'); t.commita('helper');
  p = correcao(t, p);
  assert.equal(p.estagio, 'e2e');
  const u = integracao();
  let q = ateAReprovacaoDoAprovar(u);
  u.grava('tests/package.json', '{"type":"module"}\n'); u.commita('config em tests');
  q = correcao(u, q);
  assert.equal(q.estagio, 'e2e');
  const v = integracao();
  let r = ateAReprovacaoDoAprovar(v);
  v.grava('tests/fixtures/seed.sql', 'insert\n'); v.commita('sql');
  r = correcao(v, r);
  assert.equal(r.estagio, 'e2e');
  // o gate do approve vê a mesma coisa
  const w = integracao();
  w.grava('tests/helpers/db.js'); w.grava('src/server.js', "require('../tests/helpers/db.js')\n"); w.commita('base');
  let s = ateAReprovacaoDoAprovar(w);
  w.grava('tests/novo.test.mjs'); w.commita('teste solto');
  s = correcao(w, s);
  assert.equal(s.estagio, 'aprovar');
  w.grava('tests/helpers/db.js', 'sorrateiro\n'); w.commita('helper depois do pulo');
  assert.ok(conferirPulados(w.wt, s, TEAM_PADRAO).some((x) => x.estagio === 'e2e'));
});

test('gap 3: aprovados usa o commit informado pelo estágio, não o HEAD de quando o pass chega', () => {
  const t = integracao();
  let p = novoP();
  p = transicionar(t.repo, p, TEAM_PADRAO, { resultado: 'pass', inicio: 'a' });
  const testado = g(t.wt, 'rev-parse', 'HEAD');
  p = transicionar(t.repo, p, TEAM_PADRAO, { resultado: 'pass', inicio: 'a', commit_revisado: testado });
  t.grava('src/app.js', 'mudou durante o e2e\n'); const depois = t.commita('depois');
  p = transicionar(t.repo, p, TEAM_PADRAO, { resultado: 'pass', inicio: 'a', commit: testado });
  assert.equal(p.aprovados.e2e, testado); assert.notEqual(p.aprovados.e2e, depois);
  t.grava('docs/d.md'); const doc = t.commita('doc'); t.grava('src/outro.js'); t.commita('mais');
  p = transicionar(t.repo, p, TEAM_PADRAO, { resultado: 'pass', inicio: 'a', commit: doc });
  assert.equal(p.aprovados.document, doc);
});
