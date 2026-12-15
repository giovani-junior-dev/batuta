// F5b: o hub marca as caixas do plano.html com evidência (marcar, C1), pelas regras de C2, e o reviewer responde um item
// por A do plano (C3). Nenhum agente marca a própria tarefa.
import './home-temp.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { decidir } from '../plugin/hub/lib/policy.mjs';
import { devolverReprovados, hashDoPlano, lerPlano, marcar, marcasDoE2e, marcasDoReview } from '../plugin/hub/lib/plano.mjs';
import { promptReviewer } from '../plugin/hub/lib/prompts.mjs';
import { chamarFerramenta } from '../plugin/hub/lib/canal.mjs';
import { entregaDoRun, gravarIdsPlano, idsPlanoDoRun, validarObjeto, validarResultado } from '../plugin/hub/lib/resultado.mjs';
import { lerJsonl } from '../plugin/hub/lib/util.mjs';
import { projetoHub } from './projeto-hub.mjs';

// O plano do planf3 traz um span.evid em cada item; a fixture da F5a só nos que já tinham evidência: completa aqui.
const faseado = readFileSync(join(import.meta.dirname, 'planos', 'faseado.html'), 'utf8').replace(/(<li\b[^>]*>[^]*?)(<\/li>)/g, (m, ini, fim) => (/class="evid"/.test(ini) ? m : `${ini} <span class="evid" data-run=""></span>${fim}`));
const LINHA_T11 = '<code class="status">[]</code> Validar os dados <span class="evid" data-run="run-2">src/validar.mjs:8 · run-2</span>';

function repoComPlano(slug = 'faseado', html = faseado, { integracao = false } = {}) {
  const repo = mkdtempSync(join(tmpdir(), 'agy-marcas-'));
  mkdirSync(join(repo, 'docs', 'planos', slug), { recursive: true });
  mkdirSync(join(repo, '.agy-sdlc'), { recursive: true });
  writeFileSync(join(repo, '.agy-sdlc', 'team.json'), '{}');
  writeFileSync(join(repo, 'docs', 'planos', slug, 'plano.html'), html);
  if (integracao) {
    mkdirSync(join(repo, '.agy-sdlc', 'wt', slug, 'integracao', 'docs', 'planos', slug), { recursive: true });
    writeFileSync(join(repo, '.agy-sdlc', 'wt', slug, 'integracao', 'docs', 'planos', slug, 'plano.html'), html);
  }
  return repo;
}
const lerHtml = (repo, slug = 'faseado') => readFileSync(join(repo, 'docs', 'planos', slug, 'plano.html'), 'utf8');

test('marcar (A2): troca só a caixa e a evidência; o resto do HTML fica idêntico byte a byte', () => {
  const repo = repoComPlano();
  const r = marcar(repo, 'faseado', 'T1.1', { status: '[x]', evidencia: 'abc1234 · src/validar.mjs · verify ok', run: 'build-1', por: 'hub' });
  assert.deepEqual(r, { ok: true, mudou: true });
  const esperado = faseado.replace(LINHA_T11, '<code class="status">[x]</code> Validar os dados <span class="evid" data-run="run-2">abc1234 · src/validar.mjs · verify ok</span>');
  assert.notEqual(esperado, faseado);
  assert.equal(lerHtml(repo), esperado);
  assert.equal(hashDoPlano(lerHtml(repo)), hashDoPlano(faseado), 'o hash do plano ignora caixa e evidência');
  const item = lerPlano(lerHtml(repo)).fases[0].itens[0];
  assert.equal(item.status, '[x]');
  assert.equal(item.evid[0].texto, 'abc1234 · src/validar.mjs · verify ok');
});

