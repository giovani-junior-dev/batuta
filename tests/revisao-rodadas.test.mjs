// R2: revisão em rodadas com checklist. Rodada 1 completa; re-review só confere a checklist e procura regressão no
// delta; gap novo fora do delta e fora dos critérios vira sugestão; teto de rodadas bloqueia e vai para a caixa.
import './home-temp.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { anexarGaps, conferirRodada, deltaDe, evidenciaDe, noDelta, novoEstado, rubricaDe, textoRubrica } from '../plugin/hub/lib/rodadas.mjs';
import { promptDev, promptReviewer } from '../plugin/hub/lib/prompts.mjs';
import { lerTeam, TEAM_PADRAO } from '../plugin/hub/lib/pipeline.mjs';
import { lerJson } from '../plugin/hub/lib/util.mjs';
import { git, projetoHub } from './projeto-hub.mjs';

test('evidência: arquivo e linha de "arq:10", "arq:L10-12", "arq#L3", só arquivo e lixo', () => {
  assert.deepEqual(evidenciaDe('src/app.js:10'), { arquivo: 'src/app.js', linha: 10 });
  assert.deepEqual(evidenciaDe('src\\app.js:L10-12'), { arquivo: 'src/app.js', linha: 10 });
  assert.deepEqual(evidenciaDe('a.ts#L3'), { arquivo: 'a.ts', linha: 3 });
  assert.deepEqual(evidenciaDe('a.ts'), { arquivo: 'a.ts', linha: null });
  assert.deepEqual(evidenciaDe(''), { arquivo: '', linha: null });
  assert.deepEqual(evidenciaDe(undefined), { arquivo: '', linha: null });
});

test('checklist: gaps viram K1..Kn numerados, com dono, arquivo:linha e esperado; repetido não duplica', () => {
  const e = novoEstado('s');
  anexarGaps(e, [{ dono: 'dev-1', descricao: 'Título errado', evidencia: 'a.js:3', esperado: 'Pedidos' }, { dono: 'dev-2', descricao: 'Tabela sem coluna', evidencia: 'b.js:9' }], { origem: 'review', rodada: 1 });
  anexarGaps(e, [{ dono: 'dev-1', descricao: 'título errado ', evidencia: 'a.js:4' }], { origem: 'e2e', rodada: 1 });
  assert.equal(e.checklist.length, 2);
  assert.deepEqual(e.checklist.map((k) => k.id), ['K1', 'K2']);
  assert.equal(e.checklist[0].arquivo, 'a.js'); assert.equal(e.checklist[0].linha, 3); assert.equal(e.checklist[0].esperado, 'Pedidos');
  assert.equal(e.checklist[0].estado, 'aberto'); assert.equal(e.checklist[0].origem, 'review');
  anexarGaps(e, [{ dono: 'dev-1', descricao: 'Botão some', evidencia: 'c.js:1' }], { origem: 'aprovar', rodada: 2 });
  assert.equal(e.checklist[2].id, 'K3'); assert.equal(e.checklist[2].origem, 'aprovar');
});

test('delta: linhas novas do diff -U0; noDelta com tolerância; arquivo fora não conta', () => {
  const repo = mkdtempSync(join(tmpdir(), 'agy-delta-'));
  git(repo, 'init', '-q', '-b', 'main');
  writeFileSync(join(repo, 'a.js'), Array.from({ length: 30 }, (_, i) => `l${i + 1}`).join('\n') + '\n');
  writeFileSync(join(repo, 'b.js'), 'x\n');
  git(repo, 'add', '.'); git(repo, 'commit', '-q', '-m', '1');
  const de = git(repo, 'rev-parse', 'HEAD');
  const linhas = readFileSync(join(repo, 'a.js'), 'utf8').split('\n'); linhas[19] = 'mudou'; // linha 20
  writeFileSync(join(repo, 'a.js'), linhas.join('\n'));
  git(repo, 'commit', '-q', '-am', '2');
  const d = deltaDe(repo, de);
  assert.deepEqual(d['a.js'], [[20, 20]]);
  assert.equal(noDelta(d, 'a.js:20'), true);
  assert.equal(noDelta(d, 'a.js:22'), true, 'tolerância de 3 linhas');
  assert.equal(noDelta(d, 'a.js:5'), false);
  assert.equal(noDelta(d, 'b.js:1'), false);
  assert.equal(noDelta(d, 'a.js'), true, 'só o arquivo: conta se o arquivo mudou');
  assert.equal(noDelta(d, ''), false);
  assert.equal(noDelta(null, 'a.js:20'), false);
});

