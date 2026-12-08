// F5b: a demanda grande anda fase por fase (C4) e o plano abre no Estúdio só para leitura (C5).
import './home-temp.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { donosDaFase, faseAtual, fecharFase, planoDaDemanda, podeAvancarFase, ultimaFase } from '../plugin/hub/lib/fases.mjs';
import { hashDoPlano, lerPlano } from '../plugin/hub/lib/plano.mjs';
import { ADW, lerPipeline, transicionar, TEAM_PADRAO } from '../plugin/hub/lib/pipeline.mjs';
import { projetoHub } from './projeto-hub.mjs';

// Plano de duas fases: a 1 é do dev-1 (arquivo-dev-1.txt), a 2 é do dev-2 (arquivo-dev-2.txt).
const EV = '<span class="evid" data-run=""></span>';
const item = (id, tipo, extra, status = '[]', texto = id) => `<li data-id="${id}" data-tipo="${tipo}"${extra}><code class="status">${status}</code> ${texto} ${EV}</li>`;
const planoHtml = ({ f1 = '[]', f2 = '[]', slug = 'todo' } = {}) => `<!doctype html>
<html lang="pt-BR"><body data-slug="${slug}" data-intent="intent/${slug}.md">
<h1>Todo em duas fases</h1>
<section id="objetivo">Lista.</section><section id="contrato">C</section><section id="comportamento">B</section><section id="nao-fazer">N</section>
<div class="phase" data-fase="1" data-status="approved"><ul>
${item('T1', 'tarefa', ' data-dono="dev-1" data-arquivos="arquivo-dev-1.txt"', f1, 'Primeiro')}
${item('A1', 'aceite', '', f1, 'Primeiro funciona')}
${item('V1', 'validacao', ' data-por="verify"', f1, 'verify passa')}
</ul></div>
<div class="phase" data-fase="2" data-status="approved"><ul>
${item('T2', 'tarefa', ' data-dono="dev-2" data-arquivos="arquivo-dev-2.txt"', f2, 'Segundo')}
${item('A2', 'aceite', '', f2, 'Segundo funciona')}
</ul></div>
</body></html>
`;
const comEvidencia = (html) => html.replaceAll('[x]</code>', '[x]</code>').replace(/(<code class="status">\[x\]<\/code>[^<]*<span class="evid" data-run="">)(<\/span>)/g, '$1abc · evidência$2');
const VERIFY = { verify: { cmd: 'node -e "process.exit(0)"', timeout_s: 60 } };

function pastaComPlano(html) {
  const repo = mkdtempSync(join(tmpdir(), 'agy-fases-'));
  mkdirSync(join(repo, 'docs', 'planos', 'todo'), { recursive: true });
  mkdirSync(join(repo, '.agy-sdlc'), { recursive: true });
  writeFileSync(join(repo, '.agy-sdlc', 'team.json'), '{}');
  writeFileSync(join(repo, 'docs', 'planos', 'todo', 'plano.html'), html);
  return repo;
}
const novoP = (extra = {}) => ({ slug: 'todo', adw: 'feature', estado: 'rodando', estagio: 'build', tentativa_build: 1, tentativas_ambiente: 0, estagios: ADW.feature, historico: [], branch: 'feat/todo', base: 'main', fase: 1, fases_fechadas: [], ...extra });

test('faseAtual: null sem plano e com plano de uma fase; senão a fase do pipeline (padrão a primeira)', () => {
  const duas = lerPlano(planoHtml());
  assert.equal(faseAtual({}, null), null);
  assert.equal(faseAtual({ fase: 1 }, lerPlano(planoHtml().replace(/<div class="phase" data-fase="2"[\s\S]*?<\/div>/, ''))), null);
  assert.equal(faseAtual({}, duas), 1);
  assert.equal(faseAtual({ fase: 2 }, duas), 2);
  assert.equal(faseAtual({ fase: 9 }, duas), 1, 'fase que não existe volta à primeira');
  assert.deepEqual([...donosDaFase(duas, 1)], ['dev-1']);
  assert.deepEqual([...donosDaFase(duas, 2)], ['dev-2']);
  assert.equal(ultimaFase(duas, 1), false); assert.equal(ultimaFase(duas, 2), true); assert.equal(ultimaFase(null, null), true);
});