test('marcar (C1): id em minúsculas, evento marca em eventos.jsonl, sem evento quando nada muda, sem arquivo temporário', () => {
  const repo = repoComPlano();
  assert.equal(marcar(repo, 'faseado', 'a1', { status: '[f]', evidencia: 'não confere', run: 'review-1', por: 'reviewer' }).ok, true);
  assert.equal(lerPlano(lerHtml(repo)).fases[0].itens[1].status, '[f]');
  const ev = lerJsonl(join(repo, '.agy-sdlc', 'eventos.jsonl')).filter((e) => e.tipo === 'marca');
  assert.equal(ev.length, 1);
  assert.deepEqual({ slug: ev[0].slug, id: ev[0].id, status: ev[0].status, por: ev[0].por, run: ev[0].run }, { slug: 'faseado', id: 'A1', status: '[f]', por: 'reviewer', run: 'review-1' });
  const igual = marcar(repo, 'faseado', 'A1', { status: '[f]', evidencia: 'não confere', run: 'review-1', por: 'reviewer' });
  assert.deepEqual(igual, { ok: true, mudou: false });
  assert.equal(lerJsonl(join(repo, '.agy-sdlc', 'eventos.jsonl')).filter((e) => e.tipo === 'marca').length, 1);
  assert.deepEqual(readdirSync(join(repo, 'docs', 'planos', 'faseado')), ['plano.html']);
  assert.match(marcar(repo, 'faseado', 'X9', { status: '[x]', por: 'hub' }).erro, /não existe/);
  assert.match(marcar(repo, 'faseado', 'A1', { status: 'pronto', por: 'hub' }).erro, /inválido/);
  assert.match(marcar(repo, 'faseado', 'A1', { status: '[x]' }).erro, /por/);
});

test('marcar (A3): quem é o dono do item não o marca; nada é gravado nem registrado', () => {
  const repo = repoComPlano();
  const r = marcar(repo, 'faseado', 'T1.1', { status: '[x]', evidencia: 'eu terminei', por: 'dev-1' });
  assert.equal(r.ok, false);
  assert.match(r.erro, /dev-1 é o dono do item T1\.1/);
  assert.equal(lerHtml(repo), faseado);
  assert.deepEqual(lerJsonl(join(repo, '.agy-sdlc', 'eventos.jsonl')), []);
  assert.equal(marcar(repo, 'faseado', 'T1.1', { status: '[x]', evidencia: 'ok', por: 'hub' }).ok, true, 'o hub marca');
  assert.equal(marcar(repo, 'faseado', 'T2.1', { status: '[f]', evidencia: 'x', por: 'dev-2' }).ok, false);
});

test('marcar: a evidência de agente entra como texto escapado, mascarada e numa linha só', () => {
  const repo = repoComPlano();
  marcar(repo, 'faseado', 'A1', { status: '[x]', evidencia: 'a.js:1</span><script>alert(1)</script>\n sk-abcdef1234567890abcdef', por: 'reviewer' });
  const html = lerHtml(repo);
  assert.doesNotMatch(html, /<script/);
  assert.doesNotMatch(html, /sk-abcdef1234567890abcdef/);
  const item = lerPlano(html).fases[0].itens[1];
  assert.match(item.evid[0].texto, /a\.js:1<\/span><script>alert\(1\)<\/script>/, 'o texto lido de volta é o que o agente escreveu, sem virar tag');
  assert.equal(lerPlano(html).erros.length, 0);
});

test('marcar (C1): grava no repo e, se existir, na integração, com o mesmo conteúdo', () => {
  const repo = repoComPlano('faseado', faseado, { integracao: true });
  marcar(repo, 'faseado', 'V1', { status: '[x]', evidencia: 'npm test · exit 0 · log', por: 'hub' });
  const integ = readFileSync(join(repo, '.agy-sdlc', 'wt', 'faseado', 'integracao', 'docs', 'planos', 'faseado', 'plano.html'), 'utf8');
  assert.equal(integ, lerHtml(repo));
  assert.match(integ, /npm test · exit 0 · log/);
});

// ------------------------------------------------------------------ regras de marca (C2), sem agente

const ITENS = (...ids) => ids.map((id) => ({ id, status: 'ok', evidencia: `src/x.mjs:${id.length + 3}` }));
const plano1 = (repo) => lerPlano(lerHtml(repo)).fases[0] && lerPlano(lerHtml(repo));
const statusDe = (repo, id) => lerPlano(lerHtml(repo)).fases.flatMap((f) => f.itens).find((i) => i.id === id);