test('re-review: confere a checklist; não feito segue gap com a mesma descrição; gap novo fora do delta vira sugestão', () => {
  const e = novoEstado('s');
  anexarGaps(e, [{ dono: 'dev-1', descricao: 'Título errado', evidencia: 'a.js:3' }, { dono: 'dev-2', descricao: 'Tabela sem coluna', evidencia: 'b.js:9' }], { origem: 'review', rodada: 1 });
  e.rodada = 1;
  const delta = { 'a.js': [[3, 3]], 'b.js': [[9, 12]] };
  const r = {
    status: 'ok', veredito: 'reprovado',
    itens: [{ id: 'A1', status: 'ok' }, { id: 'A2', status: 'falha', evidencia: 'z.js:1' }],
    checklist: [{ id: 'K1', status: 'feito', evidencia: 'a.js:3' }, { id: 'K2', status: 'nao_feito', evidencia: 'b.js:10' }],
    gaps: [
      { dono: 'dev-1', descricao: 'acessibilidade de teclado', evidencia: 'c.js:40' }, // fora do delta: rebaixa
      { dono: 'dev-2', descricao: 'regressão: coluna quebrou o total', evidencia: 'b.js:11' }, // no delta: fica
      { dono: 'dev-1', descricao: 'critério A2 não cumprido', evidencia: 'z.js:1', criterio: 'A2' }, // critério em falha: fica
      { dono: 'dev-1', descricao: 'critério inventado', evidencia: 'y.js:1', criterio: 'A1' }, // critério ok: rebaixa
      { dono: 'dev-2', descricao: 'ainda sem coluna', evidencia: 'b.js:10', item: 'K2' }, // é o K2: não duplica
    ],
  };
  const { gaps, rebaixados } = conferirRodada(e, r, { delta, rodada: 2 });
  assert.equal(e.checklist.find((k) => k.id === 'K1').estado, 'feito');
  assert.equal(e.checklist.find((k) => k.id === 'K1').rodada_fechada, 2);
  assert.equal(e.checklist.find((k) => k.id === 'K2').estado, 'nao_feito');
  assert.deepEqual(gaps.map((g) => g.descricao).sort(), ['Tabela sem coluna', 'acessibilidade de teclado', 'critério A2 não cumprido', 'regressão: coluna quebrou o total'].sort(), 'com critério em falha, gap sem critério não rebaixa (M1)');
  assert.equal(gaps.find((g) => g.descricao === 'Tabela sem coluna').item, 'K2');
  assert.deepEqual(rebaixados.map((x) => x.texto), ['critério inventado']);
  assert.ok(rebaixados.every((x) => /fora do delta/.test(x.motivo)));
  assert.equal(e.checklist.length, 5, 'regressão, critério e o gap mantido entram na checklist');
});

test('re-review sem campo checklist (formato antigo): aprovado sem gap fecha tudo; reprovado deixa aberto', () => {
  const mk = () => { const e = novoEstado('s'); anexarGaps(e, [{ dono: 'dev-1', descricao: 'x', evidencia: 'a.js:1' }], { origem: 'review', rodada: 1 }); e.rodada = 1; return e; };
  const e1 = mk();
  assert.deepEqual(conferirRodada(e1, { status: 'ok', veredito: 'aprovado', gaps: [] }, { delta: {}, rodada: 2 }).gaps, []);
  assert.equal(e1.checklist[0].estado, 'feito');
  const e2 = mk();
  const g = conferirRodada(e2, { status: 'ok', veredito: 'reprovado', gaps: [] }, { delta: {}, rodada: 2 }).gaps;
  assert.equal(e2.checklist[0].estado, 'aberto');
  assert.deepEqual(g.map((x) => x.item), ['K1']);
});

