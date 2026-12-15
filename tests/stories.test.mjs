// E5/T6: stories escritas pelo produto. Cada story é uma fase do plano; todo aceite declara a forma de prova.
import './home-temp.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gerarDoPlano, hashDoPlano, lerPlano } from '../plugin/hub/lib/plano.mjs';
import { errosDeStories, storiesDoPlano } from '../plugin/hub/lib/stories.mjs';

const AQUI = dirname(fileURLToPath(import.meta.url));
const HUB = join(AQUI, '..', 'plugin', 'hub', 'agy-hub.mjs');
const run = (repo, ...args) => {
  try {
    const stdout = execFileSync(process.execPath, [HUB, ...args, '--repo', repo], { cwd: repo, encoding: 'utf8', windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
    return { codigo: 0, json: JSON.parse(stdout.trim().split('\n').pop()) };
  } catch (e) { return { codigo: e.status ?? 1, json: JSON.parse(String(e.stdout || '').trim().split('\n').pop()) }; }
};

const aceite = (id, extra, texto) => `<li data-id="${id}" data-tipo="aceite"${extra ? ` ${extra}` : ''}><code class="status">[]</code> ${texto}</li>`;
const tarefa = (id, dono, arq) => `<li data-id="${id}" data-tipo="tarefa" data-dono="${dono}" data-arquivos="${arq}"><code class="status">[]</code> Implementar ${arq}</li>`;
function plano({ tipo = 'feature', fase1 = [aceite('A1', 'data-prova="teste"', 'Enviar nome → pessoa criada')], fase2 = [aceite('A2', 'data-prova="tela" data-por="e2e"', 'Abrir a lista → pessoa aparece')], story = true } = {}) {
  const st = (t) => (story ? ` data-story="${t}"` : '');
  return `<!doctype html><html><body data-slug="cad" data-intent="intent/cad.md">
<h1>Cadastro</h1><p data-tipo-demanda="${tipo}">Tipo: ${tipo}</p>
<section id="objetivo"><p>Cadastrar pessoas</p></section>
<div class="phase" data-fase="1" data-status="draft"${st('Cadastrar')}><h2>Fase 1 — Cadastro</h2><ul>${tarefa('T1.1', 'dev-1', 'src/a.mjs')}${fase1.join('')}</ul></div>
<div class="phase" data-fase="2" data-status="draft"${st('Listar')}><h2>Fase 2 — Lista</h2><ul>${tarefa('T2.1', 'dev-1', 'src/b.mjs')}${fase2.join('')}</ul></div>
</body></html>`;
}

test('storiesDoPlano devolve fase, título e aceites com a forma de prova', () => {
  const stories = storiesDoPlano(lerPlano(plano()));
  assert.deepEqual(stories, [
    { fase: 1, titulo: 'Cadastrar', aceites: [{ id: 'A1', texto: 'Enviar nome → pessoa criada', prova: 'teste' }] },
    { fase: 2, titulo: 'Listar', aceites: [{ id: 'A2', texto: 'Abrir a lista → pessoa aparece', prova: 'tela' }] },
  ]);
});

test('feature e enxame: toda fase é story, mesmo sem data-story (título vem da fase)', () => {
  for (const tipo of ['feature', 'enxame']) {
    const p = lerPlano(plano({ tipo, story: false, fase2: [] }));
    assert.equal(storiesDoPlano(p)[0].titulo, 'Cadastro');
    assert.throws(() => gerarDoPlano(p, 'abc'), /fase 2 \("Lista"\) sem item de aceite/);
    assert.throws(() => gerarDoPlano(lerPlano(plano({ tipo, story: false, fase1: [aceite('A1', '', 'x → y')] })), 'abc'), /sem forma de prova/);
  }
  assert.doesNotThrow(() => gerarDoPlano(lerPlano(plano({ story: false })), 'abc'));
});

test('hotfix, bug, docs e plano sem tipo não exigem stories', () => {
  for (const tipo of ['', 'bug', 'docs', 'hotfix']) {
    const p = lerPlano(plano({ tipo, story: false, fase1: [aceite('A1', '', 'x → y')], fase2: [] }));
    assert.deepEqual(storiesDoPlano(p), []);
    assert.deepEqual(errosDeStories(p), []);
    assert.doesNotThrow(() => gerarDoPlano(p, 'abc'));
  }
});

test('gerarDoPlano recusa story sem aceite, citando a fase', () => {
  const p = lerPlano(plano({ fase2: [] }));
  assert.throws(() => gerarDoPlano(p, 'abc'), /fase 2 \("Listar"\) sem item de aceite/);
});

test('gerarDoPlano recusa aceite sem forma de prova ou com forma inválida', () => {
  assert.throws(() => gerarDoPlano(lerPlano(plano({ fase1: [aceite('A1', '', 'Enviar → criada')] })), 'abc'), /aceite A1 da fase 1 .* sem forma de prova/);
  assert.throws(() => gerarDoPlano(lerPlano(plano({ fase1: [aceite('A1', 'data-prova="olhometro"', 'Enviar → criada')] })), 'abc'), /aceite A1 .* sem forma de prova/);
});

test('o A de tela antigo (data-por="e2e") vale como prova tela', () => {
  const p = lerPlano(plano({ fase2: [aceite('A2', 'data-por="e2e"', 'Abrir → ver')] }));
  assert.equal(storiesDoPlano(p)[1].aceites[0].prova, 'tela');
});

test('a SPEC gerada lista, por story, os critérios e a forma de prova', () => {
  const p = lerPlano(plano());
  const { spec } = gerarDoPlano(p, hashDoPlano(plano()));
  assert.match(spec, /## Stories\n### Fase 1 — Cadastrar\n- A1 \[prova: teste\] Enviar nome → pessoa criada\n/);
  assert.match(spec, /### Fase 2 — Listar\n- A2 \[prova: tela\] Abrir a lista → pessoa aparece\n/);
});

function repoCom(html) {
  const repo = mkdtempSync(join(tmpdir(), 'agy-stories-'));
  execFileSync('git', ['init', '-q', '-b', 'dev'], { cwd: repo, windowsHide: true });
  mkdirSync(join(repo, '.agy-sdlc'), { recursive: true });
  writeFileSync(join(repo, '.agy-sdlc', 'team.json'), '{}');
  mkdirSync(join(repo, 'docs', 'planos', 'cad'), { recursive: true });
  writeFileSync(join(repo, 'docs', 'planos', 'cad', 'plano.html'), html);
  return repo;
}

test('agy-hub plano gerar: recusa story sem aceite e aceita o plano completo', () => {
  const ruim = run(repoCom(plano({ fase2: [] })), 'plano', 'gerar', 'cad');
  assert.notEqual(ruim.codigo, 0);
  assert.match(JSON.stringify(ruim.json), /fase 2 .*sem item de aceite/);
  const semProva = run(repoCom(plano({ fase1: [aceite('A1', '', 'x → y')] })), 'plano', 'gerar', 'cad');
  assert.notEqual(semProva.codigo, 0);
  assert.match(JSON.stringify(semProva.json), /sem forma de prova/);
  const repo = repoCom(plano());
  const ok = run(repo, 'plano', 'gerar', 'cad');
  assert.equal(ok.codigo, 0, JSON.stringify(ok.json));
  assert.match(readFileSync(join(repo, 'specs', 'cad', 'SPEC.md'), 'utf8'), /\[prova: tela\]/);
});

test('agy-hub plano stories devolve o pedido ao produto', () => {
  const r = run(repoCom(plano()), 'plano', 'stories', 'cad');
  assert.equal(r.codigo, 0);
  assert.equal(r.json.arquivo, 'specs/cad/stories/stories.md');
  assert.match(r.json.prompt_produto, /# Produto/);
  assert.match(r.json.prompt_produto, /"teste" \(teste de aceite automatizado\), "tela"/);
  assert.match(r.json.prompt_produto, /ou "regressao" \(critério de preservação/);
  // F13: cada story, na ordem, tem um critério que falha com o código das anteriores
  assert.match(r.json.prompt_produto, /ao menos um critério que FALHA com o código das stories anteriores/);
  assert.match(r.json.prompt_produto, /entra na story que cria o comportamento/);
});

test('F28: data-prova="regressao" vale como prova; story só com regressão é recusada (F13)', () => {
  const reg = aceite('A9', 'data-prova="regressao"', 'Os defaults continuam iguais');
  const f1 = [aceite('A1', 'data-prova="teste"', 'x → y'), reg];
  const ok = lerPlano(plano({ fase1: f1 }));
  assert.equal(storiesDoPlano(ok)[0].aceites[1].prova, 'regressao');
  assert.deepEqual(errosDeStories(ok), []);
  assert.doesNotThrow(() => gerarDoPlano(ok, 'abc'));
  assert.equal(storiesDoPlano(lerPlano(plano({ fase1: [aceite('A9', 'data-prova="regressão"', 'x')] })))[0].aceites[0].prova, 'regressao');
  const so = lerPlano(plano({ fase1: [reg] }));
  assert.match(errosDeStories(so).join('\n'), /fase 1 .*só tem critérios de regressão/);
  assert.throws(() => gerarDoPlano(so, 'abc'), /só tem critérios de regressão/);
  assert.match(gerarDoPlano(ok, hashDoPlano(plano({ fase1: f1 }))).spec, /- A9 \[prova: regressao\] Os defaults/);
});

test('agy-hub init: feature com plano sem a marca do tipo ainda exige stories completas', () => {
  const repo = repoCom(plano({ tipo: '', fase2: [] }));
  mkdirSync(join(repo, 'specs', 'cad', 'tarefas'), { recursive: true });
  writeFileSync(join(repo, 'specs', 'cad', 'SPEC.md'), '# SPEC\n\nCadastro.\n');
  writeFileSync(join(repo, 'specs', 'cad', 'tarefas', 'dev-1.md'), '# dev-1\n\nArquivos seus (só estes): src/a.mjs\n');
  const gerado = run(repo, 'plano', 'gerar', 'cad'); // sem o tipo no plano, o gerar não exige stories; o init pega
  assert.equal(gerado.codigo, 0, JSON.stringify(gerado.json));
  const r = run(repo, 'init', 'cad', '--adw', 'feature');
  assert.notEqual(r.codigo, 0);
  assert.match(r.json.erro, /plano sem stories completas \(feature\).*fase 2 .*sem item de aceite/);
});