test('marcasDoReview: item ok com arquivo:linha marca o A; sem linha, falha e A de tela ficam como estão ou vão a [f]', () => {
  const html = faseado.replace('data-id="A1" data-tipo="aceite"', 'data-id="A1" data-tipo="aceite"').replace('data-id="A2" data-tipo="aceite"', 'data-id="A2" data-tipo="aceite" data-por="e2e"');
  const repo = repoComPlano('faseado', html);
  const p = { slug: 'faseado' };
  const plano = lerPlano(html);
  marcasDoReview(repo, p, { plano, fase: null, resultado: 'fail', run: 'review-1', itens: [{ id: 'A1', status: 'ok', evidencia: 'src/validar.mjs:8' }, { id: 'A2', status: 'ok', evidencia: 'src/importar.mjs:3' }] });
  assert.equal(statusDe(repo, 'A1').status, '[x]');
  assert.equal(statusDe(repo, 'A1').evid[0].texto, 'src/validar.mjs:8 · review-1');
  assert.equal(statusDe(repo, 'A2').status, '[]', 'A de tela é do e2e, não do reviewer');
  marcasDoReview(repo, p, { plano, fase: null, resultado: 'fail', run: 'review-2', itens: [{ id: 'A1', status: 'falha', evidencia: 'src/validar.mjs:9' }] });
  assert.equal(statusDe(repo, 'A1').status, '[f]');
  const semLinha = repoComPlano('faseado', html);
  marcasDoReview(semLinha, p, { plano, fase: null, resultado: 'fail', run: 'review-1', itens: [{ id: 'A1', status: 'ok', evidencia: 'só o arquivo.mjs' }] });
  assert.equal(statusDe(semLinha, 'A1').status, '[]', 'sem arquivo:linha não marca');
  for (const e of lerJsonl(join(repo, '.agy-sdlc', 'eventos.jsonl')).filter((x) => x.tipo === 'marca')) assert.equal(e.por, 'reviewer');
});

test('marcasDoE2e: o tester confirma o A de tela e devolve [f] com o observado; o V e2e fecha com o hub', () => {
  const html = faseado.replace('data-id="A1" data-tipo="aceite"', 'data-id="A1" data-tipo="aceite" data-por="e2e"');
  const repo = repoComPlano('faseado', html);
  const p = { slug: 'faseado' };
  const plano = lerPlano(html);
  marcasDoE2e(repo, p, { plano, fase: null, resultado: 'pass', run: 'e2e-1', criterios: [{ id: 'A1', status: 'ok', observado: 'tela mostra a lista' }] });
  assert.equal(statusDe(repo, 'A1').status, '[x]');
  assert.equal(statusDe(repo, 'A1').evid[0].texto, 'tela mostra a lista · e2e-1');
  assert.equal(statusDe(repo, 'V2').status, '[x]');
  assert.match(statusDe(repo, 'V2').evid[0].texto, /e2e · exit 0 · specs\/faseado\/runs\/e2e-1/);
  marcasDoE2e(repo, p, { plano, fase: null, resultado: 'fail', run: 'e2e-2', criterios: [{ id: 'A1', status: 'falha', observado: 'botão não aparece' }] });
  assert.equal(statusDe(repo, 'A1').status, '[f]');
  assert.equal(statusDe(repo, 'A1').evid[0].texto, 'botão não aparece · e2e-2');
  const por = lerJsonl(join(repo, '.agy-sdlc', 'eventos.jsonl')).filter((x) => x.tipo === 'marca').map((x) => `${x.id}:${x.por}`);
  assert.deepEqual(por, ['A1:tester', 'V2:hub', 'A1:tester']);
});