test('rubrica: critérios com evidência, checklist com estado final e sugestões; texto em markdown', () => {
  const e = novoEstado('s');
  anexarGaps(e, [{ dono: 'dev-1', descricao: 'Título errado', evidencia: 'a.js:3' }], { origem: 'review', rodada: 1 });
  e.checklist[0].estado = 'feito'; e.checklist[0].evidencia_final = 'a.js:3';
  const rb = rubricaDe(e, { resumo: 'ok', itens: [{ id: 'A1', status: 'ok', evidencia: 'a.js:3' }] }, [{ texto: 'teclado', evidencia: 'c.js:1', lente: 'conformidade' }]);
  assert.deepEqual(rb.criterios, [{ id: 'A1', status: 'ok', evidencia: 'a.js:3' }]);
  assert.equal(rb.checklist[0].id, 'K1'); assert.equal(rb.checklist[0].estado, 'feito');
  assert.equal(rb.sugestoes[0].texto, 'teclado');
  const md = textoRubrica(rb, 's');
  assert.match(md, /Critérios da SPEC/); assert.match(md, /A1 · ok · a\.js:3/);
  assert.match(md, /Checklist/); assert.match(md, /K1 · feito/);
  assert.match(md, /Sugestões \(não bloqueiam\)/); assert.match(md, /teclado/);
});

test('prompt: rodada 1 separa gaps de sugestões; re-review traz a checklist e o delta e manda o resto para sugestões', () => {
  const base = { slug: 's', wt: '/w', spec: '/s', base: 'dev', tarefas: [{ n: 1, resumo: 'r' }], resultado: '/r.json' };
  const p1 = promptReviewer(base);
  assert.match(p1, /"sugestoes"/); assert.match(p1, /"esperado"/);
  assert.match(p1, /checklist numerada/);
  const p2 = promptReviewer({ ...base, rodada: 2, desde: 'abc123', checklist: [{ id: 'K1', dono: 'dev-1', arquivo: 'a.js', linha: 3, descricao: 'Título errado', esperado: 'Pedidos', estado: 'aberto' }] });
  assert.match(p2, /Rodada 2/);
  assert.match(p2, /git diff abc123\.\.HEAD/);
  assert.match(p2, /K1 \[dev-1\] a\.js:3 — Título errado — esperado: Pedidos/);
  assert.match(p2, /"checklist"/);
  assert.match(p2, /vai em `sugestoes`, não em `gaps`/);
  assert.doesNotMatch(p2, /Para CADA item do contrato/);
  const d = promptDev({ slug: 's', n: 1, tentativa: 2, wt: '/w', spec: '/s', tarefa: 't', resultado: '/r', gaps: [{ dono: 'dev-1', descricao: 'Título errado', evidencia: 'a.js:3', esperado: 'Pedidos', item: 'K1', origem: 'review' }] });
  assert.match(d, /\[K1\]/); assert.match(d, /esperado: Pedidos/);
});

test('team: revisao.max_rodadas padrão 3 e janela_serie_h 24', () => {
  assert.equal(TEAM_PADRAO.revisao.max_rodadas, 3);
  assert.equal(TEAM_PADRAO.revisao.janela_serie_h, 24);
});

// ---------------------------------------------------------------- ponta a ponta (agy falso)
import { lerJsonl } from '../plugin/hub/lib/util.mjs';
import { gravarRevisao } from '../plugin/hub/lib/rodadas.mjs';
import { transicionar, criarPipeline } from '../plugin/hub/lib/pipeline.mjs';
import { itensDoProjeto } from '../plugin/hub/lib/caixa.mjs';
import { mkdirSync } from 'node:fs';

const DEV2 = 'arquivo-dev-2.txt:1';
const stage = (t, n = 1) => { let r; for (let i = 0; i < n; i++) r = t.hub('stage', 'todo'); return r; };