test('podeAvancarFase: só com todas as caixas da fase [x] e com evidência', () => {
  assert.equal(podeAvancarFase(lerPlano(planoHtml()), 1), false);
  assert.equal(podeAvancarFase(lerPlano(comEvidencia(planoHtml({ f1: '[x]' }))), 1), true);
  assert.equal(podeAvancarFase(lerPlano(planoHtml({ f1: '[x]' })), 1), false, '[x] sem evidência não vale');
  assert.equal(podeAvancarFase(lerPlano(comEvidencia(planoHtml({ f1: '[x]' }))), 2), false, 'a fase 2 segue aberta');
  const quase = comEvidencia(planoHtml({ f1: '[x]' })).replace(/(data-id="V1"[^>]*><code class="status">)\[x\]/, '$1[f]');
  assert.equal(podeAvancarFase(lerPlano(quase), 1), false, 'uma caixa em [f] segura a fase');
  assert.equal(podeAvancarFase(lerPlano(planoHtml()), 7), false, 'fase inexistente');
});

test('fecharFase: registra a fase fechada e abre a próxima no build, do zero', () => {
  const p = novoP({ estagio: 'aprovar', estado: 'aguardando_aprovacao', tentativa_build: 3, tentativa_extra: 1, gaps_pendentes: [{ dono: 'dev-1' }], ultimos_gaps: 'x', revisao_ao_dev: true, refeito_em: 2, motivo: 'm' });
  fecharFase(p, 1);
  assert.equal(p.fase, 2); assert.deepEqual(p.fases_fechadas, [1]);
  assert.equal(p.estagio, 'build'); assert.equal(p.estado, 'rodando'); assert.equal(p.tentativa_build, 1);
  assert.deepEqual(p.gaps_pendentes, []); assert.equal(p.ultimos_gaps, null);
  for (const k of ['tentativa_extra', 'revisao_ao_dev', 'refeito_em', 'motivo']) assert.equal(p[k], undefined, k);
  fecharFase(p, 1); assert.deepEqual(p.fases_fechadas, [1], 'sem duplicar');
});

const aprovar = (repo, p) => transicionar(repo, p, { ...TEAM_PADRAO }, { resultado: 'pass', motivo: 'aprovado', inicio: new Date().toISOString() });
const fim = (repo) => lerPipeline(repo, 'todo');

test('A8: com a fase 1 aberta a fase 2 não começa; com a 1 toda [x] e aprovada, fase 2 e estagio build', () => {
  const aberta = pastaComPlano(planoHtml());
  const pa = aprovar(aberta, novoP({ estagio: 'aprovar', estado: 'aguardando_aprovacao' }));
  assert.equal(pa.fase, 1); assert.deepEqual(pa.fases_fechadas, []);
  assert.equal(pa.estado, 'bloqueado'); assert.match(pa.motivo, /fase 1 não fecha: caixas abertas/);
  assert.notEqual(pa.estagio, 'build');

  const fechada = pastaComPlano(comEvidencia(planoHtml({ f1: '[x]' })));
  const pf = aprovar(fechada, novoP({ estagio: 'aprovar', estado: 'aguardando_aprovacao', tentativa_build: 2 }));
  assert.equal(pf.fase, 2); assert.deepEqual(pf.fases_fechadas, [1]);
  assert.equal(pf.estagio, 'build'); assert.equal(pf.estado, 'rodando'); assert.equal(pf.tentativa_build, 1);
  assert.equal(fim(fechada).fase, 2, 'gravado no pipeline.json');
});