test('devolverReprovados: o A do gap vai a [f] e a T do dev que volta a [wip]; os outros ficam', () => {
  const repo = repoComPlano();
  const plano = lerPlano(faseado);
  devolverReprovados(repo, { slug: 'faseado' }, { plano, fase: null, run: 'review-1', gaps: [{ dono: 'dev-1', descricao: 'validação errada', evidencia: 'src/validar.mjs:8', criterio: 'a1' }] });
  assert.equal(statusDe(repo, 'A1').status, '[f]');
  assert.equal(statusDe(repo, 'T1.1').status, '[wip]');
  assert.equal(statusDe(repo, 'T2.1').status, '[x]', 'a T do dev-2 não voltou');
  assert.equal(statusDe(repo, 'A2').status, '[]');
});

// ------------------------------------------------------------------ C3: reviewer responde um item por id do plano

test('A5: resultado do reviewer sem um id do plano é recusado com "faltam itens do plano"', () => {
  const r = { papel: 'reviewer', status: 'ok', veredito: 'aprovado', itens: ITENS('A1', 'A3') };
  assert.deepEqual(validarObjeto(r, 'reviewer', { idsPlano: ['A1', 'A2', 'A3', 'A5'] }), { ok: false, motivo: 'faltam itens do plano: A2, A5' });
  assert.equal(validarObjeto({ ...r, itens: ITENS('a1', ' A2 ', 'A3', 'A5') }, 'reviewer', { idsPlano: ['A1', 'A2', 'A3', 'A5'] }).ok, true, 'id normalizado');
  assert.equal(validarObjeto(r, 'reviewer').ok, true, 'sem plano: como sempre');
  assert.equal(validarObjeto({ papel: 'reviewer', status: 'bloqueado', bloqueio: 'x' }, 'reviewer', { idsPlano: ['A1'] }).ok, true, 'bloqueio não precisa de itens');
  assert.equal(validarObjeto({ papel: 'tester', status: 'ok', veredito: 'aprovado' }, 'tester', { idsPlano: ['A1'] }).ok, true, 'só o reviewer');
});

test('A5/G6: os ids exigidos ficam fora do run; recusa pelo canal, pelo arquivo e pela resposta, mesmo com o run apagado ou reescrito', () => {
  const raiz = mkdtempSync(join(tmpdir(), 'agy-ids-'));
  mkdirSync(join(raiz, '.agy-sdlc'), { recursive: true });
  const runDir = join(raiz, 'specs', 's', 'runs', 'review-1', 'reviewer');
  mkdirSync(runDir, { recursive: true });
  const completo = { papel: 'reviewer', status: 'ok', veredito: 'aprovado', resumo: 'x', itens: ITENS('A1') };
  assert.deepEqual(idsPlanoDoRun(runDir), []);
  gravarIdsPlano(runDir, ['A1', 'A2']);
  assert.equal(readdirSync(runDir).length, 0, 'nada gravado na pasta do run (o reviewer escreve nela)');
  writeFileSync(join(runDir, 'ids-plano.json'), '[]'); // o reviewer tenta zerar a exigência
  rmSync(join(runDir, 'ids-plano.json'));
  assert.deepEqual(idsPlanoDoRun(runDir), ['A1', 'A2']);
  const ctx = { runDir, papel: 'reviewer', cwd: runDir, token: 'tk' };
  const recusa = chamarFerramenta(ctx, 'entregar_resultado', { resultado: completo });
  assert.equal(recusa.ok, false);
  assert.match(recusa.texto, /resultado recusado: faltam itens do plano: A2/);
  writeFileSync(join(runDir, 'resultado.json'), JSON.stringify(completo));
  assert.match(validarResultado(join(runDir, 'resultado.json'), 'reviewer').motivo, /faltam itens do plano: A2/);
  const bloco = `\`\`\`json\n${JSON.stringify(completo)}\n\`\`\``;
  assert.equal(entregaDoRun({ runDir, papel: 'reviewer', token: null, texto: bloco }).ok, false, 'a resposta também não passa');
  const inteiro = { ...completo, itens: ITENS('A1', 'A2') };
  assert.equal(chamarFerramenta(ctx, 'entregar_resultado', { resultado: inteiro }).ok, true);
  assert.equal(entregaDoRun({ runDir, papel: 'reviewer', token: 'tk', texto: '' }).via, 'canal');
  gravarIdsPlano(runDir, []);
  assert.deepEqual(idsPlanoDoRun(runDir), [], 'o hub tira a exigência');
});