test('R2: re-review recebe a checklist e o delta; gap novo fora do delta é rebaixado; rubrica traz a checklist', { timeout: 240000 }, () => {
  const t = projetoHub({ cenario: { rodadas_reviewer: [
    { veredito: 'reprovado', itens: [{ id: 'A1', status: 'falha', evidencia: DEV2 }], gaps: [{ dono: 'dev-2', descricao: 'Título errado', evidencia: DEV2, esperado: 'Pedidos', criterio: 'A1' }], sugestoes: [{ texto: 'ordenar colunas', evidencia: 'arquivo-dev-1.txt:1' }] },
    { veredito: 'reprovado', itens: [{ id: 'A1', status: 'ok', evidencia: DEV2 }], checklist: [{ id: 'K1', status: 'feito', evidencia: DEV2 }], gaps: [{ dono: 'dev-1', descricao: 'acessibilidade de teclado', evidencia: 'outro.js:40' }] },
  ] } });
  stage(t); // build
  const r1 = stage(t);
  assert.equal(t.p().estagio, 'build', JSON.stringify(r1));
  const rev1 = lerJson(join(t.repo, 'specs', 'todo', 'revisao.json'));
  assert.equal(rev1.rodada, 1);
  assert.deepEqual(rev1.checklist.map((k) => [k.id, k.dono, k.arquivo, k.linha, k.esperado, k.estado]), [['K1', 'dev-2', 'arquivo-dev-2.txt', 1, 'Pedidos', 'aberto']]);
  assert.equal(t.p().gaps_pendentes[0].item, 'K1');
  stage(t); // build 2: só o dev-2
  const prDev = readFileSync(t.run('build-2', 'dev-2', 'prompt.md'), 'utf8');
  // F4: a correção reabre a conversa do dev e chega como promptCorrecao (antes o promptDev trazia "[K1]").
  assert.match(prDev, /- K1 \(arquivo-dev-2\.txt:1\) — Título errado/); assert.match(prDev, /esperado: Pedidos/);
  const r2 = stage(t);
  assert.equal(r2.estado, 'aguardando_aprovacao', JSON.stringify(r2));
  const pr2 = readFileSync(t.run('review-2', 'reviewer', 'prompt.md'), 'utf8');
  assert.match(pr2, /Rodada 2/);
  assert.match(pr2, new RegExp(`git diff ${rev1.commit_revisado}\\.\\.HEAD`));
  assert.match(pr2, /K1 \[dev-2\] arquivo-dev-2\.txt:1 — Título errado — esperado: Pedidos/);
  const rev2 = lerJson(join(t.repo, 'specs', 'todo', 'revisao.json'));
  assert.equal(rev2.rodada, 2);
  assert.equal(rev2.checklist[0].estado, 'feito');
  assert.equal(rev2.rebaixados.length, 1);
  assert.ok(t.eventos().some((e) => e.tipo === 'gap_rebaixado' && e.texto === 'acessibilidade de teclado' && /fora do delta/.test(e.motivo)));
  const sug = lerJson(join(t.repo, 'specs', 'todo', 'sugestoes.json')).itens.map((s) => s.texto);
  assert.ok(sug.includes('acessibilidade de teclado'), JSON.stringify(sug));
  assert.ok(sug.includes('ordenar colunas'), 'as da rodada 1 ficam');
  const md = readFileSync(join(t.repo, 'specs', 'todo', 'rubrica-revisao.md'), 'utf8');
  assert.match(md, /A1 · ok · arquivo-dev-2\.txt:1/);
  assert.match(md, /K1 · feito · \[dev-2\] Título errado/);
  assert.match(md, /acessibilidade de teclado/);
  assert.deepEqual(rev2.rubrica.checklist.map((k) => [k.id, k.estado]), [['K1', 'feito']]);
});

test('R2: teto de rodadas bloqueia com a checklist, vai para a caixa e retomar libera mais uma rodada', { timeout: 240000 }, () => {
  const gap = { dono: 'dev-2', descricao: 'Título errado', evidencia: DEV2 };
  const t = projetoHub({ time: { revisao: { max_rodadas: 2 }, refazer_apos: 0, max_tentativas_build: 5 }, cenario: { rodadas_reviewer: [
    { veredito: 'reprovado', gaps: [gap] },
    { veredito: 'reprovado', checklist: [{ id: 'K1', status: 'nao_feito', evidencia: DEV2 }], gaps: [{ ...gap, item: 'K1' }] },
  ] } });
  stage(t, 3); // build, review (fail), build
  const r = stage(t); // review 2: teto
  assert.equal(r.estado, 'bloqueado', JSON.stringify(r));
  const p = t.p();
  assert.match(p.motivo, /teto de rodadas de revisão \(2\): 1 item\(ns\) aberto\(s\) na checklist \(K1\)/);
  assert.deepEqual(p.revisao_teto, { rodada: 2, max: 2, abertos: 1 });
  assert.equal(p.estagio, 'review');
  const caixa = itensDoProjeto(t.repo);
  const it = caixa.find((i) => i.tipo === 'revisao_teto');
  assert.ok(it, JSON.stringify(caixa));
  assert.equal(it.gravidade, 'alta');
  assert.match(it.detalhe, /K1 \[dev-2\] Título errado/);
  assert.equal(caixa.some((i) => i.tipo === 'bloqueada' && i.slug === 'todo'), false, 'um item só');
  const sem = t.hub('retomar', 'todo', '--motivo', 'orquestrador');
  assert.notEqual(sem.ok, true, JSON.stringify(sem));
  assert.equal(t.p().estado, 'bloqueado', 'sem o dono o teto fica');
  const rt = t.hub('retomar', 'todo', '--motivo', 'dono liberou', '--dono');
  assert.equal(rt.estagio, 'build');
  const p2 = t.p();
  assert.equal(p2.rodadas_extra, 1); assert.equal(p2.revisao_teto, undefined); assert.equal(p2.estado, 'rodando');
});