test('A9: o document roda só na última fase', () => {
  const repo = pastaComPlano(comEvidencia(planoHtml({ f1: '[x]' })));
  const meio = transicionar(repo, novoP({ estagio: 'e2e' }), { ...TEAM_PADRAO }, { resultado: 'pass', inicio: new Date().toISOString() });
  assert.equal(meio.estagio, 'aprovar', 'fase 1 de 2: pula o document');
  assert.equal(meio.estado, 'aguardando_aprovacao');
  const ultima = transicionar(repo, novoP({ estagio: 'e2e', fase: 2, fases_fechadas: [1] }), { ...TEAM_PADRAO }, { resultado: 'pass', inicio: new Date().toISOString() });
  assert.equal(ultima.estagio, 'document', 'última fase: document normal');
  const depois = aprovar(repo, novoP({ estagio: 'aprovar', estado: 'aguardando_aprovacao', fase: 2, fases_fechadas: [1] }));
  assert.equal(depois.estado, 'concluido', 'aprovar a última fase conclui');
  assert.equal(depois.fase, 2);
});

test('sem plano ou com plano de uma fase: o pipeline anda como sempre (document incluído, sem campo de fase)', () => {
  const sem = mkdtempSync(join(tmpdir(), 'agy-fases-'));
  mkdirSync(join(sem, '.agy-sdlc'), { recursive: true });
  const p0 = { ...novoP({ estagio: 'e2e' }) }; delete p0.fase; delete p0.fases_fechadas;
  const r = transicionar(sem, p0, { ...TEAM_PADRAO }, { resultado: 'pass', inicio: new Date().toISOString() });
  assert.equal(r.estagio, 'document'); assert.equal(r.fase, undefined);
  const uma = pastaComPlano(planoHtml().replace(/<div class="phase" data-fase="2"[\s\S]*?<\/div>/, ''));
  assert.equal(planoDaDemanda(uma, 'todo').fases.length, 1);
  const p1 = { ...novoP({ estagio: 'aprovar', estado: 'aguardando_aprovacao' }) }; delete p1.fase; delete p1.fases_fechadas;
  assert.equal(aprovar(uma, p1).estado, 'concluido');
});

// ------------------------------------------------------------------ as fases ponta a ponta, com o agy falso