test('C3: promptReviewer com plano lista os A da fase; sem plano, sem a seção', () => {
  const base = { slug: 's', wt: '/w', spec: '/s', base: 'main', tarefas: [{ n: 1, resumo: 'x' }], licoes: [], resultado: '/r.json' };
  const com = promptReviewer({ ...base, criteriosPlano: [{ id: 'A1', texto: 'Entrada válida → validada' }, { id: 'A2', texto: 'Repetir <b>importação</b>' }], fase: 2 });
  assert.match(com, /## Critérios do plano \(um item por id, todos obrigatórios\)/);
  assert.match(com, /^- A1 — Entrada válida → validada$/m);
  assert.match(com, /^- A2 — Repetir ‹b›importação‹\/b›$/m);
  assert.match(com, /fase 2 do plano/);
  assert.doesNotMatch(promptReviewer(base), /Critérios do plano/);
  const re = promptReviewer({ ...base, rodada: 2, desde: 'abc', checklist: [], criteriosPlano: [{ id: 'A1', texto: 't' }] });
  assert.match(re, /Rodada 2/); assert.match(re, /## Critérios do plano/);
});

// ------------------------------------------------------------------ policy: plano-protegido

test('policy: nenhum papel escreve no plano.html (ferramenta de arquivo nem shell); ler e outros arquivos seguem', () => {
  const raiz = mkdtempSync(join(tmpdir(), 'agy-pol-'));
  const arq = join(raiz, 'docs', 'planos', 'x', 'plano.html');
  const ctx = (papel) => ({ papel, cwd: raiz, leitura: [raiz], escrita: [raiz], mcp: [], rede: [] });
  const opcoes = [{ kind: 'allow_once', optionId: 'a' }, { kind: 'reject_once', optionId: 'r' }];
  const pedido = (toolCall) => ({ toolCall, options: opcoes });
  for (const papel of ['dev', 'reviewer', 'tester', 'document']) {
    const d = decidir(pedido({ name: 'write_file', kind: 'edit', locations: [{ path: arq }], rawInput: { Path: arq } }), ctx(papel));
    assert.equal(d.decisao, 'negar', papel); assert.equal(d.regra, 'plano-protegido', papel);
  }
  assert.equal(decidir(pedido({ name: 'write_file', kind: 'edit', locations: [{ path: join(raiz, 'docs', 'outro.md') }] }), ctx('dev')).decisao, 'permitir'); // E5/T1: docs/planos/** é nunca: do dev
  assert.equal(decidir(pedido({ name: 'read_file', kind: 'read', locations: [{ path: arq }] }), ctx('dev')).decisao, 'permitir');
  const sh = (c) => decidir(pedido({ name: 'run_command', kind: 'execute', rawInput: { CommandLine: c } }), ctx('dev'));
  assert.equal(sh('echo x > docs/planos/x/plano.html').regra, 'plano-protegido');
  assert.equal(sh('sed -i s/a/b/ docs/planos/x/plano.html').regra, 'plano-protegido');
  assert.equal(sh('cat docs/planos/x/plano.html').decisao, 'permitir');
});

// ------------------------------------------------------------------ do build ao review com o agy falso (A4, A6)

const SPEC_PLANO = (hash) => `<!-- gerado de docs/planos/todo/plano.html em ${hash}; não edite -->\n# SPEC\n`;
const PLANO_TODO = `<!doctype html>
<html lang="pt-BR">
<body data-slug="todo" data-intent="intent/todo.md">
  <h1>Todo</h1>
  <section id="objetivo">Lista.</section><section id="contrato">C</section><section id="comportamento">B</section><section id="nao-fazer">N</section>
  <div class="phase" data-fase="1" data-status="approved">
    <ul>
      <li data-id="T1" data-tipo="tarefa" data-dono="dev-1" data-arquivos="arquivo-dev-1.txt"><code class="status">[]</code> Primeiro <span class="evid" data-run=""></span></li>
      <li data-id="T2" data-tipo="tarefa" data-dono="dev-2" data-arquivos="arquivo-dev-2.txt"><code class="status">[]</code> Segundo <span class="evid" data-run=""></span></li>
      <li data-id="A1" data-tipo="aceite"><code class="status">[]</code> Primeiro funciona <span class="evid" data-run=""></span></li>
      <li data-id="A2" data-tipo="aceite"><code class="status">[]</code> Segundo funciona <span class="evid" data-run=""></span></li>
      <li data-id="V1" data-tipo="validacao" data-por="verify"><code class="status">[]</code> verify passa <span class="evid" data-run=""></span></li>
    </ul>
  </div>
</body>
</html>
`;
const VERIFY = { verify: { cmd: 'node -e "process.exit(0)"', timeout_s: 60 } };

function demandaComPlano(cenario, time = {}) {
  const t = projetoHub({ cenario, time: { ...VERIFY, ...time }, iniciar: false });
  mkdirSync(join(t.repo, 'docs', 'planos', 'todo'), { recursive: true });
  writeFileSync(join(t.repo, 'docs', 'planos', 'todo', 'plano.html'), PLANO_TODO);
  writeFileSync(join(t.repo, 'specs', 'todo', 'SPEC.md'), SPEC_PLANO(hashDoPlano(PLANO_TODO)));
  const i = t.hub('init', 'todo', '--adw', 'hotfix');
  assert.equal(i.ok, true, JSON.stringify(i));
  return { ...t, plano: () => lerPlano(readFileSync(join(t.repo, 'docs', 'planos', 'todo', 'plano.html'), 'utf8')), marcas: () => t.eventos().filter((e) => e.tipo === 'marca') };
}
const caixa = (t, id) => t.plano().fases[0].itens.find((i) => i.id === id);

test('A4: build marca V1 e põe as T em [wip]; review pass marca os A com arquivo:linha e as T com o commit do dono', { timeout: 300000 }, () => {
  const t = demandaComPlano({ rodadas_reviewer: [{ veredito: 'aprovado', itens: [{ id: 'A1', status: 'ok', evidencia: 'arquivo-dev-1.txt:1' }, { id: 'A2', status: 'ok', evidencia: 'arquivo-dev-2.txt:1' }], gaps: [] }] });
  const b = t.hub('stage', 'todo');
  assert.equal(b.resultado, 'pass', JSON.stringify(b));
  assert.equal(caixa(t, 'V1').status, '[x]');
  assert.match(caixa(t, 'V1').evid[0].texto, /^node -e "process\.exit\(0\)" · exit 0 · specs\/todo\/runs\/build-1\/integracao\/verify\.log$/);
  assert.equal(caixa(t, 'T1').status, '[wip]'); assert.equal(caixa(t, 'T2').status, '[wip]');
  assert.equal(caixa(t, 'A1').status, '[]');
  const r = t.hub('stage', 'todo');
  assert.equal(r.resultado, 'pass', JSON.stringify(r));
  assert.deepEqual(t.plano().fases[0].itens.map((i) => [i.id, i.status]), [['T1', '[x]'], ['T2', '[x]'], ['A1', '[x]'], ['A2', '[x]'], ['V1', '[x]']]);
  assert.match(caixa(t, 'T1').evid[0].texto, /^[0-9a-f]{7,} · arquivo-dev-1\.txt · verify ok$/);
  assert.match(caixa(t, 'T2').evid[0].texto, /^[0-9a-f]{7,} · arquivo-dev-2\.txt · verify ok$/);
  assert.match(caixa(t, 'A1').evid[0].texto, /^arquivo-dev-1\.txt:1 · review-1$/);
  // P2: nenhuma marca é do dono do item.
  const donos = Object.fromEntries(t.plano().fases[0].itens.map((i) => [i.id, i.dono]));
  assert.ok(t.marcas().length >= 7);
  for (const m of t.marcas()) assert.notEqual(m.por, donos[m.id] || '\u0000', `${m.id} marcado por ${m.por}`);
  assert.deepEqual([...new Set(t.marcas().map((m) => m.por))].sort(), ['hub', 'reviewer']);
  // O prompt do reviewer lista os A e o run grava os ids exigidos.
  const prompt = readFileSync(t.run('review-1', 'reviewer', 'prompt.md'), 'utf8');
  assert.match(prompt, /## Critérios do plano \(um item por id, todos obrigatórios\)/);
  assert.match(prompt, /^- A1 — Primeiro funciona$/m); assert.match(prompt, /^- A2 — Segundo funciona$/m);
  assert.deepEqual(idsPlanoDoRun(t.run('review-1', 'reviewer')), ['A1', 'A2']);
  assert.equal(existsSync(t.run('review-1', 'reviewer', 'ids-plano.json')), false, 'a exigência não fica no run');
  // Com tudo marcado, o approve passa sozinho (Comportamento 2).
  const ap = t.hub('approve', 'todo');
  assert.equal(ap.ok, true, JSON.stringify(ap));
});

test('A4: reprovação deixa o A do gap em [f] e a T do dev que volta em [wip]; a T aprovada antes fica [x] só no pass', { timeout: 300000 }, () => {
  const t = demandaComPlano({ rodadas_reviewer: [{ veredito: 'reprovado', itens: [{ id: 'A1', status: 'ok', evidencia: 'arquivo-dev-1.txt:1' }, { id: 'A2', status: 'falha', evidencia: 'arquivo-dev-2.txt:1' }], gaps: [{ dono: 'dev-2', descricao: 'segundo errado', evidencia: 'arquivo-dev-2.txt:1', criterio: 'A2' }] }] });
  t.hub('stage', 'todo');
  const r = t.hub('stage', 'todo');
  assert.equal(r.resultado, 'fail', JSON.stringify(r));
  assert.equal(caixa(t, 'A1').status, '[x]');
  assert.equal(caixa(t, 'A2').status, '[f]');
  assert.match(caixa(t, 'A2').evid[0].texto, /^arquivo-dev-2\.txt:1 · review-1$/);
  assert.equal(caixa(t, 'T2').status, '[wip]');
  assert.match(caixa(t, 'T2').evid[0].texto, /^volta ao build · segundo errado · review-1$/);
  assert.equal(caixa(t, 'T1').status, '[wip]', 'a T do dev-1 não foi aprovada: reprovação não fecha nenhuma T');
  assert.equal(t.p().estagio, 'build');
  const ap = t.hub('approve', 'todo');
  assert.equal(ap.ok, false, 'approve recusa fora do estágio aprovar');
});

test('A5: reviewer sem um id do plano não passa a revisão (o resultado é recusado)', { timeout: 300000 }, () => {
  const t = demandaComPlano({ rodadas_reviewer: [{ veredito: 'aprovado', itens: [{ id: 'A1', status: 'ok', evidencia: 'arquivo-dev-1.txt:1' }], gaps: [] }] }, { max_repeticoes_infra: 0 });
  t.hub('stage', 'todo');
  const r = t.hub('stage', 'todo');
  assert.notEqual(r.resultado, 'pass', JSON.stringify(r));
  assert.match(r.motivo, /faltam itens do plano: A2/);
  assert.notEqual(t.p().estagio, 'aprovar');
  assert.equal(caixa(t, 'T1').status, '[wip]', 'nada foi fechado');
  assert.equal(caixa(t, 'A1').status, '[]');
});

test('A6: demanda sem plano roda como hoje: review passa e nenhuma marca é escrita', { timeout: 300000 }, () => {
  const t = projetoHub({ time: VERIFY });
  t.hub('stage', 'todo');
  const r = t.hub('stage', 'todo');
  assert.equal(r.resultado, 'pass', JSON.stringify(r));
  assert.equal(t.eventos().filter((e) => e.tipo === 'marca' || e.tipo === 'marca_erro').length, 0);
  const prompt = readFileSync(t.run('review-1', 'reviewer', 'prompt.md'), 'utf8');
  assert.doesNotMatch(prompt, /Critérios do plano/);
  assert.equal(t.p().fase, undefined);
});