test('R2: gap do e2e e da aprovação entra na checklist da revisão (só depois da 1ª rodada)', () => {
  const repo = mkdtempSync(join(tmpdir(), 'agy-ck-'));
  mkdirSync(join(repo, '.agy-sdlc'), { recursive: true });
  const p = criarPipeline(repo, 's', 'feature', 'dev');
  p.estagio = 'e2e';
  transicionar(repo, p, TEAM_PADRAO, { resultado: 'fail', gaps: [{ dono: 'dev-1', descricao: 'A1 falhou' }] });
  assert.equal(existsSync(join(repo, 'specs', 's', 'revisao.json')), false, 'sem rodada, sem checklist');
  gravarRevisao(repo, 's', { slug: 's', rodada: 1, commit_revisado: 'x', checklist: [], rebaixados: [] });
  const q = criarPipeline(repo, 's', 'feature', 'dev');
  q.estagio = 'e2e';
  transicionar(repo, q, TEAM_PADRAO, { resultado: 'fail', gaps: [{ dono: 'dev-1', descricao: 'A1 falhou', passos: 'abrir' }] });
  q.estagio = 'aprovar';
  transicionar(repo, q, TEAM_PADRAO, { resultado: 'fail', gaps: [{ dono: 'dev-2', descricao: 'Botão some', evidencia: 'b.js:2' }] });
  const ck = lerJson(join(repo, 'specs', 's', 'revisao.json')).checklist;
  assert.deepEqual(ck.map((k) => [k.id, k.origem, k.dono]), [['K1', 'e2e', 'dev-1'], ['K2', 'aprovar', 'dev-2']]);
});

test('R2: re-review com delta em área protegida roda de novo só a lente de segurança, sobre o delta', { timeout: 300000 }, () => {
  const t = projetoHub({ time: { protegidos: ['arquivo-dev-2.txt'] }, cenario: { rodadas_reviewer: [
    { veredito: 'reprovado', gaps: [{ dono: 'dev-2', descricao: 'Título errado', evidencia: DEV2 }] },
    { veredito: 'aprovado', checklist: [{ id: 'K1', status: 'feito', evidencia: DEV2 }], gaps: [] },
  ] } });
  stage(t, 3);
  const r = stage(t);
  assert.equal(r.estado, 'aguardando_aprovacao', JSON.stringify(r));
  const f = t.fake();
  assert.equal(f['revisor:seguranca:agy'], 2, JSON.stringify(f));
  assert.equal(f['revisor:testes:agy'], 1);
  assert.equal(f['revisor:arquitetura:agy'], 1);
  const rev1 = lerJsonl(join(t.repo, '.agy-sdlc', 'eventos.jsonl'));
  assert.ok(rev1);
  const pl = readFileSync(t.run('review-2', 'reviewer-seguranca', 'prompt.md'), 'utf8');
  const c1 = t.p().historico.find((h) => h.estagio === 'review').commit_revisado;
  assert.match(pl, new RegExp(`git diff ${c1}\\.\\.\\.HEAD`));
});

test('R2: revisao.json e rubrica-revisao.md nunca entram em commit automático', async () => {
  const { commitar } = await import('../plugin/hub/lib/git.mjs');
  const repo = mkdtempSync(join(tmpdir(), 'agy-ckc-'));
  git(repo, 'init', '-q', '-b', 'main'); git(repo, 'commit', '-q', '--allow-empty', '-m', '0');
  mkdirSync(join(repo, 'specs', 's'), { recursive: true });
  for (const f of ['revisao.json', 'rubrica-revisao.md', 'SPEC.md']) writeFileSync(join(repo, 'specs', 's', f), 'x');
  const cm = commitar(repo, 'teste');
  assert.deepEqual(cm.arquivos.sort(), ['specs/s/SPEC.md']);
  assert.deepEqual(cm.barrados.sort(), ['specs/s/revisao.json', 'specs/s/rubrica-revisao.md']);
});