test('as fases ponta a ponta: o build da fase 1 roda só o dev-1, o approve abre a fase 2 e o build seguinte roda só o dev-2', { timeout: 400000 }, () => {
  const t = projetoHub({ cenario: { rodadas_reviewer: [
    { veredito: 'aprovado', itens: [{ id: 'A1', status: 'ok', evidencia: 'arquivo-dev-1.txt:1' }], gaps: [] },
    { veredito: 'aprovado', itens: [{ id: 'A2', status: 'ok', evidencia: 'arquivo-dev-2.txt:1' }], gaps: [] },
  ] }, time: VERIFY, iniciar: false });
  const html = planoHtml();
  mkdirSync(join(t.repo, 'docs', 'planos', 'todo'), { recursive: true });
  writeFileSync(join(t.repo, 'docs', 'planos', 'todo', 'plano.html'), html);
  writeFileSync(join(t.repo, 'specs', 'todo', 'SPEC.md'), `<!-- gerado de docs/planos/todo/plano.html em ${hashDoPlano(html)}; não edite -->\n# SPEC\n`);
  const init = t.hub('init', 'todo', '--adw', 'hotfix');
  assert.equal(init.ok, true, JSON.stringify(init));
  assert.equal(t.p().fase, 1); assert.deepEqual(t.p().fases_fechadas, []);
  const plano = () => lerPlano(readFileSync(join(t.repo, 'docs', 'planos', 'todo', 'plano.html'), 'utf8'));
  const status = (id) => plano().fases.flatMap((f) => f.itens).find((i) => i.id === id).status;

  assert.equal(t.hub('stage', 'todo').resultado, 'pass');
  assert.equal(t.fake()['dev-1'], 1); assert.equal(t.fake()['dev-2'], undefined, 'o dev-2 é da fase 2');
  assert.match(readFileSync(t.run('build-1', 'dev-1', 'prompt.md'), 'utf8'), /## Fase 1 do plano[\s\S]*- T1 — Primeiro/);
  assert.equal(t.hub('stage', 'todo').resultado, 'pass');
  assert.deepEqual(['T1', 'A1', 'V1', 'T2', 'A2'].map(status), ['[x]', '[x]', '[x]', '[]', '[]']);
  const rev = readFileSync(t.run('review-1', 'reviewer', 'prompt.md'), 'utf8');
  assert.match(rev, /^- A1 — Primeiro funciona$/m); assert.doesNotMatch(rev, /^- A2 /m, 'a fase 2 não é conferida agora');
  assert.equal(t.p().estagio, 'aprovar');

  const ap = t.hub('approve', 'todo');
  assert.equal(ap.ok, true, JSON.stringify(ap));
  assert.equal(ap.estado, 'rodando');
  assert.equal(t.p().fase, 2); assert.equal(t.p().estagio, 'build'); assert.deepEqual(t.p().fases_fechadas, [1]);
  assert.ok(t.eventos().some((e) => e.tipo === 'fase' && e.fechada === 1 && e.fase === 2));

  assert.equal(t.hub('stage', 'todo').resultado, 'pass');
  assert.equal(t.fake()['dev-2'], 1, 'agora o dev-2 roda'); assert.equal(t.fake()['dev-1'], 1, 'e o dev-1 não roda de novo');
  assert.equal(t.hub('stage', 'todo').resultado, 'pass');
  assert.deepEqual(['T2', 'A2'].map(status), ['[x]', '[x]']);
  const rev2 = readFileSync(t.run('review-1b', 'reviewer', 'prompt.md'), 'utf8');
  assert.match(rev2, /^- A2 — Segundo funciona$/m); assert.doesNotMatch(rev2, /^- A1 /m);
  assert.equal(t.hub('approve', 'todo').estado, 'concluido', 'a última fase conclui a demanda');
});

// ------------------------------------------------------------------ rota do plano no Estúdio (C5)

test('A10: GET /api/plano/<slug> serve o plano com a CSP; slug inválido 400, sem plano 404, sem token e sem origem 403', { timeout: 120000 }, async () => {
  const repo = pastaComPlano(planoHtml());
  writeFileSync(join(repo, 'segredo.txt'), 'NAO-SERVIR');
  mkdirSync(join(repo, 'docs', 'planos', 'outro'), { recursive: true });
  const { iniciarEstudio } = await import('../plugin/estudio/server.mjs');
  const e = await iniciarEstudio(repo, 0, { aoEncerrar: () => {} });
  try {
    const base = `http://127.0.0.1:${e.porta}`;
    const cab = { 'x-estudio-token': e.token, origin: base };
    const ok = await fetch(`${base}/api/plano/todo`, { headers: cab });
    assert.equal(ok.status, 200);
    assert.equal(ok.headers.get('content-security-policy'), "default-src 'none'; style-src 'unsafe-inline'; form-action 'none'; base-uri 'none'; frame-ancestors 'none'; sandbox");
    assert.equal(ok.headers.get('referrer-policy'), 'no-referrer');
    assert.match(ok.headers.get('content-type'), /^text\/html/);
    assert.equal(ok.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(await ok.text(), planoHtml());
    assert.equal((await fetch(`${base}/api/plano/todo`, { headers: { 'x-estudio-token': e.token, 'sec-fetch-site': 'same-origin' } })).status, 200, 'fetch da página: token no header e Sec-Fetch-Site');
    assert.equal((await fetch(`${base}/api/plano/todo?t=${e.token}`, { headers: { 'sec-fetch-site': 'same-origin' } })).status, 403, 'G2: só token na URL não abre o plano');
    assert.equal((await fetch(`${base}/api/plano/todo?t=${e.token}`, { headers: cab })).status, 403, 'G2: nem com o token também na URL');
    // Slug: nada de .., barra, contrabarra, maiúscula ou ponto.
    for (const ruim of ['..', '..%2Fsegredo.txt', '..%2F..%2Fsegredo.txt', '%2e%2e%2fsegredo.txt', 'a%5Cb', 'TODO', 'to.do', '-x', '%00', 'a'.repeat(60)]) {
      const r = await fetch(`${base}/api/plano/${ruim}`, { headers: cab });
      assert.notEqual(r.status, 200, ruim);
      assert.doesNotMatch(await r.text(), /NAO-SERVIR/, ruim);
    }
    assert.equal((await fetch(`${base}/api/plano/..%2Fsegredo.txt`, { headers: cab })).status, 400);
    assert.equal((await fetch(`${base}/api/plano/outro`, { headers: cab })).status, 404, 'pasta sem plano.html');
    assert.equal((await fetch(`${base}/api/plano/inexistente`, { headers: cab })).status, 404);
    assert.equal((await fetch(`${base}/api/plano/todo`)).status, 403, 'sem token');
    assert.equal((await fetch(`${base}/api/plano/todo`, { headers: { origin: base } })).status, 403, 'origem sem token');
    assert.equal((await fetch(`${base}/api/plano/todo`, { headers: { 'x-estudio-token': 'errado', origin: base } })).status, 403, 'token errado');
    assert.equal((await fetch(`${base}/api/plano/todo`, { headers: { 'x-estudio-token': e.token } })).status, 403, 'curl com o token lido do disco: sem origem da página');
    assert.equal((await fetch(`${base}/api/plano/todo`, { headers: { 'x-estudio-token': e.token, origin: 'http://evil.example' } })).status, 403, 'origem de fora');
    assert.equal((await fetch(`${base}/api/plano/todo`, { method: 'POST', headers: cab, body: '{}' })).status, 405);
  } finally { e.fechar(); }
});

test('Estúdio: o modelo da demanda traz temPlano e a fase; a página tem o botão Plano nos três idiomas', async () => {
  const { grafoDemanda } = await import('../plugin/estudio/modelo.mjs');
  const repo = pastaComPlano(planoHtml());
  mkdirSync(join(repo, 'specs', 'todo'), { recursive: true });
  writeFileSync(join(repo, 'specs', 'todo', 'pipeline.json'), JSON.stringify(novoP({ fase: 2, fases_fechadas: [1] })));
  const g = grafoDemanda(repo, 'todo');
  assert.equal(g.temPlano, true); assert.equal(g.fase, 2); assert.deepEqual(g.fasesFechadas, [1]);
  const semPlano = mkdtempSync(join(tmpdir(), 'agy-fases-'));
  mkdirSync(join(semPlano, 'specs', 'todo'), { recursive: true });
  const p0 = novoP(); delete p0.fase; delete p0.fases_fechadas;
  writeFileSync(join(semPlano, 'specs', 'todo', 'pipeline.json'), JSON.stringify(p0));
  const g0 = grafoDemanda(semPlano, 'todo');
  assert.equal(g0.temPlano, false); assert.equal(g0.fase, undefined);
  const publico = join(import.meta.dirname, '..', 'plugin', 'estudio', 'public');
  assert.match(readFileSync(join(publico, 'index.html'), 'utf8'), /id="plano-demanda"[^>]*hidden/);
  const i18n = readFileSync(join(publico, 'i18n.js'), 'utf8');
  assert.equal((i18n.match(/'plano\.botao'/g) || []).length, 3);
  assert.equal((i18n.match(/'plano\.fase'/g) || []).length, 3);
  const js = readFileSync(join(publico, 'estudio.js'), 'utf8');
  assert.match(js, /fetch\(`api\/plano\/\$\{encodeURIComponent\(slug\)\}`/);
  assert.match(js, /abrirPlano\(g\.slug\)/);
  assert.match(js, /setAttribute\('sandbox', ''\)/);
});