// ---------------------------------------------------------------- correções da revisão (M1, M2, B2, B3, B4)
import { gapGenerico, importaDoDelta } from '../plugin/hub/lib/rodadas.mjs';
const comK1 = () => { const e = novoEstado('s'); anexarGaps(e, [{ dono: 'dev-1', descricao: 'Título errado', evidencia: 'a.js:3' }], { origem: 'review', rodada: 1 }); e.rodada = 1; return e; };

test('M1: sem critério em falha, gap novo fora do delta rebaixa; com falha, liga ao critério pelo id citado ou pela evidência', () => {
  const e1 = comK1();
  const r1 = conferirRodada(e1, { veredito: 'reprovado', itens: [{ id: 'A1', status: 'ok' }], checklist: [{ id: 'K1', status: 'feito' }], gaps: [{ dono: 'dev-1', descricao: 'acessibilidade de teclado', evidencia: 'c.js:40' }] }, { delta: { 'a.js': [[3, 3]] }, rodada: 2 });
  assert.deepEqual(r1.gaps, []); assert.equal(r1.rebaixados.length, 1);
  const e2 = comK1();
  const r2 = conferirRodada(e2, { veredito: 'reprovado', itens: [{ id: 'A2', status: 'falha', evidencia: 'z.js:7' }, { id: 'A3', status: 'falha', evidencia: 'y.js:2' }], checklist: [{ id: 'K1', status: 'feito' }], gaps: [
    { dono: 'dev-1', descricao: 'o critério A2 não foi cumprido', evidencia: 'w.js:1' },
    { dono: 'dev-2', descricao: 'botão não aparece', evidencia: 'y.js:2' },
  ] }, { delta: {}, rodada: 2 });
  assert.deepEqual(r2.rebaixados, []);
  assert.deepEqual(r2.gaps.map((g) => g.criterio), ['A2', 'A3']);
});

test('M1: gap genérico de critério em falha traz os itens com evidência (estável entre rodadas)', () => {
  const g = gapGenerico({ itens: [{ id: 'A1', status: 'ok' }, { id: 'A2', status: 'falha', evidencia: 'z.js:7' }, { id: 'A3', status: 'falha' }], resumo: 'x' });
  assert.equal(g.dono, '*');
  assert.match(g.descricao, /A2 \(z\.js:7\)/); assert.match(g.descricao, /A3/); assert.doesNotMatch(g.descricao, /A1/);
  assert.equal(gapGenerico({ itens: [{ id: 'A2', status: 'falha', evidencia: 'z.js:7' }], resumo: 'outro texto' }).descricao, gapGenerico({ itens: [{ id: 'A2', status: 'falha', evidencia: 'z.js:7' }], resumo: 'x' }).descricao);
});

test('M2: evidência com crase, aspas, texto em volta e "linha N"', () => {
  assert.deepEqual(evidenciaDe('`src/a.js:10`'), { arquivo: 'src/a.js', linha: 10 });
  assert.deepEqual(evidenciaDe('"src/a.js:10"'), { arquivo: 'src/a.js', linha: 10 });
  assert.deepEqual(evidenciaDe('em src/app/page.tsx:42 (função render)'), { arquivo: 'src/app/page.tsx', linha: 42 });
  assert.deepEqual(evidenciaDe('src/a.js linha 7'), { arquivo: 'src/a.js', linha: 7 });
  assert.deepEqual(evidenciaDe("'b.ts', linha 3"), { arquivo: 'b.ts', linha: 3 });
  assert.deepEqual(evidenciaDe('ver `c.css`'), { arquivo: 'c.css', linha: null });
  assert.equal(noDelta({ 'src/a.js': [[10, 10]] }, '`src/a.js:11`'), true);
});

test('M2: gap num arquivo que importa um arquivo do delta não rebaixa', () => {
  const wt = mkdtempSync(join(tmpdir(), 'agy-imp-'));
  mkdirSync(join(wt, 'src'), { recursive: true });
  writeFileSync(join(wt, 'src', 'page.tsx'), "import { Tabela } from './tabela';\nexport default 1;\n");
  writeFileSync(join(wt, 'src', 'outro.js'), "const x = require('lodash');\n");
  const delta = { 'src/tabela.tsx': [[1, 5]] };
  assert.equal(importaDoDelta(wt, 'src/page.tsx', delta), true);
  assert.equal(importaDoDelta(wt, 'src/outro.js', delta), false);
  assert.equal(importaDoDelta(wt, 'nao/existe.js', delta), false);
  assert.equal(importaDoDelta(wt, '../fora.js', delta), false, 'fora da pasta não lê');
  const e = comK1();
  const r = conferirRodada(e, { veredito: 'reprovado', checklist: [{ id: 'K1', status: 'feito' }], gaps: [{ dono: 'dev-1', descricao: 'a página quebrou com a tabela nova', evidencia: 'src/page.tsx:1' }] }, { delta, rodada: 2, wt });
  assert.deepEqual(r.rebaixados, []); assert.equal(r.gaps.length, 1);
});

test('B2: hunk de várias linhas vira a faixa inteira (+10,3 → [10, 12])', () => {
  const repo = mkdtempSync(join(tmpdir(), 'agy-hunk-'));
  git(repo, 'init', '-q', '-b', 'main');
  const linhas = Array.from({ length: 20 }, (_, i) => `l${i + 1}`);
  writeFileSync(join(repo, 'a.js'), linhas.join('\n') + '\n');
  git(repo, 'add', '.'); git(repo, 'commit', '-q', '-m', '1');
  const de = git(repo, 'rev-parse', 'HEAD');
  for (const i of [9, 10, 11]) linhas[i] = `novo${i}`;
  writeFileSync(join(repo, 'a.js'), linhas.join('\n') + '\n');
  git(repo, 'commit', '-q', '-am', '2');
  assert.deepEqual(deltaDe(repo, de)['a.js'], [[10, 12]]);
  assert.equal(noDelta(deltaDe(repo, de), 'a.js:16', 3), false);
  assert.equal(noDelta(deltaDe(repo, de), 'a.js:15', 3), true);
});

test('B3: rodada > 1 sem delta (revisão completa) confere a checklist e não rebaixa nada', () => {
  const e = comK1();
  const r = conferirRodada(e, { veredito: 'reprovado', checklist: [{ id: 'K1', status: 'feito' }], gaps: [{ dono: 'dev-2', descricao: 'novo', evidencia: 'q.js:1' }] }, { delta: null, rodada: 2, completa: true });
  assert.equal(e.checklist[0].estado, 'feito');
  assert.deepEqual(r.rebaixados, []); assert.deepEqual(r.gaps.map((g) => g.item), ['K2']);
});

test('B4: status done|ok|feito e not_done|nao_feito|não feito; desconhecido não conta como conferido', () => {
  for (const [st, esperado] of [['done', 'feito'], ['OK', 'feito'], ['Feito', 'feito'], ['not_done', 'nao_feito'], ['nao_feito', 'nao_feito'], ['não feito', 'nao_feito'], ['not done', 'nao_feito'], ['talvez', 'aberto']]) {
    const e = comK1();
    conferirRodada(e, { veredito: 'reprovado', checklist: [{ id: 'k1', status: st }], gaps: [] }, { delta: {}, rodada: 2 });
    assert.equal(e.checklist[0].estado, esperado, st);
  }
});

test('M3: gap de lente sem item na re-review entra na checklist e volta ao dev com o id', { timeout: 300000 }, () => {
  const t = projetoHub({ time: { protegidos: ['arquivo-dev-2.txt'] }, cenario: {
    rodadas_reviewer: [
      { veredito: 'reprovado', gaps: [{ dono: 'dev-2', descricao: 'Título errado', evidencia: DEV2 }] },
      { veredito: 'aprovado', checklist: [{ id: 'K1', status: 'feito', evidencia: DEV2 }], gaps: [] },
    ],
    rodadas_lente: { seguranca: [{ veredito: 'aprovado', gaps: [] }, { veredito: 'reprovado', gaps: [{ dono: 'dev-2', descricao: 'segredo no log', evidencia: DEV2 }] }] },
  } });
  stage(t, 3);
  const r = stage(t);
  assert.equal(t.p().estagio, 'build', JSON.stringify(r));
  const ck = lerJson(join(t.repo, 'specs', 'todo', 'revisao.json')).checklist;
  assert.deepEqual(ck.map((k) => [k.id, k.estado, k.descricao]), [['K1', 'feito', 'Título errado'], ['K2', 'aberto', 'segredo no log']]);
  assert.deepEqual(t.p().gaps_pendentes.map((g) => g.item), ['K2']);
});

test('M1: re-review que reprova critério sem gap detalhado vira item da checklist com o critério e a evidência', { timeout: 240000 }, () => {
  const t = projetoHub({ cenario: { rodadas_reviewer: [
    { veredito: 'reprovado', gaps: [{ dono: 'dev-2', descricao: 'Título errado', evidencia: DEV2 }] },
    { veredito: 'reprovado', itens: [{ id: 'A2', status: 'falha', evidencia: DEV2 }], checklist: [{ id: 'K1', status: 'done' }], gaps: [] },
  ] } });
  stage(t, 3);
  stage(t);
  const ck = lerJson(join(t.repo, 'specs', 'todo', 'revisao.json')).checklist;
  assert.equal(ck[0].estado, 'feito');
  assert.equal(ck[1].id, 'K2');
  assert.match(ck[1].descricao, /A2 \(arquivo-dev-2\.txt:1\)/);
  assert.deepEqual(t.p().gaps_pendentes.map((g) => g.item), ['K2']);
});

test('B7: evidência sem extensão (Makefile:10, README:3) é reconhecida', () => {
  assert.deepEqual(evidenciaDe('Makefile:10'), { arquivo: 'Makefile', linha: 10 });
  assert.deepEqual(evidenciaDe('`README:3`'), { arquivo: 'README', linha: 3 });
  assert.deepEqual(evidenciaDe('docker/Dockerfile:7'), { arquivo: 'docker/Dockerfile', linha: 7 });
  assert.deepEqual(evidenciaDe('src/a.js:4'), { arquivo: 'src/a.js', linha: 4 }, 'com extensão continua primeiro');
  assert.equal(noDelta({ Makefile: [[10, 10]] }, 'Makefile:11'), true);
});

test('N11: gap novo igual a um K já feito reabre o K (não some)', () => {
  const e = comK1();
  e.checklist[0].estado = 'feito'; e.checklist[0].rodada_fechada = 1;
  const r = conferirRodada(e, { veredito: 'reprovado', gaps: [{ dono: 'dev-1', descricao: 'Título errado', evidencia: 'a.js:3' }] }, { delta: { 'a.js': [[3, 3]] }, rodada: 2 });
  assert.equal(e.checklist[0].estado, 'nao_feito');
  assert.equal(e.checklist[0].rodada_fechada, null);
  assert.deepEqual(r.gaps.map((g) => g.item), ['K1']);
  assert.equal(e.checklist.length, 1);
});

test('N19: rodada > 1 sem delta legível confere a checklist e não rebaixa (revisão completa)', { timeout: 240000 }, () => {
  const t = projetoHub({ cenario: { rodadas_reviewer: [
    { veredito: 'reprovado', gaps: [{ dono: 'dev-2', descricao: 'Título errado', evidencia: DEV2 }] },
    { veredito: 'reprovado', checklist: [{ id: 'K1', status: 'feito', evidencia: DEV2 }], gaps: [{ dono: 'dev-1', descricao: 'menu quebrado', evidencia: 'menu.js:40' }] },
  ] } });
  stage(t, 2);
  const arq = join(t.repo, 'specs', 'todo', 'revisao.json');
  writeFileSync(arq, JSON.stringify({ ...lerJson(arq), commit_revisado: 'f'.repeat(40) })); // commit que não existe: sem delta
  stage(t, 2);
  const pr2 = readFileSync(t.run('review-2', 'reviewer', 'prompt.md'), 'utf8');
  assert.doesNotMatch(pr2, /Rodada 2/, 'revisão completa');
  const rev = lerJson(arq);
  assert.equal(rev.checklist[0].estado, 'feito');
  assert.deepEqual(rev.rebaixados, []);
  assert.deepEqual(t.p().gaps_pendentes.map((g) => [g.item, g.descricao]), [['K2', 'menu quebrado']]);
});
